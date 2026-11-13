"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappAdapter = exports.WhatsAppAdapter = void 0;
/**
 * lib/social/adapters/whatsappAdapter.ts
 * WhatsApp Share & Broadcast Distribution Adapter.
 */
const baseAdapter_1 = require("./baseAdapter");
class WhatsAppAdapter extends baseAdapter_1.BaseSocialPlatformAdapter {
    platform = "WHATSAPP";
    getOAuthUrl(params) {
        return `https://business.facebook.com/wa/manage/home/?state=${encodeURIComponent(params.state)}`;
    }
    async exchangeCodeForToken() {
        throw new Error("WhatsApp Business accounts are connected via the WhatsApp Cloud API settings.");
    }
    async publish(account, input) {
        const shareText = `${input.title ? `*${input.title}*\n\n` : ""}${input.content}${input.linkUrl ? `\n\nRead more: ${input.linkUrl}` : ""}`;
        const shareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
        const recipientPhone = input.platformSpecificOptions?.recipientPhone;
        if (recipientPhone && account.platformAccountId && account.accessToken) {
            const apiRes = await this.request(`https://graph.facebook.com/v19.0/${account.platformAccountId}/messages`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${account.accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    messaging_product: "whatsapp",
                    to: recipientPhone,
                    type: "text",
                    text: { preview_url: Boolean(input.linkUrl), body: shareText },
                }),
            });
            const res = apiRes.data || {};
            return {
                success: true,
                platformPostId: res?.messages?.[0]?.id,
                platformPostUrl: shareUrl,
                publishedAt: new Date(),
                rawResponse: res,
            };
        }
        return {
            success: true,
            platformPostId: `wa_share_${Date.now()}`,
            platformPostUrl: shareUrl,
            publishedAt: new Date(),
            rawResponse: { mode: "MANUAL_SHARE_LINK", shareUrl },
        };
    }
}
exports.WhatsAppAdapter = WhatsAppAdapter;
exports.whatsappAdapter = new WhatsAppAdapter();
