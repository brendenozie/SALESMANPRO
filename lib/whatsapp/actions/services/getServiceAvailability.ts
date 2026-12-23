/**
 * lib/whatsapp/actions/services/getServiceAvailability.ts
 */

import prisma from "@/server/db/prismadb";
import { calculateServiceAvailability } from "@/lib/services/availabilityEngine";
import {
  createAuthoritativeServiceBooking,
  transitionServiceBookingStatus,
  SlotConflictError,
} from "@/lib/services/serviceLifecycle";
import type {
  WhatsAppActionContext,
  WhatsAppActionResult,
  getServiceAvailabilityActionSchema,
} from "../../types";
import { z } from "zod";

type GetServiceAvailabilityArgs = z.infer<typeof getServiceAvailabilityActionSchema>["arguments"];

export async function getServiceAvailability(
  args: GetServiceAvailabilityArgs & { staffId?: string; staffName?: string },
  context: WhatsAppActionContext,
): Promise<WhatsAppActionResult> {
  const targetDateStr = args.date || new Date().toISOString().split("T")[0];
  let resolvedStaffId = args.staffId;
  if (!resolvedStaffId && args.staffName) {
    const matched = await prisma.staffProfile.findFirst({
      where: {
        companyId: context.companyId,
        employmentStatus: "ACTIVE",
        user: { name: { contains: args.staffName, mode: "insensitive" } },
      },
      select: { id: true },
    });
    if (matched) resolvedStaffId = matched.id;
  }

  // Call authoritative availability engine
  const availability = await calculateServiceAvailability({
    companyId: context.companyId,
    serviceId: args.serviceId,
    staffId: resolvedStaffId,
    date: targetDateStr,
  });

  const availableSlots = availability.slots.filter((s) => s.available).map((s) => s.startTime);
  const staffSummary = availability.staffMembers.length > 0
    ? `\n*Available Specialists:* ${availability.staffMembers.map((s) => s.name).join(", ")}`
    : "";
  const targetDate = new Date(targetDateStr);
  const dateString = isNaN(targetDate.getTime())
    ? targetDateStr
    : targetDate.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

  const formattedMessage = availableSlots.length > 0
    ? `🕒 *Available Times for ${dateString}:*${staffSummary}\n\n${availableSlots.slice(0, 8).map((s) => `• ${s}`).join("\n")}\n\nReply with your preferred time slot to book!`
    : `⚠️ *No slots currently available for ${dateString}.*\nPlease reply with another date (e.g. tomorrow).`;

  return {
    success: true,
    action: "get_service_availability",
    message: formattedMessage,
    data: {
      date: targetDateStr,
      availableSlots,
    },
  };
}

/** Limits a lookup to the person writing. A reference alone does not prove whose booking it is. */
const ownBooking = (context: WhatsAppActionContext) => ({
  customerPhone: { endsWith: String(context.phoneNumber || "").replace(/\D/g, "").slice(-9) || "none" },
});

export async function bookService(
  args: { serviceId?: string; listingId?: string; staffId?: string; staffName?: string; date: string; timeSlot: string; notes?: string },
  context: WhatsAppActionContext,
): Promise<WhatsAppActionResult> {
  const [hour, minute] = args.timeSlot.split(":").map(Number);
  const appointmentDate = new Date(args.date);
  appointmentDate.setHours(hour ?? 9, minute ?? 0, 0, 0);

  let resolvedStaffId = args.staffId;
  if (!resolvedStaffId && args.staffName) {
    const matched = await prisma.staffProfile.findFirst({
      where: {
        companyId: context.companyId,
        employmentStatus: "ACTIVE",
        user: { name: { contains: args.staffName, mode: "insensitive" } },
      },
      select: { id: true },
    });
    if (matched) resolvedStaffId = matched.id;
  }

  const idempotencyKey = `wa-${context.conversationId || context.waId}-${args.date}-${args.timeSlot}`;

  try {
    const { booking: newBooking, alreadyExists } = await createAuthoritativeServiceBooking({
      companyId: context.companyId,
      marketplaceListingId: args.listingId || args.serviceId || null,
      assignedStaffId: resolvedStaffId || null,
      customerName: context.customerName ?? "WhatsApp Client",
      customerPhone: context.phoneNumber,
      bookingDate: args.date,
      startTime: args.timeSlot,
      channel: "WHATSAPP",
      notes: args.notes ?? "Booked via WhatsApp AI Assistant",
      idempotencyKey,
      conversationId: context.conversationId,
      actorId: context.waId,
      actorRole: "CUSTOMER",
    });

    const formattedDate = appointmentDate.toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    const ref = newBooking.bookingReference || newBooking.id;

    return {
      success: true,
      action: "create_service_booking",
      message: alreadyExists
        ? `🗓️ *Booking Already Reserved*\n\n• Date & Time: *${formattedDate}*\n• Booking Ref: \`${ref}\`\n\nReply *CONFIRM* to finalize!`
        : `🗓️ *Appointment Requested!*\n\n• Date & Time: *${formattedDate}*\n• Service: ${args.notes ?? "Standard Service"}\n• Booking Ref: \`${ref}\`\n\nWe have reserved your slot. Reply *CONFIRM* to finalize!`,
      data: { serviceBooking: newBooking, bookingReference: ref, alreadyExists },
    };
  } catch (err: any) {
    if (err instanceof SlotConflictError) {
      return {
        success: false,
        action: "create_service_booking",
        message: "⚠️ *That time slot was just reserved by someone else.* Please reply with another time.",
      };
    }
    throw err;
  }
}

export async function confirmServiceBooking(
  args: { appointmentId: string; confirmation: true },
  context: WhatsAppActionContext,
): Promise<WhatsAppActionResult> {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(args.appointmentId);
  const booking = await prisma.serviceBooking.findFirst({
    where: {
      companyId: context.companyId,
      ...(isObjectId
        ? { id: args.appointmentId }
        : { bookingReference: args.appointmentId }),
      ...ownBooking(context),
    },
  });

  if (booking) {
    const ref = booking.bookingReference || booking.id;
    // The business approves and payments confirm. A customer's reply does neither.
    if (booking.status !== "CONFIRMED") {
      const waiting: Record<string, string> = {
        PENDING_APPROVAL: "is waiting for the business to approve it. We will message you as soon as it is.",
        REQUESTED: "is waiting for the business to approve it. We will message you as soon as it is.",
        AWAITING_DEPOSIT: "is waiting for payment. It is confirmed once we receive it.",
      };
      return {
        success: false,
        action: "confirm_service_booking",
        message: `Your booking \`${ref}\` ${waiting[booking.status] || `is currently ${booking.status.toLowerCase().replace(/_/g, " ")}.`}`,
      };
    }
    const updated = booking;
    return {
      success: true,
      action: "confirm_service_booking",
      message: `✅ *Appointment Confirmed!*\n\nBooking Ref: \`${ref}\`\nWe look forward to serving you!`,
      data: { confirmed: true, bookingId: updated.id, bookingReference: ref },
    };
  }

  // Fallback to legacy Appointment model for pre-migration WhatsApp sessions
  const appointment = isObjectId
    ? await prisma.appointment.findFirst({
        where: { id: args.appointmentId, companyId: context.companyId },
      })
    : null;

  if (!appointment) {
    return {
      success: false,
      action: "confirm_service_booking",
      message: "I couldn't find that booking to confirm.",
    };
  }

  await prisma.appointment.update({
    where: { id: appointment.id },
    data: { status: "CONFIRMED" },
  });

  return {
    success: true,
    action: "confirm_service_booking",
    message: `✅ *Appointment Confirmed!*\n\nBooking ID: \`${appointment.id}\`\nWe look forward to serving you!`,
    data: { confirmed: true, appointmentId: appointment.id },
  };
}

export async function cancelServiceBooking(
  args: { appointmentId: string; reason: string },
  context: WhatsAppActionContext,
): Promise<WhatsAppActionResult> {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(args.appointmentId);
  const booking = await prisma.serviceBooking.findFirst({
    where: {
      companyId: context.companyId,
      ...(isObjectId
        ? { id: args.appointmentId }
        : { bookingReference: args.appointmentId }),
      ...ownBooking(context),
    },
  });

  if (booking) {
    const updated = await transitionServiceBookingStatus({
      bookingId: booking.id,
      companyId: context.companyId,
      toStatus: "CANCELLED",
      actorId: context.waId,
      actorRole: "CUSTOMER",
      reason: args.reason || "Cancelled via WhatsApp",
    });

    const ref = updated.bookingReference || updated.id;
    return {
      success: true,
      action: "cancel_service_booking",
      message: `Booking \`${ref}\` has been cancelled as requested.`,
      data: { cancelled: true, bookingId: updated.id },
    };
  }

  const appointment = isObjectId
    ? await prisma.appointment.findFirst({
        where: { id: args.appointmentId, companyId: context.companyId },
      })
    : null;

  if (!appointment) {
    return {
      success: false,
      action: "cancel_service_booking",
      message: "I couldn't find that appointment to cancel.",
    };
  }

  await prisma.appointment.update({
    where: { id: appointment.id },
    data: { status: "CANCELED" },
  });

  return {
    success: true,
    action: "cancel_service_booking",
    message: `Appointment #${appointment.id} has been cancelled as requested.`,
    data: { cancelled: true },
  };
}
