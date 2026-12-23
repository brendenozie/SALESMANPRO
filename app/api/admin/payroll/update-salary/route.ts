import { staffActionProblem } from "@/lib/rbac";
import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const updateSalarySchema = z.object({
  staffId: objectIdSchema,
  salary: z.union([z.number(), z.string()]),
  reason: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const adminId = context.user?.id;
      if (!companyId || !adminId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const parsed = await parseJsonBody(req, updateSalarySchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { staffId, salary, reason } = parsed.data;
      const newSalary = Number(salary);
      if (isNaN(newSalary) || newSalary < 0) {
        return NextResponse.json({ error: "Invalid staffId or salary" }, { status: 400 });
      }

      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();

      const result = await prisma.$transaction(async (tx) => {
        const staff = await tx.staffProfile.findFirst({
          where: { id: staffId, companyId },
          select: { salary: true, userId: true },
        });

        if (!staff) {
          throw new Error("NOT_FOUND");
        }
        if (await staffActionProblem(context.authContext, companyId, staff.userId, "status")) throw new Error("NOT_ALLOWED");

        await tx.salaryHistory.create({
          data: {
            staffProfileId: staffId,
            previousSalary: staff.salary ?? 0,
            newSalary,
            changeReason: reason || "Administrative Adjustment",
            changedBy: adminId,
          },
        });

        const updatedProfile = await tx.staffProfile.update({
          where: { id: staffId },
          data: { salary: newSalary },
          select: { id: true, salary: true },
        });

        await tx.payrollRecord.updateMany({
          where: {
            staffId,
            month: currentMonth,
            year: currentYear,
            isLocked: false,
          },
          data: {
            baseSalary: newSalary,
            taxAmount: newSalary * 0.15,
            netPayable: newSalary * 0.85,
          },
        });

        return updatedProfile;
      });

      try {
        await cacheDel(`tenant:${companyId}:payroll:*`);
        await cacheDel(`admin:payroll:*`);
      } catch {}

      return NextResponse.json({ success: true, data: result });
    } catch (error: any) {
      if (error?.message === "NOT_ALLOWED") {
        return NextResponse.json({ error: "You cannot change this person's salary" }, { status: 403 });
      }
      if (error?.message === "NOT_FOUND") {
        return NextResponse.json({ error: "Staff not found" }, { status: 404 });
      }
      console.error("Salary Update Error:", error);
      return NextResponse.json({ error: "Salary update failed" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["payroll.manage"], companyRecords: { staffId: "staffProfile", staffProfileId: "staffProfile" } }
);
