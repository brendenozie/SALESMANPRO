/**
 * lib/blog/comments.ts
 *
 * Reader comments: which ones wait for a moderator, and who is told about them.
 */
import prisma from "@/server/db/prismadb";
import { EmailService } from "@/lib/email/emailService";
import { NotificationService } from "@/lib/notifications/notificationService";
import { resolveStoreBaseUrl } from "./links";
import { escapeHtmlText } from "./sanitize";

/** NONE: publish at once. GUESTS: hold comments from people who are not signed in. ALL: hold every comment. */
export const COMMENT_POLICIES = ["NONE", "GUESTS", "ALL"] as const;
export type CommentPolicy = (typeof COMMENT_POLICIES)[number];

export async function getCommentPolicy(companyId: string): Promise<CommentPolicy> {
  const settings = await prisma.companySettings.findUnique({
    where: { companyId },
    select: { blogCommentPolicy: true },
  });
  const value = settings?.blogCommentPolicy as CommentPolicy;
  return COMMENT_POLICIES.includes(value) ? value : "GUESTS";
}

export async function setCommentPolicy(companyId: string, policy: CommentPolicy) {
  await prisma.companySettings.upsert({
    where: { companyId },
    create: { companyId, blogCommentPolicy: policy },
    update: { blogCommentPolicy: policy },
  });
}

export function initialCommentStatus(opts: {
  policy: CommentPolicy;
  signedIn: boolean;
  content: string;
  trapFilled: boolean;
}): "APPROVED" | "PENDING" | "SPAM" {
  if (opts.trapFilled) return "SPAM";
  const links = (opts.content.match(/https?:\/\/|www\./gi) || []).length;
  if (links > 2 || opts.policy === "ALL") return "PENDING";
  return opts.policy === "GUESTS" && !opts.signedIn ? "PENDING" : "APPROVED";
}

/** Tells the person who was replied to. Call it only once the reply is visible to readers. */
export async function notifyCommentReply(commentId: string) {
  try {
    const reply = await prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        parent: { select: { userId: true, authorEmail: true, authorName: true } },
        blog: { select: { id: true, title: true, slug: true, companyId: true, company: { select: { slug: true, domain: true } } } },
      },
    });
    if (!reply?.parent || reply.status !== "APPROVED") return;
    const { parent, blog } = reply;
    const from = reply.authorName || "A reader";
    const url = `${resolveStoreBaseUrl(blog.company)}/blog/listings/${blog.slug || blog.id}`;

    if (parent.userId) {
      if (parent.userId === reply.userId) return;
      await NotificationService.publishEvent({
        eventType: "BLOG_COMMENT_REPLY",
        severity: "INFO",
        scope: "STORE",
        companyId: blog.companyId,
        title: `New reply on "${blog.title}"`,
        message: `${from} replied: ${reply.content.slice(0, 140)}`,
        actionUrl: url,
        resourceType: "comment",
        resourceId: reply.id,
        actorId: reply.userId || undefined,
        recipientPolicy: { type: "SPECIFIC_USERS", userIds: [parent.userId] },
        channels: ["IN_APP", "EMAIL"],
        idempotencyKey: `blog-reply:${reply.id}`,
      });
    } else if (parent.authorEmail && parent.authorEmail !== reply.authorEmail) {
      const esc = escapeHtmlText;
      await EmailService.sendEmail({
        tenantType: "STORE",
        companyId: blog.companyId,
        template: "CUSTOM_NEWSLETTER",
        recipient: parent.authorEmail,
        data: {
          subject: `New reply to your comment on "${blog.title}"`,
          htmlContent: `<p>Hi ${esc(parent.authorName || "there")},</p><p><strong>${esc(from)}</strong> replied to your comment on <a href="${esc(url)}">${esc(blog.title)}</a>:</p><blockquote>${esc(reply.content)}</blockquote>`,
        },
        idempotencyKey: `blog-reply-email:${reply.id}`,
      });
    }
  } catch (err) {
    console.warn("[BLOG_COMMENT_NOTIFY_WARN]", err);
  }
}
