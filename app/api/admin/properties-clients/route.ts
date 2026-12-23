import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const getClients = async (_req: Request, context: HandlerContext) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

    const cacheKey = buildTenantCacheKey(companyId, "properties-clients", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const clients = await prisma.client.findMany({
      take: 500,
      where: { companyId },
      include: {
        user: { select: { name: true, email: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const clientProfiles = clients.map((c) => ({
      id: c.id,
      name: c.user.name || "",
      email: c.user.email,
      phone: c.user.phone || "",
      inquiryCount: c.inquiryCount || 0,
      dealStatus: (c.dealStatus as "Lead" | "Active" | "Closed" | "Archived") || "Lead",
      lastActivity:
        c.lastActivity?.toISOString() ||
        c.createdAt?.toISOString() ||
        new Date().toISOString(),
      notes: c.notes || "",
      preferredPropertyTypes: c.preferredPropertyTypes || [],
      budgetRange: c.budgetRange || "",
    }));

    try {
      await cacheSet(cacheKey, clientProfiles, 60);
    } catch (e) { }

    return formatResponse(true, clientProfiles, "Clients fetched successfully", 200);
  };

    const createClient = async (req: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const {
        name,
        email,
        password,
        phone,
        bio,
        salesAgentId,
        inquiryCount = 0,
        dealStatus = "Lead",
        lastActivity = new Date().toISOString(),
        notes = "",
        preferredPropertyTypes = [],
        budgetRange = "",
      } = parsedBody.data as any;

        if (!name || !email) {
          return formatResponse(false, null, "Missing required fields: name, email", 400);
        }

        if (!(await ownsRecords(companyId, "salesAgent", salesAgentId))) {
          return formatResponse(false, null, "Agent not found", 404);
        }

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
          return formatResponse(false, null, "User with this email already exists.", 409);
        }

        const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

        const newUser = await prisma.user.create({
          data: {
            name,
            email,
            password: hashedPassword,
            role: "CLIENT",
            phone,
            bio,
            emailVerified: false,
          },
        });

        const newClient = await prisma.client.create({
          data: {
            userId: newUser.id,
            companyId,
            salesAgentId: salesAgentId || undefined,
            inquiryCount,
            dealStatus,
            lastActivity: new Date(lastActivity),
            notes,
            preferredPropertyTypes,
            budgetRange,
          },
          include: { user: true },
        });

        const clientProfile = {
          id: newClient.id,
          name: newUser.name || "",
          email: newUser.email,
          phone: newUser.phone || "",
          inquiryCount: newClient.inquiryCount || 0,
          dealStatus: (newClient.dealStatus as "Lead" | "Active" | "Closed" | "Archived") || "Lead",
          lastActivity:
            newClient.lastActivity?.toISOString() ||
            newClient.createdAt?.toISOString() ||
            new Date().toISOString(),
          notes: newClient.notes || "",
          preferredPropertyTypes: newClient.preferredPropertyTypes || [],
          budgetRange: newClient.budgetRange || "",
        };

        try {
          await cacheDel(`tenant:${companyId}:properties-clients:*`);
        } catch (e) { }

        return formatResponse(true, clientProfile, "Client created successfully", 201);
      };

      const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
      export const GET = withApiHandler(getClients, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
      export const POST = withApiHandler(createClient, { ...handlerOptions, requiredPermissions: ["property.manage", "customers.create"] });
