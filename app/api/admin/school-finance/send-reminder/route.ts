import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { sendStudentFeeReminder } from "@/lib/school/whatsappSchoolService";

    const sendReminderSchema = z.object({
      studentId: objectIdSchema,
      termName: z.string().trim().optional(),
    });

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, sendReminderSchema);
          if (!parsed.success) {
      return parsed.response;
    }

          const { studentId, termName } = parsed.data;

          const student = await prisma.student.findFirst({
            where: { id: studentId, companyId },
            select: { id: true },
          });

            if (!student) {
              return NextResponse.json(
                { success: false, message: "Student not found or unauthorized" },
                { status: 404 }
              );
            }

            const result = await sendStudentFeeReminder(studentId, termName);

            if (result.error && !result.directUrl) {
              return NextResponse.json(
                { success: false, message: result.error },
                { status: 400 }
              );
            }

            return NextResponse.json({
              success: true,
              message: result.sent
                ? `WhatsApp reminder sent directly to ${result.recipient}`
                : `WhatsApp link generated for ${result.recipient}`,
              data: result,
            });
          } catch (error: any) {
            console.error("[FEE_REMINDER_API_ERROR]", error);
            return NextResponse.json(
        { success: false, message: "Failed to dispatch fee reminder" },
              { status: 500 }
            );
          }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { studentId: "student" } }
);
