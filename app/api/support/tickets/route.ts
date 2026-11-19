import { NextRequest, NextResponse } from "next/server";
import {
  createTicket,
  getTickets,
  VALID_TICKET_CHANNELS,
  VALID_TICKET_ENVIRONMENTS,
  VALID_TICKET_PRIORITIES,
  VALID_TICKET_SEVERITIES,
} from "@/lib/support/supportService";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { getAuthSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(req: NextRequest) {
  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);

    if (!actor) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const searchParams = req.nextUrl.searchParams;
    const status = searchParams.get("status") || undefined;
    const priority = searchParams.get("priority") || undefined;
    const environment = searchParams.get("environment") || undefined;
    const assignedToId = actor.isSuperAdmin
      ? searchParams.get("assignedToId") || undefined
      : undefined;
    const search = searchParams.get("search") || undefined;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = clampLimit(searchParams.get("limit"), 25, 100);

    let storeId: string | undefined;
    let companyId: string | undefined;
    let customerId: string | undefined;
    let customerEmail: string | undefined;

    if (actor.isSuperAdmin) {
      storeId = searchParams.get("storeId") || undefined;
      companyId = searchParams.get("companyId") || undefined;
      customerEmail = searchParams.get("email") || undefined;
    } else if (actor.isTenantAdmin && actor.companyId) {
      // Tenant admins are strictly isolated to their own company
      companyId = actor.companyId;
      storeId = searchParams.get("storeId") || undefined;
    } else {
      // Standard users only see tickets they own
      customerId = actor.userId;
      customerEmail = actor.email;
    }

    const result = await getTickets({
      status,
      priority,
      environment,
      assignedToId,
      search,
      storeId,
      companyId,
      customerId,
      customerEmail,
      includeInternal: actor.isSuperAdmin,
      page,
      limit,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error("GET /api/support/tickets error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tickets" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const forwardedFor = req.headers.get("x-forwarded-for");
    const realIp = req.headers.get("x-real-ip");
    const clientIp = forwardedFor
      ? forwardedFor.split(",")[0].trim()
      : realIp || "127.0.0.1";

    if (!rateLimit(`support:ticket:create:${clientIp}`, 10, 60_000)) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many ticket submissions. Please wait a minute before trying again.",
        },
        { status: 429 }
      );
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const customerName = typeof body.customerName === "string" ? body.customerName.trim() : "";
    const customerEmail = typeof body.customerEmail === "string" ? body.customerEmail.trim().toLowerCase() : "";

    if (!subject || !message || !customerName || !customerEmail) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required fields: subject, message, customerName, customerEmail",
        },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(customerEmail)) {
      return NextResponse.json(
        { success: false, error: "Invalid customerEmail format" },
        { status: 400 }
      );
    }

    if (subject.length > 200 || message.length > 10_000) {
      return NextResponse.json(
        { success: false, error: "Subject or message exceeds maximum allowed length" },
        { status: 400 }
      );
    }

    const priority = VALID_TICKET_PRIORITIES.includes(body.priority)
      ? body.priority
      : "MEDIUM";
    const severity = VALID_TICKET_SEVERITIES.includes(body.severity)
      ? body.severity
      : "S3_MINOR";
    const environment = VALID_TICKET_ENVIRONMENTS.includes(body.environment)
      ? body.environment
      : "SALESMANPRO_PLATFORM";
    const channel = VALID_TICKET_CHANNELS.includes(body.channel)
      ? body.channel
      : "PORTAL";

    const session = await getAuthSession();
    const actor = resolveSupportActor(session);

    // Never trust client-supplied customerId or cross-tenant companyId when unauthenticated
    const customerId = actor?.userId || undefined;
    const companyId = actor?.isSuperAdmin
      ? body.companyId || undefined
      : actor?.companyId || undefined;
    const storeId = actor?.isSuperAdmin
      ? body.storeId || undefined
      : actor?.storeId || undefined;

    const ticket = await createTicket({
      subject,
      message,
      customerName,
      customerEmail,
      customerPhone: typeof body.customerPhone === "string" ? body.customerPhone.trim() : undefined,
      priority,
      severity,
      environment,
      channel,
      productModule: typeof body.productModule === "string" ? body.productModule.trim() : undefined,
      departmentId: typeof body.departmentId === "string" ? body.departmentId : undefined,
      resourceType: typeof body.resourceType === "string" ? body.resourceType.trim() : undefined,
      resourceId: typeof body.resourceId === "string" ? body.resourceId.trim() : undefined,
      categoryId: typeof body.categoryId === "string" ? body.categoryId : undefined,
      storeId,
      companyId,
      customerId,
      attachments: Array.isArray(body.attachments) ? body.attachments : undefined,
    });

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/support/tickets error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to create ticket" },
      { status: 500 }
    );
  }
}

