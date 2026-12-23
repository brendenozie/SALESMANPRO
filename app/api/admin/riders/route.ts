import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/riders/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import bcrypt from "bcryptjs";
import crypto from "crypto";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createRiderSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required"),
  phoneNumber: z.string().trim().min(5, "Phone number is required"),
  password: z.string().min(8).optional(),
  specialties: z.array(z.string()).optional(),
  regions: z.array(z.string()).optional(),
  profileImageUrl: z.string().trim().optional().nullable(),
});

// GET /api/admin/riders
// Tenant is ALWAYS the authorized company resolved by withApiHandler — never a query param.
export const GET = withApiHandler(async (_request, context) => {
  const companyId = context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Company ID is required", 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "riders", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const salesAgents = await prisma.salesAgent.findMany({
    where: {
      companyId,
      user: { role: "RIDER" },
    },
    take: 200,
    include: {
      user: { select: { id: true, name: true, email: true, image: true } },
      transactions: { orderBy: { date: "desc" } },
      commissions: { orderBy: { createdAt: "desc" } },
    },
  });

  const formattedAgents = salesAgents.map((agent) => {
    const totalSales = agent.transactions.reduce((sum, txn) => sum + txn.amount, 0);
    const totalCommissions = agent.commissions.reduce(
      (sum, comm) => sum + comm.commissionEarned,
      0
    );

    const recentTransaction = agent.transactions[0] || null;
    const recentCommission = agent.commissions[0] || null;

    return {
      id: agent.id,
      name: agent.user?.name ?? "N/A",
      email: agent.user?.email ?? "N/A",
      phoneNumber: agent.phoneNumber ?? "",
      // `phone` alias kept for UI clients that expect it
      phone: agent.phoneNumber ?? "",
      vehicleType: [] as string[],
      serviceArea: (agent as any).regions ?? [],
      totalSales,
      totalCommissions,
      recentTransaction: {
        amount: recentTransaction?.amount ?? 0,
        date: recentTransaction?.date?.toISOString() ?? null,
      },
      recentCommission: {
        amount: recentCommission?.commissionEarned ?? 0,
        date: recentCommission?.createdAt?.toISOString() ?? null,
        status: recentCommission?.status ?? "N/A",
      },
    };
  });

  try {
    await cacheSet(cacheKey, formattedAgents, 60);
  } catch (e) {}

  return formatResponse(true, formattedAgents, "Fetched agents successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["logistics.view", "logistics.manage"] });

// POST /api/admin/riders
// Creates a new rider (User + SalesAgent profile) inside the authorized tenant.
export const POST = withApiHandler(async (request, context) => {
  const parsed_body = await parseJsonBody(request, createRiderSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { name, email, phoneNumber, password, specialties, regions, profileImageUrl } =
    parsed_body.data;
  const companyId = context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Company context required", 403);
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return formatResponse(false, null, "User with this email already exists", 409);
  }

  let loginCode: string;
  do {
    loginCode = Math.floor(100000 + Math.random() * 900000).toString();
  } while (await prisma.salesAgent.findUnique({ where: { loginCode } }));

  // No shared default password: generate a random one-time secret when none is supplied.
  const rawPassword = password || crypto.randomBytes(18).toString("base64url");
  const hashedPassword = await bcrypt.hash(rawPassword, 10);

  const newAgent = await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      image: profileImageUrl || null,
      role: "RIDER",
      companyId,
      salesAgentProfile: {
        create: {
          companyId,
          phoneNumber,
          loginCode,
          specialties: specialties ?? [],
          regions: regions ?? [],
        },
      },
      staffProfile: {
        create: {
          companyId,
          jobTitle: "Rider",
          department: "Logistics",
        },
      },
    },
    // Never return the password hash
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      companyId: true,
      createdAt: true,
      salesAgentProfile: true,
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:riders:*`);
    await cacheDel(`admin:riders:*`);
  } catch (e) {}
  return formatResponse(true, newAgent, "Rider created successfully", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.create"] });
