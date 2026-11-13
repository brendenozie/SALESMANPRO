/**
 * lib/social/adapters/whatsappAdapter.ts
 * WhatsApp Share & Broadcast Distribution Adapter.
 */
import { BaseSocialPlatformAdapter } from "./baseAdapter";
import { OAuthTokenResult, OAuthUrlParams, PublishPostInput, PublishPostResult, SocialPlatform } from "../types";

export class WhatsAppAdapter extends BaseSocialPlatformAdapter {
  readonly platform: SocialPlatform = "WHATSAPP";

  getOAuthUrl(params: OAuthUrlParams): string {
    return `https://business.facebook.com/wa/manage/home/?state=${encodeURIComponent(params.state)}`;
  }

  async exchangeCodeForToken(): Promise<OAuthTokenResult[]> {
    throw new Error("WhatsApp Business accounts are connected via the WhatsApp Cloud API settings.");
  }

  async publish(
    account: { platformAccountId: string; accessToken: string; metadata?: any },
    input: PublishPostInput
  ): Promise<PublishPostResult> {
    const shareText = `${input.title ? `*${input.title}*\n\n` : ""}${input.content}${input.linkUrl ? `\n\nRead more: ${input.linkUrl}` : ""}`;
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

    const recipientPhone = input.platformSpecificOptions?.recipientPhone as string | undefined;
    if (recipientPhone && account.platformAccountId && account.accessToken) {
      const apiRes = await this.request<any>(
        `https://graph.facebook.com/v19.0/${account.platformAccountId}/messages`,
        {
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
        }
      );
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

export const whatsappAdapter = new WhatsAppAdapter();
