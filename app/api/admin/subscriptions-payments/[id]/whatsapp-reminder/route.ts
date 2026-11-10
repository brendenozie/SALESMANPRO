import { NextResponse } from "next/server";
import { sendSubscriptionRenewalReminder } from "@/lib/subscriptions/whatsappBillingNotifier";
import { getAuthSession } from "@/lib/auth";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAuthSession();
    const isAuthorized =
      session?.user?.role === "SUPER_ADMIN" || session?.user?.role === "ADMIN";

    if (!isAuthorized) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;
    const result = await sendSubscriptionRenewalReminder(id);

    if (result.status === "FAILED") {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    if (result.status === "SKIPPED_NO_PHONE") {
      return NextResponse.json(
        { success: false, error: "Store has no valid WhatsApp phone number on file" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        result.status === "SKIPPED_ALREADY_SENT"
          ? "Reminder was already sent in the last 24 hours"
          : `WhatsApp renewal reminder sent to ${result.phone}`,
      result,
    });
  } catch (err: any) {
    console.error("[WHATSAPP_REMINDER_API_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to send WhatsApp reminder" },
      { status: 500 }
    );
  }
}

