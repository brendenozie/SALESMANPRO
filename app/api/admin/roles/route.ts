import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createRoleSchema = z.object({
  name: z.string().trim().min(1, "Role name is required"),
  permissions: z.array(z.string()).default([]),
});

// GET: Fetch all roles for a specific company
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId!;
    const cacheKey = buildTenantCacheKey(companyId, "roles", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const roles = await prisma.role.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    try {
      if (roles) {
        await cacheSet(cacheKey, roles, 60);
      }
    } catch (e) {}
    return formatResponse(true, roles, "Fetched roles successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

// POST: Create a new role
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createRoleSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { name, permissions } = parsed.data;

      const role = await prisma.role.create({
        data: {
          name,
          companyId,
          permissions,
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:roles:*`);
        await cacheDel(`admin:roles:*`);
      } catch (e) {}

      return formatResponse(true, role, "Role created successfully", 201);
    } catch (error) {
      return formatResponse(false, null, "Role name must be unique within the company", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
