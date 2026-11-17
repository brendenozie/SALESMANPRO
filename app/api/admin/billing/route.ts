import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const createBillingInvoiceSchema = z.object({
  customerName: z.string().trim().optional(),
  customerEmail: z.string().trim().optional().nullable(),
  customerPhone: z.string().trim().optional().nullable(),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  serviceType: z.string().trim().optional(),
  dueDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  orderId: objectIdSchema.optional().nullable(),
});

function mapInvoiceStatus(status: string, dueDate: Date): 'Paid' | 'Pending' | 'Overdue' | 'Disputed' {
  if (status === 'PAID') return 'Paid';
  if (status === 'CANCELLED' || status === 'CANCELED') return 'Disputed';
  if (new Date() > new Date(dueDate)) return 'Overdue';
  return 'Pending';
}

    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          // 1. Fetch canonical invoices for this company
          const invoices = await prisma.invoice.findMany({
            where: { companyId },
            orderBy: { createdAt: "desc" },
            take: 200,
            include: {
              order: { select: { id: true, name: true, delivery: true } },
              client: { select: { name: true } },
              consumer: { select: { name: true } },
            },
          });

          // 2. Fetch completed/paid deliveries to calculate actual delivery revenue
          const deliveries = await prisma.delivery.findMany({
            where: { companyId },
            select: { id: true, totalAmount: true, deliveryFee: true, status: true },
            take: 500,
          });

          // 3. Fetch direct operating expenses (fuel and maintenance)
          const [fuelAgg, maintenanceAgg] = await Promise.all([
            prisma.transportFuelLog.aggregate({
              where: { vehicle: { companyId } },
              _sum: { cost: true, quantity: true },
            }),
            prisma.transportMaintenance.aggregate({
              where: { vehicle: { companyId } },
              _sum: { cost: true },
            }),
          ]);

          const mappedInvoices = invoices.map((inv) => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            clientName: inv.customerName || inv.client?.name || inv.consumer?.name || 'Logistics Client',
            amount: inv.amount,
            dueDate: inv.dueDate.toISOString(),
            status: mapInvoiceStatus(inv.status, inv.dueDate),
            serviceType: inv.notes?.includes('Long Haul') ? 'Long Haul' : inv.notes?.includes('Warehousing') ? 'Warehousing' : 'Last Mile',
            tax: inv.taxAmount || Math.round(inv.amount * 0.16),
          }));

          const totalRevenue = deliveries.reduce((acc, curr) => acc + (curr.totalAmount || curr.deliveryFee || 0), 0) +
            invoices.filter(i => i.status === 'PAID').reduce((acc, curr) => acc + curr.amount, 0);

          const pendingReceivables = invoices.filter(i => i.status !== 'PAID').reduce((acc, curr) => acc + curr.amount, 0);
          const totalFuelCost = fuelAgg._sum.cost || 0;
          const totalMaintenanceCost = maintenanceAgg._sum.cost || 0;
          const directOperatingExpenses = totalFuelCost + totalMaintenanceCost;
          const grossOperationalResult = totalRevenue - directOperatingExpenses;

          return json({
            success: true,
            data: mappedInvoices,
            financialSummary: {
              totalRevenue,
              pendingReceivables,
              totalFuelCost,
              totalMaintenanceCost,
              directOperatingExpenses,
              grossOperationalResult,
            },
          });
        } catch (error: any) {
          console.error("[BILLING_GET_ERROR]", error);
          return json({ success: false, message: "Failed to fetch billing" }, 500);
        }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

      export const POST = withApiHandler(
        async (req: NextRequest, context) => {
          try {
            const companyId = context.companyId!;
            const parsed = await parseJsonBody(req, createBillingInvoiceSchema);
            if ("error" in parsed) {
              return parsed.error;
            }

            const {
              customerName,
              customerEmail,
              customerPhone,
              amount,
              serviceType,
              dueDate,
              notes,
              orderId,
            } = parsed.data;

            const invoiceNumber = `INV-LOG-${Date.now().toString().slice(-6)}`;
            const amt = Number(amount);
            const tax = Math.round(amt * 0.16);

            const newInvoice = await prisma.invoice.create({
              data: {
                companyId,
                invoiceNumber,
                customerName: customerName || "Logistics Client",
                customerEmail: customerEmail || null,
                customerPhone: customerPhone || null,
                subtotal: amt - tax,
                taxAmount: tax,
                amount: amt,
                amountDue: amt,
                amountPaid: 0,
                status: "PENDING",
                dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
                notes: notes || `Service: ${serviceType || 'Last Mile Delivery'}`,
                orderId: orderId || null,
              },
            });

      return json({
          success: true,
          message: "Invoice generated successfully",
          data: newInvoice,
        }, 201);
    } catch (error: any) {
      console.error("[BILLING_POST_ERROR]", error);
      return json({ success: false, message: "Failed to create invoice" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
