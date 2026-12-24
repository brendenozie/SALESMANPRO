import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/[adminSlug]/clients/route.ts
import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

import { formatResponse } from "@/lib/formatResponse";
import { accountsById } from "@/lib/travel/accounts";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper function to format date
const formatDate = (date: Date | null) => (date ? date.toISOString().split("T")[0] : "N/A");

// GET /api/admin/[adminSlug]/clients
async function handleGET(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;



  
  if (!companyId) return formatResponse(false, null, "Missing companyId", 400);

  try {

    const cacheKey = buildTenantCacheKey(companyId, "travel-users", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const clients = await prisma.client.findMany({
      where: { companyId },
      take: 100,
      orderBy: { joinDate: "desc" },
    });

    const accounts = await accountsById(clients.map((c) => c.userId));
    const formattedClients = clients.map((client) => ({
      id: client.id,
      userId: client.userId,
      name: accounts.get(client.userId)?.name || "N/A",
      email: accounts.get(client.userId)?.email || "N/A",
      phone: accounts.get(client.userId)?.phone || "N/A",
      membershipType: client.membershipType || "Standard",
      membershipStatus: client.membershipStatus,
      joinDate: formatDate(client.joinDate),
      lastActive: formatDate(client.lastActive),
      photoUrl: client.photoUrl || "https://placehold.co/128x128/E0E7FF/4338CA?text=No+Photo",
    }));

    try {
      await cacheSet(cacheKey, formattedClients, 60);
    } catch (e) {
      console.error("Error caching clients:", e);
    }
    return formatResponse(true, formattedClients);
  } catch (error: any) {
    console.error("Error fetching clients:", error);
    return formatResponse(false, null, "Failed to fetch clients", 500);
  }
}

// POST /api/admin/[adminSlug]/clients
async function handlePOST(request: Request, context: any) {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Missing companyId", 400);

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, email, password, phone, membershipType, membershipStatus, photoUrl } = body;

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!company) return formatResponse(false, null, "Company not found", 404);

    if (!name || !email || !password) {
      return formatResponse(false, null, "Name, email, and password are required", 400);
    }
    if (password.length < 8) {
      return formatResponse(false, null, "Password must be at least 8 characters", 400);
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return formatResponse(false, null, "A user with this email already exists", 409);

    const hashedPassword = await bcrypt.hash(password, 10);

    const newClientData = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          phone: phone || null,
          role: "CLIENT",
          status: "ACTIVE",
          company: { connect: { id: companyId } },
        },
      });

      const newClient = await tx.client.create({
        data: {
          userId: newUser.id,
          companyId,
          membershipType: membershipType || "STANDARD",
          membershipStatus: membershipStatus || "ACTIVE",
          photoUrl: photoUrl || null,
          joinDate: new Date(),
          lastActive: new Date(),
        },
        include: { user: { select: { id: true, name: true, email: true, phone: true } } },
      });

      return newClient;
    });

    const formattedNewClient = {
      id: newClientData.id,
      userId: newClientData.userId,
      name: newClientData.user?.name || "N/A",
      email: newClientData.user?.email || "N/A",
      phone: newClientData.user?.phone || "N/A",
      membershipType: newClientData.membershipType || "Standard",
      membershipStatus: newClientData.membershipStatus,
      joinDate: formatDate(newClientData.joinDate),
      lastActive: formatDate(newClientData.lastActive),
      photoUrl: newClientData.photoUrl || "https://placehold.co/128x128/E0E7FF/4338CA?text=No+Photo",
    };

    try {
      await cacheDel(`tenant:${companyId}:travel-users:*`);
      await cacheDel(`admin:travel-users:*`);
    } catch (e) {
      console.error("Error deleting cached clients:", e);
    }
    return formatResponse(true, formattedNewClient, undefined, 201);
  } catch (error: any) {
    console.error("Error creating client:", error);
    return formatResponse(false, null, "Failed to create client", 500);
  }
}

// Export handlers wrapped with withApiHandler
export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "services.view", "services.manage"] });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.create", "services.manage"] });
