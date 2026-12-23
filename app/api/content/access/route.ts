import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { evaluateMediaRights } from "@/lib/media/rights";
import { hasActiveMediaSubscription } from "@/lib/media/subscriptions";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { LIVE_STATUSES } from "@/lib/blog/contentService";

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const contentType = (searchParams.get("contentType") || "BLOG").toUpperCase();
    const contentId = searchParams.get("contentId");

    if (!isValidObjectId(contentId)) {
      return NextResponse.json({ error: "Missing or invalid contentId" }, { status: 400 });
    }

    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as any;
    const userId = sessionUser?.id;
    const userEmail = sessionUser?.email;
    const userRole = sessionUser?.role;
    const userCompanyId = sessionUser?.companyId;

    // 1. Resolve content details & price
    let isPremium = false;
    let price = 0;
    let currency = "KES";
    let companyId: string | null = null;
    let title = "";
    let blogContent: string | null = null;
    let blogBlocks: any = null;
    let blogOpen = true; // false: not published, private, expired or deleted
    let membersOnly = false;

    if (contentType === "BLOG" || contentType === "ARTICLE") {
      const blog = await prisma.blog.findUnique({
        where: { id: contentId! },
        select: {
          title: true,
          isPremium: true,
          price: true,
          currency: true,
          companyId: true,
          content: true,
          blocks: true,
          status: true,
          isDeleted: true,
          visibility: true,
          expiresAt: true,
        },
      });
      if (blog) {
        membersOnly = blog.visibility === "MEMBERS_ONLY";
        blogOpen =
          LIVE_STATUSES.includes(blog.status) &&
          !blog.isDeleted &&
          ["PUBLIC", "MEMBERS_ONLY"].includes(blog.visibility) &&
          (!blog.expiresAt || blog.expiresAt > new Date());
        title = blog.title;
        isPremium = Boolean(blog.isPremium);
        price = blog.price || 0;
        currency = blog.currency || "KES";
        companyId = blog.companyId;
        blogContent = blog.content ?? null;
        blogBlocks = blog.blocks ?? null;
      }
    } else if (contentType === "VIDEO") {
      const video = await prisma.video.findUnique({
        where: { id: contentId! },
        include: { mediaAsset: true, album: true },
      });
      if (video) {
        const rightsCheck = evaluateMediaRights(video.mediaAsset?.metadata);
        if (!rightsCheck.allowed) {
          return NextResponse.json({
            hasAccess: false,
            rightsBlocked: true,
            rightsStatus: rightsCheck.status,
            reason: rightsCheck.reason,
            title: video.title || "Video",
          });
        }
        title = video.title || "Video";
        companyId = video.companyId;
        // Check if attached to a premium blog or album
        const parentBlog = await prisma.blog.findFirst({
          where: { videoAlbumId: video.albumId },
          select: { isPremium: true, price: true, currency: true },
        });
        if (parentBlog) {
          isPremium = Boolean(parentBlog.isPremium);
          price = parentBlog.price || 0;
          currency = parentBlog.currency || "KES";
        }
      }
    } else if (contentType === "ALBUM" || contentType === "VIDEO_ALBUM") {
      const album = await prisma.videoAlbum.findUnique({
        where: { id: contentId! },
      });
      if (album) {
        title = album.title;
        companyId = album.companyId;
        const parentBlog = await prisma.blog.findFirst({
          where: { videoAlbumId: album.id },
          select: { isPremium: true, price: true, currency: true },
        });
        if (parentBlog) {
          isPremium = Boolean(parentBlog.isPremium);
          price = parentBlog.price || 0;
          currency = parentBlog.currency || "KES";
        }
      }
    } else if (contentType === "PHOTO_ALBUM" || contentType === "GALLERY") {
      const photoAlbum = await prisma.photoAlbum.findUnique({
        where: { id: contentId! },
      });
      if (photoAlbum) {
        title = photoAlbum.title;
        companyId = photoAlbum.companyId;
        const parentBlog = await prisma.blog.findFirst({
          where: { photoAlbumId: photoAlbum.id },
          select: { isPremium: true, price: true, currency: true },
        });
        if (parentBlog) {
          isPremium = Boolean(parentBlog.isPremium);
          price = parentBlog.price || 0;
          currency = parentBlog.currency || "KES";
        }
      }
    } else if (contentType === "PODCAST") {
      const podcast = await prisma.podcast.findUnique({
        where: { id: contentId! },
        select: { title: true, isPremium: true, price: true, currency: true, companyId: true },
      });
      if (podcast) {
        title = podcast.title;
        isPremium = Boolean(podcast.isPremium);
        price = podcast.price || 0;
        currency = podcast.currency || "KES";
        companyId = podcast.companyId;
      }
    } else if (contentType === "CONTENT") {
      const content = await prisma.content.findUnique({
        where: { id: contentId! },
      });
      if (content) {
        title = content.title;
        companyId = content.companyId;
      }
    } else if (contentType === "LISTING" || contentType === "PRODUCT") {
      const listing = await prisma.marketplaceListings.findUnique({
        where: { id: contentId! },
        select: { name: true, finalPrice: true, sellingPrice: true, companyId: true },
      });
      if (listing) {
        title = listing.name;
        price = listing.finalPrice ?? listing.sellingPrice ?? 0;
        isPremium = price > 0;
        companyId = listing.companyId;
      }
    }

    // 2. Admin & Staff Bypass for their own company's content
    if (userId && companyId && userCompanyId === companyId) {
      if (userRole === "ADMIN" || userRole === "SUPER_ADMIN" || userRole === "STAFF" || userRole === "WRITER") {
        return NextResponse.json({
          hasAccess: true,
          isPremium,
          price,
          currency,
          isAdminBypass: true,
          title,
          content: blogContent,
          blocks: blogBlocks,
        });
      }
    }

    // An article readers cannot open must not be readable here by id either.
    if (!blogOpen) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    if (membersOnly && !userId) {
      return NextResponse.json({ hasAccess: false, isPremium, price, currency, title, requiresLogin: true });
    }

    // 3. If content is free, access is automatically granted
    if (!isPremium || price <= 0) {
      return NextResponse.json({
        hasAccess: true,
        isPremium: false,
        price: 0,
        currency,
        title,
        content: blogContent,
        blocks: blogBlocks,
      });
    }

    // 4. Check ContentAccess records (only using authenticated session identity)
    const orConditions: any[] = [];
    if (userId) {
      orConditions.push({ userId }, { consumerId: userId });
    }
    if (userEmail) {
      orConditions.push({ customerId: userEmail });
    }

    if (orConditions.length === 0) {
      return NextResponse.json({
        hasAccess: false,
        isPremium: true,
        price,
        currency,
        title,
        requiresLogin: true,
      });
    }

    // Look for exact match or generic contentType match for this content
    const accessRecord = await prisma.contentAccess.findFirst({
      where: {
        contentId: contentId!,
        paymentStatus: "COMPLETED",
        OR: orConditions,
      },
    });

    let granted = Boolean(accessRecord);
    let grantedBySubscription = false;
    let subscriptionPlan: string | undefined;

    if (!granted && companyId) {
      const subResult = await hasActiveMediaSubscription(companyId, {
        userId,
        userEmail,
      });
      if (subResult.active) {
        granted = true;
        grantedBySubscription = true;
        subscriptionPlan = subResult.planName;
      }
    }

    return NextResponse.json({
      hasAccess: granted,
      isPremium: true,
      price,
      currency,
      title,
      grantedBySubscription,
      subscriptionPlan,
      purchasedAt: accessRecord?.createdAt || null,
      accessId: accessRecord?.id || null,
      ...(granted ? { content: blogContent, blocks: blogBlocks } : {}),
    });
  } catch (error: any) {
    console.error("[ContentAccess] Error verifying access:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
