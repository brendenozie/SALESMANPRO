import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { productAI } from "@/lib/ai/productAI";
import { evaluateTenantStoreSEO } from "@/lib/seo/seo-validation";
import { buildCanonicalUrl } from "@/lib/seo/canonical-builder";
import { notifySearchEnginesOfUpdate } from "@/lib/seo/update-notifier";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isUnset } from "@/lib/isUnset";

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

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { companyId, autoSave = false } = body;

    if (!companyId) {
      return NextResponse.json({ error: "companyId is required" }, { status: 400 });
    }

    const userRecord = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: { id: true, role: true, companyId: true },
    });

    if (!userRecord) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isSuperAdmin = userRecord.role === "SUPER_ADMIN" || session.user.role === "SUPER_ADMIN";
    if (!isSuperAdmin && userRecord.companyId !== companyId) {
      const [ownedCompany, staffProfile] = await Promise.all([
        prisma.company.findFirst({
          where: { id: companyId, userId: userRecord.id, AND: isUnset("deletedAt") },
          select: { id: true },
        }),
        prisma.staffProfile.findFirst({
          where: { userId: userRecord.id, companyId, status: "ACTIVE" },
          select: { id: true },
        }).catch(() => null),
      ]);

      if (!ownedCompany && !staffProfile) {
        return NextResponse.json(
          { error: "Forbidden: You are not authorized to manage SEO for this store." },
          { status: 403 }
        );
      }
    }

    // --- Subscription Plan Enforcement: AI Studio Feature Gate ---
    const aiCheck = await enforceAiStudioAccess(companyId);
    if (!aiCheck.allowed) {
      return NextResponse.json(
        {
          error: aiCheck.message,
          upgradeRequired: aiCheck.upgradeRequired,
        },
        { status: 403 }
      );
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        SEO: true,
        marketplaceListings: {
          take: 10,
          where: { isAvailable: true, status: "ACTIVE", showOnGhuba: true },
          select: { name: true, category: true },
        },
        Product: {
          take: 5,
          where: { isAvailable: true, showOnGhuba: true },
          select: { name: true, category: true },
        },
      },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    // Prioritize customer-facing active marketplace listings for public store SEO grounding
    const topProducts = [
      ...(company.marketplaceListings?.map((l: any) => l.name) || []),
      ...(company.marketplaceListings?.length ? [] : company.Product?.map((p: any) => p.name) || []),
    ].filter(Boolean).slice(0, 8);

    // Call AI SEO Generator
    const generated = await productAI.generateStoreSEO(
      {
        storeName: company.name,
        category: company.category || "Retail Store",
        tagline: company.tagline || undefined,
        description: company.description || undefined,
        topProducts,
        city: company.city || undefined,
        country: company.country || "Kenya",
      },
      {
        companyId: company.id,
        userEmail: session.user.email,
        userId: session.user.id || "system",
      }
    );

    let savedSeo = null;
    let updatedReadiness = null;

    if (autoSave && generated) {
      const sharedSeoCount = company.sEOId
        ? await prisma.company.count({ where: { sEOId: company.sEOId } })
        : 0;

      // Never mutate a shared SEO row in-place; fork a dedicated SEO record if >1 store points to it.
      if (company.sEOId && sharedSeoCount <= 1) {
        savedSeo = await prisma.sEO.update({
          where: { id: company.sEOId },
          data: {
            title: generated.seoTitle,
            description: generated.seoDescription,
            keywords: generated.keywords,
          },
        });
      } else {
        savedSeo = await prisma.sEO.create({
          data: {
            title: generated.seoTitle,
            description: generated.seoDescription,
            keywords: generated.keywords,
          },
        });

        await prisma.company.update({
          where: { id: company.id },
          data: { sEOId: savedSeo.id },
        });
      }

      const canonicalUrl = buildCanonicalUrl({
        siteType: "TENANT_STORE",
        tenant: { slug: company.slug || "", domain: company.domain },
        path: "/",
      });

      notifySearchEnginesOfUpdate({
        url: canonicalUrl,
        siteType: "TENANT_STORE",
      }).catch((err) => console.warn("IndexNow ping deferred:", err));

      updatedReadiness = evaluateTenantStoreSEO({
        id: company.id,
        slug: company.slug || "",
        domain: company.domain,
        name: company.name,
        description: savedSeo.description || company.description,
        tagline: company.tagline,
        logoUrl: company.logoUrl,
        contactPhone: company.contactPhone,
        contactEmail: company.contactEmail,
      });
    }

    return NextResponse.json({
      success: true,
      generated,
      saved: Boolean(autoSave && savedSeo),
      seo: savedSeo,
      readinessReport: updatedReadiness,
      message: autoSave
        ? "AI SEO generated and applied to store automatically."
        : "AI SEO generated suggestions ready for review.",
    });
  } catch (error: any) {
    console.error("AI SEO Optimization error:", error);
    return NextResponse.json({ error: error?.message || "AI SEO generation failed" }, { status: 500 });
  }
}
