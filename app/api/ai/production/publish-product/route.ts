import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/production/publish-product/route.ts
 *
 * Commercial Publication Bridge:
 * Attaches AI-generated images, promotional graphics, and video production assets
 * directly to a Product and MarketplaceListing to create ONE complete, live catalog item.
 */

import { NextRequest, NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";
import { publishProductToMarketplace } from "@/lib/marketplace/publicationService";
import { cacheDel } from "@/lib/cache";
import { z } from "zod";

const publishProductSchema = z.object({
  action: z.enum(["CREATE_NEW_PRODUCT", "ATTACH_TO_EXISTING_PRODUCT"]).default("CREATE_NEW_PRODUCT"),
  productId: z.string().optional(),
  name: z.string().min(1, "Product name is required"),
  description: z.string().optional(),
  longDescription: z.string().optional(),
  categoryId: z.string().optional(),
  costPrice: z.coerce.number().min(0).default(0),
  sellingPrice: z.coerce.number().min(0).default(0),
  tags: z.array(z.string()).default([]),
  images: z.array(z.any()).default([]),
  videos: z.array(z.any()).default([]),
  publishToMarketplace: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    if (!auth.authenticated || !auth.companyId) {
      return NextResponse.json(
        { error: auth.error || "Authentication and company context required" },
        { status: auth.statusCode || 401 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = publishProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors }, { status: 400 });
    }

    const {
      action,
      productId,
      name,
      description,
      longDescription,
      categoryId,
      costPrice,
      sellingPrice,
      tags,
      images,
      videos,
      publishToMarketplace,
    } = parsed.data;

    const companyId = auth.companyId;

    // Resolve valid productCategoryId
    let resolvedCategoryId = categoryId;
    if (!resolvedCategoryId) {
      const defaultCategory = await prisma.productCategory.findFirst({
        where: {
          OR: [{ companyId }, { companyId: { isSet: false } }, { companyId: null }],
        },
        select: { id: true },
      });
      resolvedCategoryId = defaultCategory?.id;
    }

    if (!resolvedCategoryId) {
      return NextResponse.json(
        { error: "No product category available. Please specify a categoryId." },
        { status: 400 }
      );
    }

    // Standardize AI images payload
    const formattedImages = images.map((img: any, idx: number) => {
      if (typeof img === "string") {
        return {
          url: img,
          caption: `${name} - Image ${idx + 1}`,
          type: "AI_GENERATED_PRODUCT_IMAGE",
          isAiGenerated: true,
          createdAt: new Date().toISOString(),
        };
      }
      return {
        url: img.url || img.visualPrompt || "",
        caption: img.caption || img.name || `${name} - View ${idx + 1}`,
        type: img.type || "AI_GENERATED_PRODUCT_IMAGE",
        isAiGenerated: true,
        aspectRatio: img.aspectRatio || "1:1",
        createdAt: new Date().toISOString(),
      };
    });

    // Standardize AI videos payload
    const formattedVideos = videos.map((vid: any, idx: number) => {
      if (typeof vid === "string") {
        return {
          url: vid,
          title: `${name} - Promotional Video`,
          type: "AI_GENERATED_PROMO_VIDEO",
          isAiGenerated: true,
          status: "STORYBOARD_READY",
          createdAt: new Date().toISOString(),
        };
      }
      return {
        url: vid.url || (vid.validatedAsset?.url) || "",
        title: vid.title || `${name} - Promotional Video ${idx + 1}`,
        type: "AI_GENERATED_PROMO_VIDEO",
        isAiGenerated: true,
        duration: vid.totalDurationSeconds || vid.duration || 30,
        status: vid.productionStatus || "STORYBOARD_READY",
        scenesCount: vid.scenes?.length || 0,
        createdAt: new Date().toISOString(),
      };
    });

    let targetProduct;

    if (action === "ATTACH_TO_EXISTING_PRODUCT") {
      if (!productId) {
        return NextResponse.json(
          { error: "productId is required when attaching to an existing product." },
          { status: 400 }
        );
      }

      const existing = await prisma.product.findFirst({
        where: { id: productId, companyId },
      });

      if (!existing) {
        return NextResponse.json(
          { error: "Product not found or access denied." },
          { status: 404 }
        );
      }

      // Merge existing images with new AI-generated images
      const existingImages = Array.isArray(existing.images) ? (existing.images as any[]) : [];
      const mergedImages = [...existingImages, ...formattedImages];

      // Merge existing videos with new AI-generated videos
      const existingVideos = Array.isArray(existing.videos) ? (existing.videos as any[]) : [];
      const mergedVideos = [...existingVideos, ...formattedVideos];

      targetProduct = await prisma.product.update({
        where: { id: existing.id },
        data: {
          images: mergedImages as any,
          videos: mergedVideos as any,
          ...(name ? { name } : {}),
          ...(description ? { description } : {}),
          ...(longDescription ? { longDescription } : {}),
          tags: Array.from(new Set([...(existing.tags || []), ...tags])),
        },
      });
    } else {
      // CREATE_NEW_PRODUCT
      const finalPrice = sellingPrice > 0 ? sellingPrice : 0;
      const profitMargin = sellingPrice > 0 ? (sellingPrice - costPrice) / sellingPrice : 0;

      targetProduct = await prisma.product.create({
        data: {
          name,
          description: description || name,
          longDescription: longDescription || description || name,
          images: formattedImages as any,
          videos: formattedVideos as any,
          tags,
          costPrice,
          sellingPrice,
          finalPrice,
          profitMargin,
          isAvailable: true,
          status: "ACTIVE",
          showOnGhuba: true,
          company: { connect: { id: companyId } },
          productCategory: { connect: { id: resolvedCategoryId } },
        },
      });
    }

    // Publish / synchronize to MarketplaceListings so it's live on Ghuba / Marketplace
    let marketplaceResult = null;
    if (publishToMarketplace) {
      try {
        marketplaceResult = await publishProductToMarketplace(targetProduct.id, {
          customTitle: name,
          customDescription: description,
          showOnGhuba: true,
        });
      } catch (mpErr: any) {
        console.warn("[AI_PUBLISH_PRODUCT_MARKETPLACE_SYNC_ERROR]", mpErr);
      }
    }

    // Invalidate tenant public and admin caches
    try {
      await cacheDel(`tenant:${companyId}:admin_products:*`);
      await cacheDel(`tenant:${companyId}:products:*`);
    } catch (e) {}

    return NextResponse.json({
      success: true,
      message: "AI-generated assets and content successfully packaged into complete product & marketplace listing.",
      product: {
        id: targetProduct.id,
        name: targetProduct.name,
        imageCount: (targetProduct.images as any[])?.length || 0,
        videoCount: (targetProduct.videos as any[])?.length || 0,
        tags: targetProduct.tags,
      },
      marketplace: marketplaceResult,
    });
  } catch (error: any) {
    console.error("[AI_PUBLISH_PRODUCT_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to publish AI deliverable as product" },
      { status: 500 }
    );
  }
}

