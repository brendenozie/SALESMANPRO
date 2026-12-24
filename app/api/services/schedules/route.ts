/**
 * app/api/services/schedules/route.ts
 *
 * Tenant-Scoped Staff Shift & Working Hours Management API.
 * Allows Admins & Staff to configure weekly shifts, breaks, and non-working days
 * consumed by the dynamic availabilityEngine.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasAnyPermission } from "@/lib/rbac";
import { takesBookings } from "@/lib/services/availabilityEngine";
import { isOwnRecordsOnly } from "@/lib/services/serviceAccess";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    // People without staff access may read their own shifts only.
    const seesAll = hasAnyPermission(context.authContext, ["staff.view", "staff.edit"]) && !isOwnRecordsOnly(context.authContext);
    const staffId = seesAll ? searchParams.get("staffId") : context.authContext?.staffProfileId;
    if (!seesAll && !staffId) {
      return NextResponse.json({ success: false, error: "You do not have access to staff schedules." }, { status: 403 });
    }

    const [staff, schedules] = await Promise.all([
      prisma.staffProfile.findMany({
        where: {
          companyId,
          employmentStatus: "ACTIVE",
          ...(staffId && /^[0-9a-fA-F]{24}$/.test(staffId) ? { id: staffId } : {}),
        },
        take: 100,
        select: {
          id: true,
          jobTitle: true,
          department: true,
          permissions: true,
          user: { select: { name: true, ...(seesAll ? { email: true } : {}) } },
        },
      }),
      prisma.staffSchedule.findMany({
        where: {
          companyId,
          ...(staffId && /^[0-9a-fA-F]{24}$/.test(staffId) ? { staffId } : {}),
        },
        take: 500,
        orderBy: { dayOfWeek: "asc" },
      }),
    ]);

    const schedulesByStaff = new Map<string, any[]>();
    for (const sched of schedules) {
      const list = schedulesByStaff.get(sched.staffId) || [];
      list.push(sched);
      schedulesByStaff.set(sched.staffId, list);
    }

    const enrichedStaff = staff.map(({ permissions, ...s }: any) => ({
      ...s,
      takesBookings: takesBookings(permissions),
      publicBio: permissions?.publicBio || "",
      publicPhoto: permissions?.publicPhoto || "",
      workSchedules: schedulesByStaff.get(s.id) || [],
    }));

    return NextResponse.json({ success: true, data: enrichedStaff }, { status: 200 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { staffId, schedules } = body;

    if (!staffId || !/^[0-9a-fA-F]{24}$/.test(staffId) || !Array.isArray(schedules)) {
      return NextResponse.json(
        { success: false, error: "Valid staffId and schedules array are required" },
        { status: 400 }
      );
    }

    const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
    const days = new Set<number>();
    for (const s of schedules) {
      const day = Number(s?.dayOfWeek);
      if (!Number.isInteger(day) || day < 0 || day > 6 || days.has(day)) {
        return NextResponse.json({ success: false, error: "Each weekday can have one shift." }, { status: 400 });
      }
      days.add(day);
      if (s.isWorking === false) continue;
      const start = s.startTime || "09:00";
      const end = s.endTime || "17:00";
      if (!HHMM.test(start) || !HHMM.test(end) || start >= end) {
        return NextResponse.json({ success: false, error: "Each shift must end after it starts." }, { status: 400 });
      }
      if ((s.breakStart || s.breakEnd) && !(HHMM.test(s.breakStart || "") && HHMM.test(s.breakEnd || "") && s.breakStart < s.breakEnd)) {
        return NextResponse.json({ success: false, error: "Each break needs a start and a later end." }, { status: 400 });
      }
    }

    const staff = await prisma.staffProfile.findFirst({
      where: { id: staffId, companyId },
      select: { id: true, permissions: true },
    });
    if (!staff) {
      return NextResponse.json({ success: false, error: "Staff profile not found in this tenant" }, { status: 404 });
    }

    const photo = String(body.publicPhoto || "").trim();
    if (photo && !/^(https:\/\/|\/)/.test(photo)) {
      return NextResponse.json({ success: false, error: "The photo must be an https link." }, { status: 400 });
    }
    const profile = {
      ...(typeof body.takesBookings === "boolean" ? { takesBookings: body.takesBookings } : {}),
      ...(body.publicBio !== undefined ? { publicBio: String(body.publicBio || "").trim().slice(0, 400) } : {}),
      ...(body.publicPhoto !== undefined ? { publicPhoto: photo.slice(0, 500) } : {}),
    };

    await prisma.$transaction(async (tx: any) => {
      if (Object.keys(profile).length > 0) {
        const current = staff.permissions && typeof staff.permissions === "object" ? (staff.permissions as any) : {};
        await tx.staffProfile.update({ where: { id: staffId }, data: { permissions: { ...current, ...profile } } });
      }
      await tx.staffSchedule.deleteMany({
        where: { companyId, staffId },
      });

      if (schedules.length > 0) {
        await tx.staffSchedule.createMany({
          data: schedules.map((s: any) => ({
            companyId,
            staffId,
            dayOfWeek: Number(s.dayOfWeek),
            startTime: String(s.startTime || "09:00"),
            endTime: String(s.endTime || "17:00"),
            isWorking: s.isWorking !== false,
            breakStart: s.breakStart || null,
            breakEnd: s.breakEnd || null,
          })),
        });
      }
    });

    const updated = await prisma.staffSchedule.findMany({
      where: { companyId, staffId },
      orderBy: { dayOfWeek: "asc" },
    });

    return NextResponse.json({ success: true, data: updated }, { status: 200 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["staff.edit"],
  }
);

