import prisma from "@/server/db/prismadb";
import { PaymentStatus } from "@prisma/client";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { usesStoreMpesaCredentials } from "./mpesaService";
import { isUnderpaid, posMpesaSchema } from "./posMpesaTender";

/** A POS M-Pesa payment that cannot be accepted. `status` is the HTTP status to return. */
export class PosPaymentError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface PreparedPosMpesa {
  receipt: string;
  amountReceived: number;
  metadata: Record<string, any>;
}

/**
 * Check a POS M-Pesa payment before the order is created, so a refused payment leaves no order
 * and takes no stock. The caller must already have checked that the user is staff.
 */
export async function preparePosMpesaPayment(params: {
  input: unknown;
  user: any;
  companyId?: string | null;
  saleTotal: number;
  cashierName?: string | null;
}): Promise<PreparedPosMpesa> {
  const { input, user, companyId, saleTotal, cashierName } = params;
  const parsed = posMpesaSchema.safeParse(input);
  if (!parsed.success) throw new PosPaymentError(parsed.error.issues[0]?.message || "Invalid M-Pesa payment.");
  const tender = parsed.data;

  const scope = companyId ? await resolveAuthorizedCompany(user, companyId) : null;
  if (!companyId || !scope?.authorized || scope.companyId !== companyId) {
    throw new PosPaymentError("You cannot record payments for this store.", 403);
  }

  let prepared: PreparedPosMpesa;
  if (tender.type === "STK") {
    const stk = await prisma.posMpesaTransaction.findUnique({
      where: { checkoutRequestId: tender.checkoutRequestId },
    });
    const isUsable =
      stk?.companyId === companyId &&
      stk.status === "COMPLETED" &&
      !(stk.isSimulated && process.env.NODE_ENV === "production");
    if (!stk || !isUsable) throw new PosPaymentError("Safaricom has not confirmed this M-Pesa payment.", 409);

    prepared = {
      receipt: stk.mpesaReceiptNumber || stk.checkoutRequestId,
      amountReceived: stk.amount,
      metadata: {
        type: "POS_STK",
        checkoutRequestId: stk.checkoutRequestId,
        ownership: (await usesStoreMpesaCredentials(companyId)) ? "MERCHANT_MANAGED" : "GHUBA_MANAGED",
      },
    };
  } else {
    prepared = {
      receipt: tender.code,
      amountReceived: tender.amount,
      metadata: {
        type: "POS_TILL",
        // The cashier's word is the only proof, so this never counts as money held by Ghuba.
        ownership: "MERCHANT_MANAGED",
        confirmedByCashier: true,
      },
    };
  }

  if (isUnderpaid(prepared.amountReceived, saleTotal)) {
    throw new PosPaymentError(
      `The customer paid KES ${prepared.amountReceived.toLocaleString()}, but the total is KES ${saleTotal.toLocaleString()}.`
    );
  }

  const used = await prisma.payment.findFirst({
    where: {
      status: { in: [PaymentStatus.COMPLETED, PaymentStatus.REFUNDED] },
      OR: [{ transactionId: prepared.receipt }, { providerTransactionId: prepared.receipt }],
    },
    select: { companyId: true, order: { select: { trackingNumber: true } } },
  });
  if (used) {
    const where = used.companyId === companyId && used.order?.trackingNumber ? ` on order ${used.order.trackingNumber}` : "";
    throw new PosPaymentError(`M-Pesa code ${prepared.receipt} is already recorded${where}.`, 409);
  }

  prepared.metadata = {
    ...prepared.metadata,
    amountReceived: prepared.amountReceived,
    recordedByUserId: user?.id || null,
    cashierName: cashierName || null,
  };
  return prepared;
}

/** Mark a new POS order paid with a payment that passed `preparePosMpesaPayment`. */
export async function settlePosMpesaPayment(
  order: { id: string; companyId?: string | null; trackingNumber?: string | null; totalFinalPrice?: number | null; totalPrice?: number | null },
  prepared: PreparedPosMpesa
) {
  const total = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
  await syncAuthoritativePayment({
    orderId: order.id,
    transactionId: prepared.receipt,
    providerTransactionId: prepared.receipt,
    // Anything paid above the total is kept in the metadata, not counted as revenue.
    amount: Math.min(prepared.amountReceived, total),
    provider: "MPESA",
    channel: "POS",
    status: PaymentStatus.COMPLETED,
    companyId: order.companyId,
    paidAt: new Date(),
    metadata: prepared.metadata,
  });
  return {
    success: true,
    status: "COMPLETED",
    method: "mpesa",
    reference: prepared.receipt,
    message: "M-Pesa payment recorded.",
  };
}
