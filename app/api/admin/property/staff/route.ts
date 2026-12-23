import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getStaff(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {

      const cacheKey = buildTenantCacheKey(companyId, "staff", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

        const staff = await prisma.hostelStaff.findMany({
          where: { companyId },
          include: {
        user: { select: { image: true, email: true } },
          },
      orderBy: { createdAt: "desc" },
      take: 200,
        });

            try {
              await cacheSet(cacheKey, staff, 60);
        } catch(e) { }

    return formatResponse(true, staff, "Staff retrieved successfully", 200);
      } catch (error) {
        return formatResponse(false, null, "Failed to fetch staff", 500);
      }
    }

async function createStaff(req: Request, context: HandlerContext) {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

        try {
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
    const {
              staffId,
              name,
              email,
              password,
              phoneNumber,
              role,
              shiftLabel,
              isOnDuty,
              userId,
            } = body;

            if (!staffId || !name) {
              return formatResponse(false, null, "Missing required fields: staffId, name", 400);
            }

            if (!(await ownsRecords(companyId, "user", userId))) {
        return formatResponse(false, null, "User not found for this company", 404);
      }

      const result = await prisma.$transaction(async (tx) => {
              let finalUserId = userId;

              if (!finalUserId) {
                if (!email) throw new Error("EMAIL_REQUIRED");


                const newUser = await tx.user.create({
                  data: {
                    name,
                    email,
                    password: password ? await bcrypt.hash(password, 10) : null,
                    role: "STAFF",
                    companyId,
                    phone: phoneNumber,
                    staffProfile: {
                      create: {
                        companyId,
                        jobTitle: role || "Property Staff",
                        department: "Property Management",
                      },
                    },
                },
        });
            finalUserId = newUser.id;
          }

            return tx.hostelStaff.create({
              data: {
                staffId,
                name,
                phoneNumber,
                role,
                shiftLabel,
                isOnDuty: isOnDuty ?? false,
                companyId,
          userId: finalUserId,
              },
              include: {
          user: { select: { email: true, image: true } },
            },
      });
        });


        try {
          await cacheDel(`tenant:${companyId}:staff:*`);
          await cacheDel(`admin:staff:*`);
        } catch (e) { }


        return formatResponse(true, result, "Staff created successfully", 201);
      } catch (error: any) {
        return formatResponse(false, null, "Failed to create staff", 400);
      }
    }

    const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const GET = withApiHandler(getStaff, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
    export const POST = withApiHandler(createStaff, { ...handlerOptions, requiredPermissions: ["staff.create"] });
