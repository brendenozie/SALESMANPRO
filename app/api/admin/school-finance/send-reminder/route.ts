import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { sendStudentFeeReminder } from "@/lib/school/whatsappSchoolService";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { studentId, termName } = body;

    if (!studentId) {
      return NextResponse.json(
        { success: false, message: "studentId is required" },
        { status: 400 }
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
      { success: false, message: error.message || "Failed to dispatch fee reminder" },
      { status: 500 }
    );
  }
}

