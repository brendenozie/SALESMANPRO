import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordMpesaPrompt } from "@/lib/payments/mpesaPrompt";

const storefrontPayloadSchema = z.object({}).passthrough();
async function resolveCompany(slug: string) {
  const isObjId = isValidObjectId(slug);
  return prisma.company.findFirst({
    where: isObjId ? { id: slug } : { slug },
    select: { id: true, name: true, slug: true, currency: true },
  });
}

async function getMpesaAccessToken() {
  const baseUrl = process.env.MPESA_BASE_URL;
  const key = process.env.MPESA_CONSUMER_KEY;
  const secret = process.env.MPESA_CONSUMER_SECRET;
  if (!baseUrl || !key || !secret) {
    throw new Error("M-Pesa credentials are not configured");
  }
  const auth = Buffer.from(`${key}:${secret}`).toString("base64");
  const res = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  const data = await res.json();
  if (!data?.access_token) throw new Error("Failed to obtain M-Pesa access token");
  return data.access_token as string;
}

function normalizeKenyanPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return `254${digits.slice(1)}`;
  if (digits.startsWith("254")) return digits;
  if (digits.length === 9) return `254${digits}`;
  return digits;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await context.params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const bookingId = searchParams.get("bookingId");
    const feeId = searchParams.get("feeId");

    if (bookingId) {
      if (!isValidObjectId(bookingId)) {
        return NextResponse.json({ success: false, message: "Invalid bookingId" }, { status: 400 });
      }
      const booking = await prisma.booking.findFirst({
        where: { id: bookingId, companyId: company.id },
        select: {
          id: true,
          bookingRef: true,
          title: true,
          description: true,
          totalPrice: true,
          amountPaid: true,
          balanceDue: true,
          currency: true,
          status: true,
          paymentStatus: true,
          startDate: true,
          endDate: true,
          paymentReference: true,
        },
      });
      if (!booking) {
        return NextResponse.json({ success: false, message: "Booking not found" }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        data: {
          kind: "BOOKING",
          id: booking.id,
          reference: booking.bookingRef,
          title: booking.title,
          description: booking.description,
          amountDue: Math.max(0, booking.balanceDue || booking.totalPrice - booking.amountPaid),
          totalAmount: booking.totalPrice,
          amountPaid: booking.amountPaid,
          currency: booking.currency || company.currency || "KES",
          paymentStatus: booking.paymentStatus,
          status: booking.status,
          startDate: booking.startDate,
          endDate: booking.endDate,
        },
      });
    }

    if (feeId) {
      const session = await getServerSession(authOptions);
      if (!session?.user?.id) {
        return NextResponse.json({ success: false, message: "Authentication required for rent payment" }, { status: 401 });
      }
      if (!isValidObjectId(feeId)) {
        return NextResponse.json({ success: false, message: "Invalid feeId" }, { status: 400 });
      }

      const fee = await prisma.hostelFee.findFirst({
        where: { id: feeId, companyId: company.id },
        include: {
          room: { select: { roomNumber: true, block: { select: { name: true } } } },
          hostelMember: { include: { consumer: { select: { userId: true } } } },
        },
      });
      if (!fee) {
        return NextResponse.json({ success: false, message: "Rent invoice not found" }, { status: 404 });
      }

      const isOwnerUser = fee.hostelMember?.consumer?.userId === session.user.id;
      const isCompanyStaff = (session.user as any)?.companyId === company.id;
      if (!isOwnerUser && !isCompanyStaff) {
        return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
      }

      return NextResponse.json({
        success: true,
        data: {
          kind: "RENT_INVOICE",
          id: fee.id,
          reference: fee.invoiceNumber,
          title: `Rent Invoice ${fee.invoiceNumber}`,
          description: `Unit ${fee.room?.roomNumber || ""} (${fee.room?.block?.name || ""})`,
          amountDue: Math.max(0, fee.totalAmount - fee.amountPaid),
          totalAmount: fee.totalAmount,
          amountPaid: fee.amountPaid,
          currency: company.currency || "KES",
          paymentStatus: fee.status,
          status: fee.status,
          dueDate: fee.dueDate,
        },
      });
    }

    return NextResponse.json({ success: false, message: "bookingId or feeId is required" }, { status: 400 });
  } catch (error) {
    console.error("[PROPERTY_CHECKOUT_GET]", error);
    return NextResponse.json({ success: false, message: "Failed to load checkout details" }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await context.params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { kind, targetId, provider, phoneNumber, email, callbackUrl } = body;

    if (!kind || !isValidObjectId(targetId) || !provider) {
      return NextResponse.json({ success: false, message: "kind, valid targetId, and provider are required" }, { status: 400 });
    }

    let amountDue = 0;
    let referenceLabel = "";
    let currency = company.currency || "KES";

    if (kind === "BOOKING") {
      const booking = await prisma.booking.findFirst({
        where: { id: targetId, companyId: company.id },
      });
      if (!booking) return NextResponse.json({ success: false, message: "Booking not found" }, { status: 404 });
      if (booking.paymentStatus === "PAID") {
        return NextResponse.json({ success: false, message: "Booking is already paid" }, { status: 400 });
      }
      amountDue = Math.max(0, booking.balanceDue || booking.totalPrice - booking.amountPaid);
      referenceLabel = booking.bookingRef;
      currency = booking.currency || currency;
    } else if (kind === "RENT_INVOICE") {
      const session = await getServerSession(authOptions);
      if (!session?.user?.id) {
        return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
      }
      const fee = await prisma.hostelFee.findFirst({
        where: { id: targetId, companyId: company.id },
      });
      if (!fee) return NextResponse.json({ success: false, message: "Rent invoice not found" }, { status: 404 });
      if (fee.status === "PAID") {
        return NextResponse.json({ success: false, message: "Invoice is already paid" }, { status: 400 });
      }
      amountDue = Math.max(0, fee.totalAmount - fee.amountPaid);
      referenceLabel = fee.invoiceNumber;
    } else {
      return NextResponse.json({ success: false, message: "Unsupported checkout kind" }, { status: 400 });
    }

    if (amountDue <= 0) {
      return NextResponse.json({ success: false, message: "No balance due" }, { status: 400 });
    }

    if (provider === "MPESA") {
      if (!phoneNumber) {
        return NextResponse.json({ success: false, message: "M-Pesa phone number is required" }, { status: 400 });
      }
      const normalizedPhone = normalizeKenyanPhone(String(phoneNumber));
      const token = await getMpesaAccessToken();
      const shortcode = process.env.MPESA_SHORTCODE!;
      const passkey = process.env.MPESA_PASSKEY!;
      const mpesaCallbackUrl = process.env.MPESA_CALLBACK_URL!;
      const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
      const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");

      const stkRes = await fetch(`${process.env.MPESA_BASE_URL}/mpesa/stkpush/v1/processrequest`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: "CustomerPayBillOnline",
          Amount: Math.ceil(amountDue),
          PartyA: normalizedPhone,
          PartyB: shortcode,
          PhoneNumber: normalizedPhone,
          CallBackURL: mpesaCallbackUrl,
          AccountReference: referenceLabel,
          TransactionDesc: `${kind}:${targetId}`,
        }),
      });

      const stkData = await stkRes.json();
      if (!stkRes.ok || stkData.ResponseCode !== "0") {
        return NextResponse.json(
          { success: false, message: stkData.errorMessage || stkData.ResponseDescription || "M-Pesa STK Push failed" },
          { status: 400 }
        );
      }

      const checkoutRequestId = stkData.CheckoutRequestID as string;
      await recordMpesaPrompt(stkData, { shortcode, amount: Math.ceil(amountDue) });
      await prisma.posMpesaTransaction.create({
        data: {
          checkoutRequestId,
          merchantRequestId: stkData.MerchantRequestID || null,
          companyId: company.id,
          phone: normalizedPhone,
          amount: amountDue,
          accountReference: `${kind}:${targetId}`,
          status: "PENDING",
        },
      });

      if (kind === "BOOKING") {
        await prisma.booking.update({
          where: { id: targetId },
          data: { paymentMethod: "MPESA", paymentReference: checkoutRequestId },
        });
      }

      return NextResponse.json({
        success: true,
        data: {
          provider: "MPESA",
          checkoutRequestId,
          customerMessage: stkData.CustomerMessage || "Check your phone to complete M-Pesa payment",
        },
      });
    }

    if (provider === "PAYSTACK") {
      const creds = getPlatformPaystackCredentials();
      const secretKey = creds.secretKey || process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json({ success: false, message: "Paystack is not configured" }, { status: 500 });
      }
      const payerEmail = email || "tenant@salesmanpro.app";
      const reference = `PRP-${kind}-${targetId}-${Date.now()}`;

      const initRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: payerEmail,
          amount: Math.round(amountDue * 100),
          currency,
          reference,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
          metadata: { companyId: company.id, kind, targetId },
        }),
      });

      const initData = await initRes.json();
      if (!initRes.ok || !initData.status) {
        return NextResponse.json(
          { success: false, message: initData.message || "Paystack initialization failed" },
          { status: 400 }
        );
      }

      if (kind === "BOOKING") {
        await prisma.booking.update({
          where: { id: targetId },
          data: { paymentMethod: "PAYSTACK", paymentReference: reference },
        });
      }

      return NextResponse.json({
        success: true,
        data: {
          provider: "PAYSTACK",
          reference,
          authorizationUrl: initData.data.authorization_url,
        },
      });
    }

    return NextResponse.json({ success: false, message: "Unsupported payment provider" }, { status: 400 });
  } catch (error: any) {
    console.error("[PROPERTY_CHECKOUT_POST]", error);
    return NextResponse.json({ success: false, message: "Payment initiation failed" }, { status: 500 });
  }
}

// PATCH: Server-side payment verification (never trusts client status)
export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await context.params;
    const company = await resolveCompany(slug);
    if (!company) {
      return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { kind, targetId, provider, reference } = parsedBody.data as any;
    if (!kind || !isValidObjectId(targetId) || !provider || !reference) {
      return NextResponse.json({ success: false, message: "kind, targetId, provider, and reference are required" }, { status: 400 });
    }

    let verified = false;
    let verifiedAmount = 0;

    if (provider === "PAYSTACK") {
      const creds = getPlatformPaystackCredentials();
      const secretKey = creds.secretKey || process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) throw new Error("Missing Paystack secret key");

      const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      const verifyData = await verifyRes.json();
      if (verifyRes.ok && verifyData?.status && verifyData?.data?.status === "success") {
        verified = true;
        verifiedAmount = (verifyData.data.amount || 0) / 100;
      }
    } else if (provider === "MPESA") {
      const tx = await prisma.posMpesaTransaction.findUnique({
        where: { checkoutRequestId: reference },
      });
      if (tx && tx.companyId === company.id && tx.status === "COMPLETED") {
        verified = true;
        verifiedAmount = tx.amount;
      }
    }

    if (!verified) {
      return NextResponse.json(
        { success: false, message: "Payment not yet verified by provider" },
        { status: 402 }
      );
    }

    if (kind === "BOOKING") {
      const booking = await prisma.booking.findFirst({
        where: { id: targetId, companyId: company.id },
      });
      if (!booking) return NextResponse.json({ success: false, message: "Booking not found" }, { status: 404 });

      const newPaid = booking.amountPaid + verifiedAmount;
      const newBalance = Math.max(0, booking.totalPrice - newPaid);

      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: {
          amountPaid: newPaid,
          balanceDue: newBalance,
          paymentStatus: newBalance === 0 ? "PAID" : "PARTIAL",
          status: newBalance === 0 ? "CONFIRMED" : booking.status,
          paymentReference: reference,
        },
      });

      return NextResponse.json({ success: true, data: updated, message: "Booking payment verified!" });
    }

    if (kind === "RENT_INVOICE") {
      const fee = await prisma.hostelFee.findFirst({
        where: { id: targetId, companyId: company.id },
      });
      if (!fee) return NextResponse.json({ success: false, message: "Invoice not found" }, { status: 404 });

      const amountOwed = fee.totalAmount - fee.amountPaid;
      const excess = Math.max(0, verifiedAmount - amountOwed);
      const newPaid = Math.min(fee.totalAmount, fee.amountPaid + verifiedAmount);
      const newStatus = newPaid >= fee.totalAmount ? "PAID" : "PARTIAL";

      const [updatedFee] = await prisma.$transaction([
        prisma.hostelFee.update({
          where: { id: fee.id },
          data: { amountPaid: newPaid, status: newStatus },
        }),
        ...(excess > 0
          ? [
              prisma.hostelMember.update({
                where: { id: fee.hostelMemberId },
                data: { accountBalance: { increment: excess } },
              }),
            ]
          : []),
      ]);

      return NextResponse.json({ success: true, data: updatedFee, message: "Rent payment verified!" });
    }

    return NextResponse.json({ success: false, message: "Unsupported checkout kind" }, { status: 400 });
  } catch (error: any) {
    console.error("[PROPERTY_CHECKOUT_VERIFY]", error);
    return NextResponse.json({ success: false, message: "Verification failed" }, { status: 500 });
  }
}
