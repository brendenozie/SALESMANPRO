import { NextRequest } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EmailUsageEngine } from "@/lib/email/usage/emailUsageEngine";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { executeStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction } from "@/lib/payments/paystack";

const checkoutSchema = z.object({
  packageId: z.string().min(1),
  gateway: z.enum(["MPESA", "PAYSTACK"]),
  phoneNumber: z.string().optional(),
  storeSlug: z.string().optional(),
});

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const [summary, creditTransactions, usageTransactions, heldJobs] =
      await Promise.all([
        EmailUsageEngine.getStoreUsageSummary(companyId),
        prisma.emailCreditTransaction.findMany({
          where: { companyId },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        prisma.emailUsageTransaction.findMany({
          where: { companyId },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        prisma.emailHeldJob.findMany({
          where: { companyId, status: "HELD" },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
      ]);

    return formatResponse(
      true,
      {
        ...summary,
        creditTransactions,
        usageTransactions,
        heldJobs,
      },
      "Store email billing summary retrieved"
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["settings.company", "finance.view"],
  }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, checkoutSchema);
    if (!parsed.success) return parsed.response;

    const companyId = context.companyId!;
    const userId = context.user!.id;
    const { packageId, gateway, phoneNumber, storeSlug } = parsed.data;

    // 1. Load package authoritatively from DB (never trust client price/credits)
    const pkg = await prisma.emailCreditPackage.findUnique({
      where: { id: packageId },
    });

    if (!pkg || !pkg.isActive) {
      return formatResponse(
        false,
        null,
        "Selected email credit package is not available.",
        404
      );
    }

    if (pkg.targetCompanyId && pkg.targetCompanyId !== companyId) {
      return formatResponse(
        false,
        null,
        "You are not authorized to purchase this custom package.",
        403
      );
    }

    const account = await EmailUsageEngine.getOrCreateAccount(companyId);
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, slug: true, contactEmail: true },
    });

    const internalRef = `EMCRED-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const packageSnapshot = {
      id: pkg.id,
      name: pkg.name,
      version: pkg.version,
      emailCredits: pkg.emailCredits,
      price: pkg.price,
      currency: pkg.currency,
      expiryMode: pkg.expiryMode,
      expiryDays: pkg.expiryDays,
    };

    const freeRem = Math.max(0, account.freeAllowanceTotal - account.freeAllowanceUsed);
    const currentTotal = freeRem + account.paidCreditsBalance;

    // 2. Create PENDING transaction (credits are NEVER granted here; only on verified webhook)
    const pendingTx = await prisma.emailCreditTransaction.create({
      data: {
        companyId,
        accountId: account.id,
        userId,
        type: "PURCHASE",
        status: "PENDING",
        creditsDelta: pkg.emailCredits,
        balanceBefore: currentTotal,
        balanceAfter: currentTotal,
        amountPaid: pkg.price,
        currency: pkg.currency,
        gateway,
        gatewayRef: internalRef,
        packageId: pkg.id,
        packageSnapshot: packageSnapshot as any,
        reason: `Pending purchase of ${pkg.name} (${pkg.emailCredits} emails)`,
        idempotencyKey: internalRef,
        metadata: {
          storeSlug: storeSlug || company?.slug || null,
          initiatedAt: new Date().toISOString(),
        },
      },
    });

    try {
      if (gateway === "MPESA") {
        if (!phoneNumber || phoneNumber.replace(/\D/g, "").length < 9) {
          await prisma.emailCreditTransaction.update({
            where: { id: pendingTx.id },
            data: { status: "FAILED", reason: "Invalid M-Pesa phone number" },
          });
          return formatResponse(
            false,
            null,
            "Please provide a valid M-Pesa phone number (e.g. 2547XXXXXXXX).",
            400
          );
        }

        const resolved = await resolvePaymentConfiguration({
          purpose: "EMAIL_CREDIT_TOPUP",
          provider: "MPESA",
          storeId: companyId,
        });

        const stkResult = await executeStkPush(
          {
            phone: phoneNumber,
            amount: Math.ceil(pkg.price),
            accountReference: `EM-${company?.slug?.slice(0, 8)?.toUpperCase() || "STORE"}`,
            transactionDesc: `Email Credits: ${pkg.name}`,
          },
          resolved.mpesa!
        );

        const checkoutRequestId = stkResult.CheckoutRequestID;

        await prisma.emailCreditTransaction.update({
          where: { id: pendingTx.id },
          data: {
            gatewayRef: checkoutRequestId || internalRef,
            idempotencyKey: checkoutRequestId || internalRef,
            metadata: {
              ...((pendingTx.metadata as any) || {}),
              checkoutRequestId,
              merchantRequestId: stkResult.MerchantRequestID,
              phoneNumber,
            },
          },
        });

        return formatResponse(
          true,
          {
            transactionId: pendingTx.id,
            gateway: "MPESA",
            reference: checkoutRequestId || internalRef,
            checkoutRequestId,
            customerMessage:
              stkResult.CustomerMessage ||
              "M-Pesa STK Push sent. Enter your PIN to complete purchase.",
          },
          "M-Pesa payment initiated. Credits will be added automatically upon confirmation.",
          201
        );
      }

      // PAYSTACK
      const resolved = await resolvePaymentConfiguration({
        purpose: "EMAIL_CREDIT_TOPUP",
        provider: "PAYSTACK",
        storeId: companyId,
      });

      const baseUrl = (
        process.env.NEXTAUTH_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://salesmanpro.store"
      ).replace(/\/$/, "");

      const paystackRes = await initializePaystackTransaction(
        {
          email: context.user!.email || company?.contactEmail || "billing@salesmanpro.store",
          amount: pkg.price,
          currency: pkg.currency || "KES",
          reference: internalRef,
          callback_url: `${baseUrl}/api/payments/verify?provider=paystack&reference=${encodeURIComponent(internalRef)}`,
          metadata: {
            purpose: "EMAIL_CREDIT_TOPUP",
            companyId,
            userId,
            packageId: pkg.id,
            creditsToAdd: pkg.emailCredits,
            transactionId: pendingTx.id,
            storeSlug: storeSlug || company?.slug || null,
          },
        },
        resolved.paystack!
      );

      await prisma.emailCreditTransaction.update({
        where: { id: pendingTx.id },
        data: {
          gatewayRef: paystackRes.reference || internalRef,
          idempotencyKey: paystackRes.reference || internalRef,
        },
      });

      return formatResponse(
        true,
        {
          transactionId: pendingTx.id,
          gateway: "PAYSTACK",
          reference: paystackRes.reference || internalRef,
          authorizationUrl: paystackRes.authorization_url,
          accessCode: paystackRes.access_code,
        },
        "Paystack checkout initialized. Credits will be added upon verified payment.",
        201
      );
    } catch (err: any) {
      await prisma.emailCreditTransaction.update({
        where: { id: pendingTx.id },
        data: {
          status: "FAILED",
          reason: err?.message || "Payment gateway initiation failed",
        },
      });
      return formatResponse(
        false,
        null,
        err?.message || "Failed to initiate payment checkout",
        502
      );
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["settings.company", "finance.transactions"],
  }
);
