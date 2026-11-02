import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { sendStudentCbcReportCardNotification } from "@/lib/school/whatsappSchoolService";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { studentId, studentIds, companyId, termId } = body;

    if (!studentId && (!Array.isArray(studentIds) || studentIds.length === 0)) {
      return NextResponse.json(
        { success: false, message: "studentId or studentIds array is required" },
        { status: 400 }
      );
    }

    // Batch dispatch mode
    if (Array.isArray(studentIds) && studentIds.length > 0) {
      const results = [];
      for (const id of studentIds) {
        try {
          const res = await sendStudentCbcReportCardNotification(id, { companyId, termId });
          results.push({ studentId: id, ...res });
        } catch (err: any) {
          results.push({ studentId: id, sent: false, error: err?.message || "Failed" });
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
      { success: false, message: error.message || "Failed to dispatch report card WhatsApp notice" },
      { status: 500 }
    );
  }
}

