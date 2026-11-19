/**
 * app/api/site/[slug]/newsletter/subscribe/route.ts
 * Public Newsletter Subscription Endpoint (tenant-scoped, deduplicated).
 */
import { NextRequest, NextResponse } from "next/server";
import { findCompanyCached } from "@/lib/company-fetcher";
import { subscribeToNewsletter } from "@/lib/blog/newsletterService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const subscriber = await subscribeToNewsletter({
      companyId: company.id,
      email: String(body.email || ""),
      name: body.name || null,
      phone: body.phone || null,
      tags: Array.isArray(body.tags) ? body.tags : [],
      preferences: body.preferences,
      consentSource: body.consentSource || "website_newsletter_form",
    });

    return NextResponse.json(
      {
        success: true,
        message: "Subscribed successfully",
        subscriberId: subscriber.id,
        status: subscriber.status,
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Subscription failed" }, { status: 400 });
  }
}

