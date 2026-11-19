import { NextRequest, NextResponse } from "next/server";
import { createTicket } from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";
import { getLaunchPackage } from "@/lib/subscriptions/subscription-plans";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const type = String(body.type || "").trim();
    const session = await getAuthSession();
    const sessionUser = session?.user as any;

    if (type === "walkthrough") {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim();
      const phone = String(body.phone || "").trim();
      const businessType = String(body.businessType || "General Business").trim();
      const preferredTime = String(body.preferredTime || "Flexible").trim();
      const notes = String(body.notes || "").trim();

      if (!name || !email) {
        return NextResponse.json(
          { success: false, error: "Name and work email are required." },
          { status: 400 }
        );
      }

      const ticket = await createTicket({
        subject: `[Walkthrough Request] ${businessType} — ${name}`,
        message: [
          `Live Walkthrough Request submitted from SalesmanPro homepage.`,
          `• Contact: ${name} (${email})`,
          phone ? `• Phone / WhatsApp: ${phone}` : null,
          `• Business Type: ${businessType}`,
          `• Preferred Time: ${preferredTime}`,
          notes ? `• Notes: ${notes}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        customerName: name,
        customerEmail: email,
        customerPhone: phone || undefined,
        priority: "HIGH",
        channel: "PORTAL",
        customerId: sessionUser?.id || undefined,
      });

      return NextResponse.json(
        {
          success: true,
          ticketNumber: ticket.ticketNumber,
          ticketId: ticket.id,
        },
        { status: 201 }
      );
    }

    if (type === "quick_start") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        return NextResponse.json(
          { success: false, error: "Please enter a valid work email address." },
          { status: 400 }
        );
      }

      const nameFromEmail = email.split("@")[0] || "Prospective Merchant";
      const ticket = await createTicket({
        subject: `[Workspace Quick-Start] ${email}`,
        message: `New business onboarding lead captured from the "Ready to Accelerate" section.\n• Work Email: ${email}\n• Source: Landing Page Quick-Start`,
        customerName: nameFromEmail,
        customerEmail: email,
        priority: "MEDIUM",
        channel: "PORTAL",
        customerId: sessionUser?.id || undefined,
      });

      return NextResponse.json(
        {
          success: true,
          ticketNumber: ticket.ticketNumber,
          signupUrl: `/auth/signup?email=${encodeURIComponent(email)}`,
        },
        { status: 201 }
      );
    }

    if (type === "assisted_setup") {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim();
      const phone = String(body.phone || "").trim();
      const businessName = String(body.businessName || "").trim();
      const packageId = String(body.packageId || "");
      const catalogUrl = String(body.catalogUrl || "").trim();
      const notes = String(body.notes || "").trim();
      const paymentMethod = String(body.paymentMethod || "MPESA").toUpperCase();
      const paymentReference = String(body.paymentReference || "").trim();

      const pkg = getLaunchPackage(packageId);
      if (!pkg) {
        return NextResponse.json(
          { success: false, error: "Invalid setup package selected." },
          { status: 400 }
        );
      }

      if (!name || !email || !phone || !businessName) {
        return NextResponse.json(
          {
            success: false,
            error: "Name, business name, email, and WhatsApp/phone are required.",
          },
          { status: 400 }
        );
      }

      if (!paymentReference) {
        return NextResponse.json(
          {
            success: false,
            error: "Please enter your M-PESA or card payment reference to confirm your 2-hour setup slot.",
          },
          { status: 400 }
        );
      }

      const slaHours = 2;
      const slaDeadline = new Date(Date.now() + slaHours * 60 * 60 * 1000).toISOString();

      const ticket = await createTicket({
        subject: `[2H ASSISTED SETUP] ${businessName} — ${pkg.displayName}`,
        message: [
          `Paid 2-Hour Assisted Store Setup Request`,
          `• Business: ${businessName}`,
          `• Contact: ${name} (${email} / ${phone})`,
          `• Package: ${pkg.displayName} (${pkg.id}) — ${pkg.currency} ${pkg.price.toLocaleString()}`,
          `• Includes: ${pkg.includesSubscriptionMonths} Months ${pkg.includedPlan}`,
          `• Payment Method: ${paymentMethod}`,
          `• Payment Reference: ${paymentReference}`,
          `• 2-Hour SLA Target: ${slaDeadline}`,
          catalogUrl ? `• Product List / Sheet URL: ${catalogUrl}` : null,
          notes ? `• Catalogue & Store Notes: ${notes}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        customerName: `${name} (${businessName})`,
        customerEmail: email,
        customerPhone: phone,
        priority: "URGENT",
        channel: "PORTAL",
        customerId: sessionUser?.id || undefined,
      });

      return NextResponse.json(
        {
          success: true,
          ticketNumber: ticket.ticketNumber,
          ticketId: ticket.id,
          package: pkg,
          slaDeadline,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      { success: false, error: "Unsupported concierge request type." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[PUBLIC_CONCIERGE_POST_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to submit request." },
      { status: 500 }
    );
  }
}

