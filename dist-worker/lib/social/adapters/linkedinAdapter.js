"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.linkedinAdapter = exports.LinkedInAdapter = void 0;
/**
 * lib/social/adapters/linkedinAdapter.ts
 * Official LinkedIn OAuth 2.0 & UGC/Posts API Adapter.
 */
const baseAdapter_1 = require("./baseAdapter");
class LinkedInAdapter extends baseAdapter_1.BaseSocialPlatformAdapter {
    platform = "LINKEDIN";
    getOAuthUrl(params, config) {
        const clientId = config?.clientId || process.env.LINKEDIN_CLIENT_ID || "";
        const scopes = encodeURIComponent(params.scopes?.join(" ") || "openid profile w_member_social");
        return `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(params.redirectUri)}&state=${encodeURIComponent(params.state)}&scope=${scopes}`;
    }
    async exchangeCodeForToken(code, redirectUri, config) {
        const clientId = config?.clientId || process.env.LINKEDIN_CLIENT_ID || "";
        const clientSecret = config?.clientSecret || process.env.LINKEDIN_CLIENT_SECRET || "";
        const tokenRes = await this.request("https://www.linkedin.com/oauth/v2/accessToken", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                grant_type: "authorization_code",
                code,
                redirect_uri: redirectUri,
                client_id: clientId,
                client_secret: clientSecret,
            }).toString(),
        });
        const res = tokenRes.data || {};
        const profileRes = await this.request("https://api.linkedin.com/v2/userinfo", {
            headers: { Authorization: `Bearer ${res.access_token}` },
        });
        const profile = profileRes.data || {};
        return [{
                accessToken: res.access_token,
                refreshToken: res.refresh_token,
                expiresInSeconds: res.expires_in,
                scopes: (res.scope || "").split(" ").filter(Boolean),
                platformAccountId: profile.sub,
                accountName: profile.name || "LinkedIn Profile",
                profileImageUrl: profile.picture,
                accountType: "MEMBER",
            }];
    }
    async publish(account, input) {
        const hashtags = input.hashtags?.length ? `\n\n${input.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}` : "";
        const text = `${input.content}${hashtags}${input.linkUrl ? `\n${input.linkUrl}` : ""}`.slice(0, 3000);
        const payload = {
            author: `urn:li:person:${account.platformAccountId}`,
            lifecycleState: "PUBLISHED",
            specificContent: {
                "com.linkedin.ugc.ShareContent": {
                    shareCommentary: { text },
                    shareMediaCategory: input.linkUrl ? "ARTICLE" : "NONE",
                    ...(input.linkUrl ? { media: [{ status: "READY", originalUrl: input.linkUrl, title: { text: input.title || text.slice(0, 80) } }] } : {}),
                },
            },
            visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
        };
        const apiRes = await this.request("https://api.linkedin.com/v2/ugcPosts", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${account.accessToken}`,
                "Content-Type": "application/json",
                "X-Restli-Protocol-Version": "2.0.0",
            },
            body: JSON.stringify(payload),
        });
        const res = apiRes.data || {};
        if (apiRes.status >= 400 || res?.serviceErrorCode) {
            return {
                success: false,
                error: res?.message || `LinkedIn API error (${apiRes.status})`,
                rawResponse: res,
            };
        }
        return {
            success: true,
            platformPostId: res?.id,
            platformPostUrl: res?.id ? `https://www.linkedin.com/feed/update/${res.id}` : undefined,
            publishedAt: new Date(),
            rawResponse: res,
        };
    }
}
exports.LinkedInAdapter = LinkedInAdapter;
exports.linkedinAdapter = new LinkedInAdapter();
