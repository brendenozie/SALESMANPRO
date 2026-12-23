import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const createStoreDriverSchema = z.object({
  name: z.string().trim().min(1, "Driver name is required"),
  phoneNumber: z.string().trim().min(6, "Phone number is required"),
  licenseNumber: z.string().trim().min(2, "License number is required"),
  licenseUrl: z.string().optional(),
  email: z.string().email().optional(),
  licenseExpiry: z.string().optional(),
  experienceYears: z.coerce.number().int().min(0).max(80).optional(),
});

export const GET = withApiHandler(
  async (_req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

      const cacheKey = buildTenantCacheKey(companyId, "store-drivers", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const drivers = await prisma.transportDriver.findMany({
        where: { companyId },
        include: {
          user: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      const formattedDrivers = drivers.map((d) => ({
        id: d.id,
        driverProfileId: d.id,
        userId: d.user?.id || d.userId,
        name: d.user?.name || "Driver",
        phoneNumber: d.user?.phone || "",
        licenseNumber: d.licenseNo,
        loginCode: d.loginCode,
        licenseExpiry: d.licenseExpiry ? d.licenseExpiry.toISOString().split("T")[0] : null,
        experienceYears: d.experienceYears,
        status: d.status,
      }));

      try {
        await cacheSet(cacheKey, formattedDrivers, 60);
      } catch (e) { }

      return formatResponse(true, formattedDrivers, "Drivers retrieved", 200);
    } catch (error) {
      return formatResponse(false, null, "Internal Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { driverProfileId: "transportDriver" } },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

      const parsed = await parseJsonBody(req, createStoreDriverSchema);
      if (!parsed.success) return parsed.response;

      const { name, phoneNumber, licenseNumber, licenseUrl, email, licenseExpiry, experienceYears } =
        parsed.data;

      const result = await prisma.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            name,
            email: email || `${licenseNumber.toLowerCase()}@store.com`,
            phone: phoneNumber,
            role: "STORE_DRIVER",
            companyId,
            staffProfile: {
              create: {
                companyId,
                jobTitle: "Driver",
                department: "Transport",
                employmentStatus: "ACTIVE",
              },
            },
          },
        });

        let loginCode = Math.floor(100000 + Math.random() * 900000).toString();
        for (let attempt = 0; attempt < 10; attempt++) {
          const existing = await tx.transportDriver.findUnique({
            where: { loginCode },
            select: { id: true },
          });
          if (!existing) break;
          loginCode = Math.floor(100000 + Math.random() * 900000).toString();
        }

        return tx.transportDriver.create({
          data: {
            userId: newUser.id,
            companyId,
            licenseNo: licenseNumber,
            licenseImgUrl: licenseUrl,
            loginCode,
            status: "ACTIVE",
            experienceYears,
            licenseExpiry: licenseExpiry ? new Date(licenseExpiry) : undefined,
          },
          include: { user: { select: { name: true, phone: true } } },
        });
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:store-drivers:*`),
          cacheDel(`tenant:${companyId}:drivers:*`),
          cacheDel(`admin:drivers:*`),
        ]);
      } catch (e) { }

      return formatResponse(
        true,
        {
          id: result.id,
          name: result.user.name,
          phoneNumber: result.user.phone,
          licenseNumber: result.licenseNo,
          loginCode: result.loginCode,
          status: result.status,
          experienceYears: result.experienceYears,
          licenseExpiry: result.licenseExpiry ? result.licenseExpiry.toISOString().split("T")[0] : null,
        },
        "Driver created successfully",
        201,
      );
    } catch (error: any) {
      console.error("[STORE_DRIVERS_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to create driver", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.create"], companyRecords: { driverProfileId: "transportDriver" } },
);
