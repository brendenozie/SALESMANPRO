import { NextRequest, NextResponse } from "next/server";
import { addTicketMessage } from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();

    if (!body.message || !body.message.trim()) {
      return NextResponse.json(
        { success: false, error: "Message content cannot be empty" },
        { status: 400 }
      );
    }

    const session = await getAuthSession();
    const user = session?.user as any;
    const isStaff =
      user?.role === "SUPER_ADMIN" ||
      user?.role === "ADMIN";

    const senderRole = body.senderRole || (isStaff ? "AGENT" : "CUSTOMER");
    const isInternal = Boolean(body.isInternal && isStaff);

    const message = await addTicketMessage(params.id, {
      senderId: user?.id || body.senderId,
      senderName: body.senderName || user?.name || "Support Agent",
      senderEmail: body.senderEmail || user?.email,
      senderRole,
      isInternal,
      message: body.message.trim(),
      attachments: body.attachments || [],
    });

    return NextResponse.json({ success: true, message }, { status: 201 });
  } catch (err: any) {
    console.error(`POST /api/support/tickets/${params.id}/messages error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to post message" },
      { status: 500 }
    );
  }
}

