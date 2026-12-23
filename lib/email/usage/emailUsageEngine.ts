/**
 * lib/email/usage/emailUsageEngine.ts
 *
 * Centralized, atomic Email Usage & Credit Engine for SalesmanPro.
 *
 * Responsibilities:
 * - Loads/seeds global EmailUsagePolicy (100 free/year, end-of-month paid expiry defaults)
 * - Auto-provisions per-store EmailUsageAccount with period resets & FIFO lot expiry
 * - Atomically reserves credits before provider dispatch (free allowance first, then earliest-expiring paid lot)
 * - Reconciles reservations on provider acceptance (CONSUMED) or releases on failure/rejection (RELEASED)
 * - Prevents double-charging via deterministic unique idempotencyKey
 * - Issues paid credits ONLY after verified payment confirmation (webhook-driven)
 * - Supports auditable Super Admin adjustments and held-job preservation/retry
 */

import prisma from "@/server/db/prismadb";
import crypto from "crypto";
import {
  BillingTreatment,
  computeCreditExpiryDate,
  computeFreePeriodBounds,
  DEFAULT_CATEGORY_POLICIES,
  DEFAULT_EMAIL_PACKAGES,
  EmailBillingCategory,
  EmailCategoryPolicyAction,
  FreeResetFrequency,
  PaidExpiryMode,
  ReserveEmailCreditParams,
  ReserveEmailCreditResult,
  resolveEmailBillingCategory,
} from "./types";
import { isUnset } from "@/lib/isUnset";

const TX_OPTIONS = { maxWait: 20000, timeout: 60000 };

export class EmailUsageEngine {
  /**
   * Loads the singleton EmailUsagePolicy, auto-seeding defaults if not yet present.
   */
  static async getPolicy() {
    let policy = await prisma.emailUsagePolicy.findUnique({
      where: { policyKey: "DEFAULT" },
    });

    if (!policy) {
      try {
        policy = await prisma.emailUsagePolicy.create({
          data: {
            policyKey: "DEFAULT",
            monetizationEnabled: true,
            defaultFreeAllowance: 100,
            freeAllowanceResetFrequency: "YEARLY",
            freeAllowanceExpires: true,
            defaultPaidExpiryMode: "END_OF_MONTH",
            defaultPaidExpiryDays: null,
            categoryPolicies: DEFAULT_CATEGORY_POLICIES as any,
            warningThresholds: [80, 90, 100],
            lowPaidCreditThreshold: 50,
            defaultDailySendLimit: 500,
            defaultMonthlySendLimit: 10000,
          },
        });
      } catch {
        policy = await prisma.emailUsagePolicy.findUnique({
          where: { policyKey: "DEFAULT" },
        });
      }
    }

    const storedPolicies =
      (policy?.categoryPolicies as Record<string, EmailCategoryPolicyAction> | null) || {};
    const mergedCategoryPolicies: Record<EmailBillingCategory, EmailCategoryPolicyAction> = {
      ...DEFAULT_CATEGORY_POLICIES,
      ...storedPolicies,
    };

    return {
      ...policy!,
      categoryPolicies: mergedCategoryPolicies,
      freeAllowanceResetFrequency: (policy?.freeAllowanceResetFrequency ||
        "YEARLY") as FreeResetFrequency,
      defaultPaidExpiryMode: (policy?.defaultPaidExpiryMode ||
        "END_OF_MONTH") as PaidExpiryMode,
    };
  }

  /**
   * Updates the singleton EmailUsagePolicy (Super Admin).
   */
  static async updatePolicy(
    updates: Partial<{
      monetizationEnabled: boolean;
      defaultFreeAllowance: number;
      freeAllowanceResetFrequency: FreeResetFrequency;
      freeAllowanceExpires: boolean;
      defaultPaidExpiryMode: PaidExpiryMode;
      defaultPaidExpiryDays: number | null;
      categoryPolicies: Record<string, EmailCategoryPolicyAction>;
      warningThresholds: number[];
      lowPaidCreditThreshold: number;
      defaultDailySendLimit: number;
      defaultMonthlySendLimit: number;
    }>,
    adminUserId: string
  ) {
    const existing = await this.getPolicy();
    const mergedCategories = updates.categoryPolicies
      ? { ...existing.categoryPolicies, ...updates.categoryPolicies }
      : existing.categoryPolicies;

    return prisma.emailUsagePolicy.update({
      where: { policyKey: "DEFAULT" },
      data: {
        ...(updates.monetizationEnabled !== undefined
          ? { monetizationEnabled: updates.monetizationEnabled }
          : {}),
        ...(updates.defaultFreeAllowance !== undefined
          ? { defaultFreeAllowance: Math.max(0, Math.floor(updates.defaultFreeAllowance)) }
          : {}),
        ...(updates.freeAllowanceResetFrequency !== undefined
          ? { freeAllowanceResetFrequency: updates.freeAllowanceResetFrequency }
          : {}),
        ...(updates.freeAllowanceExpires !== undefined
          ? { freeAllowanceExpires: updates.freeAllowanceExpires }
          : {}),
        ...(updates.defaultPaidExpiryMode !== undefined
          ? { defaultPaidExpiryMode: updates.defaultPaidExpiryMode }
          : {}),
        ...(updates.defaultPaidExpiryDays !== undefined
          ? { defaultPaidExpiryDays: updates.defaultPaidExpiryDays }
          : {}),
        categoryPolicies: mergedCategories as any,
        ...(updates.warningThresholds !== undefined
          ? { warningThresholds: updates.warningThresholds }
          : {}),
        ...(updates.lowPaidCreditThreshold !== undefined
          ? { lowPaidCreditThreshold: Math.max(0, Math.floor(updates.lowPaidCreditThreshold)) }
          : {}),
        ...(updates.defaultDailySendLimit !== undefined
          ? { defaultDailySendLimit: Math.max(1, Math.floor(updates.defaultDailySendLimit)) }
          : {}),
        ...(updates.defaultMonthlySendLimit !== undefined
          ? { defaultMonthlySendLimit: Math.max(1, Math.floor(updates.defaultMonthlySendLimit)) }
          : {}),
        updatedBy: adminUserId,
      },
    });
  }

  /**
   * Auto-seeds default top-up packages if none exist in the database.
   */
  static async ensureDefaultPackages() {
    const count = await prisma.emailCreditPackage.count();
    if (count > 0) return;

    for (const pkg of DEFAULT_EMAIL_PACKAGES) {
      await prisma.emailCreditPackage
        .upsert({
          where: { slug: pkg.slug },
          update: {},
          create: {
            ...pkg,
            version: 1,
            versionHistory: [
              {
                version: 1,
                name: pkg.name,
                emailCredits: pkg.emailCredits,
                price: pkg.price,
                currency: pkg.currency,
                expiryMode: pkg.expiryMode,
                expiryDays: pkg.expiryDays ?? null,
                updatedAt: new Date().toISOString(),
                updatedBy: "SYSTEM_SEED",
              },
            ],
          },
        })
        .catch(() => {});
    }
  }

  /**
   * Returns active top-up packages available to a specific store (global + store-specific custom packages).
   */
  static async getAvailablePackages(companyId?: string) {
    await this.ensureDefaultPackages();
    return prisma.emailCreditPackage.findMany({
      where: {
        isActive: true,
        OR: companyId
          ? [isUnset("targetCompanyId"), { targetCompanyId: companyId }]
          : [isUnset("targetCompanyId")],
      },
      orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
    });
  }

  /**
   * Gets or auto-provisions the EmailUsageAccount for a store (Company),
   * applying lazy free-period resets and lazy paid-lot expirations.
   */
  static async getOrCreateAccount(companyId: string, now: Date = new Date()) {
    const policy = await this.getPolicy();
    let account = await prisma.emailUsageAccount.findUnique({
      where: { companyId },
    });

    if (!account) {
      const bounds = computeFreePeriodBounds(policy.freeAllowanceResetFrequency, now);
      const initialFree = policy.defaultFreeAllowance;
      try {
        account = await prisma.$transaction(async (tx) => {
          const created = await tx.emailUsageAccount.create({
            data: {
              companyId,
              freeAllowanceTotal: initialFree,
              freeAllowanceUsed: 0,
              freePeriodStart: bounds.start,
              freePeriodEnd: bounds.end,
              paidCreditsBalance: 0,
              reservedCredits: 0,
            },
          });

          await tx.emailCreditTransaction.create({
            data: {
              companyId,
              accountId: created.id,
              type: "FREE_GRANT",
              status: "COMPLETED",
              creditsDelta: initialFree,
              balanceBefore: 0,
              balanceAfter: initialFree,
              gateway: "SYSTEM",
              reason: `Initial free email allowance (${policy.freeAllowanceResetFrequency})`,
              idempotencyKey: `email_free_init_${companyId}`,
            },
          });

          return created;
        }, TX_OPTIONS);
      } catch {
        account = await prisma.emailUsageAccount.findUnique({
          where: { companyId },
        });
      }
    }

    if (!account) {
      throw new Error(`Failed to provision EmailUsageAccount for company ${companyId}`);
    }

    // 1. Lazy free allowance period reset
    if (
      policy.freeAllowanceResetFrequency !== "NEVER" &&
      account.freePeriodEnd &&
      now > account.freePeriodEnd
    ) {
      const newBounds = computeFreePeriodBounds(policy.freeAllowanceResetFrequency, now);
      const nextAllowance = account.customFreeAllowance ?? policy.defaultFreeAllowance;
      const periodTag = newBounds.start.toISOString().slice(0, 10);
      const resetIdempKey = `email_free_reset_${companyId}_${periodTag}`;

      account = await prisma.$transaction(async (tx) => {
        const alreadyReset = await tx.emailCreditTransaction.findUnique({
          where: { idempotencyKey: resetIdempKey },
        });
        if (alreadyReset) {
          return (await tx.emailUsageAccount.findUnique({ where: { id: account!.id } }))!;
        }

        const prevFreeRemaining = Math.max(
          0,
          account!.freeAllowanceTotal - account!.freeAllowanceUsed
        );
        const carryOver = policy.freeAllowanceExpires ? 0 : prevFreeRemaining;
        const newTotal = nextAllowance + carryOver;

        const updated = await tx.emailUsageAccount.update({
          where: { id: account!.id },
          data: {
            freeAllowanceTotal: newTotal,
            freeAllowanceUsed: 0,
            freePeriodStart: newBounds.start,
            freePeriodEnd: newBounds.end,
            lastFreeWarningPct: 0,
          },
        });

        await tx.emailCreditTransaction.create({
          data: {
            companyId,
            accountId: updated.id,
            type: "FREE_RESET",
            status: "COMPLETED",
            creditsDelta: nextAllowance,
            balanceBefore: prevFreeRemaining + updated.paidCreditsBalance,
            balanceAfter: newTotal + updated.paidCreditsBalance,
            gateway: "SYSTEM",
            reason: `Periodic free allowance reset (${policy.freeAllowanceResetFrequency})`,
            idempotencyKey: resetIdempKey,
          },
        });

        return updated;
      }, TX_OPTIONS);
    }

    // 2. Lazy paid credit lot expiration
    const expiredLots = await prisma.emailCreditLot.findMany({
      where: {
        accountId: account.id,
        status: "ACTIVE",
        remainingCredits: { gt: 0 },
        expiresAt: { lte: now },
      },
    });

    if (expiredLots.length > 0) {
      account = await prisma.$transaction(async (tx) => {
        let totalExpired = 0;
        for (const lot of expiredLots) {
          const res = await tx.emailCreditLot.updateMany({
            where: { id: lot.id, status: "ACTIVE", remainingCredits: { gt: 0 } },
            data: { status: "EXPIRED", remainingCredits: 0 },
          });
          if (res.count === 1) {
            totalExpired += lot.remainingCredits;
          }
        }

        const fresh = (await tx.emailUsageAccount.findUnique({
          where: { id: account!.id },
        }))!;

        if (totalExpired > 0) {
          const newPaidBalance = Math.max(0, fresh.paidCreditsBalance - totalExpired);
          const updated = await tx.emailUsageAccount.update({
            where: { id: fresh.id },
            data: { paidCreditsBalance: newPaidBalance },
          });

          const freeRem = Math.max(0, updated.freeAllowanceTotal - updated.freeAllowanceUsed);
          await tx.emailCreditTransaction.create({
            data: {
              companyId,
              accountId: updated.id,
              type: "EXPIRY",
              status: "COMPLETED",
              creditsDelta: -totalExpired,
              balanceBefore: freeRem + fresh.paidCreditsBalance,
              balanceAfter: freeRem + newPaidBalance,
              gateway: "SYSTEM",
              reason: `Expired ${expiredLots.length} paid email credit lot(s)`,
              idempotencyKey: `email_expiry_${companyId}_${expiredLots.map((l) => l.id).sort().join("_")}`,
            },
          });

          return updated;
        }
        return fresh;
      }, TX_OPTIONS);
    }

    return account;
  }

  /**
   * Atomically reserves 1 email credit before provider dispatch (or marks as protected/exempt).
   * Concurrency-safe using MongoDB interactive transactions + conditional updateMany.
   */
  static async reserveEmailCredit(
    params: ReserveEmailCreditParams
  ): Promise<ReserveEmailCreditResult> {
    const {
      companyId,
      locationId,
      recipient,
      template,
      category,
      billingCategory: explicitBillingCategory,
      idempotencyKey,
      deliveryLogId,
      provider,
      metadata,
    } = params;

    const billingCategory = resolveEmailBillingCategory({
      category,
      template,
      billingCategory: explicitBillingCategory,
    });

    // 1. Idempotency check: prevent double charging on retries
    const existingTx = await prisma.emailUsageTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existingTx) {
      if (existingTx.status === "RESERVED" || existingTx.status === "CONSUMED") {
        return {
          allowed: true,
          deduplicated: true,
          reservationId: existingTx.id,
          billingCategory: (existingTx.category as EmailBillingCategory) || billingCategory,
          billingTreatment: existingTx.billingTreatment as BillingTreatment,
          creditsReserved: existingTx.creditsReserved,
        };
      }
      // If previously RELEASED or FAILED, generate a unique retry key for the ledger
    }

    const effectiveIdempKey = existingTx
      ? `${idempotencyKey}:retry:${crypto.randomBytes(4).toString("hex")}`
      : idempotencyKey;

    const policy = await this.getPolicy();
    const account = await this.getOrCreateAccount(companyId);

    // 2. Suspension check (blocks metered sends; protected auth/security remain protected unless explicitly blocked)
    const categoryAction: EmailCategoryPolicyAction =
      policy.categoryPolicies[billingCategory] || "METERED";
    const isProtected =
      categoryAction === "PROTECTED_PLATFORM_FUNDED" ||
      categoryAction === "PROTECTED_FREE";

    if (account.isSuspended && !isProtected) {
      return {
        allowed: false,
        billingCategory,
        creditsReserved: 0,
        code: "ACCOUNT_SUSPENDED",
        error:
          account.suspensionReason ||
          "Email sending has been suspended for this store by Super Admin.",
      };
    }

    // 3. Protected transactional or monetization disabled -> 0 credits reserved
    if (!policy.monetizationEnabled || isProtected) {
      const treatment: BillingTreatment = !policy.monetizationEnabled
        ? "MONETIZATION_DISABLED"
        : "PROTECTED_PLATFORM";

      const usageTx = await prisma.emailUsageTransaction.create({
        data: {
          companyId,
          locationId: locationId || null,
          accountId: account.id,
          deliveryLogId: deliveryLogId || null,
          idempotencyKey: effectiveIdempKey,
          category: billingCategory,
          billingTreatment: treatment,
          status: "RESERVED",
          creditsReserved: 0,
          creditsConsumed: 0,
          provider: provider || null,
          recipient,
          template: template || null,
          metadata: metadata || undefined,
        },
      });

      return {
        allowed: true,
        reservationId: usageTx.id,
        billingCategory,
        billingTreatment: treatment,
        creditsReserved: 0,
      };
    }

    // 4. Metered email: atomic reservation (Free Allowance first, then earliest-expiring Paid Credit Lot)
    const now = new Date();
    return prisma.$transaction(async (tx) => {
      const freshAccount = await tx.emailUsageAccount.findUnique({
        where: { id: account.id },
      });
      if (!freshAccount) {
        throw new Error("EmailUsageAccount disappeared during reservation");
      }

      // 4a. Try Free Allowance atomically
      if (freshAccount.freeAllowanceUsed < freshAccount.freeAllowanceTotal) {
        const freeRes = await tx.emailUsageAccount.updateMany({
          where: {
            id: freshAccount.id,
            freeAllowanceUsed: { lt: freshAccount.freeAllowanceTotal },
          },
          data: {
            freeAllowanceUsed: { increment: 1 },
            reservedCredits: { increment: 1 },
          },
        });

        if (freeRes.count === 1) {
          const usageTx = await tx.emailUsageTransaction.create({
            data: {
              companyId,
              locationId: locationId || null,
              accountId: freshAccount.id,
              deliveryLogId: deliveryLogId || null,
              idempotencyKey: effectiveIdempKey,
              category: billingCategory,
              billingTreatment: "FREE_ALLOWANCE",
              status: "RESERVED",
              creditsReserved: 1,
              creditsConsumed: 0,
              provider: provider || null,
              recipient,
              template: template || null,
              metadata: metadata || undefined,
            },
          });

          return {
            allowed: true,
            reservationId: usageTx.id,
            billingCategory,
            billingTreatment: "FREE_ALLOWANCE" as BillingTreatment,
            creditsReserved: 1,
            freeRemaining: Math.max(
              0,
              freshAccount.freeAllowanceTotal - (freshAccount.freeAllowanceUsed + 1)
            ),
            paidBalance: freshAccount.paidCreditsBalance,
          };
        }
      }

      // 4b. Try Paid Credits (FIFO: earliest-expiring non-expired active lot first; non-expiring lots last)
      const activeLots = await tx.emailCreditLot.findMany({
        where: {
          accountId: freshAccount.id,
          status: "ACTIVE",
          remainingCredits: { gte: 1 },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
      });

      // Ensure expiring lots come before null (never-expiring) lots
      activeLots.sort((a, b) => {
        if (a.expiresAt && !b.expiresAt) return -1;
        if (!a.expiresAt && b.expiresAt) return 1;
        if (a.expiresAt && b.expiresAt) {
          return a.expiresAt.getTime() - b.expiresAt.getTime();
        }
        return a.createdAt.getTime() - b.createdAt.getTime();
      });

      for (const lot of activeLots) {
        const lotRes = await tx.emailCreditLot.updateMany({
          where: {
            id: lot.id,
            status: "ACTIVE",
            remainingCredits: { gte: 1 },
          },
          data: {
            remainingCredits: { decrement: 1 },
          },
        });

        if (lotRes.count === 1) {
          if (lot.remainingCredits - 1 <= 0) {
            await tx.emailCreditLot.update({
              where: { id: lot.id },
              data: { status: "EXHAUSTED" },
            });
          }

          await tx.emailUsageAccount.updateMany({
            where: {
              id: freshAccount.id,
              paidCreditsBalance: { gte: 1 },
            },
            data: {
              paidCreditsBalance: { decrement: 1 },
              reservedCredits: { increment: 1 },
            },
          });

          const usageTx = await tx.emailUsageTransaction.create({
            data: {
              companyId,
              locationId: locationId || null,
              accountId: freshAccount.id,
              deliveryLogId: deliveryLogId || null,
              idempotencyKey: effectiveIdempKey,
              category: billingCategory,
              billingTreatment: "PAID_CREDITS",
              status: "RESERVED",
              creditsReserved: 1,
              creditsConsumed: 0,
              creditLotId: lot.id,
              provider: provider || null,
              recipient,
              template: template || null,
              metadata: metadata || undefined,
            },
          });

          return {
            allowed: true,
            reservationId: usageTx.id,
            billingCategory,
            billingTreatment: "PAID_CREDITS" as BillingTreatment,
            creditsReserved: 1,
            freeRemaining: 0,
            paidBalance: Math.max(0, freshAccount.paidCreditsBalance - 1),
          };
        }
      }

      // 4c. Exhausted!
      return {
        allowed: false,
        billingCategory,
        creditsReserved: 0,
        code: "INSUFFICIENT_EMAIL_CREDITS" as const,
        error:
          "Your store has exhausted its free email allowance and paid email credits. Purchase an email top-up package to continue sending.",
        freeRemaining: 0,
        paidBalance: 0,
      };
    }, TX_OPTIONS);
  }

  /**
   * Reconciles a reservation after provider dispatch.
   * - On provider acceptance: marks CONSUMED, records providerMessageId, updates counters.
   * - On provider rejection / send failure: marks RELEASED and refunds the reserved credit.
   */
  static async reconcileEmailSend(
    reservationId: string,
    outcome: {
      success: boolean;
      provider?: string;
      providerMessageId?: string | null;
      deliveryLogId?: string | null;
      error?: string | null;
    }
  ): Promise<{ reconciled: boolean; status: string }> {
    const result = await prisma.$transaction(async (tx) => {
      const usageTx = await tx.emailUsageTransaction.findUnique({
        where: { id: reservationId },
      });
      if (!usageTx || usageTx.status !== "RESERVED") {
        return { reconciled: false, status: usageTx?.status || "NOT_FOUND", companyId: null };
      }

      if (outcome.success) {
        await tx.emailUsageTransaction.update({
          where: { id: usageTx.id },
          data: {
            status: "CONSUMED",
            creditsConsumed: usageTx.creditsReserved,
            provider: outcome.provider || usageTx.provider,
            providerMessageId: outcome.providerMessageId || null,
            deliveryLogId: outcome.deliveryLogId || usageTx.deliveryLogId,
            error: null,
          },
        });

        const accountUpdate: Record<string, any> = {
          totalEmailsSent: { increment: 1 },
        };
        if (usageTx.creditsReserved > 0) {
          accountUpdate.reservedCredits = { decrement: usageTx.creditsReserved };
        }
        if (usageTx.billingTreatment === "FREE_ALLOWANCE") {
          accountUpdate.totalFreeSent = { increment: 1 };
        } else if (usageTx.billingTreatment === "PAID_CREDITS") {
          accountUpdate.totalPaidSent = { increment: 1 };
        } else {
          accountUpdate.totalProtectedSent = { increment: 1 };
        }

        await tx.emailUsageAccount.update({
          where: { id: usageTx.accountId },
          data: accountUpdate,
        });

        return { reconciled: true, status: "CONSUMED", companyId: usageTx.companyId };
      } else {
        // Provider rejected or send failed -> release reserved credit so user is NOT charged
        await tx.emailUsageTransaction.update({
          where: { id: usageTx.id },
          data: {
            status: "RELEASED",
            creditsConsumed: 0,
            provider: outcome.provider || usageTx.provider,
            deliveryLogId: outcome.deliveryLogId || usageTx.deliveryLogId,
            error: outcome.error || "Email dispatch failed; reserved credit released.",
          },
        });

        const accountUpdate: Record<string, any> = {
          totalFailed: { increment: 1 },
        };
        if (usageTx.creditsReserved > 0) {
          accountUpdate.reservedCredits = { decrement: usageTx.creditsReserved };
        }

        if (usageTx.billingTreatment === "FREE_ALLOWANCE" && usageTx.creditsReserved > 0) {
          accountUpdate.freeAllowanceUsed = { decrement: usageTx.creditsReserved };
        } else if (usageTx.billingTreatment === "PAID_CREDITS" && usageTx.creditsReserved > 0) {
          accountUpdate.paidCreditsBalance = { increment: usageTx.creditsReserved };
          if (usageTx.creditLotId) {
            const lot = await tx.emailCreditLot.findUnique({
              where: { id: usageTx.creditLotId },
            });
            if (lot && (!lot.expiresAt || lot.expiresAt > new Date())) {
              await tx.emailCreditLot.update({
                where: { id: lot.id },
                data: {
                  remainingCredits: { increment: usageTx.creditsReserved },
                  status: "ACTIVE",
                },
              });
            }
          }
        }

        await tx.emailUsageAccount.update({
          where: { id: usageTx.accountId },
          data: accountUpdate,
        });

        return { reconciled: true, status: "RELEASED", companyId: usageTx.companyId };
      }
    }, TX_OPTIONS);

    // Trigger non-blocking usage threshold warnings after successful consumption
    if (result.reconciled && result.status === "CONSUMED" && result.companyId) {
      this.checkAndDispatchUsageWarnings(result.companyId).catch((err) => {
        console.warn("[EmailUsageEngine] Usage warning check failed:", err?.message);
      });
    }

    return { reconciled: result.reconciled, status: result.status };
  }

  /**
   * Idempotently grants paid credits ONLY after verified payment confirmation (webhook or server-side verify).
   */
  static async fulfillVerifiedTopUp(params: {
    companyId: string;
    pendingTransactionId?: string;
    packageId?: string | null;
    packageSnapshot?: Record<string, any>;
    credits: number;
    amountPaid: number;
    currency?: string;
    gateway: "MPESA" | "PAYSTACK";
    gatewayRef: string;
    receiptNumber?: string | null;
    userId?: string | null;
    expiryMode?: PaidExpiryMode;
    expiryDays?: number | null;
    idempotencyKey: string;
  }) {
    const policy = await this.getPolicy();
    const account = await this.getOrCreateAccount(params.companyId);

    const effectiveExpiryMode: PaidExpiryMode =
      params.expiryMode || policy.defaultPaidExpiryMode;
    const effectiveExpiryDays =
      params.expiryDays ?? policy.defaultPaidExpiryDays ?? null;
    const expiresAt = computeCreditExpiryDate(
      effectiveExpiryMode,
      effectiveExpiryDays
    );

    return prisma.$transaction(async (tx) => {
      // Idempotency check by pendingTransactionId or idempotencyKey
      if (params.pendingTransactionId) {
        const existingPending = await tx.emailCreditTransaction.findUnique({
          where: { id: params.pendingTransactionId },
        });
        if (existingPending?.status === "COMPLETED") {
          return { alreadyCompleted: true, transaction: existingPending };
        }
      }

      const existingByKey = await tx.emailCreditTransaction.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existingByKey?.status === "COMPLETED") {
        return { alreadyCompleted: true, transaction: existingByKey };
      }

      const freshAccount = (await tx.emailUsageAccount.findUnique({
        where: { id: account.id },
      }))!;

      const freeRem = Math.max(
        0,
        freshAccount.freeAllowanceTotal - freshAccount.freeAllowanceUsed
      );
      const balanceBefore = freeRem + freshAccount.paidCreditsBalance;
      const newPaidBalance = freshAccount.paidCreditsBalance + params.credits;
      const balanceAfter = freeRem + newPaidBalance;

      await tx.emailUsageAccount.update({
        where: { id: freshAccount.id },
        data: { paidCreditsBalance: { increment: params.credits } },
      });

      const creditTx = params.pendingTransactionId
        ? await tx.emailCreditTransaction.update({
            where: { id: params.pendingTransactionId },
            data: {
              status: "COMPLETED",
              creditsDelta: params.credits,
              balanceBefore,
              balanceAfter,
              amountPaid: params.amountPaid,
              currency: params.currency || "KES",
              gateway: params.gateway,
              gatewayRef: params.gatewayRef,
              receiptNumber: params.receiptNumber || null,
            },
          })
        : await tx.emailCreditTransaction.create({
            data: {
              companyId: params.companyId,
              accountId: freshAccount.id,
              userId: params.userId || null,
              type: "PURCHASE",
              status: "COMPLETED",
              creditsDelta: params.credits,
              balanceBefore,
              balanceAfter,
              amountPaid: params.amountPaid,
              currency: params.currency || "KES",
              gateway: params.gateway,
              gatewayRef: params.gatewayRef,
              receiptNumber: params.receiptNumber || null,
              packageId: params.packageId || null,
              packageSnapshot: params.packageSnapshot || undefined,
              reason: `Purchased ${params.credits} email credits via ${params.gateway}`,
              idempotencyKey: params.idempotencyKey,
            },
          });

      const lot = await tx.emailCreditLot.create({
        data: {
          accountId: freshAccount.id,
          companyId: params.companyId,
          source: "PURCHASE",
          initialCredits: params.credits,
          remainingCredits: params.credits,
          expiresAt,
          status: "ACTIVE",
          packageId: params.packageId || null,
          purchaseTransactionId: creditTx.id,
        },
      });

      return { alreadyCompleted: false, transaction: creditTx, lot };
    }, TX_OPTIONS);
  }

  /**
   * Auditable Super Admin manual adjustment (grant credits, deduct credits, set custom free allowance, suspend/restore).
   */
  static async adminAdjustAccount(params: {
    companyId: string;
    adminUserId: string;
    action: "GRANT_CREDITS" | "DEDUCT_CREDITS" | "SET_FREE_ALLOWANCE" | "SUSPEND" | "RESTORE";
    amount?: number;
    reason: string;
    expiryMode?: PaidExpiryMode;
    expiryDays?: number | null;
  }) {
    if (!params.reason?.trim()) {
      throw new Error("An audit reason is required for all administrative adjustments.");
    }

    const policy = await this.getPolicy();
    const account = await this.getOrCreateAccount(params.companyId);
    const idempotencyKey = `email_admin_${params.action}_${params.companyId}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

    return prisma.$transaction(async (tx) => {
      const fresh = (await tx.emailUsageAccount.findUnique({
        where: { id: account.id },
      }))!;

      const freeRem = Math.max(0, fresh.freeAllowanceTotal - fresh.freeAllowanceUsed);
      const balanceBefore = freeRem + fresh.paidCreditsBalance;

      if (params.action === "GRANT_CREDITS") {
        const credits = Math.max(1, Math.floor(params.amount || 0));
        const expiresAt = computeCreditExpiryDate(
          params.expiryMode || policy.defaultPaidExpiryMode,
          params.expiryDays ?? policy.defaultPaidExpiryDays
        );

        const updated = await tx.emailUsageAccount.update({
          where: { id: fresh.id },
          data: { paidCreditsBalance: { increment: credits } },
        });

        const ledger = await tx.emailCreditTransaction.create({
          data: {
            companyId: params.companyId,
            accountId: fresh.id,
            adminUserId: params.adminUserId,
            type: "ADMIN_GRANT",
            status: "COMPLETED",
            creditsDelta: credits,
            balanceBefore,
            balanceAfter: balanceBefore + credits,
            gateway: "MANUAL",
            reason: params.reason.trim(),
            idempotencyKey,
          },
        });

        await tx.emailCreditLot.create({
          data: {
            accountId: fresh.id,
            companyId: params.companyId,
            source: "ADMIN_GRANT",
            initialCredits: credits,
            remainingCredits: credits,
            expiresAt,
            status: "ACTIVE",
            purchaseTransactionId: ledger.id,
          },
        });

        return { account: updated, transaction: ledger };
      }

      if (params.action === "DEDUCT_CREDITS") {
        const deduct = Math.min(
          fresh.paidCreditsBalance,
          Math.max(1, Math.floor(params.amount || 0))
        );
        if (deduct <= 0) {
          throw new Error("Store has no paid credits available to deduct.");
        }

        // Deduct from active lots FIFO
        let remainingToDeduct = deduct;
        const lots = await tx.emailCreditLot.findMany({
          where: { accountId: fresh.id, status: "ACTIVE", remainingCredits: { gt: 0 } },
          orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
        });
        for (const lot of lots) {
          if (remainingToDeduct <= 0) break;
          const take = Math.min(lot.remainingCredits, remainingToDeduct);
          await tx.emailCreditLot.update({
            where: { id: lot.id },
            data: {
              remainingCredits: lot.remainingCredits - take,
              status: lot.remainingCredits - take <= 0 ? "EXHAUSTED" : "ACTIVE",
            },
          });
          remainingToDeduct -= take;
        }

        const updated = await tx.emailUsageAccount.update({
          where: { id: fresh.id },
          data: { paidCreditsBalance: Math.max(0, fresh.paidCreditsBalance - deduct) },
        });

        const ledger = await tx.emailCreditTransaction.create({
          data: {
            companyId: params.companyId,
            accountId: fresh.id,
            adminUserId: params.adminUserId,
            type: "ADMIN_DEDUCT",
            status: "COMPLETED",
            creditsDelta: -deduct,
            balanceBefore,
            balanceAfter: Math.max(0, balanceBefore - deduct),
            gateway: "MANUAL",
            reason: params.reason.trim(),
            idempotencyKey,
          },
        });

        return { account: updated, transaction: ledger };
      }

      if (params.action === "SET_FREE_ALLOWANCE") {
        const nextAllowance = Math.max(0, Math.floor(params.amount ?? policy.defaultFreeAllowance));
        const delta = nextAllowance - fresh.freeAllowanceTotal;
        const updated = await tx.emailUsageAccount.update({
          where: { id: fresh.id },
          data: {
            customFreeAllowance: nextAllowance,
            freeAllowanceTotal: nextAllowance,
          },
        });

        const newFreeRem = Math.max(0, nextAllowance - updated.freeAllowanceUsed);
        const ledger = await tx.emailCreditTransaction.create({
          data: {
            companyId: params.companyId,
            accountId: fresh.id,
            adminUserId: params.adminUserId,
            type: "ALLOWANCE_ADJUST",
            status: "COMPLETED",
            creditsDelta: delta,
            balanceBefore,
            balanceAfter: newFreeRem + updated.paidCreditsBalance,
            gateway: "MANUAL",
            reason: params.reason.trim(),
            idempotencyKey,
          },
        });

        return { account: updated, transaction: ledger };
      }

      if (params.action === "SUSPEND" || params.action === "RESTORE") {
        const isSuspended = params.action === "SUSPEND";
        const updated = await tx.emailUsageAccount.update({
          where: { id: fresh.id },
          data: {
            isSuspended,
            suspensionReason: isSuspended ? params.reason.trim() : null,
            suspendedAt: isSuspended ? new Date() : null,
            suspendedBy: isSuspended ? params.adminUserId : null,
          },
        });

        const ledger = await tx.emailCreditTransaction.create({
          data: {
            companyId: params.companyId,
            accountId: fresh.id,
            adminUserId: params.adminUserId,
            type: "ALLOWANCE_ADJUST",
            status: "COMPLETED",
            creditsDelta: 0,
            balanceBefore,
            balanceAfter: balanceBefore,
            gateway: "MANUAL",
            reason: `[${params.action}] ${params.reason.trim()}`,
            idempotencyKey,
          },
        });

        return { account: updated, transaction: ledger };
      }

      throw new Error(`Unsupported admin action: ${params.action}`);
    }, TX_OPTIONS);
  }

  /**
   * Preserves a metered email job safely when credits are exhausted so authorized users
   * can retry it once they top up (never silently discards queued emails).
   */
  static async holdExhaustedEmailJob(params: {
    companyId: string;
    recipient: string;
    category: string;
    template: string;
    payload: Record<string, any>;
    idempotencyKey: string;
    reason?: string;
  }) {
    return prisma.emailHeldJob.upsert({
      where: { idempotencyKey: params.idempotencyKey },
      update: {},
      create: {
        companyId: params.companyId,
        recipient: params.recipient,
        category: params.category,
        template: params.template,
        payload: params.payload,
        idempotencyKey: params.idempotencyKey,
        status: "HELD",
        reason: params.reason || "INSUFFICIENT_EMAIL_CREDITS",
      },
    });
  }

  /**
   * Checks free allowance (80%, 90%, 100%) and low paid-credit thresholds,
   * dispatching idempotent in-app notifications via SalesmanPro's NotificationService.
   */
  static async checkAndDispatchUsageWarnings(companyId: string) {
    const policy = await this.getPolicy();
    const account = await prisma.emailUsageAccount.findUnique({
      where: { companyId },
    });
    if (!account) return;

    const thresholds = [...(policy.warningThresholds || [80, 90, 100])].sort((a, b) => a - b);
    const pct =
      account.freeAllowanceTotal > 0
        ? Math.round((account.freeAllowanceUsed / account.freeAllowanceTotal) * 100)
        : 100;

    let highestCrossed = 0;
    for (const t of thresholds) {
      if (pct >= t && t > account.lastFreeWarningPct) {
        highestCrossed = t;
      }
    }

    const { NotificationService } = await import("@/lib/notifications/notificationService");
    const periodKey = account.freePeriodStart.toISOString().slice(0, 10);

    if (highestCrossed > 0) {
      await prisma.emailUsageAccount.update({
        where: { id: account.id },
        data: { lastFreeWarningPct: highestCrossed },
      });

      const isExhausted = highestCrossed >= 100;
      await NotificationService.publishEvent({
        eventType: isExhausted ? "EMAIL_QUOTA_EXCEEDED" : "EMAIL_QUOTA_WARNING",
        companyId,
        severity: isExhausted ? "CRITICAL" : "WARNING",
        title: isExhausted
          ? "Free Email Allowance Exhausted (100%)"
          : `Email Allowance Reached ${highestCrossed}%`,
        message: isExhausted
          ? `Your store has used all ${account.freeAllowanceTotal} free emails for this billing period. ${
              account.paidCreditsBalance > 0
                ? `Outgoing metered emails will now use your ${account.paidCreditsBalance} paid email credits.`
                : "Purchase an email top-up package to continue sending metered emails."
            }`
          : `Your store has used ${account.freeAllowanceUsed} of ${account.freeAllowanceTotal} free emails (${pct}%). Top up early to avoid interruptions.`,
        recipientPolicy: { type: "STORE_ADMINS" },
        channels: ["IN_APP"],
        idempotencyKey: `email_warn_${companyId}_${periodKey}_${highestCrossed}`,
        metadata: {
          threshold: highestCrossed,
          freeAllowanceUsed: account.freeAllowanceUsed,
          freeAllowanceTotal: account.freeAllowanceTotal,
          paidCreditsBalance: account.paidCreditsBalance,
        },
      }).catch(() => {});
    }

    // Low paid credits alert (at most once per 24h)
    if (
      account.freeAllowanceUsed >= account.freeAllowanceTotal &&
      account.paidCreditsBalance <= policy.lowPaidCreditThreshold &&
      (!account.lastPaidLowAlertAt ||
        Date.now() - account.lastPaidLowAlertAt.getTime() > 24 * 60 * 60 * 1000)
    ) {
      await prisma.emailUsageAccount.update({
        where: { id: account.id },
        data: { lastPaidLowAlertAt: new Date() },
      });

      await NotificationService.publishEvent({
        eventType:
          account.paidCreditsBalance === 0
            ? "EMAIL_QUOTA_EXCEEDED"
            : "EMAIL_CREDITS_LOW",
        companyId,
        severity: account.paidCreditsBalance === 0 ? "CRITICAL" : "WARNING",
        title:
          account.paidCreditsBalance === 0
            ? "Paid Email Credits Exhausted"
            : `Low Email Credits (${account.paidCreditsBalance} remaining)`,
        message:
          account.paidCreditsBalance === 0
            ? "Your store has 0 email credits remaining. Metered emails are paused until you purchase a top-up package."
            : `Only ${account.paidCreditsBalance} paid email credits remain. Top up now to keep campaigns running smoothly.`,
        recipientPolicy: { type: "STORE_ADMINS" },
        channels: ["IN_APP"],
        idempotencyKey: `email_paid_low_${companyId}_${new Date().toISOString().slice(0, 10)}_${account.paidCreditsBalance === 0 ? "zero" : "low"}`,
        metadata: { paidCreditsBalance: account.paidCreditsBalance },
      }).catch(() => {});
    }
  }

  /**
   * Builds a complete store usage summary DTO for dashboards and APIs.
   */
  static async getStoreUsageSummary(companyId: string) {
    const policy = await this.getPolicy();
    const account = await this.getOrCreateAccount(companyId);

    const [activeLots, categoryBreakdown, heldJobsCount, packages] = await Promise.all([
      prisma.emailCreditLot.findMany({
        where: { accountId: account.id, status: "ACTIVE", remainingCredits: { gt: 0 } },
        orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
      }),
      prisma.emailUsageTransaction.groupBy({
        by: ["category", "billingTreatment"],
        where: { companyId, status: "CONSUMED" },
        _count: { id: true },
        _sum: { creditsConsumed: true },
      }),
      prisma.emailHeldJob.count({
        where: { companyId, status: "HELD" },
      }),
      this.getAvailablePackages(companyId),
    ]);

    const freeRemaining = Math.max(0, account.freeAllowanceTotal - account.freeAllowanceUsed);
    const freeUsagePct =
      account.freeAllowanceTotal > 0
        ? Math.min(100, Math.round((account.freeAllowanceUsed / account.freeAllowanceTotal) * 100))
        : 100;

    return {
      account: {
        id: account.id,
        companyId: account.companyId,
        status: account.isSuspended
          ? "SUSPENDED"
          : freeRemaining + account.paidCreditsBalance > 0
          ? "ACTIVE"
          : "EXHAUSTED",
        isSuspended: account.isSuspended,
        suspensionReason: account.suspensionReason,
        freeAllowanceTotal: account.freeAllowanceTotal,
        freeAllowanceUsed: account.freeAllowanceUsed,
        freeAllowanceRemaining: freeRemaining,
        freeUsagePct,
        freePeriodStart: account.freePeriodStart,
        freePeriodEnd: account.freePeriodEnd,
        freeResetFrequency: policy.freeAllowanceResetFrequency,
        paidCreditsBalance: account.paidCreditsBalance,
        reservedCredits: account.reservedCredits,
        totalAvailableCredits: freeRemaining + account.paidCreditsBalance,
        totalEmailsSent: account.totalEmailsSent,
        totalFreeSent: account.totalFreeSent,
        totalPaidSent: account.totalPaidSent,
        totalProtectedSent: account.totalProtectedSent,
        totalFailed: account.totalFailed,
      },
      policy: {
        monetizationEnabled: policy.monetizationEnabled,
        freeAllowanceResetFrequency: policy.freeAllowanceResetFrequency,
        defaultPaidExpiryMode: policy.defaultPaidExpiryMode,
        categoryPolicies: policy.categoryPolicies,
      },
      activeLots,
      categoryBreakdown: categoryBreakdown.map((row) => ({
        category: row.category,
        billingTreatment: row.billingTreatment,
        emailsSent: row._count.id,
        creditsConsumed: row._sum.creditsConsumed || 0,
      })),
      heldJobsCount,
      packages,
    };
  }
}
