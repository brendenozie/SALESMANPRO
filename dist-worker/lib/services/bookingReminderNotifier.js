"use strict";
/**
 * lib/services/bookingReminderNotifier.ts
 *
 * Automated Pre-Appointment Reminder Engine for ServiceBooking records.
 * Queries upcoming CONFIRMED / RESCHEDULED bookings within the requested window
 * (e.g. 24h or 2h) and dispatches WhatsApp reminders via the company's active
 * Meta WhatsApp account or platform fallback, deduplicated via ServiceBooking.auditHistory.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanAndSendUpcomingBookingReminders = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const normalizePhone_1 = require("@/lib/whatsapp/normalizePhone");
const metaClient_1 = require("@/lib/whatsapp/metaClient");
const credentials_1 = require("@/lib/whatsapp/credentials");
const whatsapp_1 = require("@/lib/whatsapp");
function buildBookingStartDateTime(bookingDate, startTime) {
    const dateStr = bookingDate.toISOString().split("T")[0];
    const [hh = "09", mm = "00"] = String(startTime || "09:00").split(":");
    const h = String(Math.max(0, Math.min(23, Number(hh) || 0))).padStart(2, "0");
    const m = String(Math.max(0, Math.min(59, Number(mm) || 0))).padStart(2, "0");
    return new Date(`${dateStr}T${h}:${m}:00.000Z`);
}
async function scanAndSendUpcomingBookingReminders(hoursAhead = 24) {
    const now = new Date();
    const windowEnd = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);
    const queryStart = new Date(now);
    queryStart.setUTCHours(0, 0, 0, 0);
    const queryEnd = new Date(windowEnd);
    queryEnd.setUTCDate(queryEnd.getUTCDate() + 1);
    queryEnd.setUTCHours(23, 59, 59, 999);
    const reminderTag = `REMINDER_SENT_${hoursAhead}H`;
    const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || "salesmanpro.co.ke";
    const bookings = await prismadb_1.default.serviceBooking.findMany({
        where: {
            status: { in: ["CONFIRMED", "RESCHEDULED"] },
            bookingDate: { gte: queryStart, lte: queryEnd },
        },
        include: {
            company: { select: { id: true, name: true, slug: true } },
            marketplaceListing: { select: { title: true, name: true } },
        },
        take: 250,
    });
    const report = {
        scanned: 0,
        sent: 0,
        skippedAlreadySent: 0,
        skippedNoPhone: 0,
        failed: 0,
        hoursAhead,
    };
    for (const booking of bookings) {
        const startDt = buildBookingStartDateTime(booking.bookingDate, booking.startTime);
        if (startDt <= now || startDt > windowEnd) {
            continue;
        }
        report.scanned += 1;
        const auditHistory = Array.isArray(booking.auditHistory)
            ? booking.auditHistory
            : [];
        const alreadySent = auditHistory.some((entry) => typeof entry?.reason === "string" && entry.reason.startsWith(reminderTag));
        if (alreadySent) {
            report.skippedAlreadySent += 1;
            continue;
        }
        const normalizedPhone = (0, normalizePhone_1.normalizePhoneNumber)(booking.customerPhone);
        if (!normalizedPhone) {
            report.skippedNoPhone += 1;
            continue;
        }
        const serviceName = booking.marketplaceListing?.title ||
            booking.marketplaceListing?.name ||
            booking.notes ||
            "Service Appointment";
        const companyName = booking.company?.name || "Service Provider";
        const companySlug = booking.company?.slug || booking.companyId;
        const dateStr = booking.bookingDate.toISOString().split("T")[0];
        const manageUrl = `https://${appDomain}/site/${companySlug}/service-provider/trackorder?ref=${encodeURIComponent(booking.bookingReference)}&phone=${encodeURIComponent(booking.customerPhone)}`;
        const message = `Hello ${booking.customerName}! Reminder from *${companyName}*:\n\n` +
            `Your *${serviceName}* appointment (${booking.bookingReference}) is scheduled for *${dateStr}* at *${booking.startTime}*.\n\n` +
            `Need to reschedule or view details? Open:\n${manageUrl}`;
        try {
            const waAccount = await prismadb_1.default.whatsAppAccount.findFirst({
                where: { companyId: booking.companyId, isActive: true },
                orderBy: { createdAt: "desc" },
            });
            const token = waAccount ? (0, credentials_1.decryptWhatsAppAccessToken)(waAccount) : null;
            if (waAccount?.phoneNumberId && token) {
                const client = new metaClient_1.MetaWhatsAppClient({
                    accessToken: token,
                    phoneNumberId: waAccount.phoneNumberId,
                });
                await client.sendTextMessage({ to: normalizedPhone, body: message });
            }
            else if (process.env.WHATSAPP_API_URL) {
                await (0, whatsapp_1.sendWhatsApp)(normalizedPhone, message);
            }
            else {
                throw new Error("No active WhatsApp channel configured for this tenant");
            }
            await prismadb_1.default.serviceBooking.update({
                where: { id: booking.id },
                data: {
                    auditHistory: [
                        ...auditHistory,
                        {
                            actorName: "System Reminder Cron",
                            actorRole: "SYSTEM",
                            fromStatus: booking.status,
                            toStatus: booking.status,
                            reason: `${reminderTag}: Sent WhatsApp reminder to ${normalizedPhone}`,
                            timestamp: new Date().toISOString(),
                        },
                    ],
                },
            });
            report.sent += 1;
        }
        catch (err) {
            console.warn(`[BOOKING_REMINDER_FAILED] booking=${booking.bookingReference}:`, err?.message);
            report.failed += 1;
        }
    }
    return report;
}
exports.scanAndSendUpcomingBookingReminders = scanAndSendUpcomingBookingReminders;
