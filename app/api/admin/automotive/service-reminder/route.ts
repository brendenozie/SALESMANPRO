import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { sendTenantWhatsAppNotification } from "@/lib/whatsapp/outbound";

const reminderSchema = z.object({
  listingId: objectIdSchema,
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(40).optional(),
  reminderType: z.string().max(80).optional(),
  dueDays: z.number().int().min(1).max(365).optional(),
});

/**
 * POST /api/admin/automotive/service-reminder
 * Schedules a post-sale 3-month / 5,000 km service retention follow-up task and logs audit trail.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, reminderSchema);
      if (!parsed.success) return parsed.response;

      const { listingId, customerName, customerPhone, reminderType, dueDays = 90 } = parsed.data;

      const listing = await prisma.marketplaceListings.findFirst({
        where: { id: listingId, companyId },
        select: { id: true, name: true, contactName: true, contact: true },
      });

      if (!listing) {
        return NextResponse.json({ success: false, message: "Vehicle listing not found" }, { status: 404 });
      }

      const now = new Date();
      const dueDate = new Date(now.getTime() + dueDays * 24 * 60 * 60 * 1000);
      const label = reminderType || "5,000 km / 90-Day Service Checkup";
      const targetCustomer = customerName || listing.contactName || "Vehicle Buyer";
      const targetPhone = customerPhone || listing.contact || "";

      const [updatedListing, task] = await Promise.all([
        prisma.marketplaceListings.update({
          where: { id: listing.id },
          data: { lastServiceReminderAt: now },
          select: { id: true, lastServiceReminderAt: true },
        }),
        prisma.task
          .create({
            data: {
              companyId,
              taskName: `${label}: ${listing.name} (${targetCustomer}${targetPhone ? ` • ${targetPhone}` : ""})`,
              status: "PENDING",
              dueDate,
              dueTime: "09:00",
              assignedToId: context.user!.id,
              createdById: context.user!.id,
            },
            select: { id: true, taskName: true, dueDate: true },
          })
          .catch(() => null),
      ]);

      await prisma.auditLog
        .create({
          data: {
            userId: context.user!.id,
            action: "SERVICE_RETENTION_REMINDER",
            details: JSON.stringify({
              companyId,
              entityType: "marketplaceListings",
              entityId: listing.id,
              reminderType: label,
              customerName: targetCustomer,
              customerPhone: targetPhone,
              dueDate: dueDate.toISOString(),
              taskId: task?.id || null,
            }),
          },
        })
        .catch(() => null);

      const whatsappResult = await sendTenantWhatsAppNotification({
        companyId,
        to: targetPhone,
        text: `Hello ${targetCustomer}, your ${label} for ${listing.name} is scheduled for ${dueDate.toLocaleDateString()}. Reply to confirm or reschedule your service bay slot.`,
      });

      return NextResponse.json({
        success: true,
        message: `Service retention reminder scheduled for ${dueDate.toLocaleDateString()}${whatsappResult.sent ? " (WhatsApp sent)" : ""}.`,
        data: { listing: updatedListing, task, whatsapp: whatsappResult },
      });
    } catch (error: any) {
      console.error("[AUTOMOTIVE_SERVICE_REMINDER_POST_ERROR]", error);
      return NextResponse.json({ success: false, message: "Failed to schedule service reminder" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
