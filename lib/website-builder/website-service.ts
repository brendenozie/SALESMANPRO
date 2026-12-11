/**
 * lib/website-builder/website-service.ts
 *
 * Server-side data service for managing Website instances, drafts,
 * atomic publishing, revision histories, rollback, and cache invalidation.
 */

import prisma from "@/server/db/prismadb";
import {
  CompiledWebsiteConfig,
  CompiledWebsiteConfigSchema,
  ContentDestinationSchema,
} from "@/types/website-builder";
import { compileWebsiteFromCompany } from "./template-compiler";
import { resolveCanonicalTemplate } from "./template-registry";
import {
  syncWebsiteConfigToCompany,
  hasUnpublishedDraftChanges,
} from "./store-website-sync";
import { invalidateAllStoreAndWebsiteCaches } from "./store-website-cache";
import { validateDestinationServer } from "./destination-validator.server";

async function validateHeroDestinations(
  companyId: string,
  config: CompiledWebsiteConfig,
  companyContext?: { slug?: string | null; category?: string | null; variant?: string | null }
): Promise<void> {
  const company =
    companyContext ||
    (await prisma.company.findUnique({
      where: { id: companyId },
      select: { slug: true, category: true, variant: true },
    }));

  if (!company) {
    throw new Error("Store not found while validating hero destinations.");
  }

  const destinations = (config.pages || []).flatMap((page) =>
    (page.sections || [])
      .filter((section) => section.type === "hero")
      .flatMap((section) => {
        const content = section.content as Record<string, any>;
        const slides = Array.isArray(content.slides)
          ? content.slides
          : Array.isArray(content.heroSlides)
            ? content.heroSlides
            : [];
        return [
          ...slides.map((slide: any) => slide?.destination).filter(Boolean),
          content.destination,
        ].filter(Boolean);
      })
  );

  for (const rawDestination of destinations) {
    const parsed = ContentDestinationSchema.safeParse(rawDestination);
    if (!parsed.success) {
      throw new Error("Hero destination has an invalid configuration.");
    }

    const result = await validateDestinationServer(companyId, parsed.data, {
      category: company.category,
      variant: company.variant,
      explicitTemplateId: config.templateKey,
      tenantSlug: company.slug,
    });

    if (
      [
        "WRONG_TENANT",
        "LISTING_NOT_FOUND",
        "LISTING_UNPUBLISHED",
        "LISTING_UNAVAILABLE",
        "MISSING_ENTITY_ID",
        "INVALID_CUSTOM_URL",
        "MISSING_STORE_PAGE",
      ].includes(result.status)
    ) {
      throw new Error(result.message || "Hero destination is not valid for this store.");
    }
  }
}

/**
 * Get or automatically synthesize a tenant's editable Website configuration.
 * Guarantees zero-friction migration for existing stores.
 */
export async function getOrCreateWebsite(companySlugOrId: string): Promise<{
  website: any;
  config: CompiledWebsiteConfig;
  isNew: boolean;
  hasUnpublishedDraft: boolean;
}> {
  // 1. Fetch Company with all necessary relations for compilation
  const company = await prisma.company.findFirst({
    where: {
      OR: [
        { id: companySlugOrId.length === 24 ? companySlugOrId : undefined },
        { slug: companySlugOrId },
      ],
    },
    include: {
      socialLinks: true,
      policies: true,
      faqs: true,
      testimonials: { include: { author: true } },
      heroSlides: true,
      promotions: true,
      CoreValues: true,
      addresses: true,
      SEO: true,
      website: true,
    },
  });

  if (!company) {
    throw new Error(`Company '${companySlugOrId}' not found.`);
  }

  // Deterministically resolve canonical template for this tenant
  const canonical = resolveCanonicalTemplate(
    company.category,
    company.variant,
    company.website?.templateKey
  );

  // If company is missing a variant, backfill it from canonical so tenant routing and storefront layouts never error
  if (!company.variant && canonical?.variant) {
    try {
      await prisma.company.update({
        where: { id: company.id },
        data: { variant: canonical.variant },
      });
      company.variant = canonical.variant;
    } catch (e) {
      console.warn("Could not backfill company variant:", e);
    }
  }

  // 2. If Website already exists, return draftConfig or publishedConfig
  if (company.website) {
    const rawConfig = company.website.draftConfig || company.website.publishedConfig;
    if (rawConfig) {
      try {
        const parsed = CompiledWebsiteConfigSchema.parse(rawConfig);

        let needsDbSync = false;

        // If parsed.templateKey is missing or mismatched with canonical, migrate it
        if (!parsed.templateKey || parsed.templateKey !== canonical.id) {
          parsed.templateKey = canonical.id;
          needsDbSync = true;
        }

        // If website.templateKey is not canonical, sync it
        if (company.website.templateKey !== canonical.id) {
          needsDbSync = true;
        }

        if (needsDbSync) {
          await prisma.website.update({
            where: { id: company.website.id },
            data: {
              templateKey: canonical.id,
              draftConfig: parsed as any,
            },
          });
          company.website.templateKey = canonical.id;
        }

        return {
          website: company.website,
          config: parsed,
          isNew: false,
          hasUnpublishedDraft: hasUnpublishedDraftChanges(
            company.website.draftConfig,
            company.website.publishedConfig
          ),
        };
      } catch (err) {
        console.warn("Stored website config was malformed, regenerating...", err);
      }
    }
  }

  // 3. Otherwise, run the compiler to create the initial website
  const compiledConfig = compileWebsiteFromCompany(company);
  compiledConfig.templateKey = canonical.id;


  // Save to database
  const createdWebsite = await prisma.website.upsert({
    where: { companyId: company.id },
    create: {
      companyId: company.id,
      name: company.name || "Store Website",
      templateKey: compiledConfig.templateKey,
      theme: compiledConfig.theme as any,
      navigation: compiledConfig.navigation as any,
      draftConfig: compiledConfig as any,
      publishedConfig: compiledConfig as any,
      status: "PUBLISHED",
      publishedAt: new Date(),
      revisions: {
        create: {
          companyId: company.id,
          versionNumber: 1,
          changeSummary: "Initial automatic template migration from store profile",
          source: "MIGRATION",
          snapshot: compiledConfig as any,
        },
      },
    },
    update: {
      draftConfig: compiledConfig as any,
      publishedConfig: compiledConfig as any,
      theme: compiledConfig.theme as any,
      navigation: compiledConfig.navigation as any,
    },
  });

  return {
    website: createdWebsite,
    config: compiledConfig,
    isNew: true,
    hasUnpublishedDraft: false,
  };
}

/**
 * Get the cached, published website configuration for public storefront rendering.
 */
export async function getPublishedWebsiteConfig(companySlug: string): Promise<CompiledWebsiteConfig | null> {
  try {
    const company = await prisma.company.findUnique({
      where: { slug: companySlug },
      select: {
        id: true,
        website: {
          select: {
            publishedConfig: true,
            status: true,
          },
        },
      },
    });

    if (!company?.website?.publishedConfig) {
      return null;
    }

    return CompiledWebsiteConfigSchema.parse(company.website.publishedConfig);
  } catch (err) {
    console.error(`Error loading published website config for ${companySlug}:`, err);
    return null;
  }
}

/**
 * Save working changes to the tenant's draft configuration.
 */
export async function saveWebsiteDraft(
  companyId: string,
  draftConfig: CompiledWebsiteConfig,
  userId?: string
): Promise<CompiledWebsiteConfig> {
  // Validate schema before saving
  const validated = CompiledWebsiteConfigSchema.parse(draftConfig);
  await validateHeroDestinations(companyId, validated);

  await prisma.website.update({
    where: { companyId },
    data: {
      templateKey: validated.templateKey,
      draftConfig: validated as any,
      theme: validated.theme as any,
      navigation: validated.navigation as any,
      updatedAt: new Date(),
    },
  });

  return validated;
}

/**
 * Publish the current draft configuration atomically.
 * 1. Optionally saves draftConfigOverride if provided (atomic save+publish).
 * 2. Updates Website.publishedConfig & creates a WebsiteRevision.
 * 3. Synchronizes overlapping canonical content back to Company & its child models
 *    so Store Edit, SEO, Store Cards, and Storefront all share the exact same source of truth.
 * 4. Invalidates ALL storefront, Redis/LRU, Next.js tag, and Store Edit caches.
 */
export async function publishWebsite(
  companyId: string,
  changeSummary = "Published website updates",
  userId?: string,
  draftConfigOverride?: CompiledWebsiteConfig
): Promise<{
  publishedConfig: CompiledWebsiteConfig;
  versionNumber: number;
  companyUpdatedAt?: Date;
}> {
  const website = await prisma.website.findUnique({
    where: { companyId },
    include: {
      company: {
        select: {
          slug: true,
          domain: true,
          userId: true,
          category: true,
          variant: true,
        },
      },
      revisions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
      },
    },
  });

  const sourceDraft = draftConfigOverride || website?.draftConfig;
  if (!website || !sourceDraft) {
    throw new Error("No draft website configuration found to publish.");
  }

  // Validate the draft config
  const validatedConfig = CompiledWebsiteConfigSchema.parse(sourceDraft);
  await validateHeroDestinations(companyId, validatedConfig, {
    slug: website.company?.slug,
    category: website.company?.category,
    variant: website.company?.variant,
  });
  validatedConfig.publishedAt = new Date().toISOString();

  const nextVersion = (website.revisions?.[0]?.versionNumber || 0) + 1;
  const now = new Date();

  // Atomic Website publish + revision creation
  await prisma.$transaction([
    prisma.website.update({
      where: { companyId },
      data: {
        templateKey: validatedConfig.templateKey,
        theme: validatedConfig.theme as any,
        navigation: validatedConfig.navigation as any,
        draftConfig: validatedConfig as any,
        publishedConfig: validatedConfig as any,
        status: "PUBLISHED",
        publishedAt: now,
        updatedAt: now,
      },
    }),
    prisma.websiteRevision.create({
      data: {
        websiteId: website.id,
        companyId,
        versionNumber: nextVersion,
        changeSummary,
        source: "MANUAL",
        snapshot: validatedConfig as any,
        publishedBy: userId || null,
      },
    }),
  ]);

  // Synchronize published website content back to authoritative Company & child models
  let companyUpdatedAt: Date | undefined;
  try {
    const syncResult = await syncWebsiteConfigToCompany(companyId, validatedConfig, prisma);
    companyUpdatedAt = syncResult.updatedCompany?.updatedAt || now;
  } catch (syncErr) {
    console.error("Failed to sync published website config back to Company:", syncErr);
  }

  // Purge ALL cache layers (Next.js tags/paths, Redis/LRU company_details, store_details, user companies)
  try {
    await invalidateAllStoreAndWebsiteCaches({
      companyId,
      slug: website.company?.slug,
      domain: website.company?.domain,
      userId: website.company?.userId || userId,
    });
  } catch (e) {
    console.warn("Cache invalidation warning after website publish:", e);
  }

  return {
    publishedConfig: validatedConfig,
    versionNumber: nextVersion,
    companyUpdatedAt,
  };
}

/**
 * Fetch revision history for a website.
 */
export async function getWebsiteRevisions(companyId: string) {
  return prisma.websiteRevision.findMany({
    where: { companyId },
    orderBy: { versionNumber: "desc" },
    take: 20,
    select: {
      id: true,
      versionNumber: true,
      changeSummary: true,
      source: true,
      publishedBy: true,
      createdAt: true,
    },
  });
}

/**
 * Restore a past snapshot to the draft.
 */
export async function rollbackWebsiteRevision(
  companyId: string,
  revisionId: string,
  userId?: string
): Promise<CompiledWebsiteConfig> {
  const revision = await prisma.websiteRevision.findFirst({
    where: { id: revisionId, companyId },
  });

  if (!revision || !revision.snapshot) {
    throw new Error("Revision snapshot not found.");
  }

  const restoredConfig = CompiledWebsiteConfigSchema.parse(revision.snapshot);

  await saveWebsiteDraft(companyId, restoredConfig, userId);

  return restoredConfig;
}
