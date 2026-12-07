/**
 * app/api/stores/[id]/duplicate/route.ts
 *
 * POST /api/stores/[id]/duplicate
 * Owner-scoped multi-branch / franchise store duplication endpoint.
 *
 * Security & Integrity:
 * - Strictly enforces store ownership (`buildStoreOwnershipWhere`: owner OR SUPER_ADMIN).
 * - Copies safe store configuration (category, variant, branding, policies, FAQs,
 *   StoreCategory, SEO, ShippingSettings) into a new store with a unique slug.
 * - Intentionally omits PaymentSettings secrets & custom domain to prevent
 *   credential leakage or MongoDB `@unique` collisions.
 * - Deterministically initializes Website + 2-day TRIALING subscription (if plan exists).
 */

import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { buildStoreOwnershipWhere } from "@/lib/stores/store-domain";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { compileWebsiteFromCompany } from "@/lib/website-builder/template-compiler";
import { invalidateAllStoreAndWebsiteCaches } from "@/lib/website-builder/store-website-cache";
import { AUTHORITATIVE_PLANS } from "@/lib/subscriptions/subscription-plans";
import { z } from "zod";

export const dynamic = "force-dynamic";

const duplicateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug format")
    .optional(),
});

async function generateUniqueCloneSlug(baseSlug: string): Promise<string> {
  const sanitized = baseSlug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  for (let attempt = 1; attempt <= 20; attempt++) {
    const candidate =
      attempt === 1 ? `${sanitized}-copy` : `${sanitized}-copy-${attempt}`;
    const existing = await prisma.company.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${sanitized}-${Date.now().toString(36)}`;
}

async function duplicateStore(req: Request, context: any) {
  const { id } = context.params || {};
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid store ID format", 400);
  }

  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = duplicateSchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(false, parsed.error.errors, "Invalid duplicate options", 400);
  }

  const source = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(id, actor),
    include: {
      SEO: true,
      ShippingSettings: true,
      policies: true,
      faqs: true,
      CoreValues: true,
      StoreCategory: true,
    },
  });

  if (!source) {
    return formatResponse(false, null, "Store not found or unauthorized", 404);
  }

  const newName = parsed.data.name || `${source.name} (Copy)`;
  const newSlug = parsed.data.slug
    ? await (async () => {
        const taken = await prisma.company.findUnique({
          where: { slug: parsed.data.slug! },
          select: { id: true },
        });
        return taken ? generateUniqueCloneSlug(parsed.data.slug!) : parsed.data.slug!;
      })()
    : await generateUniqueCloneSlug(source.slug || "store");

  // Resolve verified plan for 2-day trial
  let verifiedTrialPlanId: string | null = null;
  let trialPlanName = "Ghuba Starter";
  try {
    const plan = await prisma.plan.findFirst({
      where: {
        OR: [
          { name: { contains: "Trial", mode: "insensitive" } },
          { name: "Ghuba Starter" },
          { name: "Ghuba Basic" },
        ],
        status: "ACTIVE",
      },
      orderBy: { priceMonthly: "desc" },
      select: { id: true, name: true },
    });
    if (plan) {
      verifiedTrialPlanId = plan.id;
      trialPlanName = plan.name;
    } else if (AUTHORITATIVE_PLANS[1]?.id) {
      const fallback = await prisma.plan.findUnique({
        where: { id: AUTHORITATIVE_PLANS[1].id },
        select: { id: true, name: true },
      });
      if (fallback) {
        verifiedTrialPlanId = fallback.id;
        trialPlanName = fallback.name;
      }
    }
  } catch {}

  const TRIAL_DAYS = 2;
  const now = new Date();
  const twoDaysFromNow = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

  const cloned = await prisma.company.create({
    data: {
      name: newName,
      slug: newSlug,
      tagline: source.tagline,
      description: source.description,
      category: source.category,
      variant: source.variant,
      logoUrl: source.logoUrl,
      bannerUrl: source.bannerUrl,
      contactEmail: source.contactEmail,
      contactPhone: source.contactPhone,
      address: source.address,
      hasWebsite: source.hasWebsite,
      currency: source.currency,
      locale: source.locale,
      storeOrigin: source.storeOrigin,
      openingHours: source.openingHours as any,
      themeSettings: source.themeSettings as any,
      pricingTiers: source.pricingTiers as any,
      user: { connect: { id: actor.id } },

      ...(verifiedTrialPlanId
        ? {
            subscriptionCompanies: {
              create: {
                userId: actor.id,
                planId: verifiedTrialPlanId,
                status: "TRIALING",
                billingCycle: "TRIAL",
                amountPaid: 0,
                currency: source.currency || "KES",
                startedAt: now,
                renewalDate: twoDaysFromNow,
                trialEndsAt: twoDaysFromNow,
                meta: {
                  isTrial: true,
                  trialDays: TRIAL_DAYS,
                  trialEndsAt: twoDaysFromNow.toISOString(),
                  planName: trialPlanName,
                },
              },
            },
          }
        : {}),

      SEO: source.SEO
        ? {
            create: {
              title: `${newName} | ${source.category || "Store"}`,
              description: source.SEO.description,
              keywords: source.SEO.keywords,
            },
          }
        : undefined,

      ShippingSettings: source.ShippingSettings
        ? {
            create: {
              carrierName: source.ShippingSettings.carrierName,
              trackingUrl: source.ShippingSettings.trackingUrl,
              regions: source.ShippingSettings.regions as any,
              enablePickup: source.ShippingSettings.enablePickup,
              pickupInstructions: source.ShippingSettings.pickupInstructions,
              standardRate: source.ShippingSettings.standardRate,
              expressRate: source.ShippingSettings.expressRate,
            },
          }
        : undefined,

      policies: source.policies?.length
        ? {
            create: source.policies.map((p) => ({
              type: p.type,
              content: p.content,
            })),
          }
        : undefined,

      faqs: source.faqs?.length
        ? {
            create: source.faqs.map((f) => ({
              question: f.question,
              answer: f.answer,
              order: f.order,
            })),
          }
        : undefined,

      CoreValues: source.CoreValues?.length
        ? {
            create: source.CoreValues.map((cv) => ({
              title: cv.title,
              description: cv.description,
              icon: cv.icon,
            })),
          }
        : undefined,

      StoreCategory: source.StoreCategory?.length
        ? {
            create: source.StoreCategory.map((sc) => ({
              displayName: sc.displayName,
              icon: sc.icon,
              image: sc.image,
              sortOrder: sc.sortOrder,
              visible: sc.visible,
              subcategories: sc.subcategories as any,
              allBrands: sc.allBrands,
              category: { connect: { id: sc.categoryId } },
            })),
          }
        : undefined,
    },
  });

  // Deterministically initialize Website in sync with the duplicated store
  try {
    const canonical = resolveCanonicalTemplate(cloned.category, cloned.variant);
    const compiledConfig = compileWebsiteFromCompany(cloned as any);
    compiledConfig.templateKey = canonical.id;
    await prisma.website.upsert({
      where: { companyId: cloned.id },
      create: {
        companyId: cloned.id,
        name: cloned.name || "Store Website",
        templateKey: canonical.id,
        theme: compiledConfig.theme as any,
        navigation: compiledConfig.navigation as any,
        draftConfig: compiledConfig as any,
        publishedConfig: compiledConfig as any,
        status: "PUBLISHED",
        publishedAt: new Date(),
        revisions: {
          create: {
            companyId: cloned.id,
            versionNumber: 1,
            changeSummary: `Duplicated from ${source.name}`,
            source: "INITIAL",
            snapshot: compiledConfig as any,
            publishedBy: actor.id,
          },
        },
      },
      update: {},
    });
  } catch (err) {
    console.warn("Website init deferred on store duplication:", err);
  }

  await invalidateAllStoreAndWebsiteCaches({
    companyId: cloned.id,
    slug: cloned.slug,
    userId: actor.id,
  }).catch(() => {});

  return formatResponse(
    true,
    cloned,
    `Store duplicated as "${cloned.name}"!`,
    201,
  );
}

export const POST = withApiHandler(duplicateStore);
