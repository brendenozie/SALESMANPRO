/**
 * app/api/site/[slug]/newsletter/subscribe/route.ts
 * Public Newsletter Subscription Endpoint (tenant-scoped, deduplicated).
 */
import { NextRequest, NextResponse } from "next/server";
import { findCompanyCached } from "@/lib/company-fetcher";
import { subscribeToNewsletter } from "@/lib/blog/newsletterService";
import { rateLimit } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const subscribeSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254),
  name: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  tags: z.array(z.string().max(60)).max(20).optional(),
  preferences: z.record(z.any()).optional(),
  consentSource: z.string().max(80).optional(),
});
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`newsletter:${_ip}`, 10, 60_000)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const parsedBody = await parseJsonBody(request, subscribeSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    const subscriber = await subscribeToNewsletter({
      companyId: company.id,
      email: body.email,
      name: body.name || null,
      phone: body.phone || null,
      tags: body.tags || [],
      preferences: body.preferences,
      consentSource: body.consentSource || "website_newsletter_form",
    });

    return NextResponse.json(
      {
        success: true,
        message: "Subscribed successfully",
        status: subscriber.status,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[NEWSLETTER_SUBSCRIBE]", error);
    return NextResponse.json({ error: "We could not subscribe you. Please try again." }, { status: 500 });
  }
}

