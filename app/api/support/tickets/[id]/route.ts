import { NextRequest, NextResponse } from "next/server";
import {
  getTicketById,
  updateTicketStatus,
  submitTicketCsat,
} from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const ticket = await getTicketById(params.id);

    if (!ticket) {
      return NextResponse.json(
        { success: false, error: "Ticket not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, ticket });
  } catch (err: any) {
    console.error(`GET /api/support/tickets/${params.id} error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch ticket" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const session = await getAuthSession();

    // Check if CSAT submission
    if (body.csatRating !== undefined) {
      const updated = await submitTicketCsat(
        params.id,
        body.csatRating,
        body.csatFeedback
      );
      return NextResponse.json({ success: true, ticket: updated });
    }

    // Status or assignment update
    if (body.status) {
      const user = session?.user as any;
      const assignedToId = body.assignedToId || user?.id;
      const assignedToName = body.assignedToName || user?.name || "Support Staff";

      const updated = await updateTicketStatus(
        params.id,
        body.status,
        assignedToId,
        assignedToName
      );
      return NextResponse.json({ success: true, ticket: updated });
    }

    return NextResponse.json(
      { success: false, error: "No valid update operation provided" },
      { status: 400 }
    );
  } catch (err: any) {
    console.error(`PATCH /api/support/tickets/${params.id} error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update ticket" },
      { status: 500 }
    );
  }
}

