import { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { companySchema } from "@/lib/validations/company";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { revalidateCompanyCache, revalidateStore } from "@/lib/company-fetcher";
import { cacheDel, cacheGet, cacheSet, buildTenantCacheKey } from "@/lib/cache";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { compileWebsiteFromCompany } from "@/lib/website-builder/template-compiler";
import {
  syncCompanyToWebsiteConfig,
  migrateWebsiteConfigToTemplate,
  hasUnpublishedDraftChanges,
} from "@/lib/website-builder/store-website-sync";
import { invalidateAllStoreAndWebsiteCaches } from "@/lib/website-builder/store-website-cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  buildStoreOwnershipWhere,
  encryptPaymentSettingsSecrets,
  isSuperAdminUser,
  normalizeOptionalDomain,
} from "@/lib/stores/store-domain";
import {
  computeTrackedStoreDiffs,
  recordStoreChangeAudit,
} from "@/lib/stores/store-change-audit";

export const dynamic = "force-dynamic";

// =======================
// GET: Retrieve a single company by ID
// =======================
async function getCompany(
  req: Request,
  context: { params: { id: string }; user?: any },
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  if (!isValidObjectId(params.id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const cacheKey = buildTenantCacheKey(params.id, "store_details", {
    userId: actor.id,
  });

  try {
    const cached = await cacheGet<any>(cacheKey);
    if (cached && (cached.userId === actor.id || isSuperAdminUser(actor))) {
      return formatResponse(true, cached, "Company retrieved from cache");
    }
  } catch (e) {
    console.error("Failed to retrieve company from cache:", e);
  }

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    include: {
      SEO: true,
      AnalyticsConfig: true,
      PaymentSettings: true,
      ShippingSettings: true,
      socialLinks: true,
      policies: true,
      faqs: { orderBy: { order: "asc" } },
      testimonials: { orderBy: { order: "asc" } },
      heroSlides: { orderBy: { order: "asc" } },
      promotions: true,
      CoreValues: true,
      addresses: true,
      StoreCategory: { include: { category: true } },
      CompanyLocation: { include: { location: true } },
      website: {
        select: {
          id: true,
          status: true,
          templateKey: true,
          publishedAt: true,
          updatedAt: true,
          draftConfig: true,
          publishedConfig: true,
        },
      },
    },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const promoSectionDestinations: any[] = (() => {
    const cfg = (company.website?.publishedConfig || company.website?.draftConfig) as any;
    const home = cfg?.pages?.find((p: any) => p.isHomepage || p.slug === "home");
    const promoSec = home?.sections?.find((s: any) => s.type === "ctaBanner" || s.id?.includes("promo"));
    if (Array.isArray(promoSec?.content?.promotions)) return promoSec.content.promotions;
    if (promoSec?.content?.destination) return [{ destination: promoSec.content.destination }];
    return [];
  })();

  const responseCompany: any = {
    ...company,
    heroSlides: (company.heroSlides || []).map((h: any) => ({
      ...h,
      destination: h.destination || (h.stats as any)?.__destination || null,
    })),
    promotions: (company.promotions || []).map((p: any, idx: number) => ({
      ...p,
      destination: p.destination || promoSectionDestinations[idx]?.destination || null,
    })),
    websiteSyncStatus: company.website
      ? {
          status: company.website.status,
          templateKey: company.website.templateKey,
          publishedAt: company.website.publishedAt,
          updatedAt: company.website.updatedAt,
          hasUnpublishedDraft: hasUnpublishedDraftChanges(
            company.website.draftConfig,
            company.website.publishedConfig,
          ),
        }
      : null,
  };
  if (responseCompany.website) {
    delete responseCompany.website.draftConfig;
    delete responseCompany.website.publishedConfig;
  }

  try {
    await cacheSet(cacheKey, responseCompany, 300); // Cache for 5 minutes
  } catch (e) {
    console.error("Failed to cache company data:", e);
  }

  return formatResponse(true, responseCompany, "Company fetched successfully");
}

// =======================
// PUT: Update a company
// =======================
async function updateCompany(req: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  if (!id) {
    return formatResponse(false, null, "Company ID is required", 400);
  }

  const body = await req.json();
  const parseResult = companySchema.safeParse(body);

  if (!parseResult.success) {
    return formatResponse(
      false,
      parseResult.error.errors,
      "Validation failed",
      400,
    );
  }

  const {
    seo,
    analyticsConfig,
    paymentSettings,
    shippingSettings,
    socialLinks,
    policies,
    faqs,
    testimonials,
    heroSlides,
    promotions,
    CompanyLocation,
    CoreValues,
    StoreCategory,
    addresses,
    domain: rawDomain,
    ...companyData
  } = parseResult.data;

  const normalizedDomain = normalizeOptionalDomain(rawDomain);

  // Get old values + relations first for diff-based Website sync & optimistic concurrency check
  const companyToUpdate = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(id, actor),
    include: {
      heroSlides: { orderBy: { order: "asc" } },
      CoreValues: true,
      faqs: { orderBy: { order: "asc" } },
      testimonials: { orderBy: { order: "asc" } },
      promotions: true,
      SEO: true,
    },
  });

  if (!companyToUpdate) {
    return formatResponse(
      false,
      null,
      "Company not found or unauthorized",
      404,
    );
  }

  // Optimistic concurrency guard: prevent stale Store Edit tabs from silently overwriting newer Website Builder publishes
  const expectedUpdatedAt = body?.expectedUpdatedAt;
  const forceOverwrite = Boolean(body?.forceOverwrite);
  if (expectedUpdatedAt && !forceOverwrite && companyToUpdate.updatedAt) {
    const clientTs = new Date(expectedUpdatedAt).getTime();
    const serverTs = new Date(companyToUpdate.updatedAt).getTime();
    if (!isNaN(clientTs) && !isNaN(serverTs) && serverTs - clientTs > 2000) {
      return formatResponse(
        false,
        {
          code: "STALE_STORE_DATA",
          serverUpdatedAt: companyToUpdate.updatedAt.toISOString(),
          clientUpdatedAt: new Date(clientTs).toISOString(),
        },
        "This store was recently updated (for example via the Website Builder or another tab). Reload to view the latest changes before saving, or confirm to overwrite.",
        409,
      );
    }
  }

  const cacheKey = `company:${id}`;
  const existingPaymentSettingsId = companyToUpdate.paymentSettingsId;
  const oldSlug = companyToUpdate.slug;
  const oldDomain = companyToUpdate.domain;

  // Prepare encrypted payment settings via shared domain helper
  const encryptedPaymentSettings = encryptPaymentSettingsSecrets(paymentSettings);

  let updatedCompany: any;
  try {
    updatedCompany = await prisma.company.update({
      where: { id },
      data: {
        ...companyData,
        ...(rawDomain !== undefined ? { domain: normalizedDomain ?? null } : {}),
        CompanyLocation: CompanyLocation
          ? {
              deleteMany: {},
              create: CompanyLocation.map((cl: any) => ({
                locationId: cl.locationId,
                visible: cl.visible ?? true,
                sortOrder: cl.sortOrder ?? 0,
                displayName: cl.displayName ?? null,
                addressLine1Override: cl.addressLine1Override ?? null,
                addressLine2Override: cl.addressLine2Override ?? null,
                cityOverride: cl.cityOverride ?? null,
                stateOverride: cl.stateOverride ?? null,
                postalCodeOverride: cl.postalCodeOverride ?? null,
                countryOverride: cl.countryOverride ?? null,
                latitudeOverride: cl.latitudeOverride ?? null,
                longitudeOverride: cl.longitudeOverride ?? null,
              })),
            }
          : undefined,

        CoreValues: CoreValues
          ? {
              deleteMany: {},
              create: CoreValues.map((cv) => ({
                title: cv.title,
                description: cv.description || "",
                icon: cv.icon || "",
              })),
            }
          : undefined,

        SEO: seo
          ? {
              upsert: { create: seo, update: seo },
            }
          : undefined,

        AnalyticsConfig: analyticsConfig
          ? {
              upsert: { create: analyticsConfig, update: analyticsConfig },
            }
          : undefined,

        PaymentSettings: encryptedPaymentSettings
          ? existingPaymentSettingsId
            ? { update: encryptedPaymentSettings }
            : { create: encryptedPaymentSettings }
          : undefined,

        ShippingSettings: shippingSettings
          ? {
              upsert: { create: shippingSettings, update: shippingSettings },
            }
          : undefined,

        socialLinks: socialLinks
          ? { deleteMany: {}, create: socialLinks }
          : undefined,
        policies: policies ? { deleteMany: {}, create: policies } : undefined,
        faqs: faqs ? { deleteMany: {}, create: faqs } : undefined,
        testimonials: testimonials
          ? { deleteMany: {}, create: testimonials }
          : undefined,

        heroSlides: heroSlides
          ? {
              deleteMany: {},
              create: heroSlides.map((h) => {
                const { id: _id, companyId: _cid, destination: slideDest, ...rest } = h as any;
                let parsedEndsAt: Date | undefined = undefined;
                if (h.endsAt) {
                  const d = new Date(h.endsAt);
                  if (!isNaN(d.getTime())) parsedEndsAt = d;
                }
                const mergedStats =
                  slideDest !== undefined
                    ? { ...(rest.stats && typeof rest.stats === "object" ? rest.stats : {}), __destination: slideDest }
                    : rest.stats;
                return {
                  ...rest,
                  destination: slideDest ?? null,
                  stats: mergedStats,
                  endsAt: parsedEndsAt,
                };
              }),
            }
          : undefined,

        promotions: promotions
          ? {
              deleteMany: {},
              create: promotions.map((p) => {
                const { destination: promoDest, ...promoRest } = p as any;
                return {
                ...promoRest,
                destination: promoDest ?? null,
                title: promoRest.title || "Untitled",
                perks: promoRest.perks
                  ? promoRest.perks.map((perk: any) => ({
                      ...perk,
                      id: perk.id || undefined,
                    }))
                  : [],
                trustLogos: promoRest.trustLogos
                  ? promoRest.trustLogos.map((logo: any) => ({
                      ...logo,
                      id: logo.id || undefined,
                    }))
                  : [],
                startsAt: promoRest.startsAt ? new Date(promoRest.startsAt) : undefined,
                endsAt: promoRest.endsAt ? new Date(promoRest.endsAt) : undefined,
              };
              }),
            }
          : undefined,

        StoreCategory: StoreCategory
          ? {
              deleteMany: {},
              create: StoreCategory.map((sc: any) => ({
                displayName: sc.displayName,
                icon: sc.icon,
                image: sc.image,
                sortOrder: sc.sortOrder ?? 0,
                visible: sc.visible ?? true,
                categoryId: sc.categoryId,
                subcategories: sc.subcategories,
                allBrands: sc.allBrands,
              })),
            }
          : undefined,

        addresses:
          addresses !== undefined && addresses !== null
            ? {
                deleteMany: {},
                create: addresses.map((addr) => ({
                  isMain: addr.isMain ?? false,
                  address: addr.address ?? null,
                  lat: addr.lat ?? null,
                  lng: addr.lng ?? null,
                  contactName: addr.contactName ?? null,
                  contactPhone: addr.contactPhone ?? null,
                  contactEmail: addr.contactEmail ?? null,
                  label: addr.label ?? null,
                  instructions: addr.instructions ?? null,
                })),
              }
            : undefined,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return formatResponse(
        false,
        null,
        "The slug or domain is already taken.",
        409,
      );
    }
    throw error;
  }

  // Record structured change audit trail (secrets redacted)
  recordStoreChangeAudit({
    companyId: updatedCompany.id,
    actorUserId: actor.id,
    origin: "MANUAL",
    source: "STORE_EDIT_WIZARD",
    diffs: computeTrackedStoreDiffs(companyToUpdate, updatedCompany),
  });

  // ==========================================
  // BIDIRECTIONAL SYNC: COMPANY -> WEBSITE (DRAFT + PUBLISHED)
  // ==========================================
  try {
    const existingWebsite = await prisma.website.findUnique({
      where: { companyId: id },
      include: {
        revisions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
        },
      },
    });

    const fullUpdatedCompany = await prisma.company.findUnique({
      where: { id },
      include: {
        heroSlides: { orderBy: { order: "asc" } },
        CoreValues: true,
        faqs: { orderBy: { order: "asc" } },
        testimonials: { orderBy: { order: "asc" } },
        promotions: true,
        socialLinks: true,
        policies: true,
        addresses: true,
        SEO: true,
        StoreCategory: { include: { category: true } },
        CompanyLocation: { include: { location: true } },
      },
    });

    if (existingWebsite && fullUpdatedCompany) {
      const newCanonical = resolveCanonicalTemplate(
        fullUpdatedCompany.category,
        fullUpdatedCompany.variant,
      );
      const categoryOrVariantChanged =
        fullUpdatedCompany.category !== companyToUpdate.category ||
        fullUpdatedCompany.variant !== companyToUpdate.variant;
      const templateChanged =
        categoryOrVariantChanged &&
        existingWebsite.templateKey !== newCanonical.id;

      const nextDraft = existingWebsite.draftConfig
        ? templateChanged
          ? migrateWebsiteConfigToTemplate(
              existingWebsite.draftConfig as any,
              fullUpdatedCompany,
              newCanonical,
            )
          : syncCompanyToWebsiteConfig(
              existingWebsite.draftConfig as any,
              fullUpdatedCompany,
              companyToUpdate,
            )
        : undefined;

      const nextPublished = existingWebsite.publishedConfig
        ? templateChanged
          ? migrateWebsiteConfigToTemplate(
              existingWebsite.publishedConfig as any,
              fullUpdatedCompany,
              newCanonical,
            )
          : syncCompanyToWebsiteConfig(
              existingWebsite.publishedConfig as any,
              fullUpdatedCompany,
              companyToUpdate,
            )
        : undefined;

      const nextVersion =
        (existingWebsite.revisions?.[0]?.versionNumber || 0) + 1;
      const snapshotConfig = nextPublished || nextDraft;

      await prisma.$transaction([
        prisma.website.update({
          where: { id: existingWebsite.id },
          data: {
            name: fullUpdatedCompany.name || existingWebsite.name,
            ...(templateChanged ? { templateKey: newCanonical.id } : {}),
            ...(nextDraft
              ? {
                  draftConfig: nextDraft as any,
                  theme: nextDraft.theme as any,
                  navigation: nextDraft.navigation as any,
                }
              : {}),
            ...(nextPublished
              ? { publishedConfig: nextPublished as any }
              : {}),
            updatedAt: new Date(),
          },
        }),
        ...(snapshotConfig
          ? [
              prisma.websiteRevision.create({
                data: {
                  websiteId: existingWebsite.id,
                  companyId: id,
                  versionNumber: nextVersion,
                  changeSummary: templateChanged
                    ? `Store profile & template (${newCanonical.name}) updated via Store Edit`
                    : "Store profile content synced via Store Edit",
                  source: "STORE_EDIT",
                  snapshot: snapshotConfig as any,
                  publishedBy: actor.id,
                },
              }),
            ]
          : []),
      ]);
    } else if (!existingWebsite && fullUpdatedCompany) {
      // Legacy store without a Website record: deterministically initialize it now
      const canonical = resolveCanonicalTemplate(
        fullUpdatedCompany.category,
        fullUpdatedCompany.variant,
      );
      const compiledConfig = compileWebsiteFromCompany(fullUpdatedCompany);
      compiledConfig.templateKey = canonical.id;
      await prisma.website.upsert({
        where: { companyId: id },
        create: {
          companyId: id,
          name: fullUpdatedCompany.name || "Store Website",
          templateKey: canonical.id,
          theme: compiledConfig.theme as any,
          navigation: compiledConfig.navigation as any,
          draftConfig: compiledConfig as any,
          publishedConfig: compiledConfig as any,
          status: "PUBLISHED",
          publishedAt: new Date(),
          revisions: {
            create: {
              companyId: id,
              versionNumber: 1,
              changeSummary: "Website initialized during Store Edit",
              source: "STORE_EDIT",
              snapshot: compiledConfig as any,
              publishedBy: actor.id,
            },
          },
        },
        update: {},
      });
    }
  } catch (e) {
    console.error(
      "Failed to synchronize Website config on Store Edit update:",
      e,
    );
  }

  // Keep StorePackage records in sync with pricingTiers on edit (parity with POST)
  if (
    Array.isArray(companyData.pricingTiers) &&
    companyData.pricingTiers.length > 0
  ) {
    try {
      const { syncCompanyPricingTiersToStorePackages } = await import(
        "@/lib/packages/packageService"
      );
      await syncCompanyPricingTiersToStorePackages(
        updatedCompany.id,
        companyData.pricingTiers,
        {
          currency: updatedCompany.currency || "KES",
          vertical: updatedCompany.category || undefined,
          actorUserId: actor.id,
        },
      );
    } catch (pkgSyncErr) {
      console.warn(
        "⚠️ Failed to sync updated pricingTiers to StorePackages:",
        pkgSyncErr,
      );
    }
  }

  // ==========================================
  // UNIFIED CACHE INVALIDATION (ALL LAYERS)
  // ==========================================
  try {
    await invalidateAllStoreAndWebsiteCaches({
      companyId: updatedCompany.id,
      slug: updatedCompany.slug,
      domain: updatedCompany.domain,
      oldSlug,
      oldDomain,
      userId: companyToUpdate.userId || actor.id,
    });
    await cacheDel(cacheKey);
  } catch (e) {
    console.error("Failed to fully invalidate company cache pipelines:", e);
  }

  return formatResponse(true, updatedCompany, "Company updated successfully");
}

// =======================
// DELETE: Delete a company
// =======================
async function deleteCompany(
  req: Request,
  context: { params: { id: string }; user?: any },
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const { id } = params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const companyToDelete = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(id, actor),
    select: {
      id: true,
      userId: true,
      slug: true,
      domain: true,
      sEOId: true,
      analyticsConfigId: true,
      paymentSettingsId: true,
      shippingSettingsId: true,
    },
  });

  if (!companyToDelete) {
    return formatResponse(
      false,
      null,
      "Company not found or unauthorized",
      404,
    );
  }

  let hardDeleted = false;
  try {
    await prisma.$transaction(async (tx) => {
      if (companyToDelete.sEOId) {
        await tx.sEO.deleteMany({ where: { id: companyToDelete.sEOId } });
      }
      if (companyToDelete.analyticsConfigId) {
        await tx.analyticsConfig.deleteMany({
          where: { id: companyToDelete.analyticsConfigId },
        });
      }
      if (companyToDelete.paymentSettingsId) {
        await tx.paymentSettings.deleteMany({
          where: { id: companyToDelete.paymentSettingsId },
        });
      }
      if (companyToDelete.shippingSettingsId) {
        await tx.shippingSettings.deleteMany({
          where: { id: companyToDelete.shippingSettingsId },
        });
      }

      await tx.company.delete({ where: { id } });
    });
    hardDeleted = true;
  } catch (deleteErr) {
    console.warn(
      `[DELETE /api/stores/${id}] Hard delete blocked by relations; falling back to soft-delete:`,
      deleteErr
    );
    const archivedSlug = `${companyToDelete.slug || id}-deleted-${Date.now()}`;
    await prisma.$transaction(async (tx) => {
      await tx.storeWebsite.updateMany({
        where: { companyId: id },
        data: { status: "DRAFT" },
      });
      await tx.marketplaceListing.updateMany({
        where: { companyId: id },
        data: { isAvailable: false },
      });
      await tx.company.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          showOnGhuba: false,
          hasWebsite: false,
          domain: null,
          slug: archivedSlug,
        },
      });
    });
  }

  // ==========================================
  // REMOVE ALL TRACES ON DELETION
  // ==========================================
  try {
    await invalidateAllStoreAndWebsiteCaches({
      companyId: companyToDelete.id,
      slug: companyToDelete.slug,
      domain: companyToDelete.domain,
      userId: companyToDelete.userId || actor.id,
    });
    if (companyToDelete.slug)
      await revalidateCompanyCache(companyToDelete.slug);
    if (companyToDelete.domain)
      await revalidateCompanyCache(companyToDelete.domain);

    revalidateStore(companyToDelete.id);

    await cacheDel("platform:all:companies:v2");
    await cacheDel(`user:${actor.id}:companies`);
    await cacheDel(`user:${actor.id}:companies:v2`);
    if (companyToDelete.userId && companyToDelete.userId !== actor.id) {
      await cacheDel(`user:${companyToDelete.userId}:companies`);
      await cacheDel(`user:${companyToDelete.userId}:companies:v2`);
    }
    await cacheDel(`company:${id}`);
  } catch {}

  return formatResponse(
    true,
    { id, hardDeleted },
    hardDeleted ? "Company deleted successfully" : "Store archived and removed successfully"
  );
}

export const GET = withApiHandler(getCompany);
export const PUT = withApiHandler(updateCompany);
export const DELETE = withApiHandler(deleteCompany);
