import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { recordRentPayment } from "@/lib/properties/payments";
import { PropertyError } from "@/lib/properties/units";

const schema = z.object({ amount: z.coerce.number().positive(), method: z.string().max(30).optional(), reference: z.string().max(80).optional() }).passthrough();

/** Rent the office received itself. */
const processPayment = async (req: Request, context: HandlerContext) => {
  const companyId = context.companyId;
  if (!companyId) return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
  const { id: feeId } = context.params || {};
  if (!isValidObjectId(feeId)) return NextResponse.json({ message: "Invalid fee ID" }, { status: 400 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid payment amount" }, { status: 400 });
  try {
    const { fee, excess } = await recordRentPayment({ companyId, feeId, amount: parsed.data.amount, method: parsed.data.method, reference: parsed.data.reference, by: context.user?.name || context.user?.email });
    return NextResponse.json({ message: "Payment processed successfully", data: { updatedFee: { id: fee.id, amountPaid: fee.amountPaid, totalAmount: fee.totalAmount, status: fee.status }, addedToWallet: excess } }, { status: 200 });
  } catch (error) {
    if (error instanceof PropertyError) return NextResponse.json({ message: error.message }, { status: error.status });
    throw error;
  }
};

export const POST = withApiHandler(processPayment, {
  requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage", "finance.transactions"],
});
