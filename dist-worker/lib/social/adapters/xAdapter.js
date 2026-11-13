"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.xAdapter = exports.XAdapter = void 0;
/**
 * lib/social/adapters/xAdapter.ts
 * Official X (Twitter) OAuth 2.0 PKCE & v2 Tweets API Adapter.
 */
const baseAdapter_1 = require("./baseAdapter");
class XAdapter extends baseAdapter_1.BaseSocialPlatformAdapter {
    platform = "X";
    getOAuthUrl(params, config) {
        const clientId = config?.clientId || process.env.X_CLIENT_ID || "";
        const scopes = encodeURIComponent(params.scopes?.join(" ") || "tweet.read tweet.write users.read offline.access");
        return `https://twitter.com/i/oauth2/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(params.redirectUri)}&scope=${scopes}&state=${encodeURIComponent(params.state)}&code_challenge=challenge&code_challenge_method=plain`;
    }
    async exchangeCodeForToken(code, redirectUri, config) {
        const clientId = config?.clientId || process.env.X_CLIENT_ID || "";
        const tokenRes = await this.request("https://api.twitter.com/2/oauth2/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                code,
                grant_type: "authorization_code",
                client_id: clientId,
                redirect_uri: redirectUri,
                code_verifier: "challenge",
            }).toString(),
        });
        const res = tokenRes.data || {};
        const meRes = await this.request("https://api.twitter.com/2/users/me", {
            headers: { Authorization: `Bearer ${res.access_token}` },
        });
        const me = meRes.data || {};
        return [{
                accessToken: res.access_token,
                refreshToken: res.refresh_token,
                expiresInSeconds: res.expires_in,
                scopes: (res.scope || "").split(" ").filter(Boolean),
                platformAccountId: me.data?.id || "x-user",
                accountName: me.data?.name || "X Account",
                username: me.data?.username,
                accountType: "USER",
            }];
    }
    async publish(account, input) {
        const hashtags = input.hashtags?.length ? ` ${input.hashtags.slice(0, 3).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}` : "";
        const link = input.linkUrl ? ` ${input.linkUrl}` : "";
        const maxBody = Math.max(40, 280 - hashtags.length - link.length);
        const text = `${input.content.slice(0, maxBody)}${hashtags}${link}`.slice(0, 280);
        const apiRes = await this.request("https://api.twitter.com/2/tweets", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${account.accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ text }),
        });
        const res = apiRes.data || {};
        const tweetId = res?.data?.id;
        return {
            success: Boolean(tweetId),
            platformPostId: tweetId,
            platformPostUrl: tweetId ? `https://x.com/i/web/status/${tweetId}` : undefined,
            publishedAt: new Date(),
            rawResponse: res,
        };
    }
}
exports.XAdapter = XAdapter;
exports.xAdapter = new XAdapter();
