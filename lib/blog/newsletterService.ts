/**
 * lib/blog/newsletterService.ts
 *
 * Newsletter & Audience Subscription Service for SalesmanPro.
 * - Links subscribers to existing Client / Consumer identities without duplicating
 * - Records explicit consent timestamps & sources
 * - Provides token-based unsubscribe
 * - Dispatches campaigns via unified EmailService
 */

import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { z } from "zod";
import { EmailService } from "@/lib/email/emailService";
import { resolveStoreBaseUrl } from "./links";

export async function subscribeToNewsletter(params: {
  companyId: string;
  email: string;
  name?: string | null;
  phone?: string | null;
  tags?: string[];
  preferences?: Record<string, any>;
  consentSource?: string;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!z.string().email().max(254).safeParse(normalizedEmail).success) {
    throw new Error("Enter a valid email address");
  }

  // Link to existing Client/Consumer via User email without creating duplicate customer records
  let existingCustomerId: string | null = null;
  try {
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existingUser) {
      const [client, consumer] = await Promise.all([
        prisma.client.findFirst({
          where: { companyId: params.companyId, userId: existingUser.id },
          select: { id: true },
        }),
        prisma.consumer.findFirst({
          where: { userId: existingUser.id },
          select: { id: true },
        }),
      ]);
      existingCustomerId = client?.id || consumer?.id || existingUser.id;
    }
  } catch {
    // Non-fatal
  }

  const unsubscribeToken = crypto.randomBytes(24).toString("hex");
  const now = new Date();

  const subscriber = await prisma.newsletterSubscriber.upsert({
    where: {
      companyId_email: {
        companyId: params.companyId,
        email: normalizedEmail,
      },
    },
    create: {
      companyId: params.companyId,
      email: normalizedEmail,
      name: params.name || null,
      phone: params.phone || null,
      customerId: existingCustomerId,
      status: "ACTIVE",
      tags: Array.isArray(params.tags) ? params.tags : [],
      preferences: params.preferences || { frequency: "WEEKLY", channels: ["EMAIL"] },
      consentRecordedAt: now,
      consentSource: params.consentSource || "website_form",
      unsubscribeToken,
    },
    update: {
      status: "ACTIVE",
      ...(params.name ? { name: params.name } : {}),
      ...(params.phone ? { phone: params.phone } : {}),
      ...(existingCustomerId ? { customerId: existingCustomerId } : {}),
      ...(params.preferences ? { preferences: params.preferences } : {}),
      consentRecordedAt: now,
      consentSource: params.consentSource || "website_form",
    },
  });

  return subscriber;
}

export async function unsubscribeByToken(token: string) {
  const subscriber = await prisma.newsletterSubscriber.findUnique({
    where: { unsubscribeToken: token },
  });
  if (!subscriber) {
    throw new Error("Invalid unsubscribe token");
  }

  return prisma.newsletterSubscriber.update({
    where: { id: subscriber.id },
    data: { status: "UNSUBSCRIBED" },
  });
}

export class NoSubscribersError extends Error {
  constructor() {
    super("There are no active subscribers to send this to");
  }
}

export async function sendNewsletterCampaign(params: {
  companyId: string;
  subject: string;
  previewText?: string;
  htmlContent: string;
  blogId?: string;
  segmentTags?: string[];
  createdById?: string;
}) {
  const where: any = {
    companyId: params.companyId,
    status: "ACTIVE",
  };
  if (params.segmentTags && params.segmentTags.length > 0) {
    where.tags = { hasSome: params.segmentTags };
  }

  const [subscribers, company] = await Promise.all([
    prisma.newsletterSubscriber.findMany({
      where,
      select: { id: true, email: true, name: true, unsubscribeToken: true },
    }),
    prisma.company.findUnique({ where: { id: params.companyId }, select: { slug: true, domain: true } }),
  ]);
  if (subscribers.length === 0) {
    throw new NoSubscribersError();
  }
  const slug = company?.slug || params.companyId;
  const unsubscribeBase = `${resolveStoreBaseUrl({ slug, domain: company?.domain })}/api/site/${encodeURIComponent(slug)}/newsletter/unsubscribe`;

  const campaign = await prisma.newsletterCampaign.create({
    data: {
      companyId: params.companyId,
      blogId: params.blogId || null,
      subject: params.subject,
      previewText: params.previewText || null,
      htmlContent: params.htmlContent,
      segmentTags: params.segmentTags || [],
      channels: ["EMAIL"],
      status: "SENDING",
      recipientCount: subscribers.length,
      createdById: params.createdById || null,
    },
  });

  let deliveredCount = 0;
  let failedCount = 0;

  for (const sub of subscribers) {
    try {
      const sendRes = await EmailService.sendEmail({
        tenantType: "STORE",
        companyId: params.companyId,
        category: "MARKETING",
        billingCategory: "NEWSLETTER",
        template: "CUSTOM_NEWSLETTER" as any,
        recipient: sub.email,
        data: {
          subject: params.subject,
          previewText: params.previewText,
          htmlContent: params.htmlContent,
          recipientName: sub.name || "Reader",
          unsubscribeToken: sub.unsubscribeToken,
          unsubscribeUrl: `${unsubscribeBase}?token=${encodeURIComponent(sub.unsubscribeToken)}`,
        },
        async: true,
      });
      if (sendRes.success) deliveredCount++;
      else failedCount++;
    } catch {
      failedCount++;
    }
  }

  const finalized = await prisma.newsletterCampaign.update({
    where: { id: campaign.id },
    data: {
      status: failedCount > 0 && deliveredCount === 0 ? "FAILED" : "SENT",
      sentAt: new Date(),
      deliveredCount,
      failedCount,
    },
  });

  return finalized;
}

