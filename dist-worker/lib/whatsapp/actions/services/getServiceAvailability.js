"use strict";
/**
 * lib/whatsapp/actions/services/getServiceAvailability.ts
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelServiceBooking = exports.confirmServiceBooking = exports.bookService = exports.getServiceAvailability = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const availabilityEngine_1 = require("@/lib/services/availabilityEngine");
const serviceLifecycle_1 = require("@/lib/services/serviceLifecycle");
async function getServiceAvailability(args, context) {
    const targetDateStr = args.date || new Date().toISOString().split("T")[0];
    // Call authoritative availability engine
    const availability = await (0, availabilityEngine_1.calculateServiceAvailability)({
        companyId: context.companyId,
        serviceId: args.serviceId,
        date: targetDateStr,
        durationMinutes: 30,
    });
    const availableSlots = availability.slots.filter((s) => s.available).map((s) => s.startTime);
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
        ? `🕒 *Available Times for ${dateString}:*\n\n${availableSlots.slice(0, 8).map((s) => `• ${s}`).join("\n")}\n\nReply with your preferred time slot to book!`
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
exports.getServiceAvailability = getServiceAvailability;
async function bookService(args, context) {
    const [hour, minute] = args.timeSlot.split(":").map(Number);
    const appointmentDate = new Date(args.date);
    appointmentDate.setHours(hour ?? 9, minute ?? 0, 0, 0);
    const idempotencyKey = `wa-${context.conversationId || context.waId}-${args.date}-${args.timeSlot}`;
    try {
        const { booking: newBooking, alreadyExists } = await (0, serviceLifecycle_1.createAuthoritativeServiceBooking)({
            companyId: context.companyId,
            marketplaceListingId: args.listingId || args.serviceId || null,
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
    }
    catch (err) {
        if (err instanceof serviceLifecycle_1.SlotConflictError) {
            return {
                success: false,
                action: "create_service_booking",
                message: "⚠️ *That time slot was just reserved by someone else.* Please reply with another time.",
            };
        }
        throw err;
    }
}
exports.bookService = bookService;
async function confirmServiceBooking(args, context) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(args.appointmentId);
    const booking = await prismadb_1.default.serviceBooking.findFirst({
        where: {
            companyId: context.companyId,
            ...(isObjectId
                ? { id: args.appointmentId }
                : { bookingReference: args.appointmentId }),
        },
    });
    if (booking) {
        const updated = await (0, serviceLifecycle_1.transitionServiceBookingStatus)({
            bookingId: booking.id,
            companyId: context.companyId,
            toStatus: "CONFIRMED",
            actorId: context.waId,
            actorRole: "CUSTOMER",
            reason: "Confirmed via WhatsApp",
        });
        const ref = updated.bookingReference || updated.id;
        return {
            success: true,
            action: "confirm_service_booking",
            message: `✅ *Appointment Confirmed!*\n\nBooking Ref: \`${ref}\`\nWe look forward to serving you!`,
            data: { confirmed: true, bookingId: updated.id, bookingReference: ref },
        };
    }
    // Fallback to legacy Appointment model for pre-migration WhatsApp sessions
    const appointment = isObjectId
        ? await prismadb_1.default.appointment.findFirst({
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
    await prismadb_1.default.appointment.update({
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
exports.confirmServiceBooking = confirmServiceBooking;
async function cancelServiceBooking(args, context) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(args.appointmentId);
    const booking = await prismadb_1.default.serviceBooking.findFirst({
        where: {
            companyId: context.companyId,
            ...(isObjectId
                ? { id: args.appointmentId }
                : { bookingReference: args.appointmentId }),
        },
    });
    if (booking) {
        const updated = await (0, serviceLifecycle_1.transitionServiceBookingStatus)({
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
        ? await prismadb_1.default.appointment.findFirst({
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
    await prismadb_1.default.appointment.update({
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
exports.cancelServiceBooking = cancelServiceBooking;
