import { findForeignLink } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createHostelStaffSchema = z.object({
  staffId: z.string().trim().min(1, "Staff ID is required"),
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  phoneNumber: z.string().trim().optional(),
  role: z.string().trim().optional(),
  shiftLabel: z.string().trim().optional(),
  isOnDuty: z.boolean().optional(),
  userId: objectIdSchema.optional(),
});

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "staff", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const staff = await prisma.hostelStaff.findMany({
        where: { companyId },
        include: {
          user: {
            select: {
              image: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      try {
        await cacheSet(cacheKey, staff, 60);
      } catch (e) {}

      return formatResponse(true, staff, "Staff retrieved successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch staff", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized companyId required", 400);
      }

      const parsed = await parseJsonBody(req, createHostelStaffSchema);
      if (!parsed.success) return parsed.response;

      const { staffId, name, email, password, phoneNumber, role, shiftLabel, isOnDuty, userId } =
        parsed.data;
      const foreign = await findForeignLink(companyId, { user: userId });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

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
                  jobTitle: role || "Hostel Staff",
                  department: "Hostel",
                },
              },
            },
          });
          finalUserId = newUser.id;
        }

        const staff = await tx.hostelStaff.create({
          data: {
            staffId,
            name,
            phoneNumber,
            role: (role || "WARDEN") as any,
            shiftLabel,
            isOnDuty: isOnDuty ?? false,
            companyId,
            userId: finalUserId,
          },
          include: {
            user: {
              select: {
                email: true,
                image: true,
              },
            },
          },
        });

        return staff;
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:staff:*`),
          cacheDel(`admin:staff:*`),
        ]);
      } catch (e) {}

      return formatResponse(true, result, "Staff created successfully", 201);
    } catch (error: any) {
      console.error("STAFF_POST_ERROR", error);

      if (error.message === "EMAIL_REQUIRED") {
        return formatResponse(false, null, "Email is required to create a new user account", 400);
      }

      if (error.code === "P2002") {
        const target = error.meta?.target || "";
        if (target.includes("email"))
          return formatResponse(false, null, "This email is already registered to another user", 400);
        if (target.includes("staffId"))
          return formatResponse(false, null, "This Staff ID (Badge Number) is already assigned", 400);
      }

      return formatResponse(false, null, "Failed to set up staff profile", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.create"] },
);
