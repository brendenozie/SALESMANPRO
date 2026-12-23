import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { generateReferenceCode } from "@/lib/nonprofit/audit";
import { dispatchNonprofitNotification } from "@/lib/nonprofit/notifications";

export interface ReconcileDonationInput {
  reference: string;
  gateway: "MPESA" | "PAYSTACK";
  isSuccess: boolean;
  amountPaid?: number;
  receiptNumber?: string | null;
  failureReason?: string | null;
  donationId?: string | null;
  /** Set when a store's own gateway account confirmed it: only that store's donations can match. */
  companyId?: string | null;
}

/**
 * Authoritatively settles or fails a PENDING nonprofit donation from a verified
 * payment gateway webhook (M-Pesa Daraja or Paystack).
 * Idempotent: if the donation is already SUCCESS, it will not double-increment Campaign.currentAmount.
 */
export async function reconcileNonprofitDonation(input: ReconcileDonationInput) {
  const { reference, gateway, isSuccess, amountPaid, receiptNumber, failureReason, donationId, companyId } = input;

  const donation = await prisma.donation.findFirst({
    where: {
      ...(companyId ? { companyId } : {}),
      OR: [
        { transactionId: reference },
        ...(donationId && /^[0-9a-fA-F]{24}$/.test(donationId) ? [{ id: donationId }] : []),
      ],
    },
  });

  if (!donation) {
    return { matched: false, alreadyProcessed: false };
  }

  if (donation.status === "SUCCESS") {
    return { matched: true, alreadyProcessed: true, donation };
  }

  if (isSuccess) {
    const finalReceipt = receiptNumber || donation.receiptNumber || generateReferenceCode("RCP");

    const updated = await prisma.$transaction(async (tx) => {
      const updatedDonation = await tx.donation.update({
        where: { id: donation.id },
        data: {
          status: "SUCCESS",
          receiptNumber: finalReceipt,
          verifiedAt: new Date(),
          verifiedBy: `${gateway}_WEBHOOK`,
          notes: donation.notes
            ? `${donation.notes} | Verified via ${gateway} (${finalReceipt})`
            : `Verified via ${gateway} (${finalReceipt})`,
        },
      });

      if (donation.campaignId) {
        await tx.campaign.update({
          where: { id: donation.campaignId },
          data: {
            currentAmount: { increment: amountPaid && amountPaid > 0 ? amountPaid : donation.amount },
          },
        });
      }

      return updatedDonation;
    });

    if (donation.companyId) {
      try {
        await cacheDel(`tenant:${donation.companyId}:donations:*`);
        await cacheDel(`tenant:${donation.companyId}:campaigns:*`);
        await cacheDel(`tenant:${donation.companyId}:nonprofit:*`);
      } catch {}

      const donorProfile = await prisma.donor.findUnique({
        where: { id: donation.donorId },
        select: { phoneNumber: true, name: true, email: true },
      });

      await dispatchNonprofitNotification({
        companyId: donation.companyId,
        userId: donation.userId,
        recipientEmail: donation.donorEmail || donorProfile?.email,
        recipientPhone: donorProfile?.phoneNumber,
        recipientName: donation.donorName || donorProfile?.name || "Supporter",
        eventType: "PAYMENT_COMPLETED",
        title: "Donation Receipt Confirmed",
        subject: `Donation Receipt ${finalReceipt}`,
        message: `Thank you for your verified contribution of ${donation.currency} ${donation.amount.toLocaleString()} via ${gateway}. Receipt Reference: ${finalReceipt}.`,
        idempotencyKey: `don_receipt_${donation.id}`,
      });
    }

    return { matched: true, alreadyProcessed: false, donation: updated };
  }

  const failed = await prisma.donation.update({
    where: { id: donation.id },
    data: {
      status: "FAILED",
      notes: donation.notes
        ? `${donation.notes} | ${gateway} Failed: ${failureReason || "Declined"}`
        : `${gateway} Failed: ${failureReason || "Declined"}`,
    },
  });

  if (donation.companyId) {
    try {
      await cacheDel(`tenant:${donation.companyId}:donations:*`);
      await cacheDel(`tenant:${donation.companyId}:nonprofit:*`);
    } catch {}
  }

  return { matched: true, alreadyProcessed: false, donation: failed };
}
