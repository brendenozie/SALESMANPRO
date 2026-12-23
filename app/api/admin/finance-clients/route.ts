import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import bcrypt from "bcryptjs";
import crypto from "crypto";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const CLIENT_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  status: true,
  image: true,
};

const getClientsLogic = async (req: Request) => {
  const auth = await authorizeFinanceTenant(req);
  if (!auth.authorized) return auth.response;
  const companyId = auth.companyId;

  const cacheKey = buildTenantCacheKey(companyId, "finance-clients", {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const clients = await prisma.client.findMany({
    take: 500,
    where: { companyId },
    include: {
      user: { select: CLIENT_USER_SELECT },
    },
    orderBy: { createdAt: "desc" },
  });

  try {
    if (clients) {
      await cacheSet(cacheKey, clients, 60);
    }
  } catch (e) { }

  return formatResponse(true, clients, "Clients retrieved successfully", 200);
};

export const GET = withApiHandler(getClientsLogic, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"],
});

const postClientLogic = async (req: Request, context: { companyId?: string }) => {
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const auth = await authorizeFinanceTenant(req, body?.companyId || null);
  if (!auth.authorized) return auth.response;
  const companyId = context.companyId || auth.companyId;

  const { name, email, phone, status, companyId: _ignoredCompanyId, ...clientData } = body;

  if (!name || !email) {
    return formatResponse(false, null, "Client name and email are required", 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  let userId = existingUser?.id;

  if (!userId) {
    const tempSecret = crypto.randomBytes(24).toString("hex");
    const hashedPassword = await bcrypt.hash(tempSecret, 10);
    const newUser = await prisma.user.create({
      data: {
        name: String(name).trim(),
        email: normalizedEmail,
        phone: phone ? String(phone).trim() : undefined,
        status: status || "ACTIVE",
        role: "CLIENT",
        password: hashedPassword,
        companyId,
      },
      select: { id: true },
    });
    userId = newUser.id;
  }

  const newClient = await prisma.client.create({
    data: {
      userId,
      companyId,
      inquiryCount: 0,
      dealStatus: clientData.dealStatus || "LEAD",
      notes: clientData.notes || "",
    },
    include: {
      user: { select: CLIENT_USER_SELECT },
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:finance-clients:*`);
    await cacheDel(`admin:finance-clients:*`);
  } catch (e) { }

  return formatResponse(true, newClient, "Client created successfully", 201);
};

export const POST = withApiHandler(postClientLogic, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"],
});
