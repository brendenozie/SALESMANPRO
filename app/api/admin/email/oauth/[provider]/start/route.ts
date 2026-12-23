import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import {
  createSignedOAuthState,
  getOAuthAuthorizeUrl,
  OAuthMailProvider,
} from "@/lib/email/mailbox/oauthProviders";

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const userId = context.user!.id;
      const params = await context.params;
      const provider = (params?.provider || "").toLowerCase() as OAuthMailProvider;

      if (provider !== "google" && provider !== "microsoft") {
        return formatResponse(false, null, "Unsupported OAuth provider (expected google or microsoft)", 400);
      }

      const url = new URL(req.url);
      const slug = url.searchParams.get("slug") || "";
      const origin = process.env.NEXTAUTH_URL || url.origin;
      const redirectUri = `${origin.replace(/\/$/, "")}/api/admin/email/oauth/${provider}/callback`;

      const state = createSignedOAuthState({ companyId, userId, slug, provider });
      const auth = getOAuthAuthorizeUrl({ provider, redirectUri, state });

      if (!auth.configured || !auth.url) {
        return formatResponse(
          false,
          { configured: false },
          auth.error || `${provider} OAuth is not configured on this server`,
          501
        );
      }

      return formatResponse(true, { authorizeUrl: auth.url }, "OAuth authorization URL generated", 200);
    } catch (err: any) {
      console.error("[EmailOAuth Start] error:", err);
      return formatResponse(false, null, "Failed to initiate OAuth flow", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
