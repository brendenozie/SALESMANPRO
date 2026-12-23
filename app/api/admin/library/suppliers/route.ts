import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import bcrypt from "bcryptjs";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  const getSuppliers = async (_request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const cacheKey = buildTenantCacheKey(companyId, "librarySuppliers", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Suppliers retrieved (Cached)", 200);
    } catch (e) { }

    const suppliers = await prisma.librarySupplier.findMany({
      where: { companyId },
    orderBy: { name: "asc" },
      take: 200,
    });

    try {
      await cacheSet(cacheKey, suppliers, 300);
    } catch (e) { }

    return formatResponse(true, suppliers, "Suppliers retrieved", 200);
  };

    const postSupplier = async (request: Request, context: { companyId?: string }) => {
      const companyId = context.companyId!;
      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { name, categoryId, contactEmail, phone } = body;

        if (!name || !categoryId || !contactEmail) {
          return formatResponse(false, null, "Missing required fields", 400);
        }

        if (!(await ownsRecords(companyId, "librarySupplierCategory", categoryId))) {
          return formatResponse(false, null, "Category not found", 404);
        }

        const existingUser = await prisma.user.findUnique({
          where: { email: contactEmail },
        });

        if (existingUser) {
          return formatResponse(false, null, "User with this email already exists", 409);
        }

        const tempPassword = Math.random().toString(36).slice(-8);
        const hashed = await bcrypt.hash(tempPassword, 10);

        const result = await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              name,
              email: contactEmail,
              password: hashed,
              role: "SUPPLIER",
              companyId,
              isActive: true,
            },
          });

          const supplier = await tx.librarySupplier.create({
            data: {
              name,
              categoryId,
              contactEmail,
              phone,
              companyId,
              userId: user.id,
              status: "Active",
              reliability: 100,
              leadTime: "7 Days",
            },
            include: { user: true },
          });

          return { supplier, tempPassword };
        });

        try {
          await cacheDel(`tenant:${companyId}:librarySuppliers:*`);
          await cacheDel(`admin:librarySuppliers:*`);
        } catch (e) { }

        return formatResponse(true, result, "Supplier onboarded with login access", 201);
      };

      export const GET = withApiHandler(getSuppliers, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });
      export const POST = withApiHandler(postSupplier, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] });
