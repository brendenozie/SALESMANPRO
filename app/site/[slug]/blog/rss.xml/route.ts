/**
 * app/site/[slug]/blog/rss.xml/route.ts
 * RSS 2.0 XML Feed for Tenant Published Blog Articles.
 */
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

function escapeXml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (_request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return new NextResponse("Too Many Requests", { status: 429 });
  }

  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const baseUrl =
    company.domain && !company.domain.includes("salesmanpro.")
      ? `https://${company.domain.replace(/^https?:\/\//, "")}`
      : `https://${company.slug}.salesmanpro.store`;

  const posts = await prisma.blog.findMany({
    where: {
      companyId: company.id,
      status: "PUBLISHED",
      isDeleted: false,
      visibility: "PUBLIC",
    },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
    select: {
      id: true,
      title: true,
      slug: true,
      excerpt: true,
      publishedAt: true,
      createdAt: true,
      authorName: true,
    },
  });

  const itemsXml = posts
    .map((p) => {
      const link = `${baseUrl}/blog/listings/${p.slug || p.id}`;
      const pubDate = new Date(p.publishedAt || p.createdAt || new Date()).toUTCString();
      return `<item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml(p.excerpt || p.title)}</description>
      ${p.authorName ? `<author>${escapeXml(p.authorName)}</author>` : ""}
    </item>`;
    })
    .join("\n");

  const rss = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(company.name)} Blog</title>
    <link>${escapeXml(baseUrl)}/blog</link>
    <description>Latest articles from ${escapeXml(company.name)}</description>
    <atom:link href="${escapeXml(baseUrl)}/blog/rss.xml" rel="self" type="application/rss+xml" />
    ${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(rss, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600",
    },
  });
}

