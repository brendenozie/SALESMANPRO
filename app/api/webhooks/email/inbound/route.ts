/**
 * app/api/webhooks/email/inbound/route.ts
 *
 * Verified inbound email webhook for custom-domain receiving (SES/Postmark/Mailgun/SendGrid Inbound).
 * Routes incoming messages strictly to the tenant owning the verified destination domain/identity.
 */

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { ingestNormalizedEmailMessage } from "@/lib/email/mailbox/threadingEngine";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.INBOUND_EMAIL_WEBHOOK_SECRET;
    if (!secret) {
      return NextResponse.json(
        { success: false, message: "INBOUND_EMAIL_WEBHOOK_SECRET is not configured" },
        { status: 503 }
      );
    }

    const token = req.headers.get("x-inbound-webhook-secret") || req.headers.get("x-webhook-secret");
    if (!token) {
      return NextResponse.json({ success: false, message: "Missing inbound webhook secret" }, { status: 401 });
    }
    const a = Buffer.from(token, "utf8");
    const b = Buffer.from(secret, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ success: false, message: "Invalid inbound webhook secret" }, { status: 401 });
    }

    const body = await req.json();
    const toList: string[] = Array.isArray(body.to)
      ? body.to
      : typeof body.to === "string"
      ? body.to.split(",").map((s: string) => s.trim())
      : [];

    const primaryRecipient = (toList[0] || "").toLowerCase();
    const domainPart = primaryRecipient.split("@")[1]?.replace(/^reply\./, "");

    if (!primaryRecipient || !domainPart) {
      return NextResponse.json({ success: false, message: "Valid recipient address required" }, { status: 400 });
    }

    // Resolve owning tenant strictly via verified EmailIdentity or EmailDomain
    const [identity, domain] = await Promise.all([
      prisma.emailIdentity.findFirst({
        where: { email: primaryRecipient, isActive: true },
        select: { id: true, companyId: true },
      }),
      prisma.emailDomain.findFirst({
        where: { domain: domainPart },
        select: { id: true, companyId: true },
      }),
    ]);

    const companyId = identity?.companyId || domain?.companyId;
    if (!companyId) {
      return NextResponse.json(
        { success: false, message: "No tenant mailbox/domain registered for recipient" },
        { status: 404 }
      );
    }

    const res = await ingestNormalizedEmailMessage({
      companyId,
      identityId: identity?.id || null,
      message: {
        providerMessageId: body.messageId || body.providerMessageId,
        rfcMessageId: body.rfcMessageId || body.headers?.["message-id"],
        inReplyTo: body.inReplyTo || body.headers?.["in-reply-to"],
        references: Array.isArray(body.references) ? body.references : [],
        direction: "INBOUND",
        fromEmail: String(body.from || body.fromEmail || "").toLowerCase(),
        fromName: body.fromName || undefined,
        to: toList.map((e) => e.toLowerCase()),
        cc: Array.isArray(body.cc) ? body.cc : [],
        subject: body.subject || "(No Subject)",
        htmlBody: body.html || body.htmlBody,
        textBody: body.text || body.textBody,
        receivedAt: new Date(),
        isRead: false,
        folder: "INBOX",
      },
    });

    return NextResponse.json({ success: true, ...res });
  } catch (err: any) {
    console.error("[InboundEmailWebhook] error:", err?.message || err);
    return NextResponse.json({ success: false, message: "Inbound processing error" }, { status: 500 });
  }
}
