import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { cacheDel } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  const processPayment = async (req: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
    }

    const { id: feeId } = context.params || {};
    if (!isValidObjectId(feeId)) {
      return NextResponse.json({ message: "Invalid fee ID" }, { status: 400 });
    }

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const paymentAmount = Number(body.amount);

    if (!paymentAmount || paymentAmount <= 0) {
      return NextResponse.json({ message: "Invalid payment amount" }, { status: 400 });
    }

      const fee = await prisma.hostelFee.findFirst({
        where: { id: feeId, companyId },
        include: { hostelMember: true },
      });

      if(!fee) {
        return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
      }

  if(fee.status === "PAID") {
    return NextResponse.json({ message: "This invoice is already fully paid." }, { status: 400 });
  }

  const amountOwed = fee.totalAmount - fee.amountPaid;
  let newFeeAmountPaid = fee.amountPaid + paymentAmount;
  let newFeeStatus: "OVERDUE" | "PARTIAL" | "PENDING" | "PAID" = fee.status;
  let excessToWallet = 0;

  if (paymentAmount > amountOwed) {
    newFeeAmountPaid = fee.totalAmount;
    newFeeStatus = "PAID";
    excessToWallet = paymentAmount - amountOwed;
  } else if (paymentAmount === amountOwed) {
    newFeeStatus = "PAID";
  } else {
    newFeeStatus = "PARTIAL";
  }

  try {
    const transactionOperations = [];
    transactionOperations.push(
      prisma.hostelFee.update({
        where: { id: feeId },
        data: {
          amountPaid: newFeeAmountPaid,
          status: newFeeStatus,
        },
      })
    );

if (excessToWallet > 0) {
  transactionOperations.push(
    prisma.hostelMember.update({
      where: { id: fee.hostelMemberId },
    data: { accountBalance: { increment: excessToWallet } },
        })
      );
    }

const [updatedFee] = await prisma.$transaction(transactionOperations);

try {
  await cacheDel(`tenant:${companyId}:fee:${feeId}`);
  await cacheDel(`tenant:${companyId}:fees:*`);
  await cacheDel(`admin:fees:*`);
} catch (e) { }

return NextResponse.json(
  {
    message: "Payment processed successfully",
    data: { updatedFee, addedToWallet: excessToWallet },
  },
  { status: 200 }
);
  } catch (error) {
  console.error("Payment Transaction Failed:", error);
  return NextResponse.json({ message: "Transaction failed. No changes were made." }, { status: 500 });
}
};

export const POST = withApiHandler(processPayment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage"],
});
