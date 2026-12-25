/**
 * lib/whatsapp/payments/mpesaCallbackHandler.ts
 *
 * Authoritative Safaricom Daraja M-Pesa Callback Processor.
 * Reconciles callbacks across:
 * 1. Customer Orders (E-commerce / Storefronts / Ghuba / WhatsApp)
 * 2. AI Credit Top-Ups (Platform Revenue)
 * 3. Subscription Payments (Platform Subscriptions)
 *
 * Implements strict idempotency, duplicate protection, and failure logging.
 */

import prisma from "@/server/db/prismadb";
import { announceFeePayment } from "@/lib/school/communication";
import { getPlatformMpesaCredentials } from "@/lib/payments/resolver";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { completeCapacityPurchase } from "@/lib/marketplace/listingCapacityService";
import { MetaWhatsAppClient } from "../metaClient";
import { decrypt } from "@/lib/crypto";
import { NotificationService } from "@/lib/notifications/notificationService";
import { reconcileEventTicketPayment } from "@/lib/events/paymentReconciliation";
import { settleMpesaPayment } from "@/lib/subscriptions/settleMpesaPayment";
import { closeMpesaPrompt, settleMpesaPrompt } from "@/lib/payments/mpesaPrompt";
import { settlePurchase } from "@/lib/media/purchases";
import { settleTravelPayment } from "@/lib/travel/payments";
import { settleFitnessPayment } from "@/lib/fitness/payments";
import { settlePropertyPayment } from "@/lib/properties/payments";
import { handleDarajaWebhookCallback as handlePosMpesaCallback } from "@/lib/pos/mpesaService";

export interface MpesaStkCallbackPayload {
  Body?: {
    stkCallback?: {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResultCode?: number;
      ResultDesc?: string;
      CallbackMetadata?: {
        Item?: Array<{
          Name: string;
          Value?: string | number;
        }>;
      };
    };
  };
}

export interface MpesaCallbackResult {
  success: boolean;
  message: string;
  orderId?: string;
  aiCreditTransactionId?: string;
  subscriptionId?: string;
  studentFeeRecordId?: string;
  emailCreditTransactionId?: string;
  /** False when no payment of ours carries the prompt's id. */
  matched?: boolean;
}

/**
 * Entry point for Safaricom's STK callbacks. The body is a hint: the ids, amount and result that
 * reach `applyMpesaResult` come from our record of the prompt and from asking Safaricom.
 */
export async function processMpesaCallback(
  payload: MpesaStkCallbackPayload,
  { attempts = 3 }: { attempts?: number } = {},
): Promise<MpesaCallbackResult> {
  const stk = payload?.Body?.stkCallback;
  if (!stk) {
    return { success: false, message: "Invalid M-Pesa callback body" };
  }
  const checkoutRequestId = stk.CheckoutRequestID;
  const claimed = (name: string) => {
    const value = stk.CallbackMetadata?.Item?.find((x) => x.Name === name)?.Value;
    return value === undefined || value === null || value === "" ? undefined : String(value);
  };
  const receipt = claimed("MpesaReceiptNumber");

  // Subscriptions keep their own payment record.
  const subPayment = checkoutRequestId
    ? await prisma.subscriptionPayment.findFirst({ where: { gatewayRef: checkoutRequestId }, select: { id: true, subscriptionId: true } })
    : null;
  if (subPayment) {
    const outcome = await settleMpesaPayment(subPayment.id, { receipt, attempts });
    const paid = outcome === "PAID" || outcome === "ALREADY_PAID";
    return {
      success: paid,
      message: paid ? "Subscription activated after confirming the payment with Safaricom" : `Subscription M-Pesa payment ${outcome.toLowerCase()}`,
      subscriptionId: subPayment.subscriptionId,
    };
  }

  let result: MpesaCallbackResult | undefined;
  const outcome = await settleMpesaPrompt(
    checkoutRequestId,
    { receipt, phone: claimed("PhoneNumber") },
    async (prompt) => {
      result = await applyMpesaResult({
        Body: {
          stkCallback: {
            CheckoutRequestID: prompt.checkoutRequestId,
            MerchantRequestID: prompt.merchantRequestId || undefined,
            ResultCode: prompt.paid ? 0 : prompt.code || 1,
            ResultDesc: prompt.reason,
            CallbackMetadata: {
              Item: [
                { Name: "Amount", Value: prompt.amount },
                ...(prompt.receipt ? [{ Name: "MpesaReceiptNumber", Value: prompt.receipt }] : []),
                ...(prompt.phone ? [{ Name: "PhoneNumber", Value: prompt.phone }] : []),
              ],
            },
          },
        },
      });
      return result.matched !== false;
    },
    { attempts },
  );
  if (result) return result;
  if (outcome.status === "ALREADY_SETTLED") return { success: true, message: "Payment already processed" };
  if (outcome.status === "PENDING") {
    return { success: false, message: "Safaricom has not confirmed this payment yet. It will be checked again." };
  }
  console.warn("[MPESA_CALLBACK_UNKNOWN_PROMPT]", checkoutRequestId);
  return { success: false, message: "This M-Pesa prompt was not sent by us.", matched: false };
}

/** Asks again about recent prompts that have no answer yet. */
export async function recheckOpenMpesaPrompts(limit = 100) {
  const open = await prisma.mpesaPrompt.findMany({
    where: {
      settledAt: null,
      createdAt: { gte: new Date(Date.now() - 48 * 3600_000), lte: new Date(Date.now() - 60_000) },
    },
    select: { checkoutRequestId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  let settled = 0;
  for (const { checkoutRequestId, createdAt } of open) {
    try {
      const hint = { Body: { stkCallback: { CheckoutRequestID: checkoutRequestId } } };
      const pos = await handlePosMpesaCallback(hint, { attempts: 1 });
      if (pos.success) {
        settled++;
        continue;
      }
      const result = await processMpesaCallback(hint, { attempts: 1 });
      if (result.success) settled++;
      // Answered, but no payment of ours points at it: some flows confirm their own prompts.
      else if (result.matched === false && Date.now() - createdAt.getTime() > 3600_000) await closeMpesaPrompt(checkoutRequestId, "UNMATCHED");
    } catch (err) {
      console.error("[MPESA_RECHECK_ERROR]", checkoutRequestId, err);
    }
  }
  return { checked: open.length, settled };
}

async function applyMpesaResult(payload: MpesaStkCallbackPayload): Promise<MpesaCallbackResult> {
  const stk = payload?.Body?.stkCallback;
  if (!stk) {
    return { success: false, message: "Invalid M-Pesa callback body" };
  }

  const { CheckoutRequestID, MerchantRequestID, ResultCode, ResultDesc } = stk;
  const isSuccess = ResultCode === 0;

  const meta = stk.CallbackMetadata?.Item || [];
  const amountPaid = Number(meta.find((x) => x.Name === "Amount")?.Value ?? 0);
  const mpesaReceipt = String(meta.find((x) => x.Name === "MpesaReceiptNumber")?.Value ?? CheckoutRequestID);
  const phone = String(meta.find((x) => x.Name === "PhoneNumber")?.Value ?? "");

  // =========================================================================
  // 1. MATCH CUSTOMER ORDER
  // =========================================================================
  const order = await prisma.customerOrder.findFirst({
    where: {
      OR: [
        { transactionReference: CheckoutRequestID },
        { transactionReference: MerchantRequestID },
        { trackingNumber: CheckoutRequestID },
      ],
    },
    include: {
      Company: {
        select: {
          id: true,
          name: true,
          currency: true,
        },
      },
      whatsappConversation: {
        include: {
          WhatsAppAccount: true,
          WhatsAppContact: true,
        },
      },
    },
  });

  if (order) {
    // Prevent duplicate callback processing
    if (order.paymentStatus === "COMPLETED") {
      return { success: true, message: "Payment already processed", orderId: order.id };
    }

    if (isSuccess) {
      const expectedAmount = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
      if (expectedAmount > 0 && amountPaid < expectedAmount - 1) {
        await prisma.customerOrder.update({
          where: { id: order.id },
          data: {
            paymentStatus: "PENDING",
            notes: `${order.notes || ""} [M-Pesa Underpayment: Received KES ${amountPaid}, Expected KES ${expectedAmount}. M-Pesa Receipt: ${mpesaReceipt}]`.trim(),
          },
        });
        return {
          success: false,
          message: `Underpayment detected: received KES ${amountPaid}, expected KES ${expectedAmount}`,
          orderId: order.id,
        };
      }

      await syncAuthoritativePayment({
        orderId: order.id,
        transactionId: mpesaReceipt,
        providerTransactionId: mpesaReceipt,
        internalReference: CheckoutRequestID || order.trackingNumber || undefined,
        amount: amountPaid > 0 ? amountPaid : expectedAmount,
        provider: "MPESA",
        channel: order.channel || "WEBSITE",
        status: "COMPLETED",
        companyId: order.companyId,
        paidAt: new Date(),
        metadata: {
          checkoutRequestId: CheckoutRequestID,
          merchantRequestId: MerchantRequestID,
          resultDesc: ResultDesc,
          phone,
        },
      });

      // Dispatch real-time payment notification across Web, Android, and Desktop
      NotificationService.publishEvent({
        title: `Payment Received: KES ${(amountPaid > 0 ? amountPaid : expectedAmount).toLocaleString()}`,
        message: `M-Pesa payment (${mpesaReceipt}) confirmed for Order #${order.trackingNumber || order.id.slice(-6)}.`,
        eventType: "PAYMENT_COMPLETED",
        severity: "INFO",
        companyId: order.companyId,
        actionUrl: `/admin/orders?orderId=${order.id}`,
        resourceType: "payment",
        resourceId: mpesaReceipt,
        recipientPolicy: {
          type: "STORE_STAFF",
        },
        channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
        idempotencyKey: `pay_${mpesaReceipt}_completed`,
      }).catch((notifErr) => {
        console.warn("[mpesaCallbackHandler] Payment notification dispatch error:", notifErr?.message || notifErr);
      });

      // WhatsApp Customer Notification if ordered via WhatsApp
      if (order.whatsappConversation && order.whatsappConversation.WhatsAppAccount) {
        const account = order.whatsappConversation.WhatsAppAccount;
        const contact = order.whatsappConversation.WhatsAppContact;

        let accessToken = process.env.WHATSAPP_ACCESS_TOKEN ?? "";
        if (account.accessTokenEncrypted && account.accessTokenIv && account.accessTokenTag) {
          accessToken = decrypt({
            value: account.accessTokenEncrypted,
            iv: account.accessTokenIv,
            tag: account.accessTokenTag,
          });
        }

        if (accessToken && account.phoneNumberId && contact?.phoneNumber) {
          try {
            const client = new MetaWhatsAppClient({
              accessToken,
              phoneNumberId: account.phoneNumberId,
            });
            await client.sendTextMessage({
              to: contact.phoneNumber,
              body: `✅ Payment of KES ${amountPaid} confirmed for order ${order.trackingNumber || order.id}! M-Pesa Receipt: ${mpesaReceipt}. Thank you for shopping with ${order.Company?.name || "us"}!`,
            });
          } catch (whatsappErr) {
            console.warn("[MPESA_CALLBACK_WHATSAPP_WARN]", whatsappErr);
          }
        }
      }

      return { success: true, message: "Customer order payment confirmed", orderId: order.id };
    } else {
      // Payment Cancelled by User, Timed Out, or Failed at Gateway
      const isUserCancellation = ResultCode === 1032;
      const isTimeout = ResultCode === 1037;
      const resolvedPaymentStatus = isUserCancellation ? "CANCELLED" : "FAILED";
      const deliveryStatus = isUserCancellation
        ? "Payment Cancelled by Customer"
        : isTimeout
          ? "Payment Timed Out (STK Prompt Expired)"
          : "Payment Failed";

      const expectedAmount = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);

      // Record authoritative Payment record for this attempt
      try {
        await syncAuthoritativePayment({
          orderId: order.id,
          transactionId: CheckoutRequestID || `MPESA-ATTEMPT-${order.id}-${Date.now()}`,
          providerTransactionId: CheckoutRequestID,
          internalReference: CheckoutRequestID || order.trackingNumber || undefined,
          amount: expectedAmount,
          provider: "MPESA",
          channel: order.channel || "WEBSITE",
          status: resolvedPaymentStatus,
          companyId: order.companyId,
          metadata: {
            checkoutRequestId: CheckoutRequestID,
            merchantRequestId: MerchantRequestID,
            resultCode: ResultCode,
            resultDesc: ResultDesc,
            reason: isUserCancellation ? "CANCELLED_BY_USER" : isTimeout ? "TIMEOUT" : "GATEWAY_REJECTED",
            phone,
          },
        });
      } catch (syncErr) {
        console.warn("[mpesaCallbackHandler] Non-success payment sync warning:", syncErr);
      }

      await prisma.customerOrder.update({
        where: { id: order.id },
        data: {
          paymentStatus: resolvedPaymentStatus,
          deliveryStatus,
          notes: `${order.notes || ""} [M-Pesa ${isUserCancellation ? "Cancelled by User" : isTimeout ? "Timed Out" : "Failed"}: Code ${ResultCode} - ${ResultDesc}]`.trim(),
        },
      });

      // Dispatch event to notification pipeline
      if (order.companyId) {
        NotificationService.publishEvent({
          title: isUserCancellation ? "M-Pesa Payment Cancelled" : "M-Pesa Payment Failed",
          message: isUserCancellation
            ? `Customer cancelled M-Pesa payment prompt for Order #${order.trackingNumber || order.id.slice(-6)}.`
            : `M-Pesa payment failed (${ResultDesc || "Rejected"}) for Order #${order.trackingNumber || order.id.slice(-6)}.`,
          eventType: isUserCancellation ? "PAYMENT_CANCELLED" : "PAYMENT_FAILED",
          severity: "WARNING",
          companyId: order.companyId,
          actionUrl: `/admin/orders?orderId=${order.id}`,
          resourceType: "payment",
          resourceId: CheckoutRequestID || order.id,
          recipientPolicy: {
            type: "STORE_STAFF",
          },
          channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
          idempotencyKey: `pay_${CheckoutRequestID || order.id}_${resolvedPaymentStatus.toLowerCase()}`,
        }).catch((notifErr) => {
          console.warn("[mpesaCallbackHandler] Non-success notification error:", notifErr?.message || notifErr);
        });
      }

      return {
        success: false,
        message: isUserCancellation
          ? "Payment was cancelled by the customer on their phone."
          : `M-Pesa payment failed: ${ResultDesc || "Cancelled or rejected"}`,
        orderId: order.id,
      };
    }
  }

  // =========================================================================
  // 1B. MATCH EVENT TICKET PURCHASE
  // =========================================================================
  const eventReconcile = await reconcileEventTicketPayment({
    references: [CheckoutRequestID, MerchantRequestID],
    transactionId: mpesaReceipt,
    paymentMethod: "mpesa",
    status: isSuccess ? "PAID" : ResultCode === 1032 ? "CANCELLED" : "FAILED",
    paidAmount: isSuccess ? amountPaid : undefined,
  });

  if (eventReconcile.matched) {
    if (eventReconcile.underpaid) {
      return {
        success: false,
        message: `Underpayment detected for event ticket purchase: received KES ${amountPaid}`,
      };
    }
    return {
      success: isSuccess,
      message: isSuccess
        ? `Event ticket payment confirmed (${mpesaReceipt})`
        : `M-Pesa event ticket payment ${ResultCode === 1032 ? "cancelled" : "failed"}`,
    };
  }

  // =========================================================================
  // 1C. MATCH TRAVEL BOOKING
  // =========================================================================
  const trip = await settleTravelPayment({
    reference: CheckoutRequestID || "",
    paid: isSuccess,
    amount: isSuccess ? amountPaid : undefined,
    currency: "KES",
    receipt: isSuccess ? mpesaReceipt : undefined,
    reason: isSuccess ? undefined : ResultCode === 1032 ? "Cancelled on the phone" : ResultDesc || "Not paid",
  });
  if (trip.matched) {
    return { success: isSuccess, message: isSuccess ? `Travel booking payment confirmed (${mpesaReceipt})` : "Travel booking payment was not completed" };
  }

  // =========================================================================
  // 1D. MATCH GYM MEMBERSHIP, CLASS OR SESSION
  // =========================================================================
  const gym = await settleFitnessPayment({
    reference: CheckoutRequestID || "",
    paid: isSuccess,
    amount: isSuccess ? amountPaid : undefined,
    currency: "KES",
    receipt: isSuccess ? mpesaReceipt : undefined,
    reason: isSuccess ? undefined : ResultCode === 1032 ? "Cancelled on the phone" : ResultDesc || "Not paid",
  });
  if (gym.matched) {
    return { success: isSuccess, message: isSuccess ? `Gym payment confirmed (${mpesaReceipt})` : "Gym payment was not completed" };
  }

  // =========================================================================
  // 1E. MATCH RENT INVOICE OR SHORT STAY
  // =========================================================================
  const rent = await settlePropertyPayment({
    reference: CheckoutRequestID || "",
    paid: isSuccess,
    amount: isSuccess ? amountPaid : undefined,
    currency: "KES",
    receipt: isSuccess ? mpesaReceipt : undefined,
    reason: isSuccess ? undefined : ResultCode === 1032 ? "Cancelled on the phone" : ResultDesc || "Not paid",
  });
  if (rent.matched) {
    return { success: isSuccess, message: isSuccess ? `Property payment confirmed (${mpesaReceipt})` : "Property payment was not completed" };
  }

  // =========================================================================
  // 2. MATCH AI CREDIT TRANSACTION
  // =========================================================================
  const aiTx = await prisma.aICreditTransaction.findFirst({
    where: {
      OR: [
        { referenceId: CheckoutRequestID },
        { referenceId: MerchantRequestID },
        { idempotencyKey: CheckoutRequestID },
        { idempotencyKey: MerchantRequestID },
      ],
    },
  });

  if (aiTx) {
    if (aiTx.status === "COMPLETED") {
      return {
        success: true,
        message: "AI credits already allocated for this transaction",
        aiCreditTransactionId: aiTx.id,
      };
    }

    if (isSuccess) {
      const creditsToAdd = Math.abs(aiTx.amount);

      await prisma.$transaction(async (tx) => {
        // Increment company credit balance exactly once
        const updatedCompany = await tx.company.update({
          where: { id: aiTx.companyId },
          data: {
            aiCreditBalance: { increment: creditsToAdd },
          },
          select: { aiCreditBalance: true },
        });

        // Mark transaction COMPLETED with authoritative balance and receipt
        await tx.aICreditTransaction.update({
          where: { id: aiTx.id },
          data: {
            status: "COMPLETED",
            balanceAfter: updatedCompany.aiCreditBalance,
            metadata: {
              ...(aiTx.metadata as any || {}),
              mpesaReceiptNumber: mpesaReceipt,
              amountPaid,
              phone,
              resultCode: ResultCode,
              resultDesc: ResultDesc,
              completedAt: new Date().toISOString(),
            },
          },
        });

        // Ensure WhatsApp AI is enabled
        await tx.whatsAppAIConfig.upsert({
          where: { companyId: aiTx.companyId },
          update: { enabled: true },
          create: { companyId: aiTx.companyId, enabled: true },
        });
      });

      console.log(`✅ [AI_CREDITS_ALLOCATED] ${creditsToAdd} credits allocated to company ${aiTx.companyId}. Receipt: ${mpesaReceipt}`);
      return {
        success: true,
        message: `Successfully allocated ${creditsToAdd} AI credits upon M-Pesa confirmation.`,
        aiCreditTransactionId: aiTx.id,
      };
    } else {
      // Payment Failed or Cancelled - Zero credits allocated
      await prisma.aICreditTransaction.update({
        where: { id: aiTx.id },
        data: {
          status: "FAILED",
          metadata: {
            ...(aiTx.metadata as any || {}),
            resultCode: ResultCode,
            failureReason: ResultDesc,
            failedAt: new Date().toISOString(),
          },
        },
      });

      console.warn(`❌ [AI_CREDITS_PAYMENT_FAILED] M-Pesa payment failed for AI credits. Code: ${ResultCode}, Reason: ${ResultDesc}`);
      return {
        success: false,
        message: `AI credit purchase payment failed: ${ResultDesc}`,
        aiCreditTransactionId: aiTx.id,
      };
    }
  }

  // =========================================================================
  // 2B. MATCH EMAIL CREDIT TOP-UP TRANSACTION
  // =========================================================================
  const emailCreditTx = await prisma.emailCreditTransaction.findFirst({
    where: {
      OR: [
        { gatewayRef: CheckoutRequestID },
        { gatewayRef: MerchantRequestID },
        { idempotencyKey: CheckoutRequestID },
        { idempotencyKey: MerchantRequestID },
      ],
    },
  });

  if (emailCreditTx) {
    if (emailCreditTx.status === "COMPLETED") {
      return {
        success: true,
        message: "Email credits already allocated for this transaction",
        emailCreditTransactionId: emailCreditTx.id,
      };
    }

    if (isSuccess) {
      const { EmailUsageEngine } = await import("@/lib/email/usage/emailUsageEngine");
      const snapshot = (emailCreditTx.packageSnapshot as any) || {};
      const creditsToAdd = Math.abs(emailCreditTx.creditsDelta);

      await EmailUsageEngine.fulfillVerifiedTopUp({
        companyId: emailCreditTx.companyId,
        pendingTransactionId: emailCreditTx.id,
        packageId: emailCreditTx.packageId,
        packageSnapshot: snapshot,
        credits: creditsToAdd,
        amountPaid: Number(amountPaid || emailCreditTx.amountPaid || 0),
        currency: emailCreditTx.currency || "KES",
        gateway: "MPESA",
        gatewayRef: CheckoutRequestID,
        receiptNumber: mpesaReceipt || null,
        userId: emailCreditTx.userId,
        expiryMode: snapshot.expiryMode || undefined,
        expiryDays: snapshot.expiryDays ?? null,
        idempotencyKey: emailCreditTx.idempotencyKey,
      });

      console.log(
        `✅ [EMAIL_CREDITS_ALLOCATED] ${creditsToAdd} email credits allocated to company ${emailCreditTx.companyId}. Receipt: ${mpesaReceipt}`
      );
      return {
        success: true,
        message: `Successfully allocated ${creditsToAdd} email credits upon M-Pesa confirmation.`,
        emailCreditTransactionId: emailCreditTx.id,
      };
    } else {
      await prisma.emailCreditTransaction.update({
        where: { id: emailCreditTx.id },
        data: {
          status: "FAILED",
          metadata: {
            ...((emailCreditTx.metadata as any) || {}),
            resultCode: ResultCode,
            failureReason: ResultDesc,
            failedAt: new Date().toISOString(),
          },
        },
      });

      console.warn(
        `❌ [EMAIL_CREDITS_PAYMENT_FAILED] M-Pesa payment failed for email credits. Code: ${ResultCode}, Reason: ${ResultDesc}`
      );
      return {
        success: false,
        message: `Email credit purchase payment failed: ${ResultDesc}`,
        emailCreditTransactionId: emailCreditTx.id,
      };
    }
  }

  // =========================================================================
  // =========================================================================
  // 3b. MATCH GHUBA LISTING CAPACITY PURCHASE
  // =========================================================================
  const refCandidates = [CheckoutRequestID, MerchantRequestID].filter(Boolean) as string[];
  let capacityPurchase = refCandidates.length
    ? await (prisma as any).listingCapacityPurchase.findFirst({
      where: {
        reference: { in: refCandidates },
        status: "PENDING",
      },
    })
    : null;

  if (!capacityPurchase && CheckoutRequestID) {
    const recentPending = await (prisma as any).listingCapacityPurchase.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    capacityPurchase =
      recentPending.find(
        (p: any) => p?.metadata?.checkoutRequestId === CheckoutRequestID,
      ) || null;
  }

  if (capacityPurchase) {
    if (isSuccess) {
      await completeCapacityPurchase({
        companyId: capacityPurchase.companyId,
        reference: capacityPurchase.reference,
        amountPaid: amountPaid || capacityPurchase.amountPaid,
        currency: capacityPurchase.currency,
        packageId: capacityPurchase.packageId,
        slotsGranted: capacityPurchase.slotsGranted,
        gateway: "MPESA",
        userId: capacityPurchase.userId,
        receiptNumber: mpesaReceipt,
        metadata: {
          checkoutRequestId: CheckoutRequestID,
          merchantRequestId: MerchantRequestID,
          phone,
          mpesaReceipt,
          paidAt: new Date().toISOString(),
        },
      });

      return {
        success: true,
        message: "Marketplace listing capacity purchase verified and granted via M-Pesa",
      };
    } else {
      await (prisma as any).listingCapacityPurchase.update({
        where: { id: capacityPurchase.id },
        data: {
          status: "FAILED",
          metadata: {
            resultCode: ResultCode,
            resultDesc: ResultDesc,
            failedAt: new Date().toISOString(),
          },
        },
      });

      return {
        success: false,
        message: `Marketplace listing capacity purchase failed: ${ResultDesc}`,
      };
    }
  }

  // =========================================================================
  // 3c. MATCH NONPROFIT DONATION (STK PUSH)
  // =========================================================================
  const nonprofitDonation = await prisma.donation.findFirst({
    where: {
      transactionId: { in: [CheckoutRequestID, MerchantRequestID].filter(Boolean) as string[] },
      status: "PENDING",
    },
  });

  if (nonprofitDonation && nonprofitDonation.transactionId) {
    const { reconcileNonprofitDonation } = await import("@/lib/nonprofit/donationSettlement");
    await reconcileNonprofitDonation({
      reference: nonprofitDonation.transactionId,
      donationId: nonprofitDonation.id,
      gateway: "MPESA",
      isSuccess,
      amountPaid: amountPaid || nonprofitDonation.amount,
      receiptNumber: mpesaReceipt,
      failureReason: ResultDesc,
    });

    return {
      success: isSuccess,
      message: isSuccess
        ? `Nonprofit donation verified via M-Pesa (${mpesaReceipt})`
        : `Nonprofit donation failed: ${ResultDesc}`,
    };
  }

  // 4. MATCH SCHOOL FEE PAYMENT LINK / STUDENT FEE RECORD
  // =========================================================================
  const schoolFeeLink = await (prisma as any).schoolFeePaymentLink.findFirst({
    where: {
      lastMpesaCheckoutId: { in: [CheckoutRequestID, MerchantRequestID].filter(Boolean) as string[] },
    },
  });

  if (schoolFeeLink) {
    const feeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: schoolFeeLink.studentFeeRecordId },
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNumber: true,
            contactPhone: true,
            phone: true,
            parent: {
              select: {
                id: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    if (feeRecord) {
      // Check idempotency - prevent recording the same M-Pesa receipt twice
      const existingPayments = (feeRecord.payments as any[]) || [];
      const alreadyProcessed = existingPayments.some(
        (p) => p.receiptNumber === mpesaReceipt || p.checkoutRequestId === CheckoutRequestID,
      );

      if (alreadyProcessed) {
        return {
          success: true,
          message: "School fee payment already reconciled",
          studentFeeRecordId: feeRecord.id,
        };
      }

      if (isSuccess) {
        const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
        const totalFeesDue = appliedItems.reduce(
          (sum, item) => sum + (Number(item.amount) || 0),
          0,
        );
        const newAmountPaid = (feeRecord.amountPaid || 0) + amountPaid;
        const newBalance = Math.max(0, totalFeesDue - newAmountPaid);
        const newPaymentStatus = newBalance <= 0 ? "Paid" : "Partially Paid";
        const todayStr = new Date().toISOString().split("T")[0];

        const newPaymentEntry = {
          paymentId: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          receiptNumber: mpesaReceipt,
          amount: amountPaid,
          method: "MPESA",
          reference: mpesaReceipt,
          checkoutRequestId: CheckoutRequestID,
          merchantRequestId: MerchantRequestID,
          phone,
          date: todayStr,
          recordedAt: new Date().toISOString(),
        };

        await prisma.$transaction(async (tx) => {
          // Update student fee record
          await tx.studentFeeRecord.update({
            where: { id: feeRecord.id },
            data: {
              amountPaid: newAmountPaid,
              paymentStatus: newPaymentStatus,
              lastPaymentDate: todayStr,
              payments: {
                push: newPaymentEntry,
              },
            },
          });

          // Update school fee payment link
          await (tx as any).schoolFeePaymentLink.update({
            where: { id: schoolFeeLink.id },
            data: {
              status: newBalance <= 0 ? "PAID" : "ACTIVE",
              successfulPaymentsCount: { increment: 1 },
              lastPaymentDate: new Date(),
              lastPaymentReceipt: mpesaReceipt,
              notes: `${schoolFeeLink.notes || ""} [Auto-Reconciled M-Pesa ${mpesaReceipt}: KES ${amountPaid} on ${todayStr}]`.trim(),
            },
          });
        });

        const feeMessage = `Received KES ${amountPaid.toLocaleString()} (${mpesaReceipt}) for ${feeRecord.student.firstName} ${feeRecord.student.lastName}. Balance: KES ${newBalance.toLocaleString()}.`;
        void announceFeePayment({ companyId: schoolFeeLink.companyId, studentId: feeRecord.student.id, title: "School fee payment received", message: feeMessage, receipt: mpesaReceipt }).catch(() => undefined);

        // Publish in-app / push notification
        NotificationService.publishEvent({
          title: "School Fee Payment Received",
          message: `Confirmed! Received KES ${amountPaid.toLocaleString()} via M-Pesa (${mpesaReceipt}) for ${feeRecord.student.firstName} ${feeRecord.student.lastName}. Outstanding Balance: KES ${newBalance.toLocaleString()}.`,
          eventType: "PAYMENT_COMPLETED",
          severity: "INFO",
          companyId: schoolFeeLink.companyId || undefined,
          actionUrl: await feesPage(schoolFeeLink.companyId),
          resourceType: "payment",
          resourceId: mpesaReceipt,
          channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
          idempotencyKey: `school_fee_pay_${mpesaReceipt}`,
        }).catch((err) => console.warn("[mpesaCallbackHandler] Fee notification error:", err));

        return {
          success: true,
          message: `School fee payment of KES ${amountPaid} successfully reconciled under receipt ${mpesaReceipt}.`,
          studentFeeRecordId: feeRecord.id,
        };
      } else {
        // Payment failed or was cancelled by user
        await (prisma as any).schoolFeePaymentLink.update({
          where: { id: schoolFeeLink.id },
          data: {
            notes: `${schoolFeeLink.notes || ""} [M-Pesa STK ${CheckoutRequestID} FAILED: Code ${ResultCode} - ${ResultDesc}]`.trim(),
          },
        });

        return {
          success: false,
          message: `School fee M-Pesa payment failed: ${ResultDesc || "Rejected or cancelled"}`,
          studentFeeRecordId: feeRecord.id,
        };
      }
    }
  }

  // =========================================================================
  // 6. MATCH CONTENT ACCESS (MEDIA / BLOG / PODCAST PAYWALL)
  // =========================================================================
  const contentAccess = await prisma.contentAccess.findFirst({
    where: {
      orderId: { in: [CheckoutRequestID, MerchantRequestID].filter(Boolean) as string[] },
    },
  });

  if (contentAccess) {
    if (contentAccess.paymentStatus === "COMPLETED") {
      return {
        success: true,
        message: "Content access already confirmed (idempotent).",
        orderId: contentAccess.id,
      };
    }

    await settlePurchase(contentAccess.id, { paid: isSuccess });

    return {
      success: isSuccess,
      message: isSuccess
        ? `Content access unlocked via M-Pesa receipt ${mpesaReceipt}.`
        : `Content access M-Pesa payment failed: ${ResultDesc || "Cancelled"}`,
      orderId: contentAccess.id,
    };
  }

  console.warn("[MPESA_CALLBACK_UNMATCHED]", {
    CheckoutRequestID,
    MerchantRequestID,
    ResultCode,
    ResultDesc,
  });

  return {
    success: false,
    matched: false,
    message: "No matching CustomerOrder, AICreditTransaction, or SubscriptionPayment found for M-Pesa callback.",
  };
}

async function feesPage(companyId?: string | null) {
  const school = companyId ? await prisma.company.findUnique({ where: { id: companyId }, select: { slug: true } }) : null;
  return school?.slug ? `/admin/${school.slug}/fee` : "/admin";
}

export interface MpesaC2bCallbackPayload {
  TransactionType?: string;
  TransID: string;
  TransTime?: string;
  TransAmount: string | number;
  BusinessShortCode?: string;
  BillRefNumber: string;
  InvoiceNumber?: string;
  MSISDN?: string;
  FirstName?: string;
  MiddleName?: string;
  LastName?: string;
}

/**
 * Reconciles manual Safaricom C2B (Paybill) callbacks
 * where parents pay from M-Pesa menu and enter student's admission number as Account Number.
 */
export async function processMpesaC2bCallback(payload: MpesaC2bCallbackPayload): Promise<{
  success: boolean;
  message: string;
  studentFeeRecordId?: string;
  orderId?: string;
}> {
  const { TransID, BillRefNumber, TransAmount, MSISDN } = payload;
  const amountPaid = Number(TransAmount) || 0;
  const cleanRef = (BillRefNumber || "").trim();
  const phone = MSISDN ? String(MSISDN) : "";

  // A cashier may have recorded this payment already, or Safaricom may be resending it.
  const recorded = await prisma.payment.findFirst({
    where: { status: "COMPLETED", OR: [{ transactionId: TransID }, { providerTransactionId: TransID }] },
    select: { orderId: true },
  });
  if (recorded) {
    return { success: true, message: `C2B payment ${TransID} is already recorded.`, orderId: recorded.orderId };
  }

  // Till payments carry no account number, so there is nothing to match them to.
  if (!cleanRef) {
    console.warn(`[MPESA_C2B_UNMATCHED] ${TransID}: no account number`);
    return { success: false, message: `C2B payment received (${TransID}) without an account number.` };
  }

  // 0. Try matching PENDING Nonprofit Donation by transactionId (e.g. DON-2026-XXXXXX)
  if (cleanRef.toUpperCase().startsWith("DON-")) {
    const { reconcileNonprofitDonation } = await import("@/lib/nonprofit/donationSettlement");
    const settled = await reconcileNonprofitDonation({
      reference: cleanRef,
      gateway: "MPESA",
      isSuccess: true,
      amountPaid,
      receiptNumber: TransID,
    });
    if (settled.matched) {
      return {
        success: true,
        message: `Nonprofit donation ${cleanRef} settled via M-Pesa C2B (${TransID})`,
      };
    }
  }

  // 1. Try matching student by Admission Number
  const matches = await prisma.student.findMany({
    where: {
      OR: [
        { admissionNumber: { equals: cleanRef, mode: "insensitive" } },
        { admissionNumber: { equals: cleanRef.replace(/^ADM-?/i, ""), mode: "insensitive" } },
      ],
    },
    include: {
      Company: { select: { id: true, name: true } },
      feeRecords: {
        orderBy: { id: "desc" },
        take: 1,
      },
    },
    take: 5,
  });
  // Schools number their pupils independently. When two have this number, nothing says which school was paid.
  if (matches.length > 1) {
    console.warn(`[MPESA_C2B_UNMATCHED] ${TransID}: more than one pupil has this admission number`);
    return { success: false, message: `C2B payment ${TransID} matches more than one pupil and must be recorded by the school office.` };
  }
  const student = matches[0];

  if (student && student.feeRecords.length > 0) {
    const feeRecord = student.feeRecords[0];
    const existingPayments = (feeRecord.payments as any[]) || [];
    const alreadyProcessed = existingPayments.some((p) => p.receiptNumber === TransID);

    if (alreadyProcessed) {
      return {
        success: true,
        message: "C2B Paybill payment already processed",
        studentFeeRecordId: feeRecord.id,
      };
    }

    const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
    const totalDue = appliedItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0
    );
    const newAmountPaid = (feeRecord.amountPaid || 0) + amountPaid;
    const newBalance = Math.max(0, totalDue - newAmountPaid);
    const newPaymentStatus = newBalance <= 0 ? "Paid" : "Partially Paid";
    const todayStr = new Date().toISOString().split("T")[0];

    const newPaymentEntry = {
      paymentId: `pay_c2b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      receiptNumber: TransID,
      amount: amountPaid,
      method: "MPESA_C2B",
      reference: TransID,
      billRefNumber: cleanRef,
      phone,
      date: todayStr,
      recordedAt: new Date().toISOString(),
    };

    await prisma.$transaction(async (tx) => {
      await tx.studentFeeRecord.update({
        where: { id: feeRecord.id },
        data: {
          amountPaid: newAmountPaid,
          paymentStatus: newPaymentStatus,
          lastPaymentDate: todayStr,
          payments: {
            push: newPaymentEntry,
          },
        },
      });

      // Update active payment link if exists
      const activeLink = await (tx as any).schoolFeePaymentLink.findFirst({
        where: { studentFeeRecordId: feeRecord.id },
      });

      if (activeLink) {
        await (tx as any).schoolFeePaymentLink.update({
          where: { id: activeLink.id },
          data: {
            status: newBalance <= 0 ? "PAID" : "ACTIVE",
            successfulPaymentsCount: { increment: 1 },
            lastPaymentDate: new Date(),
            lastPaymentReceipt: TransID,
            notes: `${activeLink.notes || ""} [Auto-Reconciled C2B Paybill ${TransID}: KES ${amountPaid} on ${todayStr}]`.trim(),
          },
        });
      }
    });

    void announceFeePayment({ companyId: student.companyId, studentId: student.id, title: "School fee payment received", message: `Received KES ${amountPaid.toLocaleString()} (${TransID}) for ${student.firstName} ${student.lastName}. Balance: KES ${newBalance.toLocaleString()}.`, receipt: TransID }).catch(() => undefined);

    NotificationService.publishEvent({
      title: "Manual Paybill Payment Reconciled",
      message: `Received KES ${amountPaid.toLocaleString()} via M-Pesa Paybill (${TransID}) for ${student.firstName} ${student.lastName} (Adm: ${student.admissionNumber}).`,
      eventType: "PAYMENT_COMPLETED",
      severity: "INFO",
      companyId: student.companyId || undefined,
      actionUrl: await feesPage(student.companyId),
      resourceType: "payment",
      resourceId: TransID,
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `c2b_fee_pay_${TransID}`,
    }).catch(() => { });

    return {
      success: true,
      message: `Reconciled C2B paybill payment of KES ${amountPaid} to ${student.firstName} ${student.lastName} (${student.admissionNumber})`,
      studentFeeRecordId: feeRecord.id,
    };
  }

  // 2. Match an order by the tracking number (or id) typed as the account number
  const order = await prisma.customerOrder.findFirst({
    where: {
      OR: [
        { trackingNumber: { equals: cleanRef, mode: "insensitive" } },
        ...(/^[0-9a-fA-F]{24}$/.test(cleanRef) ? [{ id: cleanRef }] : []),
      ],
    },
  });

  if (order) {
    const total = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
    const orderRef = order.trackingNumber || order.id;
    const problem =
      order.paymentStatus === "COMPLETED"
        ? "it was already paid"
        : order.paymentStatus === "REFUNDED" || ["CANCELLED", "REFUNDED", "DISPUTED", "CHARGEBACK"].includes(order.status)
          ? `it is ${order.status.toLowerCase()}`
          : amountPaid <= total - 1
            ? `its total is KES ${total.toLocaleString()}`
            : null;

    if (problem) {
      // The money is real but does not settle this order, so staff must decide what to do.
      if (order.companyId) {
        NotificationService.publishEvent({
          title: "M-Pesa payment needs attention",
          message: `Received KES ${amountPaid.toLocaleString()} (${TransID}) for order ${orderRef}, but ${problem}.`,
          eventType: "PAYMENT_FAILED",
          severity: "WARNING",
          companyId: order.companyId,
          actionUrl: `/admin/orders?orderId=${order.id}`,
          resourceType: "payment",
          resourceId: TransID,
          recipientPolicy: { type: "STORE_STAFF" },
          channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
          idempotencyKey: `c2b_attention_${TransID}`,
        }).catch(() => {});
      }
      return {
        success: false,
        message: `C2B payment ${TransID} was not applied to order ${orderRef}: ${problem}.`,
        orderId: order.id,
      };
    }

    const platformShortcode = getPlatformMpesaCredentials().shortcode;
    const isPlatformPaybill = Boolean(platformShortcode) && String(payload.BusinessShortCode || "") === platformShortcode;
    await syncAuthoritativePayment({
      orderId: order.id,
      transactionId: TransID,
      providerTransactionId: TransID,
      internalReference: cleanRef,
      amount: amountPaid,
      provider: "MPESA",
      channel: order.channel || "WEBSITE",
      status: "COMPLETED",
      companyId: order.companyId || undefined,
      paidAt: new Date(),
      metadata: {
        billRefNumber: cleanRef,
        transTime: payload.TransTime,
        phone,
        type: "C2B_PAYBILL",
        ownership: isPlatformPaybill ? "GHUBA_MANAGED" : "MERCHANT_MANAGED",
      },
    });

    return {
      success: true,
      message: `Reconciled C2B payment to Order #${orderRef}`,
      orderId: order.id,
    };
  }

  return {
    success: false,
    message: `C2B payment received (${TransID}) but no student admission number or order matched '${cleanRef}'.`,
  };
}
