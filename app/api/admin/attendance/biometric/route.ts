import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { verifyAuth } from "@/lib/verifyAuth";
import { enforceApiRouteAccess } from "@/lib/route-access/enforcement";

const biometricSchema = z.object({
  staffHardwareId: z.string().trim().min(1, "staffHardwareId is required"),
  timestamp: z.union([z.string(), z.number()]),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const apiKey = req.headers.get("x-device-key")?.trim();
      let authUser: any = context.user || null;

      let device: { id: string; companyId: string } | null = null;
      if (apiKey) {
        device = await prisma.device.findUnique({
          where: { apiKey },
          select: { id: true, companyId: true },
        });
      } else {
        const auth = await verifyAuth(req);
        if (!auth.success || !auth.user?.id) {
          return Response.json({ error: "Missing Device API Key or User Authorization" }, { status: 401 });
        }
        authUser = auth.user;
        if (auth.user.companyId) {
          device = await prisma.device.findFirst({
            where: { companyId: auth.user.companyId },
            select: { id: true, companyId: true },
          });
        }
      }

      if (!device) {
        return Response.json({ error: "Unauthorized Device" }, { status: 401 });
      }

      const accessDenial = await enforceApiRouteAccess(req, {
        pathname: "/api/admin/attendance/biometric",
        method: "POST",
        user: authUser?.id
          ? authUser
          : {
            id: `device:${device.id}`,
            role: "STAFF",
            companyId: device.companyId,
            isActive: true,
            emailVerified: true,
          },
        authoritativeCompanyId: device.companyId,
      });
      if (accessDenial) {
        return accessDenial;
      }

      const parsed = await parseJsonBody(req, biometricSchema);
      if (!parsed.success) {
        return parsed.response;
      }

      const { staffHardwareId, timestamp } = parsed.data;

      const punchTime = new Date(timestamp);
      if (isNaN(punchTime.getTime())) {
        return Response.json({ error: "Invalid timestamp" }, { status: 400 });
      }

      // Normalize date once
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const result = await prisma.$transaction(async (tx) => {
        // 1. Validate device scoped to resolved tenant
        if (!device) throw new Error("UNAUTHORIZED_DEVICE");

        // 2. Find user
        const user = await tx.user.findFirst({
          where: {
            hardwareId: staffHardwareId,
            companyId: device.companyId,
          },
          select: { id: true },
        });

        if (!user) throw new Error("USER_NOT_FOUND");

        // 3. Find today's attendance
        const existing = await tx.staffAttendanceRecord.findUnique({
          where: {
            userId_date: {
              userId: user.id,
              date: today,
            },
          },
        });

        // 4. Decide IN / OUT
        if (!existing) {
          await tx.staffAttendanceRecord.create({
            data: {
              userId: user.id,
              companyId: device.companyId,
              date: today,
              checkInTime: punchTime,
              method: "BIOMETRIC",
            },
          });

          return { action: "CHECK_IN" };
        }

        if (existing.checkInTime && !existing.checkOutTime) {
          await tx.staffAttendanceRecord.update({
            where: { id: existing.id },
            data: { checkOutTime: punchTime },
          });

          return { action: "CHECK_OUT" };
        }

        return { action: "IGNORED" };
      });

      return Response.json({ success: true, ...result });
    } catch (err: any) {
      if (err?.message === "UNAUTHORIZED_DEVICE") {
        return Response.json({ error: "Unauthorized Device" }, { status: 401 });
      }

      if (err?.message === "USER_NOT_FOUND") {
        return Response.json({ error: "User not found" }, { status: 404 });
      }

      console.error("Attendance Error:", err);
      return Response.json({ error: "Internal server error" }, { status: 500 });
    }
  },
  { requireAuth: false, requireTenant: false, requireRateLimit: true }
);
