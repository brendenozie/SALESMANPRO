/**
 * lib/email/emailService.ts
 *
 * Central Unified Server-Side Email Service for SalesmanPro, Ghuba, and Stores.
 * Handles validation, context resolution, template rendering, provider execution,
 * queuing, and durable delivery logging.
 */

import prisma from "@/server/db/prismadb";
import redis, { isRedisAvailable } from "@/lib/redis";
import {
  DecryptedEmailCredentials,
  EmailProviderType,
  EmailSendResult,
  SendEmailOptions,
  EmailTenantType,
} from "./types";
import { resolveEmailContext } from "./contextResolver";
import { renderEmailTemplate } from "./templates/renderer";
import { ProviderFactory } from "./providers/providerFactory";
import { enqueueEmailJob, EmailJobData } from "./queue/emailQueue";
import { decryptEmailSecret, validateSmtpHostWithDns } from "./security";
import {
  isEmailSuppressed,
  checkTenantSendEligibility,
} from "./suppressionAndQuota";
import { EmailUsageEngine } from "./usage/emailUsageEngine";
import crypto from "crypto";

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60; // 24 hours
const localIdempotencyCache = new Map<string, number>();

async function claimEmailIdempotencyKey(key: string): Promise<boolean> {
  const redisKey = `email:idemp:${key}`;

  if (isRedisAvailable()) {
    try {
      const res = await redis.set(redisKey, "1", "EX", IDEMPOTENCY_TTL_SECONDS, "NX");
      return res === "OK";
    } catch {
      // Fall through to local in-process cache if Redis command fails
    }
  }

  const now = Date.now();
  for (const [k, exp] of localIdempotencyCache.entries()) {
    if (exp <= now) localIdempotencyCache.delete(k);
  }
  if (localIdempotencyCache.has(key)) {
    return false;
  }
  localIdempotencyCache.set(key, now + IDEMPOTENCY_TTL_SECONDS * 1000);
  return true;
}

async function releaseEmailIdempotencyKey(key: string): Promise<void> {
  localIdempotencyCache.delete(key);
  if (isRedisAvailable()) {
    try {
      await redis.del(`email:idemp:${key}`);
    } catch {
      // ignore
    }
  }
}

export class EmailService {
  /**
   * Main entry point for sending emails in SalesmanPro.
   */
  static async sendEmail(options: SendEmailOptions): Promise<EmailSendResult> {
    const {
      tenantType,
      companyId,
      locationId,
      identityId,
      category = "TRANSACTIONAL",
      billingCategory,
      template,
      recipient,
      cc,
      bcc,
      data,
      replyTo,
      headers,
      attachments,
      idempotencyKey,
    } = options;

    if (!recipient || !recipient.includes("@")) {
      throw new Error(`Invalid email recipient: ${recipient}`);
    }

    // 0a. Global & Tenant Suppression List Check (Hard Bounces, Complaints, Unsubscribes)
    const suppression = await isEmailSuppressed(recipient, companyId);
    if (suppression.suppressed) {
      return {
        success: false,
        provider: "SMTP",
        error: `Recipient is suppressed (${suppression.reason}). Delivery blocked to protect sender reputation.`,
      };
    }

    // 0b. Tenant Quota & Circuit Breaker Check (for STORE traffic)
    if (tenantType === "STORE" && companyId) {
      const eligibility = await checkTenantSendEligibility({ companyId, category });
      if (!eligibility.allowed) {
        return {
          success: false,
          provider: "SMTP",
          error: eligibility.reason || "Tenant email sending is currently restricted.",
        };
      }
    }

    // 0c. Idempotency guard (protects BOTH async and sync/broadcast retry paths)
    if (idempotencyKey) {
      const claimed = await claimEmailIdempotencyKey(idempotencyKey);
      if (!claimed) {
        return {
          success: true,
          provider: "SMTP",
          messageId: `dedup_${idempotencyKey}`,
          deduplicated: true,
        };
      }
    }

    // 1. Authoritatively resolve email context & credentials
    const context = await resolveEmailContext(tenantType, companyId, identityId);

    // 1b. Centralized Email Usage & Credit Reservation (for STORE traffic)
    let reservationId: string | undefined;
    let billingTreatment: string | undefined;
    if (tenantType === "STORE" && companyId) {
      const usageIdempKey =
        idempotencyKey ||
        `email_${companyId}_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
      const reservation = await EmailUsageEngine.reserveEmailCredit({
        companyId,
        locationId,
        recipient,
        template,
        category,
        billingCategory,
        idempotencyKey: usageIdempKey,
        provider: context.providerType,
      });

      if (!reservation.allowed) {
        if (idempotencyKey) {
          await releaseEmailIdempotencyKey(idempotencyKey);
        }

        let heldJobId: string | undefined;
        if (reservation.code === "INSUFFICIENT_EMAIL_CREDITS") {
          const held = await EmailUsageEngine.holdExhaustedEmailJob({
            companyId,
            recipient,
            category: reservation.billingCategory,
            template,
            payload: {
              tenantType,
              companyId,
              locationId,
              identityId,
              category,
              billingCategory: reservation.billingCategory,
              template,
              recipient,
              cc,
              bcc,
              data,
              replyTo,
              headers,
            },
            idempotencyKey: `held_${usageIdempKey}`,
            reason: reservation.code,
          }).catch(() => null);
          heldJobId = held?.id;
        }

        return {
          success: false,
          provider: context.providerType,
          error:
            reservation.error ||
            "Email credits exhausted. Purchase a top-up package to continue sending.",
          billingCode: reservation.code,
          heldJobId,
        };
      }

      if (reservation.deduplicated) {
        return {
          success: true,
          provider: context.providerType,
          messageId: `dedup_${usageIdempKey}`,
          deduplicated: true,
          billingTreatment: reservation.billingTreatment,
        };
      }

      reservationId = reservation.reservationId;
      billingTreatment = reservation.billingTreatment;
    }

    // 2. Render localized, brand-aware HTML and plain text
    const rendered = renderEmailTemplate(template, data, context.branding);

    // 3. Create durable delivery log entry in database
    const deliveryLog = await prisma.emailDeliveryLog.create({
      data: {
        scope: tenantType,
        companyId: companyId || null,
        identityId: identityId || null,
        category,
        recipient,
        template,
        provider: context.providerType,
        fromAddress: context.sender.fromEmail,
        status: options.async === false ? "PROCESSING" : "QUEUED",
        attempts: 0,
        metadata: {
          brandName: context.branding.brandName,
          isCustomStoreProvider: context.isCustomStoreProvider,
          subject: rendered.subject,
          ...(reservationId ? { reservationId } : {}),
          ...(billingTreatment ? { billingTreatment } : {}),
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      },
    });

    const jobData: EmailJobData = {
      logId: deliveryLog.id,
      tenantType,
      companyId,
      locationId,
      identityId,
      category,
      billingCategory,
      reservationId,
      template,
      recipient,
      cc,
      bcc,
      data,
      replyTo,
      headers,
      attachments,
      idempotencyKey,
    };

    // 4. If asynchronous (default), attempt to enqueue via BullMQ
    if (options.async !== false) {
      const enqueued = await enqueueEmailJob(jobData, idempotencyKey);
      if (enqueued) {
        return {
          success: true,
          provider: context.providerType,
          messageId: `queued_${deliveryLog.id}`,
          billingTreatment,
        };
      }
      // If queueing failed (e.g. Redis unavailable), seamlessly process inline as fallback
      console.warn("[EmailService] Enqueue fallback: processing email inline.");
    }

    // 5. Synchronous / Immediate execution path
    const result = await this.executeSend(jobData, deliveryLog.id);
    if (!result.success && idempotencyKey) {
      // Release lock on hard failure so explicit retries can succeed
      await releaseEmailIdempotencyKey(idempotencyKey);
    }
    return {
      ...result,
      billingTreatment,
    };
  }

  /**
   * Internal execution handler used both by synchronous sends and BullMQ worker jobs.
   */
  static async executeSend(
    jobData: EmailJobData,
    existingLogId?: string
  ): Promise<EmailSendResult> {
    const {
      tenantType,
      companyId,
      identityId,
      reservationId,
      template,
      recipient,
      cc,
      bcc,
      data,
      replyTo,
      headers,
      attachments,
      logId,
    } = jobData;
    const targetLogId = existingLogId || logId;

    try {
      // Resolve context & provider (now properly honoring identityId)
      const context = await resolveEmailContext(tenantType, companyId, identityId);
      const rendered = renderEmailTemplate(template, data, context.branding);
      const provider = ProviderFactory.createProvider(
        context.providerType,
        context.credentials
      );

      // Execute provider dispatch
      const result = await provider.send({
        to: recipient,
        cc,
        bcc,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        sender: context.sender,
        replyTo: replyTo || context.sender.replyTo,
        headers,
        attachments,
      });

      // Reconcile credit reservation against provider acceptance/rejection
      if (reservationId) {
        await EmailUsageEngine.reconcileEmailSend(reservationId, {
          success: result.success,
          provider: context.providerType,
          providerMessageId: result.messageId || null,
          deliveryLogId: targetLogId || null,
          error: result.error || null,
        }).catch((err) => {
          console.error("[EmailService] Failed to reconcile email reservation:", err);
        });
      }

      // Update delivery log
      if (targetLogId) {
        await prisma.emailDeliveryLog.update({
          where: { id: targetLogId },
          data: {
            status: result.success ? "SENT" : "FAILED",
            providerMessageId: result.messageId || null,
            error: result.error || null,
            attempts: { increment: 1 },
            sentAt: result.success ? new Date() : null,
          },
        }).catch((err) => {
          console.error("[EmailService] Failed to update delivery log:", err);
        });
      }

      return result;
    } catch (err: any) {
      console.error("[EmailService] Unexpected send failure:", err.message);

      // Release reserved credit so user is never charged on unexpected failure
      if (reservationId) {
        await EmailUsageEngine.reconcileEmailSend(reservationId, {
          success: false,
          deliveryLogId: targetLogId || null,
          error: err.message || "Unknown error during email dispatch",
        }).catch(() => {});
      }

      if (targetLogId) {
        await prisma.emailDeliveryLog.update({
          where: { id: targetLogId },
          data: {
            status: "FAILED",
            error: err.message || "Unknown error during email dispatch",
            attempts: { increment: 1 },
          },
        }).catch(() => { });
      }

      return {
        success: false,
        provider: "SMTP",
        error: err.message,
      };
    }
  }

  /**
   * Verifies a stored EmailConfiguration's provider connectivity/credentials
   * and persists its verification status in MongoDB.
   */
  static async verifyConfiguration(
    configId: string
  ): Promise<{ success: boolean; error?: string }> {
    const config = await prisma.emailConfiguration.findUnique({
      where: { id: configId },
    });

    if (!config) {
      return { success: false, error: "Email configuration not found" };
    }

    try {
      const providerType = config.provider as EmailProviderType;

      if (providerType === "SMTP") {
        if (!config.host) {
          throw new Error("SMTP host is missing");
        }
        const dnsCheck = await validateSmtpHostWithDns(config.host);
        if (!dnsCheck.valid) {
          throw new Error(dnsCheck.reason || "SMTP host failed security validation");
        }
      }

      const credentials: DecryptedEmailCredentials = {
        host: config.host || undefined,
        port: config.port || undefined,
        secure: config.secure ?? undefined,
        username:
          decryptEmailSecret({
            value: config.usernameEncrypted,
            iv: config.usernameIv,
            tag: config.usernameTag,
          }) || undefined,
        password:
          decryptEmailSecret({
            value: config.passwordEncrypted,
            iv: config.passwordIv,
            tag: config.passwordTag,
          }) || undefined,
        apiKey:
          decryptEmailSecret({
            value: config.apiKeyEncrypted,
            iv: config.apiKeyIv,
            tag: config.apiKeyTag,
          }) || undefined,
      };

      const provider = ProviderFactory.createProvider(providerType, credentials);
      const verification = await provider.verifyConnection();

      await prisma.emailConfiguration.update({
        where: { id: config.id },
        data: {
          verified: verification.success,
          verificationStatus: verification.success ? "VERIFIED" : "FAILED",
          lastVerifiedAt: verification.success ? new Date() : config.lastVerifiedAt,
          lastError: verification.success ? null : verification.error || "Verification failed",
        },
      });

      return verification;
    } catch (err: any) {
      const errorMsg = err?.message || "Failed to verify email configuration";
      await prisma.emailConfiguration
        .update({
          where: { id: config.id },
          data: {
            verified: false,
            verificationStatus: "FAILED",
            lastError: errorMsg,
          },
        })
        .catch(() => { });

      return { success: false, error: errorMsg };
    }
  }

  /**
   * Sends a test email to verify a store or platform configuration.
   */
  static async sendTestEmail(params: {
    tenantType: EmailTenantType;
    companyId?: string;
    toEmail: string;
  }): Promise<EmailSendResult> {
    return this.sendEmail({
      tenantType: params.tenantType,
      companyId: params.companyId,
      template: "TEST_EMAIL",
      recipient: params.toEmail,
      data: {
        provider: "ACTIVE_PROVIDER",
        timestamp: new Date().toISOString(),
      },
      async: false, // Must be synchronous for instant test feedback
    });
  }
}
