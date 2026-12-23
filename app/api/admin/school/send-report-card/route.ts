import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { sendStudentCbcReportCardNotification } from "@/lib/school/whatsappSchoolService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const { studentId, studentIds, termId } = body;

          if (!studentId && (!Array.isArray(studentIds) || studentIds.length === 0)) {
            return NextResponse.json(
              { success: false, message: "studentId or studentIds array is required" },
              { status: 400 }
            );
          }

          // Batch dispatch mode
          if (Array.isArray(studentIds) && studentIds.length > 0) {
            const ownedStudents = await prisma.student.findMany({
              where: { id: { in: studentIds }, companyId },
              take: 500,
              select: { id: true },
            });
            const ownedSet = new Set(ownedStudents.map((s) => s.id));

                  const results = [];
                  for (const id of studentIds) {
                    if (!ownedSet.has(id)) {
                      results.push({ studentId: id, sent: false, error: "Unauthorized student" });
                      continue;
                    }
                    try {
                      const res = await sendStudentCbcReportCardNotification(id, { companyId, termId });
                      results.push({ studentId: id, ...res });
                    } catch (err: any) {
                      results.push({ studentId: id, sent: false, error: "Failed" });
                    }
                  }

                  const sentCount = results.filter((r) => r.sent).length;
                  return NextResponse.json({
                    success: true,
                    message: `Processed ${results.length} learners (${sentCount} sent via Meta Cloud, remainder with WhatsApp links).`,
                    data: results,
                  });
                }

                // Single student dispatch mode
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

                const result = await sendStudentCbcReportCardNotification(studentId, { companyId, termId });

                if (result.error && !result.directUrl) {
                  return NextResponse.json(
                    { success: false, message: result.error },
                    { status: 400 }
                  );
                }

                return NextResponse.json({
                  success: true,
                  message: result.sent
                    ? `Official CBC Report Card sent via WhatsApp to ${result.recipient}`
                    : `WhatsApp direct link generated for ${result.recipient}`,
                  data: result,
                });
              } catch (error: any) {
                console.error("[REPORT_CARD_WHATSAPP_API_ERROR]", error);
                return NextResponse.json(
        { success: false, message: "Failed to dispatch report card WhatsApp notice" },
                  { status: 500 }
                );
              }
        },
        { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { studentId: "student", studentIds: "student", termId: "term" } }
);
