"use strict";
/**
 * lib/notifications/channels/whatsappChannel.ts
 *
 * WhatsApp Cloud API delivery adapter for the SalesmanPro Notification Engine.
 * Resolves tenant WhatsAppAccount credentials (with platform env fallback),
 * normalizes recipient phone numbers, sends via MetaWhatsAppClient, and
 * records durable NotificationDeliveryAttempt rows.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppChannelAdapter = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const metaClient_1 = require("@/lib/whatsapp/metaClient");
const credentials_1 = require("@/lib/whatsapp/credentials");
const normalizePhone_1 = require("@/lib/whatsapp/normalizePhone");
async function resolveWhatsAppClient(companyId) {
    if (companyId && /^[0-9a-fA-F]{24}$/.test(companyId)) {
        const account = await prismadb_1.default.whatsAppAccount.findFirst({
            where: { companyId, isActive: true },
            orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
            select: {
                phoneNumberId: true,
                accessTokenEncrypted: true,
                accessTokenIv: true,
                accessTokenTag: true,
            },
        });
        if (account?.phoneNumberId) {
            const token = (0, credentials_1.decryptWhatsAppAccessToken)(account);
            if (token && !(0, credentials_1.looksLikePlaceholderSecret)(token)) {
                return new metaClient_1.MetaWhatsAppClient({
                    accessToken: token,
                    phoneNumberId: account.phoneNumberId,
                });
            }
        }
    }
    const envToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
    const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
    if (envToken && envPhoneId && !(0, credentials_1.looksLikePlaceholderSecret)(envToken)) {
        return new metaClient_1.MetaWhatsAppClient({
            accessToken: envToken,
            phoneNumberId: envPhoneId,
        });
    }
    return null;
}
class WhatsAppChannelAdapter {
    static async dispatch(options) {
        const { notificationId, title, message, companyId, actionUrl, metadata, recipientUserIds, } = options;
        if (!recipientUserIds || recipientUserIds.length === 0)
            return;
        const client = await resolveWhatsAppClient(companyId);
        if (!client) {
            return;
        }
        const users = await prismadb_1.default.user.findMany({
            where: {
                id: { in: recipientUserIds },
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                phone: true,
            },
        });
        const fullActionUrl = actionUrl
            ? actionUrl.startsWith("http")
                ? actionUrl
                : `https://ghuba.shop${actionUrl.startsWith("/") ? "" : "/"}${actionUrl}`
            : "";
        for (const user of users) {
            const normalizedPhone = (0, normalizePhone_1.normalizePhoneNumber)(user.phone || "");
            if (!normalizedPhone)
                continue;
            const lines = [
                `*${title}*`,
                "",
                message,
                ...(metadata?.awardCode ? ["", `Award Code: *${metadata.awardCode}*`] : []),
                ...(fullActionUrl ? ["", `Open: ${fullActionUrl}`] : []),
            ];
            try {
                await client.sendTextMessage({
                    to: normalizedPhone,
                    body: lines.join("\n"),
                    previewUrl: Boolean(fullActionUrl),
                });
                await prismadb_1.default.notificationDeliveryAttempt.create({
                    data: {
                        notificationId,
                        channel: "WHATSAPP",
                        recipientId: user.id,
                        destination: normalizedPhone,
                        status: "SENT",
                        attempts: 1,
                        sentAt: new Date(),
                    },
                });
            }
            catch (err) {
                console.error(`[WhatsAppChannelAdapter] Failed to send WhatsApp to ${normalizedPhone}:`, err?.message || err);
                await prismadb_1.default.notificationDeliveryAttempt.create({
                    data: {
                        notificationId,
                        channel: "WHATSAPP",
                        recipientId: user.id,
                        destination: normalizedPhone,
                        status: "FAILED",
                        error: err?.message || "WhatsApp delivery failed",
                        attempts: 1,
                    },
                });
            }
        }
    }
}
exports.WhatsAppChannelAdapter = WhatsAppChannelAdapter;
