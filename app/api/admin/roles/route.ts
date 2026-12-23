import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { ROLE_TEMPLATES, ROLE_TEMPLATE_MAP, normalizePermissions, recordRbacAuditLog, grantProblem } from "@/lib/rbac";

const createRoleSchema = z.object({
  name: z.string().trim().min(1, "Role name is required").max(80),
  description: z.string().trim().max(300).optional(),
  permissions: z.any().optional(),
  vertical: z.string().trim().max(50).optional(),
  templateKey: z.string().trim().optional(),
  cloneFromRoleId: z.string().trim().optional(),
});

// GET: Fetch all roles for a specific company (plus role templates when requested)
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const includeTemplates = new URL(req.url).searchParams.get("includeTemplates") === "true";
    const cacheKey = buildTenantCacheKey(companyId, "roles", {
      includeTemplates: includeTemplates ? "1" : "0",
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch { }

    const roles = await (prisma.role as any).findMany({
      where: { companyId },
      include: {
        _count: {
          select: { staffMembers: true, users: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const formattedRoles = roles.map((r: any) => ({
      ...r,
      permissions: normalizePermissions(r.permissions),
      staffCount: (r._count?.staffMembers || 0) + (r._count?.users || 0),
    }));

    const payload = includeTemplates
      ? { roles: formattedRoles, templates: ROLE_TEMPLATES }
      : formattedRoles;

    try {
      await cacheSet(cacheKey, payload, 60);
    } catch { }

    return formatResponse(true, payload, "Fetched roles successfully", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["roles.view", "roles.manage", "staff.view"],
  },
);

// POST: Create a new role (from scratch, from a template, or cloned from an existing role)
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createRoleSchema);
      if (!parsed.success) return parsed.response;

      const { name, description, permissions, vertical, templateKey, cloneFromRoleId } = parsed.data;

      let resolvedPermissions = normalizePermissions(permissions);
      let resolvedDescription = description;
      let resolvedVertical = vertical;

      if (cloneFromRoleId && isValidObjectId(cloneFromRoleId)) {
        const sourceRole = await prisma.role.findFirst({
          where: { id: cloneFromRoleId, companyId },
        });
        if (!sourceRole) {
          return formatResponse(false, null, "Source role to clone not found", 404);
        }
        if (resolvedPermissions.length === 0) {
          resolvedPermissions = normalizePermissions(sourceRole.permissions);
        }
        resolvedDescription = resolvedDescription || (sourceRole as any).description || undefined;
        resolvedVertical = resolvedVertical || (sourceRole as any).vertical || undefined;
      } else if (templateKey && ROLE_TEMPLATE_MAP.has(templateKey)) {
        const tpl = ROLE_TEMPLATE_MAP.get(templateKey)!;
        if (resolvedPermissions.length === 0) {
          resolvedPermissions = [...tpl.permissions];
        }
        resolvedDescription = resolvedDescription || tpl.description;
        resolvedVertical = resolvedVertical || tpl.vertical;
      }

      const problem = grantProblem(context.authContext, resolvedPermissions);
      if (problem) return formatResponse(false, null, problem, 403);

      const role = await (prisma.role as any).create({
        data: {
          name,
          description: resolvedDescription,
          companyId,
          permissions: resolvedPermissions,
          vertical: resolvedVertical,
          templateKey: templateKey || undefined,
          isActive: true,
        },
      });

      await recordRbacAuditLog({
        companyId,
        actorUserId: context.user!.id,
        actorName: context.user!.name,
        actorEmail: context.user!.email,
        targetRoleId: role.id,
        action: cloneFromRoleId ? "ROLE_CLONED" : "ROLE_CREATED",
        summary: `Created role "${name}" with ${resolvedPermissions.length} permissions`,
        afterState: { name, permissions: resolvedPermissions, templateKey },
      });

      try {
        await cacheDel(`tenant:${companyId}:roles:*`);
        await cacheDel(`admin:roles:*`);
      } catch { }

      return formatResponse(
        true,
        { ...role, permissions: resolvedPermissions, staffCount: 0 },
        "Role created successfully",
        201,
      );
    } catch (error) {
      return formatResponse(false, null, "Role name must be unique within the company", 400);
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["roles.manage"],
  },
);
