import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notifySearchEnginesOfUpdate } from "@/lib/seo/update-notifier";
import { PRIMARY_PLATFORM_DOMAIN, PRIMARY_GHUBA_DOMAIN } from "@/lib/seo/canonical-builder";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions as any) as any;
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (String(session.user.role || "").toUpperCase() !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden: SUPER_ADMIN required" }, { status: 403 });
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsed_body.data as any;
    const { target = "ALL" } = body;

    const urlsToPing: { url: string; siteType: "SALESMANPRO" | "GHUBA" | "TENANT_STORE" }[] = [];

    if (target === "ALL" || target === "SALESMANPRO") {
      urlsToPing.push({
        url: `https://${PRIMARY_PLATFORM_DOMAIN}/sitemap.xml`,
        siteType: "SALESMANPRO",
      });
    }

    if (target === "ALL" || target === "GHUBA") {
      urlsToPing.push({
        url: `https://${PRIMARY_GHUBA_DOMAIN}/sitemap.xml`,
        siteType: "GHUBA",
      });
    }

    const results = await Promise.all(
      urlsToPing.map(async (item) => {
        const res = await notifySearchEnginesOfUpdate({
          url: item.url,
          siteType: item.siteType,
        });
        return { target: item.url, result: res };
      })
    );

    return NextResponse.json({
      success: true,
      message: `IndexNow ping dispatched to search engines (Bing, Yandex, IndexNow network) for ${results.length} targets.`,
      dispatchedAt: new Date().toISOString(),
      results,
    });
  } catch (error: any) {
    console.error("Failed to ping search engines:", error);
    return NextResponse.json(
      { error: error?.message || "Search engine notification failed" },
      { status: 500 }
    );
  }
}
