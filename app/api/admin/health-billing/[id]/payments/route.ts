/**
 * app/api/admin/health-billing/[id]/payments/route.ts
 *
 * Money a clinic has taken against a patient invoice, in full or in part. This records what staff
 * received; it does not charge anyone.
 */
import { randomBytes } from "crypto";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { balanceOf, BILLING_WRITE, formatInvoice, invoiceAmount, PAYMENT_METHODS, paidOn } from "@/lib/healthcare/billing";

const paymentSchema = z.object({
  amount: z.union([z.number(), z.string()]),
  method: z.string().refine((m) => PAYMENT_METHODS.includes(m), "Please choose a payment method"),
  reference: z.string().trim().max(120).optional().nullable(),
});

export const POST = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return formatResponse(false, null, "Invoice not found", 404);
    const parsed = await parseJsonBody(req, paymentSchema);
    if (!parsed.success) return parsed.response;
    const amount = invoiceAmount(parsed.data.amount);
    if (amount === null) return formatResponse(false, null, "Please enter an amount greater than zero", 400);
    const reference = parsed.data.reference || null;

    const pay = () =>
      prisma.$transaction(async (tx) => {
        const invoice = await tx.patientInvoices.findFirst({ where: { id, companyId: context.companyId! } });
        if (!invoice) return { failure: formatResponse(false, null, "Invoice not found", 404) };
        if (["PAID", "CANCELED", "CANCELLED"].includes(invoice.status)) {
          return { failure: formatResponse(false, null, `This invoice is already ${invoice.status.toLowerCase()}`, 409) };
        }
        const payments = (invoice.payments || []) as any[];
        if (reference && payments.some((p) => p.reference === reference)) {
          return { failure: formatResponse(false, null, "A payment with this reference is already recorded", 409) };
        }
        if (amount > balanceOf(invoice)) {
          return { failure: formatResponse(false, null, `Only ${balanceOf(invoice)} is left to pay on this invoice`, 400) };
        }
        const paid = Math.round((paidOn(invoice) + amount) * 100) / 100;
        const settled = paid >= invoice.amount;
        const payment = {
          id: randomBytes(8).toString("hex"), amount, method: parsed.data.method, reference,
          receivedByUserId: context.user!.id, at: new Date().toISOString(),
        };
        const updated = await tx.patientInvoices.update({
          where: { id },
          data: {
            amountPaid: paid,
            payments: [...payments, payment] as any,
            status: settled ? "PAID" : "PARTIALLY_PAID",
            ...(settled ? { paidAt: new Date() } : {}),
          },
          include: { patient: { select: { name: true, email: true } } },
        });
        return { updated };
      });

    // Two people taking payment at once: the database refuses one write, which then sees the other's.
    let result: Awaited<ReturnType<typeof pay>> | null = null;
    for (let attempt = 0; !result; attempt++) {
      try {
        result = await pay();
      } catch (error: any) {
        if (error?.code !== "P2034" || attempt >= 4) throw error;
        await new Promise((r) => setTimeout(r, 30 * (attempt + 1)));
      }
    }
    if ("failure" in result) return result.failure!;
    await cacheDel(`tenant:${context.companyId}:health-billing:*`).catch(() => {});
    return formatResponse(true, formatInvoice(result.updated), "Payment recorded", 201);
  },
  { requiredPermissions: BILLING_WRITE, companyRecords: { id: "patientInvoices" } },
);
