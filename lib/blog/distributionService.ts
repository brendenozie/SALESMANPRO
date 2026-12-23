/**
 * lib/blog/distributionService.ts
 *
 * Decoupled Social Media Distribution Service for Blog Articles.
 * Website publishing and social distribution are strictly independent:
 * - Tracks each platform destination via SocialPublication
 * - Supports channel-specific captions, hashtags, and media
 * - Supports independent retry of failed destinations
 * - Provides manual share URLs when automated API credentials are not connected
 */

import prisma from "@/server/db/prismadb";
import { SocialPlatform } from "@prisma/client";
import { socialService } from "@/lib/social/socialService";
import { socialJobQueue } from "@/lib/social/queue/socialQueue";

export interface DistributeBlogInput {
  blogId: string;
  companyId: string;
  userId?: string;
  platforms: SocialPlatform[];
  customMessage?: string;
  hashtags?: string[];
  scheduledAt?: Date | string | null;
  articleUrl: string;
}

export async function distributeBlogToSocial(input: DistributeBlogInput) {
  const { blogId, companyId, platforms, customMessage, hashtags, scheduledAt, articleUrl } = input;

  const blog = await prisma.blog.findFirst({
    where: { id: blogId, companyId, isDeleted: false },
  });

  if (!blog) {
    throw new Error("Article not found in tenant scope");
  }
  const isLive = blog.status === "PUBLISHED" || blog.status === "UPDATED";
  if (!isLive && !(scheduledAt && (blog.status === "APPROVED" || blog.status === "SCHEDULED"))) {
    throw new Error("Publish the article first. A post shared now would link to a page readers cannot open.");
  }

  const caption =
    customMessage?.trim() ||
    `${blog.title}\n\n${blog.excerpt || ""}`.trim();

  const resolvedHashtags = hashtags?.length ? hashtags : blog.tags || [];
  const mediaUrls = blog.coverImage ? [blog.coverImage] : [];
  const schedDate = scheduledAt ? new Date(scheduledAt) : null;

  // Create SocialMediaPost linked to blogId
  const socialPost = await prisma.socialMediaPost.create({
    data: {
      companyId,
      blogId: blog.id,
      title: blog.title,
      content: caption,
      hashtags: resolvedHashtags,
      targetPlatforms: platforms,
      contentType: blog.coverImage ? "IMAGE" : "TEXT",
      status: schedDate ? "SCHEDULED" : "PUBLISHING",
      mediaUrls,
      linkUrl: articleUrl,
      scheduledAt: schedDate,
      isApproved: true,
      approvedByUserId: input.userId || null,
    },
  });

  // Find connected accounts for requested platforms
  const connectedAccounts = await prisma.socialAccount.findMany({
    where: {
      companyId,
      platform: { in: platforms },
      status: "CONNECTED",
    },
  });

  const accountByPlatform = new Map(connectedAccounts.map((a) => [a.platform, a]));
  const destinationResults: Array<{
    platform: SocialPlatform;
    status: string;
    publicationId?: string;
    shareUrl?: string;
    error?: string;
  }> = [];

  for (const platform of platforms) {
    if (platform === "TIKTOK" || platform === "YOUTUBE") {
      destinationResults.push({
        platform,
        status: "UNSUPPORTED_MEDIA",
        error: `${platform} requires video media; article image/text distribution is not supported.`,
      });
      continue;
    }

    const account = accountByPlatform.get(platform);
    if (!account) {
      // Provide clean manual share workflow when OAuth account is not connected
      const encodedUrl = encodeURIComponent(articleUrl);
      const encodedTitle = encodeURIComponent(blog.title);
      const manualUrls: Partial<Record<SocialPlatform, string>> = {
        FACEBOOK: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
        LINKEDIN: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
        X: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
        WHATSAPP: `https://wa.me/?text=${encodeURIComponent(`${blog.title} ${articleUrl}`)}`,
      };
      destinationResults.push({
        platform,
        status: "MANUAL_REQUIRED",
        shareUrl: manualUrls[platform],
        error: `No connected ${platform} account. Use manual share link or connect ${platform} OAuth.`,
      });
      continue;
    }

    const publication = await prisma.socialPublication.create({
      data: {
        companyId,
        postId: socialPost.id,
        socialAccountId: account.id,
        platform,
        status: schedDate ? "SCHEDULED" : "PUBLISHING",
        scheduledAt: schedDate,
      },
    });

    destinationResults.push({
      platform,
      status: publication.status,
      publicationId: publication.id,
    });
  }

  // If immediate publish and at least one connected account exists, execute via socialService
  const hasConnectedPublications = destinationResults.some((d) => d.publicationId);
  let publishSummary: any = null;
  if (!schedDate && hasConnectedPublications) {
    publishSummary = await socialService.publishNow(companyId, socialPost.id);
  } else if (schedDate && hasConnectedPublications) {
    const delayMs = Math.max(0, schedDate.getTime() - Date.now());
    await socialJobQueue.add(
      "PUBLISH_SCHEDULED_POST",
      { companyId, postId: socialPost.id },
      { delay: delayMs, jobId: `post_${socialPost.id}` }
    );
  } else {
    const hasManual = destinationResults.some((d) => d.status === "MANUAL_REQUIRED");
    await prisma.socialMediaPost.update({
      where: { id: socialPost.id },
      data: { status: hasManual ? "READY" : "FAILED" },
    });
  }

  await prisma.blogAuditLog.create({
    data: {
      blogId: blog.id,
      companyId,
      actorId: input.userId || null,
      action: "DISTRIBUTED",
      details: {
        socialPostId: socialPost.id,
        platforms,
        destinationResults,
      },
    },
  });

  return {
    socialPostId: socialPost.id,
    destinations: destinationResults,
    publishSummary,
  };
}

