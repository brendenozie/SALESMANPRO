import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { tracker } from "@/lib/analytics/tracker";
import { getCompanyPaymentConfig } from "@/lib/paymentsv2/index";
import { initiateMpesaPayment } from "@/lib/paymentsv2/mpesa";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { LIVE_STATUSES } from "@/lib/blog/contentService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      contentType = "BLOG",
      contentId,
      companyId: claimedCompanyId,
      phoneNumber,
      customerId,
      paymentMethod = "MPESA",
    } = body;

    if (!isValidObjectId(contentId)) {
      return NextResponse.json(
        { error: "A valid contentId is required" },
        { status: 400 }
      );
    }

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id as string | undefined;

    // 1. Resolve content details & price
    let title = "Media Content";
    let price = 0;
    let currency = "KES";
    // The seller is whoever owns the content. A company id from the browser could point the payment elsewhere.
    let companyId: string | null = null;

    const typeNormalized = contentType.toUpperCase();

    if (typeNormalized === "BLOG" || typeNormalized === "ARTICLE") {
      const blog = await prisma.blog.findUnique({
        where: { id: contentId },
        select: { title: true, price: true, currency: true, isPremium: true, companyId: true, status: true, isDeleted: true, visibility: true },
      });
      if (!blog || blog.isDeleted || !LIVE_STATUSES.includes(blog.status) || !["PUBLIC", "MEMBERS_ONLY"].includes(blog.visibility)) {
        return NextResponse.json({ error: "Article not found" }, { status: 404 });
      }
      companyId = blog.companyId;
      title = blog.title;
      price = blog.isPremium ? blog.price || 0 : 0;
      currency = blog.currency || "KES";
    } else if (typeNormalized === "VIDEO") {
      const video = await prisma.video.findUnique({
        where: { id: contentId },
        include: { album: true },
      });
      if (!video) {
        return NextResponse.json({ error: "Video not found" }, { status: 404 });
      }
      title = video.title || "Video";
      companyId = video.companyId;
      const parentBlog = await prisma.blog.findFirst({
        where: { videoAlbumId: video.albumId },
        select: { price: true, currency: true },
      });
      price = parentBlog?.price || 0;
      currency = parentBlog?.currency || "KES";
    } else if (typeNormalized === "ALBUM" || typeNormalized === "VIDEO_ALBUM") {
      const album = await prisma.videoAlbum.findUnique({
        where: { id: contentId },
      });
      if (!album) {
        return NextResponse.json({ error: "Video album not found" }, { status: 404 });
      }
      companyId = album.companyId;
      title = album.title;
      const parentBlog = await prisma.blog.findFirst({
        where: { videoAlbumId: album.id },
        select: { price: true, currency: true },
      });
      price = parentBlog?.price || 0;
      currency = parentBlog?.currency || "KES";
    } else if (typeNormalized === "PHOTO_ALBUM" || typeNormalized === "GALLERY") {
      const album = await prisma.photoAlbum.findUnique({
        where: { id: contentId },
      });
      if (!album) {
        return NextResponse.json({ error: "Photo album not found" }, { status: 404 });
      }
      companyId = album.companyId;
      title = album.title;
      const parentBlog = await prisma.blog.findFirst({
        where: { photoAlbumId: album.id },
        select: { price: true, currency: true },
      });
      price = parentBlog?.price || 0;
      currency = parentBlog?.currency || "KES";
    } else if (typeNormalized === "PODCAST") {
      const podcast = await prisma.podcast.findUnique({
        where: { id: contentId },
        select: { title: true, price: true, currency: true, isPremium: true, companyId: true },
      });
      if (!podcast) {
        return NextResponse.json({ error: "Podcast not found" }, { status: 404 });
      }
      companyId = podcast.companyId;
      title = podcast.title;
      price = podcast.price || 0;
      currency = podcast.currency || "KES";
    } else if (typeNormalized === "CONTENT") {
      const content = await prisma.content.findUnique({
        where: { id: contentId },
      });
      if (!content) {
        return NextResponse.json({ error: "Content not found" }, { status: 404 });
      }
      companyId = content.companyId;
      title = content.title;
    } else if (typeNormalized === "LISTING" || typeNormalized === "PRODUCT") {
      const listing = await prisma.marketplaceListings.findUnique({
        where: { id: contentId },
        select: { name: true, finalPrice: true, sellingPrice: true, companyId: true },
      });
      if (!listing) {
        return NextResponse.json({ error: "Media item not found" }, { status: 404 });
      }
      companyId = listing.companyId;
      title = listing.name;
      price = listing.finalPrice ?? listing.sellingPrice ?? 0;
    }

    if (!companyId || (claimedCompanyId && claimedCompanyId !== companyId)) {
      return NextResponse.json({ error: "This content does not belong to that store" }, { status: 400 });
    }
    // Access is tied to an account. Without one, the buyer would pay and stay locked out.
    if (price > 0 && !userId) {
      return NextResponse.json(
        { error: "Sign in first, so your purchase is saved to your account.", requiresLogin: true },
        { status: 401 }
      );
    }

    // 2. Link or create consumer record if possible
    let linkedConsumerId = null;
    if (userId || customerId) {
      const consumer = await prisma.consumer.findFirst({
        where: {
          companyId,
          ...(userId ? { assignedAgent: userId } : {}),
        },
      });
      linkedConsumerId = consumer?.id || null;
    }

    // 3. Handle Payment Processing (Server-Verified Only)
    let mpesaResult: any = null;
    let paymentStatus = "PENDING";
    let orderId = `ORD-${Date.now()}`;
    const normalizedMethod = String(paymentMethod || "MPESA").toUpperCase();

    if (price <= 0) {
      // Free content requires no payment gateway verification
      paymentStatus = "COMPLETED";
    } else {
      if (normalizedMethod === "TEST_INSTANT" || normalizedMethod === "FREE_PASS") {
        return NextResponse.json(
          { error: "Unverified instant payment methods are disabled for paid content." },
          { status: 400 }
        );
      }

      if (normalizedMethod === "MPESA") {
        if (!phoneNumber) {
          return NextResponse.json(
            { error: "Phone number is required for M-Pesa payment." },
            { status: 400 }
          );
        }

        const paymentConfig = await getCompanyPaymentConfig(companyId);
        if (!paymentConfig?.credentials || (paymentConfig.provider !== "mpesa" && paymentConfig.provider !== "ghuba")) {
          return NextResponse.json(
            { error: "M-Pesa payment gateway is not configured for this store." },
            { status: 400 }
          );
        }

        mpesaResult = await initiateMpesaPayment(
          {
            id: contentId,
            trackingNumber: `MEDIA-${Date.now().toString().slice(-6)}`,
            totalFinalPrice: price,
          },
          phoneNumber,
          paymentConfig.credentials as any
        );

        const checkoutRequestId = mpesaResult?.CheckoutRequestID || mpesaResult?.MerchantRequestID;
        if (!checkoutRequestId) {
          return NextResponse.json(
            { error: mpesaResult?.CustomerMessage || mpesaResult?.errorMessage || "Failed to initiate M-Pesa STK push." },
            { status: 402 }
          );
        }

        orderId = checkoutRequestId;
        paymentStatus = "PENDING"; // Confirmed asynchronously via M-Pesa webhook callback
      } else if (normalizedMethod === "PAYSTACK" || normalizedMethod === "CARD") {
        const reference = body?.reference;
        if (!reference) {
          return NextResponse.json(
            { error: "Payment reference is required to verify card/Paystack payment." },
            { status: 400 }
          );
        }

        const paymentConfig = await getCompanyPaymentConfig(companyId);
        const secretKey =
          (paymentConfig?.credentials as any)?.secretKey ||
          process.env.PAYSTACK_SECRET_KEY;

        if (!secretKey) {
          return NextResponse.json(
            { error: "Card payment verification gateway is not configured." },
            { status: 400 }
          );
        }

        const verifyRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${secretKey}` },
          }
        );
        const verifyJson = await verifyRes.json().catch(() => null);
        if (!verifyRes.ok || verifyJson?.data?.status !== "success") {
          return NextResponse.json(
            { error: "Card payment could not be verified." },
            { status: 402 }
          );
        }

        const paidMajor = (verifyJson.data.amount || 0) / 100;
        if (paidMajor + 0.01 < price) {
          return NextResponse.json(
            { error: "Verified payment amount is less than content price." },
            { status: 402 }
          );
        }

        const alreadyUsed = await prisma.contentAccess.findFirst({
          where: { orderId: String(reference) },
          select: { id: true },
        });
        if (alreadyUsed) {
          return NextResponse.json({ error: "This payment has already been used." }, { status: 409 });
        }

        orderId = reference;
        paymentStatus = "COMPLETED";
      } else {
        return NextResponse.json(
          { error: `Unsupported payment method: ${paymentMethod}` },
          { status: 400 }
        );
      }
    }

    // 4. Create ContentAccess Record
    const accessRecord = await prisma.contentAccess.create({
      data: {
        companyId,
        userId: userId || undefined,
        consumerId: linkedConsumerId || undefined,
        customerId: customerId || session?.user?.email || undefined,
        contentType: typeNormalized,
        contentId,
        amount: price,
        currency,
        paymentMethod: normalizedMethod,
        paymentStatus,
        orderId,
      },
    });

    const hasAccess = paymentStatus === "COMPLETED";

    // 5. Fire Telemetry Event
    tracker.track({
      eventType: "MEDIA_PURCHASE" as any,
      companyId,
      userId,
      customerId,
      metadata: {
        contentType: typeNormalized,
        contentId,
        amount: price,
        currency,
        paymentMethod: normalizedMethod,
        paymentStatus,
        title,
      },
    });

    return NextResponse.json({
      success: true,
      hasAccess,
      pending: paymentStatus === "PENDING",
      accessId: accessRecord.id,
      checkoutRequestId: orderId,
      amount: price,
      currency,
      message: hasAccess
        ? `Access granted for "${title}".`
        : `Payment prompt sent for "${title}". Confirm on your phone to unlock.`,
      mpesaResponse: mpesaResult,
    });
  } catch (error: any) {
    console.error("[ContentCheckout] Error processing payment:", error);
    return NextResponse.json(
      { error: "Failed to process checkout" },
      { status: 500 }
    );
  }
}
