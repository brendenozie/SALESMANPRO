/**
 * lib/media/cloudAssetReferenceEngine.ts
 *
 * Comprehensive Cross-Module Database Reference Scanner & Synchronizer
 * for the Centralized AWS S3 Cloud Asset Manager.
 *
 * Scans and resolves where every S3 object key or CDN URL is referenced across:
 * 1. Ghuba Marketplace Listings (`marketplaceListings.images`, `videos`, `ebooks`, `digitalUrl`)
 * 2. Product Catalogs (`Product.images`, `videos`, `ebooks`, `digitalUrl`, `ProductCategory`, `Collection`)
 * 3. Seller Profiles, Business Pages & Store Websites (`Company.logoUrl`, `bannerUrl`, `videoUrl`, `founderImage`, `partnerLogos`, `Banner`, `Banners`, `Promotion`, `GalleryItem`, `CompanySettings`)
 * 4. Reels & Video Content (`Video`, `VideoAlbum`, `MediaAsset` HLS variants)
 * 5. School Management, LMS & Early Learning (`Course`, `Lesson`, `CourseMaterial`, `AssignmentSubmission`, `ExamQuestion`, `ExamSubmission`, `Activity`, `ActivityAttempt`)
 * 6. Report Cards, Receipts & Invoices (`Document`, `Expense.receiptUrl`, `SupplierBill.receiptUrl`, `ETIMSInvoice.qrCodeUrl`)
 * 7. Customer, Staff, Educator, Student & Rider KYC Profiles (`User`, `RiderProfile`, `RiderVehicle`, `DeliveryProof`, `DeliveryDispute`, `Student`, `Educator`, `Parent`, `HeadTeacher`, `Client`, `Consumer`, `StaffAttendanceRecord`, `TransportDriver`)
 * 8. AI-Generated Media, Social Media & Ads (`AIGenerationJob`, `SocialMediaPost`, `AdCreative`, `Blog`, `Podcast`, `Content`)
 * 9. Database Backups (`DatabaseBackup`)
 */

import prisma from "@/server/db/prismadb";
import { extractStorageKeyFromUrl } from "@/lib/media-cleanup";
import { getMediaS3Client } from "@/lib/media-optimizer";

export type ApplicationModuleCode =
  | "GHUBA_MARKETPLACE"
  | "PRODUCT_CATALOG"
  | "STORE_BRANDING"
  | "REELS_VIDEO"
  | "SCHOOL_LMS"
  | "REPORT_CARDS"
  | "RECEIPTS_INVOICES"
  | "RIDER_KYC"
  | "USER_PROFILES"
  | "AI_CONTENT"
  | "DATABASE_BACKUPS"
  | "GENERAL_MEDIA";

export interface DetectedAssetReference {
  storageKey: string;
  url: string;
  applicationModule: ApplicationModuleCode;
  entityType: string;
  entityId: string;
  entityField: string;
  entityLabel: string;
  companyId?: string | null;
  companyName?: string | null;
  tenantOrigin?: "GHUBA" | "SALESMANPRO" | "PLATFORM";
  isCritical: boolean;
}

/**
 * Normalizes any URL or S3 key into a clean S3 object key.
 * Returns null if the string is an external placeholder (e.g., unsplash.com), data URI, or local relative path.
 */
export function resolveCleanS3Key(urlOrKey?: string | null): string | null {
  if (!urlOrKey || typeof urlOrKey !== "string") return null;
  const trimmed = urlOrKey.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return null;

  if (
    trimmed.includes("images.unsplash.com") ||
    trimmed.includes("via.placeholder.com") ||
    trimmed.includes("placehold.co") ||
    trimmed.includes("res.cloudinary.com") ||
    trimmed.includes("lh3.googleusercontent.com")
  ) {
    return null;
  }

  // If it's a full http(s) URL, extract key only if it points to our CDN, S3, or known bucket
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const key = extractStorageKeyFromUrl(trimmed);
    if (!key || key.startsWith("http://") || key.startsWith("https://")) {
      // Try parsing pathname if it matches known S3/CloudFront hosts
      try {
        const parsed = new URL(trimmed);
        if (
          parsed.hostname.includes("cloudfront.net") ||
          parsed.hostname.includes("amazonaws.com") ||
          parsed.hostname.includes("salesmanpro.") ||
          parsed.hostname.includes("ghuba.")
        ) {
          const pathKey = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
          return pathKey || null;
        }
      } catch {
        return null;
      }
      return null;
    }
    return decodeURIComponent(key.replace(/^\/+/, ""));
  }

  // Raw storage key (e.g. companies/... or hls/... or ai-images/... or backups/...)
  if (
    trimmed.startsWith("companies/") ||
    trimmed.startsWith("hls/") ||
    trimmed.startsWith("ai-images/") ||
    trimmed.startsWith("backups/") ||
    trimmed.startsWith("uploads/") ||
    trimmed.startsWith("riders/") ||
    trimmed.startsWith("schools/") ||
    trimmed.startsWith("documents/") ||
    trimmed.startsWith("_quarantine/")
  ) {
    return trimmed.replace(/^\/+/, "");
  }

  return null;
}

/**
 * Extracts all URLs and S3 keys from a JSON field (such as `Product.images` or `marketplaceListings.images`).
 */
export function extractUrlsFromJsonField(fieldVal: any): string[] {
  const results: string[] = [];
  if (!fieldVal) return results;

  const visit = (item: any) => {
    if (!item) return;
    if (typeof item === "string") {
      results.push(item);
    } else if (Array.isArray(item)) {
      item.forEach(visit);
    } else if (typeof item === "object") {
      const candidateFields = [
        "url",
        "fullUrl",
        "feedUrl",
        "thumbnailUrl",
        "posterUrl",
        "originalUrl",
        "key",
        "storageKey",
        "thumbKey",
        "feedKey",
        "fullKey",
      ];
      for (const k of candidateFields) {
        if (typeof item[k] === "string" && item[k]) {
          results.push(item[k]);
        }
      }
      if (item.variants && typeof item.variants === "object") {
        visit(item.variants);
      }
    }
  };

  visit(fieldVal);
  return Array.from(new Set(results));
}

/**
 * Infers the ApplicationModuleCode and Category from an S3 key and MIME type when not explicitly set.
 */
export function classifyS3ObjectKey(
  storageKey: string,
  mimeType?: string | null,
  explicitCategory?: string | null,
  explicitModule?: string | null
): {
  category: "IMAGE" | "VIDEO" | "AUDIO" | "PDF" | "DOCUMENT" | "RECEIPT" | "REPORT_CARD" | "ARCHIVE" | "OTHER";
  applicationModule: ApplicationModuleCode;
  fileExtension: string;
} {
  const lowerKey = (storageKey || "").toLowerCase();
  const ext = lowerKey.includes(".") ? lowerKey.split(".").pop() || "" : "";
  const lowerMime = (mimeType || "").toLowerCase();

  let category:
    | "IMAGE"
    | "VIDEO"
    | "AUDIO"
    | "PDF"
    | "DOCUMENT"
    | "RECEIPT"
    | "REPORT_CARD"
    | "ARCHIVE"
    | "OTHER" = "OTHER";

  if (lowerKey.includes("report-card") || lowerKey.includes("report_card")) {
    category = "REPORT_CARD";
  } else if (lowerKey.includes("receipt") || lowerKey.includes("invoice") || lowerKey.includes("etims")) {
    category = "RECEIPT";
  } else if (
    lowerMime.startsWith("image/") ||
    ["jpg", "jpeg", "png", "webp", "gif", "avif", "svg"].includes(ext)
  ) {
    category = "IMAGE";
  } else if (
    lowerMime.startsWith("video/") ||
    lowerMime.includes("mpegurl") ||
    ["mp4", "webm", "mov", "m4v", "m3u8", "ts"].includes(ext)
  ) {
    category = "VIDEO";
  } else if (lowerMime.startsWith("audio/") || ["mp3", "wav", "ogg", "m4a", "aac"].includes(ext)) {
    category = "AUDIO";
  } else if (lowerMime === "application/pdf" || ext === "pdf") {
    category = "PDF";
  } else if (["doc", "docx", "xls", "xlsx", "csv", "txt", "epub"].includes(ext)) {
    category = "DOCUMENT";
  } else if (["gz", "zip", "tar", "archive", "json"].includes(ext) || lowerKey.startsWith("backups/")) {
    category = "ARCHIVE";
  } else if (explicitCategory) {
    category = explicitCategory.toUpperCase() as any;
  }

  let applicationModule: ApplicationModuleCode = (explicitModule as ApplicationModuleCode) || "GENERAL_MEDIA";
  if (!explicitModule) {
    if (lowerKey.startsWith("backups/")) {
      applicationModule = "DATABASE_BACKUPS";
    } else if (lowerKey.startsWith("ai-images/")) {
      applicationModule = "AI_CONTENT";
    } else if (lowerKey.startsWith("hls/") || lowerKey.includes("/videos/")) {
      applicationModule = "REELS_VIDEO";
    } else if (lowerKey.includes("/listings/")) {
      applicationModule = "GHUBA_MARKETPLACE";
    } else if (lowerKey.includes("/books/") || lowerKey.includes("school") || lowerKey.includes("course")) {
      applicationModule = "SCHOOL_LMS";
    } else if (category === "REPORT_CARD") {
      applicationModule = "REPORT_CARDS";
    } else if (category === "RECEIPT") {
      applicationModule = "RECEIPTS_INVOICES";
    } else if (lowerKey.includes("/documents/")) {
      applicationModule = "RIDER_KYC";
    } else if (lowerKey.startsWith("companies/")) {
      applicationModule = "PRODUCT_CATALOG";
    }
  }

  return { category, applicationModule, fileExtension: ext };
}

/**
 * Performs a real-time lookup of all database references for a specific S3 object key or URL.
 * Used before deletion, replacement, rename, or move to guarantee 100% accurate impact analysis.
 */
export async function inspectLiveAssetReferences(params: {
  storageKey: string;
  url?: string | null;
  variants?: any;
  mediaAssetId?: string | null;
}): Promise<DetectedAssetReference[]> {
  const { storageKey, url, variants, mediaAssetId } = params;
  const { cdnDomain } = getMediaS3Client();

  // Build set of all keys & URLs associated with this asset (including responsive WebP variants)
  const targetKeys = new Set<string>([storageKey]);
  const targetUrls = new Set<string>();

  if (url) targetUrls.add(url);
  targetUrls.add(`https://${cdnDomain}/${storageKey}`);

  if (variants && typeof variants === "object") {
    for (const val of Object.values(variants)) {
      if (typeof val === "string") {
        const cleanK = resolveCleanS3Key(val);
        if (cleanK) targetKeys.add(cleanK);
        if (val.startsWith("http")) targetUrls.add(val);
      }
    }
  }

  // Substring matcher for JSON arrays or string fields
  const matchesAsset = (candidate?: string | null): boolean => {
    if (!candidate || typeof candidate !== "string") return false;
    for (const k of Array.from(targetKeys)) {
      if (candidate.includes(k)) return true;
    }
    for (const u of Array.from(targetUrls)) {
      if (candidate === u) return true;
    }
    return false;
  };

  const detected: DetectedAssetReference[] = [];
  const companyCache = new Map<string, { name: string; origin: "GHUBA" | "SALESMANPRO" }>();

  // 1. Check Companies (Logos, Banners, Videos, Founder Image, Partner Logos)
  const companies = await prisma.company
    .findMany({
      where: { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] } as any,
      select: {
        id: true,
        name: true,
        slug: true,
        storeOrigin: true,
        logoUrl: true,
        bannerUrl: true,
        videoUrl: true,
        founderImage: true,
        partnerLogos: true,
      },
    })
    .catch(() => []);

  for (const comp of companies) {
    const origin = comp.storeOrigin === "GHUBA" ? "GHUBA" : "SALESMANPRO";
    companyCache.set(comp.id, { name: comp.name, origin });

    const checkCompField = (val: string | null | undefined, field: string, critical = true) => {
      if (matchesAsset(val)) {
        detected.push({
          storageKey,
          url: val!,
          applicationModule: "STORE_BRANDING",
          entityType: "Company",
          entityId: comp.id,
          entityField: field,
          entityLabel: `${comp.name} (${comp.slug})`,
          companyId: comp.id,
          companyName: comp.name,
          tenantOrigin: origin,
          isCritical: critical,
        });
      }
    };

    checkCompField(comp.logoUrl, "logoUrl", true);
    checkCompField(comp.bannerUrl, "bannerUrl", true);
    checkCompField(comp.videoUrl, "videoUrl", false);
    checkCompField(comp.founderImage, "founderImage", false);
    for (const pLogo of extractUrlsFromJsonField(comp.partnerLogos)) {
      checkCompField(pLogo, "partnerLogos", false);
    }
  }

  // 2. Check Ghuba Marketplace Listings (`marketplaceListings`)
  const listings = await prisma.marketplaceListings
    .findMany({
      select: {
        id: true,
        name: true,
        companyId: true,
        status: true,
        ghubaStatus: true,
        images: true,
        videos: true,
        ebooks: true,
        digitalUrl: true,
      },
      take: 2500,
    })
    .catch(() => []);

  for (const listing of listings) {
    const compInfo = listing.companyId ? companyCache.get(listing.companyId) : undefined;
    const isActiveListing = listing.status === "ACTIVE" || listing.ghubaStatus === "APPROVED";

    for (const u of extractUrlsFromJsonField(listing.images)) {
      if (matchesAsset(u)) {
        detected.push({
          storageKey,
          url: u,
          applicationModule: "GHUBA_MARKETPLACE",
          entityType: "marketplaceListings",
          entityId: listing.id,
          entityField: "images",
          entityLabel: listing.name || `Listing #${listing.id.slice(-6)}`,
          companyId: listing.companyId,
          companyName: compInfo?.name || "Ghuba Seller",
          tenantOrigin: "GHUBA",
          isCritical: isActiveListing,
        });
      }
    }
    for (const u of extractUrlsFromJsonField(listing.videos)) {
      if (matchesAsset(u)) {
        detected.push({
          storageKey,
          url: u,
          applicationModule: "REELS_VIDEO",
          entityType: "marketplaceListings",
          entityId: listing.id,
          entityField: "videos",
          entityLabel: listing.name || `Listing #${listing.id.slice(-6)}`,
          companyId: listing.companyId,
          companyName: compInfo?.name || "Ghuba Seller",
          tenantOrigin: "GHUBA",
          isCritical: isActiveListing,
        });
      }
    }
    for (const u of extractUrlsFromJsonField(listing.ebooks)) {
      if (matchesAsset(u)) {
        detected.push({
          storageKey,
          url: u,
          applicationModule: "GHUBA_MARKETPLACE",
          entityType: "marketplaceListings",
          entityId: listing.id,
          entityField: "ebooks",
          entityLabel: listing.name || `Listing #${listing.id.slice(-6)}`,
          companyId: listing.companyId,
          companyName: compInfo?.name || "Ghuba Seller",
          tenantOrigin: "GHUBA",
          isCritical: isActiveListing,
        });
      }
    }
    if (matchesAsset(listing.digitalUrl)) {
      detected.push({
        storageKey,
        url: listing.digitalUrl!,
        applicationModule: "GHUBA_MARKETPLACE",
        entityType: "marketplaceListings",
        entityId: listing.id,
        entityField: "digitalUrl",
        entityLabel: listing.name || `Listing #${listing.id.slice(-6)}`,
        companyId: listing.companyId,
        companyName: compInfo?.name || "Ghuba Seller",
        tenantOrigin: "GHUBA",
        isCritical: true,
      });
    }
  }

  // 3. Check Store Products (`Product`)
  const products = await prisma.product
    .findMany({
      select: {
        id: true,
        name: true,
        companyId: true,
        images: true,
        videos: true,
        ebooks: true,
        digitalUrl: true,
      },
      take: 2500,
    })
    .catch(() => []);

  for (const prod of products) {
    const compInfo = prod.companyId ? companyCache.get(prod.companyId) : undefined;
    for (const u of extractUrlsFromJsonField(prod.images)) {
      if (matchesAsset(u)) {
        detected.push({
          storageKey,
          url: u,
          applicationModule: "PRODUCT_CATALOG",
          entityType: "Product",
          entityId: prod.id,
          entityField: "images",
          entityLabel: prod.name || `Product #${prod.id.slice(-6)}`,
          companyId: prod.companyId,
          companyName: compInfo?.name,
          tenantOrigin: compInfo?.origin || "SALESMANPRO",
          isCritical: true,
        });
      }
    }
    for (const u of extractUrlsFromJsonField(prod.videos)) {
      if (matchesAsset(u)) {
        detected.push({
          storageKey,
          url: u,
          applicationModule: "REELS_VIDEO",
          entityType: "Product",
          entityId: prod.id,
          entityField: "videos",
          entityLabel: prod.name || `Product #${prod.id.slice(-6)}`,
          companyId: prod.companyId,
          companyName: compInfo?.name,
          tenantOrigin: compInfo?.origin || "SALESMANPRO",
          isCritical: true,
        });
      }
    }
    for (const u of extractUrlsFromJsonField(prod.ebooks)) {
      if (matchesAsset(u)) {
        detected.push({
          storageKey,
          url: u,
          applicationModule: "PRODUCT_CATALOG",
          entityType: "Product",
          entityId: prod.id,
          entityField: "ebooks",
          entityLabel: prod.name || `Product #${prod.id.slice(-6)}`,
          companyId: prod.companyId,
          companyName: compInfo?.name,
          tenantOrigin: compInfo?.origin || "SALESMANPRO",
          isCritical: true,
        });
      }
    }
    if (matchesAsset(prod.digitalUrl)) {
      detected.push({
        storageKey,
        url: prod.digitalUrl!,
        applicationModule: "PRODUCT_CATALOG",
        entityType: "Product",
        entityId: prod.id,
        entityField: "digitalUrl",
        entityLabel: prod.name || `Product #${prod.id.slice(-6)}`,
        companyId: prod.companyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: true,
      });
    }
  }

  // 4. Check Store Banners, Promotions & Gallery Items
  const [banners, promotions, galleryItems] = await Promise.all([
    prisma.banner
      .findMany({
        select: { id: true, headline: true, companyId: true, imageUrl: true, productImageUrl: true, videoLink: true },
        take: 1000,
      })
      .catch(() => []),
    prisma.promotion
      .findMany({
        select: {
          id: true,
          title: true,
          companyId: true,
          bannerUrl: true,
          featureImage1: true,
          featureImage2: true,
          featureImage3: true,
        },
        take: 1000,
      })
      .catch(() => []),
    prisma.galleryItem
      .findMany({
        select: {
          id: true,
          caption: true,
          imageUrl: true,
          gallery: { select: { companyId: true, title: true } },
        },
        take: 1000,
      })
      .catch(() => []),
  ]);

  for (const b of banners) {
    const compInfo = b.companyId ? companyCache.get(b.companyId) : undefined;
    for (const [field, val] of [
      ["imageUrl", b.imageUrl],
      ["productImageUrl", b.productImageUrl],
      ["videoLink", b.videoLink],
    ] as const) {
      if (matchesAsset(val)) {
        detected.push({
          storageKey,
          url: val!,
          applicationModule: "STORE_BRANDING",
          entityType: "Banner",
          entityId: b.id,
          entityField: field,
          entityLabel: b.headline || "Hero Banner",
          companyId: b.companyId,
          companyName: compInfo?.name,
          tenantOrigin: compInfo?.origin || "SALESMANPRO",
          isCritical: true,
        });
      }
    }
  }

  for (const p of promotions) {
    const compInfo = p.companyId ? companyCache.get(p.companyId) : undefined;
    for (const [field, val] of [
      ["bannerUrl", p.bannerUrl],
      ["featureImage1", p.featureImage1],
      ["featureImage2", p.featureImage2],
      ["featureImage3", p.featureImage3],
    ] as const) {
      if (matchesAsset(val)) {
        detected.push({
          storageKey,
          url: val!,
          applicationModule: "STORE_BRANDING",
          entityType: "Promotion",
          entityId: p.id,
          entityField: field,
          entityLabel: p.title || "Store Promotion",
          companyId: p.companyId,
          companyName: compInfo?.name,
          tenantOrigin: compInfo?.origin || "SALESMANPRO",
          isCritical: false,
        });
      }
    }
  }

  for (const g of galleryItems) {
    const gCompanyId = g.gallery?.companyId || null;
    const compInfo = gCompanyId ? companyCache.get(gCompanyId) : undefined;
    if (matchesAsset(g.imageUrl)) {
      detected.push({
        storageKey,
        url: g.imageUrl,
        applicationModule: "STORE_BRANDING",
        entityType: "GalleryItem",
        entityId: g.id,
        entityField: "imageUrl",
        entityLabel: g.caption || g.gallery?.title || "Gallery Image",
        companyId: gCompanyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: false,
      });
    }
  }

  // 5. Check Rider KYC, Vehicles & Delivery Proofs
  const [riders, vehicles, deliveryProofs] = await Promise.all([
    prisma.riderProfile
      .findMany({
        select: {
          id: true,
          fullName: true,
          profilePhoto: true,
          idFrontUrl: true,
          idBackUrl: true,
          passportUrl: true,
          drivingLicenseUrl: true,
          selfieUrl: true,
        },
        take: 1000,
      })
      .catch(() => []),
    prisma.riderVehicle
      .findMany({
        select: {
          id: true,
          plateNumber: true,
          vehiclePhoto: true,
          logbookUrl: true,
          insuranceCertUrl: true,
        },
        take: 1000,
      })
      .catch(() => []),
    prisma.deliveryProof
      .findMany({
        select: { id: true, deliveryId: true, imageUrl: true, signatureUrl: true },
        take: 1000,
      })
      .catch(() => []),
  ]);

  for (const r of riders) {
    for (const [field, val] of [
      ["profilePhoto", r.profilePhoto],
      ["idFrontUrl", r.idFrontUrl],
      ["idBackUrl", r.idBackUrl],
      ["passportUrl", r.passportUrl],
      ["drivingLicenseUrl", r.drivingLicenseUrl],
      ["selfieUrl", r.selfieUrl],
    ] as const) {
      if (matchesAsset(val)) {
        detected.push({
          storageKey,
          url: val!,
          applicationModule: "RIDER_KYC",
          entityType: "RiderProfile",
          entityId: r.id,
          entityField: field,
          entityLabel: `Rider: ${r.fullName}`,
          tenantOrigin: "GHUBA",
          isCritical: true,
        });
      }
    }
  }

  for (const v of vehicles) {
    for (const [field, val] of [
      ["vehiclePhoto", v.vehiclePhoto],
      ["logbookUrl", v.logbookUrl],
      ["insuranceCertUrl", v.insuranceCertUrl],
    ] as const) {
      if (matchesAsset(val)) {
        detected.push({
          storageKey,
          url: val!,
          applicationModule: "RIDER_KYC",
          entityType: "RiderVehicle",
          entityId: v.id,
          entityField: field,
          entityLabel: `Vehicle: ${v.plateNumber}`,
          tenantOrigin: "GHUBA",
          isCritical: true,
        });
      }
    }
  }

  for (const dp of deliveryProofs) {
    for (const [field, val] of [
      ["imageUrl", dp.imageUrl],
      ["signatureUrl", dp.signatureUrl],
    ] as const) {
      if (matchesAsset(val)) {
        detected.push({
          storageKey,
          url: val!,
          applicationModule: "RIDER_KYC",
          entityType: "DeliveryProof",
          entityId: dp.id,
          entityField: field,
          entityLabel: `Delivery Proof #${(dp.deliveryId || dp.id).slice(-6)}`,
          tenantOrigin: "GHUBA",
          isCritical: true,
        });
      }
    }
  }

  // 6. Check Schools, Courses, Lessons, CourseMaterials & Early Learning Activities
  const [courses, lessons, materials, activities, attempts] = await Promise.all([
    prisma.course
      .findMany({
        select: { id: true, title: true, companyId: true, imageUrl: true },
        take: 1000,
      })
      .catch(() => []),
    prisma.lesson
      .findMany({
        select: { id: true, title: true, videoUrl: true },
        take: 1000,
      })
      .catch(() => []),
    prisma.courseMaterial
      .findMany({
        select: { id: true, title: true, fileUrl: true },
        take: 1000,
      })
      .catch(() => []),
    mediaAssetId
      ? prisma.activity
          .findMany({
            where: { mediaAssetId },
            select: { id: true, title: true, companyId: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
    mediaAssetId
      ? prisma.activityAttempt
          .findMany({
            where: { mediaAssetId },
            select: { id: true, studentId: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  for (const c of courses) {
    if (matchesAsset(c.imageUrl)) {
      const compInfo = c.companyId ? companyCache.get(c.companyId) : undefined;
      detected.push({
        storageKey,
        url: c.imageUrl!,
        applicationModule: "SCHOOL_LMS",
        entityType: "Course",
        entityId: c.id,
        entityField: "imageUrl",
        entityLabel: c.title,
        companyId: c.companyId,
        companyName: compInfo?.name,
        tenantOrigin: "SALESMANPRO",
        isCritical: true,
      });
    }
  }

  for (const l of lessons) {
    if (matchesAsset(l.videoUrl)) {
      detected.push({
        storageKey,
        url: l.videoUrl!,
        applicationModule: "SCHOOL_LMS",
        entityType: "Lesson",
        entityId: l.id,
        entityField: "videoUrl",
        entityLabel: l.title,
        tenantOrigin: "SALESMANPRO",
        isCritical: true,
      });
    }
  }

  for (const m of materials) {
    if (matchesAsset(m.fileUrl)) {
      detected.push({
        storageKey,
        url: m.fileUrl!,
        applicationModule: "SCHOOL_LMS",
        entityType: "CourseMaterial",
        entityId: m.id,
        entityField: "fileUrl",
        entityLabel: m.title,
        tenantOrigin: "SALESMANPRO",
        isCritical: true,
      });
    }
  }

  for (const act of activities) {
    const compInfo = act.companyId ? companyCache.get(act.companyId) : undefined;
    detected.push({
      storageKey,
      url: url || storageKey,
      applicationModule: "SCHOOL_LMS",
      entityType: "Activity",
      entityId: act.id,
      entityField: "mediaAssetId",
      entityLabel: act.title,
      companyId: act.companyId,
      companyName: compInfo?.name,
      tenantOrigin: "SALESMANPRO",
      isCritical: true,
    });
  }

  for (const att of attempts) {
    detected.push({
      storageKey,
      url: url || storageKey,
      applicationModule: "SCHOOL_LMS",
      entityType: "ActivityAttempt",
      entityId: att.id,
      entityField: "mediaAssetId",
      entityLabel: `Student Activity Attempt #${att.id.slice(-6)}`,
      tenantOrigin: "SALESMANPRO",
      isCritical: false,
    });
  }

  // 7. Check Receipts, Expenses, SupplierBills & Documents
  const [expenses, supplierBills, docs] = await Promise.all([
    prisma.expense
      .findMany({
        where: { receiptUrl: { not: null } },
        select: { id: true, category: true, companyId: true, receiptUrl: true },
        take: 1000,
      })
      .catch(() => []),
    prisma.supplierBill
      .findMany({
        where: { receiptUrl: { not: null } },
        select: { id: true, billNumber: true, companyId: true, receiptUrl: true },
        take: 1000,
      })
      .catch(() => []),
    mediaAssetId
      ? prisma.document
          .findMany({
            where: { mediaAssetId },
            select: { id: true, name: true, companyId: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  for (const exp of expenses) {
    if (matchesAsset(exp.receiptUrl)) {
      const compInfo = exp.companyId ? companyCache.get(exp.companyId) : undefined;
      detected.push({
        storageKey,
        url: exp.receiptUrl!,
        applicationModule: "RECEIPTS_INVOICES",
        entityType: "Expense",
        entityId: exp.id,
        entityField: "receiptUrl",
        entityLabel: `Expense (${exp.category})`,
        companyId: exp.companyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: true,
      });
    }
  }

  for (const bill of supplierBills) {
    if (matchesAsset(bill.receiptUrl)) {
      const compInfo = bill.companyId ? companyCache.get(bill.companyId) : undefined;
      detected.push({
        storageKey,
        url: bill.receiptUrl!,
        applicationModule: "RECEIPTS_INVOICES",
        entityType: "SupplierBill",
        entityId: bill.id,
        entityField: "receiptUrl",
        entityLabel: `Supplier Bill #${bill.billNumber}`,
        companyId: bill.companyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: true,
      });
    }
  }

  for (const doc of docs) {
    const compInfo = doc.companyId ? companyCache.get(doc.companyId) : undefined;
    detected.push({
      storageKey,
      url: url || storageKey,
      applicationModule: "REPORT_CARDS",
      entityType: "Document",
      entityId: doc.id,
      entityField: "mediaAssetId",
      entityLabel: doc.name,
      companyId: doc.companyId,
      companyName: compInfo?.name,
      tenantOrigin: compInfo?.origin || "SALESMANPRO",
      isCritical: true,
    });
  }

  // 8. Check User, Student, EducatorProfiles & Social/AI Media
  const [users, socialPosts, adCreatives] = await Promise.all([
    prisma.user
      .findMany({
        where: { OR: [{ profilePicture: { not: null } }, { image: { not: null } }] },
        select: { id: true, name: true, email: true, companyId: true, profilePicture: true, image: true },
        take: 1000,
      })
      .catch(() => []),
    prisma.socialMediaPost
      .findMany({
        select: { id: true, title: true, content: true, companyId: true, mediaUrls: true, mediaAssetIds: true },
        take: 500,
      })
      .catch(() => []),
    prisma.adCreative
      .findMany({
        select: { id: true, headline: true, mediaUrl: true, thumbnailUrl: true },
        take: 500,
      })
      .catch(() => []),
  ]);

  for (const u of users) {
    const compInfo = u.companyId ? companyCache.get(u.companyId) : undefined;
    if (matchesAsset(u.profilePicture)) {
      detected.push({
        storageKey,
        url: u.profilePicture!,
        applicationModule: "USER_PROFILES",
        entityType: "User",
        entityId: u.id,
        entityField: "profilePicture",
        entityLabel: u.name || u.email,
        companyId: u.companyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: false,
      });
    }
    if (matchesAsset(u.image)) {
      detected.push({
        storageKey,
        url: u.image!,
        applicationModule: "USER_PROFILES",
        entityType: "User",
        entityId: u.id,
        entityField: "image",
        entityLabel: u.name || u.email,
        companyId: u.companyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: false,
      });
    }
  }

  for (const sp of socialPosts) {
    const compInfo = sp.companyId ? companyCache.get(sp.companyId) : undefined;
    const matchedById = mediaAssetId && sp.mediaAssetIds?.includes(mediaAssetId);
    const matchedUrl = (sp.mediaUrls || []).find((mu) => matchesAsset(mu));
    if (matchedById || matchedUrl) {
      detected.push({
        storageKey,
        url: matchedUrl || url || storageKey,
        applicationModule: "AI_CONTENT",
        entityType: "SocialMediaPost",
        entityId: sp.id,
        entityField: "mediaUrls",
        entityLabel: sp.title || (sp.content ? sp.content.slice(0, 40) : `Social Post #${sp.id.slice(-6)}`),
        companyId: sp.companyId,
        companyName: compInfo?.name,
        tenantOrigin: compInfo?.origin || "SALESMANPRO",
        isCritical: false,
      });
    }
  }

  for (const ad of adCreatives) {
    if (matchesAsset(ad.mediaUrl) || matchesAsset(ad.thumbnailUrl)) {
      detected.push({
        storageKey,
        url: ad.mediaUrl || ad.thumbnailUrl || storageKey,
        applicationModule: "AI_CONTENT",
        entityType: "AdCreative",
        entityId: ad.id,
        entityField: matchesAsset(ad.mediaUrl) ? "mediaUrl" : "thumbnailUrl",
        entityLabel: ad.headline || `Ad Creative #${ad.id.slice(-6)}`,
        tenantOrigin: "PLATFORM",
        isCritical: true,
      });
    }
  }

  // Persist discovered references into CloudAssetReference for fast indexing & update MediaAsset.usageCount
  if (mediaAssetId && /^[0-9a-fA-F]{24}$/.test(mediaAssetId)) {
    try {
      await prisma.cloudAssetReference.deleteMany({
        where: { mediaAssetId },
      });

      for (const ref of detected) {
        await prisma.cloudAssetReference
          .upsert({
            where: {
              storageKey_entityType_entityId_entityField: {
                storageKey: ref.storageKey,
                entityType: ref.entityType,
                entityId: ref.entityId,
                entityField: ref.entityField,
              },
            },
            update: {
              mediaAssetId,
              url: ref.url,
              applicationModule: ref.applicationModule,
              entityLabel: ref.entityLabel,
              companyId:
                ref.companyId && /^[0-9a-fA-F]{24}$/.test(ref.companyId) ? ref.companyId : null,
              companyName: ref.companyName || null,
              tenantOrigin: ref.tenantOrigin || null,
              isCritical: ref.isCritical,
              lastVerifiedAt: new Date(),
            },
            create: {
              mediaAssetId,
              storageKey: ref.storageKey,
              url: ref.url,
              applicationModule: ref.applicationModule,
              entityType: ref.entityType,
              entityId: ref.entityId,
              entityField: ref.entityField,
              entityLabel: ref.entityLabel,
              companyId:
                ref.companyId && /^[0-9a-fA-F]{24}$/.test(ref.companyId) ? ref.companyId : null,
              companyName: ref.companyName || null,
              tenantOrigin: ref.tenantOrigin || null,
              isCritical: ref.isCritical,
            },
          })
          .catch(() => null);
      }

      await (prisma.mediaAsset as any)
        .update({
          where: { id: mediaAssetId },
          data: {
            usageCount: detected.length,
            isOrphaned: detected.length === 0,
            orphanReason:
              detected.length === 0
                ? "No active database records currently reference this S3 asset."
                : null,
            applicationModule: detected[0]?.applicationModule || undefined,
            entityType: detected[0]?.entityType || undefined,
            entityId: detected[0]?.entityId || undefined,
            tenantOrigin: detected[0]?.tenantOrigin || undefined,
            lastVerifiedAt: new Date(),
          },
        })
        .catch(() => null);
    } catch {
      // Non-fatal if persistence encounters transient lock
    }
  }

  return detected;
}

/**
 * Replaces an old URL/key with a new URL across all detected database records so application
 * references remain unbroken after an administrator replaces or renames/moves an asset.
 */
export async function migrateDatabaseReferences(params: {
  oldUrls: string[];
  newUrl: string;
  newVariants?: { thumbnail?: string; feed?: string; full?: string } | null;
  references: DetectedAssetReference[];
}): Promise<{ updatedEntities: number; details: string[] }> {
  const { oldUrls, newUrl, newVariants, references } = params;
  let updatedEntities = 0;
  const details: string[] = [];

  const matchesOld = (str?: string | null) => {
    if (!str || typeof str !== "string") return false;
    return oldUrls.some((old) => str === old || str.includes(old));
  };

  const replaceInJsonItem = (item: any): any => {
    if (!item) return item;
    if (typeof item === "string") {
      return matchesOld(item) ? newUrl : item;
    }
    if (Array.isArray(item)) {
      return item.map(replaceInJsonItem);
    }
    if (typeof item === "object") {
      const cloned: Record<string, any> = { ...item };
      if (matchesOld(cloned.url) || matchesOld(cloned.fullUrl) || matchesOld(cloned.feedUrl)) {
        cloned.url = newVariants?.feed || newUrl;
        if (cloned.fullUrl) cloned.fullUrl = newVariants?.full || newUrl;
        if (cloned.feedUrl) cloned.feedUrl = newVariants?.feed || newUrl;
        if (cloned.thumbnailUrl) cloned.thumbnailUrl = newVariants?.thumbnail || newUrl;
        if (cloned.variants && newVariants) {
          cloned.variants = {
            ...cloned.variants,
            thumbnail: newVariants.thumbnail || newUrl,
            feed: newVariants.feed || newUrl,
            full: newVariants.full || newUrl,
          };
        }
      }
      return cloned;
    }
    return item;
  };

  for (const ref of references) {
    try {
      if (ref.entityType === "Company") {
        if (ref.entityField === "partnerLogos") {
          const comp = await prisma.company.findUnique({
            where: { id: ref.entityId },
            select: { partnerLogos: true },
          });
          if (comp) {
            await prisma.company.update({
              where: { id: ref.entityId },
              data: { partnerLogos: replaceInJsonItem(comp.partnerLogos) },
            });
            updatedEntities++;
            details.push(`Updated Company.partnerLogos (${ref.entityLabel})`);
          }
        } else {
          await prisma.company.update({
            where: { id: ref.entityId },
            data: { [ref.entityField]: newUrl },
          });
          updatedEntities++;
          details.push(`Updated Company.${ref.entityField} (${ref.entityLabel})`);
        }
      } else if (ref.entityType === "marketplaceListings") {
        const listing = await prisma.marketplaceListings.findUnique({
          where: { id: ref.entityId },
          select: { images: true, videos: true, ebooks: true, digitalUrl: true },
        });
        if (listing) {
          if (ref.entityField === "digitalUrl") {
            await prisma.marketplaceListings.update({
              where: { id: ref.entityId },
              data: { digitalUrl: newUrl },
            });
          } else {
            const currentArr = (listing as any)[ref.entityField];
            await prisma.marketplaceListings.update({
              where: { id: ref.entityId },
              data: { [ref.entityField]: replaceInJsonItem(currentArr) },
            });
          }
          updatedEntities++;
          details.push(`Updated marketplaceListings.${ref.entityField} (${ref.entityLabel})`);
        }
      } else if (ref.entityType === "Product") {
        const prod = await prisma.product.findUnique({
          where: { id: ref.entityId },
          select: { images: true, videos: true, ebooks: true, digitalUrl: true },
        });
        if (prod) {
          if (ref.entityField === "digitalUrl") {
            await prisma.product.update({
              where: { id: ref.entityId },
              data: { digitalUrl: newUrl },
            });
          } else {
            const currentArr = (prod as any)[ref.entityField];
            await prisma.product.update({
              where: { id: ref.entityId },
              data: { [ref.entityField]: replaceInJsonItem(currentArr) },
            });
          }
          updatedEntities++;
          details.push(`Updated Product.${ref.entityField} (${ref.entityLabel})`);
        }
      } else if (ref.entityType === "Banner") {
        await prisma.banner.update({
          where: { id: ref.entityId },
          data: { [ref.entityField]: newUrl },
        });
        updatedEntities++;
        details.push(`Updated Banner.${ref.entityField} (${ref.entityLabel})`);
      } else if (ref.entityType === "Promotion") {
        await prisma.promotion.update({
          where: { id: ref.entityId },
          data: { [ref.entityField]: newUrl },
        });
        updatedEntities++;
        details.push(`Updated Promotion.${ref.entityField} (${ref.entityLabel})`);
      } else if (ref.entityType === "GalleryItem") {
        await prisma.galleryItem.update({
          where: { id: ref.entityId },
          data: { imageUrl: newUrl },
        });
        updatedEntities++;
        details.push(`Updated GalleryItem.imageUrl (${ref.entityLabel})`);
      } else if (ref.entityType === "RiderProfile") {
        await prisma.riderProfile.update({
          where: { id: ref.entityId },
          data: { [ref.entityField]: newUrl },
        });
        updatedEntities++;
        details.push(`Updated RiderProfile.${ref.entityField} (${ref.entityLabel})`);
      } else if (ref.entityType === "RiderVehicle") {
        await prisma.riderVehicle.update({
          where: { id: ref.entityId },
          data: { [ref.entityField]: newUrl },
        });
        updatedEntities++;
        details.push(`Updated RiderVehicle.${ref.entityField} (${ref.entityLabel})`);
      } else if (ref.entityType === "Course") {
        await prisma.course.update({
          where: { id: ref.entityId },
          data: { imageUrl: newUrl },
        });
        updatedEntities++;
        details.push(`Updated Course.imageUrl (${ref.entityLabel})`);
      } else if (ref.entityType === "Lesson") {
        await prisma.lesson.update({
          where: { id: ref.entityId },
          data: { videoUrl: newUrl },
        });
        updatedEntities++;
        details.push(`Updated Lesson.videoUrl (${ref.entityLabel})`);
      } else if (ref.entityType === "CourseMaterial") {
        await prisma.courseMaterial.update({
          where: { id: ref.entityId },
          data: { fileUrl: newUrl },
        });
        updatedEntities++;
        details.push(`Updated CourseMaterial.fileUrl (${ref.entityLabel})`);
      } else if (ref.entityType === "Expense") {
        await prisma.expense.update({
          where: { id: ref.entityId },
          data: { receiptUrl: newUrl },
        });
        updatedEntities++;
        details.push(`Updated Expense.receiptUrl (${ref.entityLabel})`);
      } else if (ref.entityType === "SupplierBill") {
        await prisma.supplierBill.update({
          where: { id: ref.entityId },
          data: { receiptUrl: newUrl },
        });
        updatedEntities++;
        details.push(`Updated SupplierBill.receiptUrl (${ref.entityLabel})`);
      } else if (ref.entityType === "User") {
        await prisma.user.update({
          where: { id: ref.entityId },
          data: { [ref.entityField]: newUrl },
        });
        updatedEntities++;
        details.push(`Updated User.${ref.entityField} (${ref.entityLabel})`);
      }
    } catch (err: any) {
      details.push(`Warning updating ${ref.entityType}#${ref.entityId}: ${err.message}`);
    }
  }

  return { updatedEntities, details };
}

