import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { cacheDel } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { afterwards } from "@/lib/properties/leads";
import { CONSUMER_CONTACT, flattenConsumer } from "@/lib/properties/tenants";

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
      include: { hostelMember: { include: { consumer: CONSUMER_CONTACT } }, room: { select: { roomNumber: true } } },
    });
    if (!fee) {
      return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
    }

    // Each attempt writes only if the balance is still what it read, so two payments at once are both counted.
    let settled: { fee: any; excess: number } | null = null;
    try {
      for (let attempt = 0; attempt < 5 && !settled; attempt++) {
        settled = await prisma.$transaction(async (tx) => {
          const current = await tx.hostelFee.findFirst({ where: { id: feeId, companyId } });
          if (!current) return null;
          if (current.status === "PAID") throw new Error("ALREADY_PAID");
          const owed = Math.max(0, current.totalAmount - current.amountPaid);
          const applied = Math.min(paymentAmount, owed);
          const updated = await tx.hostelFee.update({
            where: { id: feeId, amountPaid: current.amountPaid },
            data: { amountPaid: current.amountPaid + applied, status: applied >= owed ? "PAID" : "PARTIAL" },
          });
          const excess = paymentAmount - applied;
          if (excess > 0) {
            await tx.hostelMember.update({ where: { id: current.hostelMemberId }, data: { accountBalance: { increment: excess } } });
          }
          return { fee: updated, excess };
        }).catch((error: any) => {
          // P2025: the balance changed. P2034: the database asked for a retry.
          if (error?.code === "P2025" || error?.code === "P2034") return null;
          throw error;
        });
      }
    } catch (error: any) {
      if (error?.message === "ALREADY_PAID") {
        return NextResponse.json({ message: "This invoice is already fully paid." }, { status: 400 });
      }
      console.error("Payment Transaction Failed:", error);
      return NextResponse.json({ message: "Transaction failed. No changes were made." }, { status: 500 });
    }
    if (!settled) {
      return NextResponse.json({ message: "Another payment is being recorded. Try again." }, { status: 409 });
    }

    try {
      await cacheDel(`tenant:${companyId}:fee:${feeId}`);
      await cacheDel(`tenant:${companyId}:fees:*`);
      await cacheDel(`admin:fees:*`);
    } catch (e) { }

    const tenant = flattenConsumer(fee.hostelMember?.consumer);
    if (tenant?.email || tenant?.phone) {
      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, currency: true } });
      const money = (n: number) => `${company?.currency || "KES"} ${n.toLocaleString("en-US")}`;
      const balance = Math.max(0, settled.fee.totalAmount - settled.fee.amountPaid);
      afterwards(deliverToCustomer({
        companyId,
        name: tenant.name,
        email: tenant.email,
        phone: tenant.phone,
        subject: `Payment received: ${fee.invoiceNumber}`,
        text: `We have received your payment of ${money(paymentAmount)} for invoice ${fee.invoiceNumber}${fee.room?.roomNumber ? ` (unit ${fee.room.roomNumber})` : ""}. ${balance > 0 ? `Balance: ${money(balance)}.` : "It is fully paid."}${settled.excess > 0 ? ` ${money(settled.excess)} was added to your account.` : ""}\n\n${company?.name || ""}`,
        idempotencyKey: `fee:${feeId}:${settled.fee.amountPaid}:${settled.excess}`,
      }));
    }

    return NextResponse.json(
      {
        message: "Payment processed successfully",
        data: { updatedFee: settled.fee, addedToWallet: settled.excess },
      },
      { status: 200 }
    );
  };

export const POST = withApiHandler(processPayment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage"],
});
