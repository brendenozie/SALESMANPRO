import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { SERVICE_REMINDER } from "@/lib/automotive/serviceRetentionNotifier";

const schema = z.object({
  listingId: objectIdSchema,
  dueDays: z.number().int().min(1).max(730).default(90),
});

/**
 * POST /api/admin/automotive/service-reminder
 * Plans a service reminder for whoever bought the vehicle. The cron worker sends it on the day.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    const companyId = context.companyId!;
    const { listingId, dueDays } = parsed.data;
    // The contact on a listing is the dealership's own, so the buyer comes from the sale.
    const sale = await prisma.offerContract.findFirst({ where: { companyId, propertyId: listingId, status: "Closed" }, orderBy: { closureDate: "desc" }, select: { id: true, propertyName: true, clientName: true } });
    if (!sale) return formatResponse(false, null, "Complete the sale of this vehicle under Deals first, so we know who to remind", 409);

    const planned = await prisma.task.findFirst({ where: { companyId, kind: SERVICE_REMINDER, status: "PENDING", description: { contains: sale.id } }, select: { id: true, dueDate: true } });
    const dueDate = new Date(Date.now() + dueDays * 86_400_000);
    const task = planned
      ? await prisma.task.update({ where: { id: planned.id }, data: { dueDate }, select: { id: true, dueDate: true } })
      : await prisma.task.create({
          data: {
            companyId, kind: SERVICE_REMINDER, taskName: `Service reminder: ${sale.propertyName} (${sale.clientName})`,
            description: `Sent to the buyer automatically on the day. Deal ${sale.id}`,
            status: "PENDING", dueDate, dueTime: "09:00", assignedToId: context.user!.id, createdById: context.user!.id,
          },
          select: { id: true, dueDate: true },
        });
    const vehicle = await prisma.marketplaceListings.findFirst({ where: { id: listingId, companyId }, select: { id: true } });
    if (vehicle) await prisma.marketplaceListings.update({ where: { id: vehicle.id }, data: { lastServiceReminderAt: new Date() } });
    return formatResponse(true, { task }, `${sale.clientName} will be reminded on ${dueDate.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.`, 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "services.manage"], companyRecords: { listingId: "marketplaceListings" } },
);
