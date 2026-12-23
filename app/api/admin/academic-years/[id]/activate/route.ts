import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { NextResponse } from "next/server";

export const PATCH = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    const id = context.params?.id;

    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 400 });
    }
    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ success: false, error: "Valid academic year ID required" }, { status: 400 });
    }

    try {
      const existing = await prisma.academicYear.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json({ success: false, error: "Academic year not found" }, { status: 404 });
      }

      await prisma.$transaction([
        prisma.academicYear.updateMany({
          where: { companyId, isActive: true },
          data: { isActive: false },
        }),
        prisma.academicYear.update({
          where: { id: existing.id },
          data: { isActive: true },
        }),
      ]);

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:academicYears:*`),
          cacheDel(`tenant:${companyId}:academic_years:*`),
          cacheDel(`admin:academicYears:*`),
        ]);
      } catch (e) { }

      return NextResponse.json({ success: true });
    } catch (error) {
      return NextResponse.json({ success: false }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "academicYear" } },
);
