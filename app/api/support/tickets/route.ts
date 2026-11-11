import { NextRequest, NextResponse } from "next/server";
import { createTicket, getTickets } from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getAuthSession();
    const user = session?.user as any;
    const searchParams = req.nextUrl.searchParams;

    const status = searchParams.get("status") || undefined;
    const priority = searchParams.get("priority") || undefined;
    const search = searchParams.get("search") || undefined;
    const storeId = searchParams.get("storeId") || undefined;
    let customerEmail = searchParams.get("email") || undefined;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "25", 10);

    // If not super-admin and customer email not specified, restrict to current user's email
    const isSuperAdmin =
      user?.role === "SUPER_ADMIN" ||
      user?.role === "ADMIN";

    if (!isSuperAdmin && user?.email) {
      customerEmail = user.email;
    }

    const result = await getTickets({
      status,
      priority,
      search,
      storeId,
      customerEmail,
      page,
      limit,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error("GET /api/support/tickets error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch tickets" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.subject || !body.message || !body.customerName || !body.customerEmail) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required fields: subject, message, customerName, customerEmail",
        },
        { status: 400 }
      );
    }

    const session = await getAuthSession();
    const user = session?.user as any;
    const customerId = user?.id || body.customerId || undefined;

    const ticket = await createTicket({
      subject: body.subject,
      message: body.message,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      priority: body.priority || "MEDIUM",
      channel: body.channel || "PORTAL",
      categoryId: body.categoryId,
      storeId: body.storeId,
      companyId: body.companyId,
      customerId,
      attachments: body.attachments,
    });

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/support/tickets error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to create ticket" },
      { status: 500 }
    );
  }
}

