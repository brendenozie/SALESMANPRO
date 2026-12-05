"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanAndSendTravelReminders = scanAndSendTravelReminders;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const emailService_1 = require("@/lib/email/emailService");
const metaClient_1 = require("@/lib/whatsapp/metaClient");
const credentials_1 = require("@/lib/whatsapp/credentials");
const normalizePhone_1 = require("@/lib/whatsapp/normalizePhone");
const TRAVEL_BOOKING_TYPES = [
    "TOUR_PACKAGE_BOOKING",
    "CUSTOM_TRIP_BOOKING",
    "ACCOMMODATION_BOOKING",
    "FLIGHT_BOOKING",
    "OTHER_TRAVEL_SERVICE",
];
async function dispatchBookingChannelMessage(params) {
    let delivered = false;
    if (params.email && params.email.includes("@")) {
        try {
            await emailService_1.EmailService.sendEmail({
                tenantType: "STORE",
                companyId: params.companyId,
                template: "ORDER_STATUS_UPDATE",
                recipient: params.email,
                data: {
                    customerName: params.customerName,
                    orderNumber: params.bookingRef,
                    trackingNumber: params.bookingRef,
                    status: "REMINDER",
                    subject: params.subject,
                    message: params.message,
                    itemName: params.itemName,
                    date: params.dateStr,
                },
                idempotencyKey: params.idempotencyKey,
            });
            delivered = true;
        }
        catch (err) {
            console.warn("[TravelReminder] Email send failed:", err);
        }
    }
    if (params.phone) {
        try {
            const normalized = (0, normalizePhone_1.normalizePhoneNumber)(params.phone);
            if (normalized) {
                const waAccount = await prismadb_1.default.whatsAppAccount.findFirst({
                    where: { companyId: params.companyId, phoneNumberId: { not: null } },
                    orderBy: { createdAt: "desc" },
                });
                const token = waAccount ? (0, credentials_1.decryptWhatsAppAccessToken)(waAccount) : null;
                if (waAccount?.phoneNumberId && token) {
                    const client = new metaClient_1.MetaWhatsAppClient({
                        accessToken: token,
                        phoneNumberId: waAccount.phoneNumberId,
                    });
                    await client.sendTextMessage({ to: normalized, body: params.message });
                    delivered = true;
                }
            }
        }
        catch (err) {
            console.warn("[TravelReminder] WhatsApp send failed:", err);
        }
    }
    return delivered;
}
/**
 * Automated Travel & Tourism Reminder Scanner (run by self-hosted PM2 cron-worker):
 * 1. Balance-due reminders before TourDeparture.cutoffDate (within 72h) or startDate (within 5d).
 * 2. T-48h pre-departure itinerary, departure location & guide reminders for CONFIRMED bookings.
 */
async function scanAndSendTravelReminders() {
    const now = new Date();
    const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const in5d = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
    const report = {
        balanceScanned: 0,
        balanceSent: 0,
        preDepartureScanned: 0,
        preDepartureSent: 0,
        skippedAlreadySent: 0,
        failed: 0,
    };
    // 1. Balance-Due Reminders
    const unpaidBookings = await prismadb_1.default.booking
        .findMany({
        take: 200,
        where: {
            bookingType: { in: [...TRAVEL_BOOKING_TYPES] },
            status: { in: ["PENDING", "CONFIRMED"] },
            paymentStatus: { in: ["UNPAID", "PARTIALLY_PAID"] },
            balanceDue: { gt: 0 },
            startDate: { gte: now, lte: in5d },
        },
        include: {
            tourPackage: { select: { name: true } },
            departure: { select: { cutoffDate: true, departureDate: true } },
            client: { select: { user: { select: { name: true, email: true, phone: true } } } },
            consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
        },
    })
        .catch(() => []);
    for (const b of unpaidBookings) {
        const cutoff = b.departure?.cutoffDate ? new Date(b.departure.cutoffDate) : null;
        if (cutoff && cutoff > new Date(now.getTime() + 72 * 60 * 60 * 1000)) {
            continue;
        }
        report.balanceScanned += 1;
        const auditLog = Array.isArray(b.auditLog) ? b.auditLog : [];
        if (auditLog.some((e) => e?.action === "BALANCE_REMINDER_SENT")) {
            report.skippedAlreadySent += 1;
            continue;
        }
        const customerName = b.contactName || b.client?.user?.name || b.consumer?.user?.name || "Traveler";
        const email = b.contactEmail || b.client?.user?.email || b.consumer?.user?.email || null;
        const phone = b.contactPhone || b.client?.user?.phone || b.consumer?.user?.phone || null;
        const ref = b.bookingRef || b.id.slice(-6).toUpperCase();
        const tripName = b.title || b.tourPackage?.name || "Travel Package";
        const currency = b.currency || "KES";
        const balance = Number(b.balanceDue || 0).toLocaleString();
        const dueDateStr = (cutoff || b.startDate || now).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
        });
        const msg = `Hi ${customerName}, friendly reminder for your upcoming trip *${tripName}* (${ref}). ` +
            `Your remaining balance of *${currency} ${balance}* is due by *${dueDateStr}*. ` +
            `Please complete payment to keep your reservation secured.`;
        try {
            const ok = await dispatchBookingChannelMessage({
                companyId: b.companyId,
                email,
                phone,
                customerName,
                subject: `Payment Balance Reminder (${ref}) - ${tripName}`,
                message: msg,
                bookingRef: ref,
                itemName: tripName,
                dateStr: dueDateStr,
                idempotencyKey: `travel:balance_reminder:${b.id}`,
            });
            if (ok) {
                await prismadb_1.default.booking.update({
                    where: { id: b.id },
                    data: {
                        auditLog: [
                            ...auditLog,
                            {
                                timestamp: now.toISOString(),
                                actorId: "system-cron",
                                actorName: "Travel Reminder Cron",
                                action: "BALANCE_REMINDER_SENT",
                                note: `Sent balance reminder (${currency} ${balance})`,
                            },
                        ],
                    },
                });
                report.balanceSent += 1;
            }
        }
        catch {
            report.failed += 1;
        }
    }
    // 2. T-48h Pre-Departure Reminders
    const upcomingConfirmed = await prismadb_1.default.booking
        .findMany({
        take: 200,
        where: {
            bookingType: { in: [...TRAVEL_BOOKING_TYPES] },
            status: "CONFIRMED",
            startDate: { gt: now, lte: in48h },
        },
        include: {
            tourPackage: { select: { name: true, departureLocation: true, duration: true } },
            departure: { select: { departureDate: true, guideName: true } },
            client: { select: { user: { select: { name: true, email: true, phone: true } } } },
            consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
        },
    })
        .catch(() => []);
    for (const b of upcomingConfirmed) {
        report.preDepartureScanned += 1;
        const auditLog = Array.isArray(b.auditLog) ? b.auditLog : [];
        if (auditLog.some((e) => e?.action === "PRE_DEPARTURE_48H_SENT")) {
            report.skippedAlreadySent += 1;
            continue;
        }
        const customerName = b.contactName || b.client?.user?.name || b.consumer?.user?.name || "Traveler";
        const email = b.contactEmail || b.client?.user?.email || b.consumer?.user?.email || null;
        const phone = b.contactPhone || b.client?.user?.phone || b.consumer?.user?.phone || null;
        const ref = b.bookingRef || b.id.slice(-6).toUpperCase();
        const tripName = b.title || b.tourPackage?.name || "Travel Package";
        const depDate = b.departure?.departureDate || b.startDate || now;
        const dateStr = new Date(depDate).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
        });
        const pickup = b.tourPackage?.departureLocation || "Confirmed Meeting Point";
        const guide = b.departure?.guideName ? ` Guide: ${b.departure.guideName}.` : "";
        const msg = `Hi ${customerName}! Your trip *${tripName}* (${ref}) departs on *${dateStr}*. ` +
            `Departure point: *${pickup}*.${guide} We look forward to hosting you!`;
        try {
            const ok = await dispatchBookingChannelMessage({
                companyId: b.companyId,
                email,
                phone,
                customerName,
                subject: `Pre-Departure Details (${ref}) - ${tripName}`,
                message: msg,
                bookingRef: ref,
                itemName: tripName,
                dateStr,
                idempotencyKey: `travel:pre_departure_48h:${b.id}`,
            });
            if (ok) {
                await prismadb_1.default.booking.update({
                    where: { id: b.id },
                    data: {
                        auditLog: [
                            ...auditLog,
                            {
                                timestamp: now.toISOString(),
                                actorId: "system-cron",
                                actorName: "Travel Reminder Cron",
                                action: "PRE_DEPARTURE_48H_SENT",
                                note: `Sent 48h pre-departure reminder for ${dateStr}`,
                            },
                        ],
                    },
                });
                report.preDepartureSent += 1;
            }
        }
        catch {
            report.failed += 1;
        }
    }
    return report;
}
