import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { generateReferenceCode } from "@/lib/nonprofit/audit";
import { resolvePaymentCredentials, MpesaCredentials, PaystackCredentials } from "@/lib/payments/resolver";
import { executeStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { reconcileNonprofitDonation } from "@/lib/nonprofit/donationSettlement";
import { z } from "zod";
import crypto from "crypto";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isUnset } from "@/lib/isUnset";

const initiateDonationSchema = z.object({
  donorName: z.string().min(2),
  donorEmail: z.string().email(),
  phoneNumber: z.string().optional().nullable(),
  amount: z.number().positive("Donation amount must be greater than zero"),
  currency: z.string().min(3).max(5).default("KES"),
  paymentMethod: z.enum(["MPESA", "PAYSTACK", "CARD", "BANK_TRANSFER", "PLEDGE"]),
  donationType: z.enum(["ONE_TIME", "RECURRING", "PLEDGE", "IN_KIND"]).default("ONE_TIME"),
  isAnonymous: z.boolean().default(false),
  campaignId: z.string().optional().nullable(),
  projectId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

/**
 * GET /api/site/[slug]/nonprofit/donate?reference=...
 * Checks donation settlement status; for Paystack callbacks, authoritatively verifies
 * the transaction with Paystack API before reconciling.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const reference = request.nextUrl.searchParams.get("reference");
    if (!reference) {
      return NextResponse.json({ error: "Missing reference" }, { status: 400 });
    }

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], AND: isUnset("deletedAt") },
      select: { id: true },
    });
    if (!company) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

    let donation = await prisma.donation.findFirst({
      where: { companyId: company.id, transactionId: reference },
      select: {
        id: true,
        status: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        receiptNumber: true,
        transactionId: true,
      },
    });

    if (!donation) return NextResponse.json({ error: "Donation not found" }, { status: 404 });

    // Authoritative server-side Paystack verification if still PENDING
    if (
      donation.status === "PENDING" &&
      (donation.paymentMethod === "PAYSTACK" || donation.paymentMethod === "CARD")
    ) {
      try {
        const resolved = await resolvePaymentCredentials({
          purpose: "STORE_CHECKOUT",
          provider: "PAYSTACK",
          storeId: company.id,
        });
        const creds = resolved.credentials as PaystackCredentials;
        const verified = await verifyPaystackTransaction(reference, creds);
        if (verified?.status === "success") {
          const amountPaid = Number(verified.amount || 0) / 100;
          const settled = await reconcileNonprofitDonation({
            reference,
            donationId: donation.id,
            gateway: "PAYSTACK",
            isSuccess: true,
            amountPaid,
            receiptNumber: `PAYSTACK-${verified.id}`,
          });
          if (settled.donation) {
            donation = {
              id: settled.donation.id,
              status: settled.donation.status,
              amount: settled.donation.amount,
              currency: settled.donation.currency,
              paymentMethod: settled.donation.paymentMethod,
              receiptNumber: settled.donation.receiptNumber,
              transactionId: settled.donation.transactionId,
            };
          }
        }
      } catch (verifyErr) {
        console.warn("[PublicDonate GET] Paystack verify deferred to webhook:", verifyErr);
      }
    }

    return NextResponse.json({ donation });
  } catch (error) {
    console.error("[PublicDonate GET] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * POST /api/site/[slug]/nonprofit/donate
 * Initiates a public donation in PENDING state and dispatches via SalesmanPro's
 * existing M-Pesa STK Push or Paystack Checkout integration.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], AND: isUnset("deletedAt") },
      select: { id: true, name: true, slug: true, currency: true },
    });
    if (!company) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

    const raw = await request.json();
    const parsed = initiateDonationSchema.safeParse({
      ...raw,
      amount: typeof raw.amount === "string" ? Number(raw.amount) : raw.amount,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid donation payload" }, { status: 400 });
    }

    const d = parsed.data;

    if (d.paymentMethod === "MPESA" && !d.phoneNumber) {
      return NextResponse.json({ error: "Phone number is required for M-Pesa STK Push" }, { status: 400 });
    }

    if (d.campaignId) {
      const campaign = await prisma.campaign.findFirst({ where: { id: d.campaignId, companyId: company.id } });
      if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const session = await getServerSession(authOptions);
    let userId = (session?.user as any)?.id as string | undefined;

    if (!userId) {
      const existingUser = await prisma.user.findUnique({ where: { email: d.donorEmail } });
      if (existingUser) {
        userId = existingUser.id;
      } else {
        const createdUser = await prisma.user.create({
          data: {
            email: d.donorEmail,
            name: d.donorName,
            role: "USER",
            companyId: company.id,
            password: crypto.randomBytes(16).toString("hex"),
          },
        });
        userId = createdUser.id;
      }
    }

    let donor = await prisma.donor.findUnique({ where: { userId } });
    if (!donor) {
      donor = await prisma.donor.create({
        data: {
          userId,
          companyId: company.id,
          name: d.donorName,
          email: d.donorEmail,
          phoneNumber: d.phoneNumber || null,
          isAnonymousPreferred: d.isAnonymous,
        },
      });
    }

    const transactionRef = generateReferenceCode("DON");
    const currency = d.currency || company.currency || "KES";

    let donation = await prisma.donation.create({
      data: {
        companyId: company.id,
        donorId: donor.id,
        userId,
        donorName: d.donorName,
        donorEmail: d.donorEmail,
        isAnonymous: d.isAnonymous,
        isRecurring: d.donationType === "RECURRING",
        donationType: d.donationType,
        amount: d.amount,
        currency,
        paymentMethod: d.paymentMethod,
        notes: d.notes || null,
        status: "PENDING",
        projectId: d.projectId || null,
        campaignId: d.campaignId || null,
        transactionId: transactionRef,
      },
    });

    // 1. M-Pesa STK Push via existing resolver + lib/payments/mpesa.ts
    if (d.paymentMethod === "MPESA") {
      const resolved = await resolvePaymentCredentials({
        purpose: "STORE_CHECKOUT",
        provider: "MPESA",
        storeId: company.id,
      });
      const mpesaCreds = resolved.credentials as MpesaCredentials;
      const baseAppUrl = process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin;

      const stkRes = await executeStkPush({
        phoneNumber: d.phoneNumber!,
        amount: Math.round(d.amount),
        accountReference: transactionRef.substring(0, 12),
        transactionDesc: `Donation to ${company.name}`.substring(0, 32),
        callbackUrl: mpesaCreds.callbackUrl || `${baseAppUrl}/api/webhooks/mpesa`,
        credentials: mpesaCreds,
      });

      const checkoutId = stkRes.CheckoutRequestID || stkRes.MerchantRequestID;
      if (checkoutId) {
        donation = await prisma.donation.update({
          where: { id: donation.id },
          data: { transactionId: checkoutId },
        });
      }

      return NextResponse.json({
        success: true,
        gateway: "MPESA",
        message: stkRes.CustomerMessage || "M-Pesa STK Push sent to your phone. Enter your PIN to complete.",
        donation: {
          id: donation.id,
          transactionId: donation.transactionId,
          status: donation.status,
          amount: donation.amount,
          currency: donation.currency,
        },
      }, { status: 201 });
    }

    // 2. Paystack / Card Checkout via existing resolver + lib/payments/paystack.ts
    if (d.paymentMethod === "PAYSTACK" || d.paymentMethod === "CARD") {
      const resolved = await resolvePaymentCredentials({
        purpose: "STORE_CHECKOUT",
        provider: "PAYSTACK",
        storeId: company.id,
      });
      const paystackCreds = resolved.credentials as PaystackCredentials;
      const baseAppUrl = process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin;

      const psRes = await initializePaystackTransaction({
        email: d.donorEmail,
        amount: d.amount,
        currency,
        reference: transactionRef,
        callbackUrl: `${baseAppUrl}/site/${slug}/nonprofit/donate?reference=${transactionRef}`,
        metadata: {
          purpose: "NONPROFIT_DONATION",
          donationId: donation.id,
          companyId: company.id,
          storeId: company.id,
          campaignId: d.campaignId || undefined,
        },
        credentials: paystackCreds,
      });

      return NextResponse.json({
        success: true,
        gateway: "PAYSTACK",
        authorizationUrl: psRes.authorization_url,
        message: "Redirecting to Paystack secure checkout...",
        donation: {
          id: donation.id,
          transactionId: donation.transactionId,
          status: donation.status,
          amount: donation.amount,
          currency: donation.currency,
        },
      }, { status: 201 });
    }

    // 3. Pledge / Bank Transfer (remains PENDING until verified)
    return NextResponse.json({
      success: true,
      gateway: d.paymentMethod,
      message:
        d.paymentMethod === "PLEDGE" || d.donationType === "PLEDGE"
          ? "Pledge recorded. Awaiting fulfillment."
          : "Donation recorded. Awaiting bank transfer verification.",
      donation: {
        id: donation.id,
        transactionId: donation.transactionId,
        status: donation.status,
        amount: donation.amount,
        currency: donation.currency,
      },
    }, { status: 201 });
  } catch (error: any) {
    console.error("[PublicDonate] Error:", error);
    return NextResponse.json({ error: error?.message || "Internal server error" }, { status: 500 });
  }
}
