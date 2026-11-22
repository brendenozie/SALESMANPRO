import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { companySchema } from "@/lib/validations/company";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { revalidateCompanyCache, revalidateStore } from "@/lib/company-fetcher"; // 👈 Imported revalidateStore
import { encrypt } from "@/lib/crypto/aes";
import { cacheDel, cacheGet, cacheSet, buildTenantCacheKey } from "@/lib/cache";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import {
  syncCompanyToWebsiteConfig,
  migrateWebsiteConfigToTemplate,
  hasUnpublishedDraftChanges,
} from "@/lib/website-builder/store-website-sync";
import { invalidateAllStoreAndWebsiteCaches } from "@/lib/website-builder/store-website-cache";


import { isValidObjectId } from "@/lib/auth/tenantScope";
export const dynamic = "force-dynamic";

// =======================
// GET: Retrieve a single company by ID
// =======================
async function getCompany(
  req: Request,
  { params }: { params: { id: string } },
) {
  const session = await getAuthSession();
  if (!session?.user) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const cacheKey = buildTenantCacheKey(params.id, "store_details", { userId: session.user.id });

  try {
    const cached = await cacheGet<any>(cacheKey);
    if (cached && cached.userId === session.user.id) {
      return formatResponse(true, cached, "Company retrieved from cache");
    }
  } catch (e) {
    console.error("Failed to retrieve company from cache:", e);
  }

  const company = await prisma.company.findFirst({
    where: {
      id: params.id,
      userId: session.user.id,
    },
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

  const responseCompany: any = {
    ...company,
    websiteSyncStatus: company.website
      ? {
          status: company.website.status,
          templateKey: company.website.templateKey,
          publishedAt: company.website.publishedAt,
          updatedAt: company.website.updatedAt,
          hasUnpublishedDraft: hasUnpublishedDraftChanges(
            company.website.draftConfig,
            company.website.publishedConfig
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
async function updateCompany(
  req: Request,
  context: any,
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;
  const session = await getAuthSession();
  if (!session?.user?.id) {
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
    StoreCategory,
    addresses,
    ...companyData
  } = parseResult.data;

  // ⚡ Get old values + relations first for diff-based Website sync & optimistic concurrency check
  const companyToUpdate = await prisma.company.findFirst({
    where: { id, userId: session.user.id },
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

  // Remove `id` from the nested PaymentSettings payload
  const paymentSettingsData = paymentSettings
    ? (({ id, ...rest }: any) => rest)(paymentSettings)
    : undefined;

  // =========================
  // 🔐 PREPARE ENCRYPTED PAYMENT SETTINGS
  // =========================
  let encryptedPaymentSettings: any = null;

  if (paymentSettingsData) {
    encryptedPaymentSettings = { ...paymentSettingsData };

    if (paymentSettingsData.mpesaConsumerSecret) {
      const encrypted = encrypt(paymentSettingsData.mpesaConsumerSecret);
      encryptedPaymentSettings.mpesaSecret_encrypted = encrypted.value;
      encryptedPaymentSettings.mpesaSecret_iv = encrypted.iv;
      encryptedPaymentSettings.mpesaSecret_tag = encrypted.tag;
      encryptedPaymentSettings.mpesaConsumerSecret = null;
    }

    if (paymentSettingsData.stripeSecretKey) {
      const encrypted = encrypt(paymentSettingsData.stripeSecretKey);
      encryptedPaymentSettings.stripeSecret_encrypted = encrypted.value;
      encryptedPaymentSettings.stripeSecret_iv = encrypted.iv;
      encryptedPaymentSettings.stripeSecret_tag = encrypted.tag;
      encryptedPaymentSettings.stripeSecretKey = null;
    }

    if (paymentSettingsData.paypalClientSecret) {
      const encrypted = encrypt(paymentSettingsData.paypalClientSecret);
      encryptedPaymentSettings.paypalSecret_encrypted = encrypted.value;
      encryptedPaymentSettings.paypalSecret_iv = encrypted.iv;
      encryptedPaymentSettings.paypalSecret_tag = encrypted.tag;
      encryptedPaymentSettings.paypalClientSecret = null;
    }

    if (paymentSettingsData.paystackSecretKey) {
      const encrypted = encrypt(paymentSettingsData.paystackSecretKey);
      encryptedPaymentSettings.paystackSecret_encrypted = encrypted.value;
      encryptedPaymentSettings.paystackSecret_iv = encrypted.iv;
      encryptedPaymentSettings.paystackSecret_tag = encrypted.tag;
      encryptedPaymentSettings.paystackSecretKey = null;
    }

    if (paymentSettingsData.ghubaApiKey) {
      const encrypted = encrypt(paymentSettingsData.ghubaApiKey);
      encryptedPaymentSettings.ghubaSecret_encrypted = encrypted.value;
      encryptedPaymentSettings.ghubaSecret_iv = encrypted.iv;
      encryptedPaymentSettings.ghubaSecret_tag = encrypted.tag;
      encryptedPaymentSettings.ghubaApiKey = null;
    }
  }

  const updatedCompany = await prisma.company.update({
    where: { id },
    data: {
      ...companyData,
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

      CoreValues: body.CoreValues
        ? {
          deleteMany: {},
          create: body.CoreValues.map((cv: any) => ({
            title: cv.title,
            description: cv.description,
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
        ? { update: analyticsConfig }
        : undefined,

      PaymentSettings: paymentSettings
        ? {
          upsert: {
            where: {
              id: existingPaymentSettingsId || "non-existent-id",
            },
            update: encryptedPaymentSettings,
            create: encryptedPaymentSettings,
          },
        }
        : undefined,

      ShippingSettings: shippingSettings
        ? { update: shippingSettings }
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
            const { id: _id, companyId: _cid, ...rest } = h as any;
            let parsedEndsAt: Date | undefined = undefined;
            if (h.endsAt) {
              const d = new Date(h.endsAt);
              if (!isNaN(d.getTime())) parsedEndsAt = d;
            }
            return {
              ...rest,
              endsAt: parsedEndsAt,
            };
          }),
        }
        : undefined,

      promotions: promotions
        ? {
          deleteMany: {},
          create: promotions.map((p) => ({
            ...p,
            title: p.title || "Untitled",
            perks: p.perks
              ? p.perks.map((perk: any) => ({
                ...perk,
                id: perk.id || undefined,
              }))
              : [],
            trustLogos: p.trustLogos
              ? p.trustLogos.map((logo: any) => ({
                ...logo,
                id: logo.id || undefined,
              }))
              : [],
            startsAt: p.startsAt ? new Date(p.startsAt) : undefined,
            endsAt: p.endsAt ? new Date(p.endsAt) : undefined,
          })),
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
            categoryId: sc.categoryId,
            subcategories: sc.subcategories,
            allBrands: sc.allBrands,
          })),
        }
        : undefined,

      addresses: {
        deleteMany: {},
        create: addresses?.map((addr) => ({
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
      },
    },
  });

  // ==========================================
  // 🔄 BIDIRECTIONAL SYNC: COMPANY -> WEBSITE (DRAFT + PUBLISHED)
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

    if (existingWebsite) {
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

      if (fullUpdatedCompany) {
        const newCanonical = resolveCanonicalTemplate(
          fullUpdatedCompany.category,
          fullUpdatedCompany.variant
        );
        const categoryOrVariantChanged =
          fullUpdatedCompany.category !== companyToUpdate.category ||
          fullUpdatedCompany.variant !== companyToUpdate.variant;
        const templateChanged =
          categoryOrVariantChanged && existingWebsite.templateKey !== newCanonical.id;

        const nextDraft = existingWebsite.draftConfig
          ? templateChanged
            ? migrateWebsiteConfigToTemplate(
                existingWebsite.draftConfig as any,
                fullUpdatedCompany,
                newCanonical
              )
            : syncCompanyToWebsiteConfig(
                existingWebsite.draftConfig as any,
                fullUpdatedCompany,
                companyToUpdate
              )
          : undefined;

        const nextPublished = existingWebsite.publishedConfig
          ? templateChanged
            ? migrateWebsiteConfigToTemplate(
                existingWebsite.publishedConfig as any,
                fullUpdatedCompany,
                newCanonical
              )
            : syncCompanyToWebsiteConfig(
                existingWebsite.publishedConfig as any,
                fullUpdatedCompany,
                companyToUpdate
              )
          : undefined;

        const nextVersion = (existingWebsite.revisions?.[0]?.versionNumber || 0) + 1;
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
              ...(nextPublished ? { publishedConfig: nextPublished as any } : {}),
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
                    publishedBy: session.user.id,
                  },
                }),
              ]
            : []),
        ]);
      }
    }
  } catch (e) {
    console.error("Failed to synchronize Website config on Store Edit update:", e);
  }

  // ==========================================
  // ♻️ UNIFIED CACHE INVALIDATION (ALL LAYERS)
  // ==========================================
  try {
    await invalidateAllStoreAndWebsiteCaches({
      companyId: updatedCompany.id,
      slug: updatedCompany.slug,
      domain: updatedCompany.domain,
      oldSlug,
      oldDomain,
      userId: session.user.id,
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
  { params }: { params: { id: string } }, // 👈 FIXED: Changed parameter key from companyId to 'id' to map path matching
) {
  const session = await getAuthSession();
  if (!session?.user?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const companyToDelete = await prisma.company.findFirst({
    where: { id: id, userId: session.user.id },
    select: {
      id: true,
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

  await prisma.$transaction(async (tx) => {
    if (companyToDelete.sEOId)
      await tx.sEO.delete({ where: { id: companyToDelete.sEOId } });
    if (companyToDelete.analyticsConfigId)
      await tx.analyticsConfig.delete({
        where: { id: companyToDelete.analyticsConfigId },
      });
    if (companyToDelete.paymentSettingsId)
      await tx.paymentSettings.delete({
        where: { id: companyToDelete.paymentSettingsId },
      });
    if (companyToDelete.shippingSettingsId)
      await tx.shippingSettings.delete({
        where: { id: companyToDelete.shippingSettingsId },
      });

    await tx.company.delete({ where: { id: id } });
  });

  // ==========================================
  // ♻️ REMOVE ALL TRACES ON DELETION
  // ==========================================
  try {
    if (companyToDelete.slug)
      await revalidateCompanyCache(companyToDelete.slug);
    if (companyToDelete.domain)
      await revalidateCompanyCache(companyToDelete.domain);

    revalidateStore(companyToDelete.id);

    await cacheDel(`user:${session.user.id}:companies`);
    await cacheDel(`company:${id}`);
  } catch { }

  return formatResponse(true, null, "Company deleted successfully");
}

export const GET = withApiHandler(getCompany);
export const PUT = withApiHandler(updateCompany);
export const DELETE = withApiHandler(deleteCompany);
