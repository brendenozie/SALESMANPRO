import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { encryptEmailSecret } from "@/lib/email/security";
import {
  exchangeOAuthCodeForTokens,
  OAuthMailProvider,
  verifySignedOAuthState,
} from "@/lib/email/mailbox/oauthProviders";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await context.params;
  const provider = (rawProvider || "").toLowerCase() as OAuthMailProvider;
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";
  const errorParam = url.searchParams.get("error");
  const origin = (process.env.NEXTAUTH_URL || url.origin).replace(/\/$/, "");

  const stateCheck = verifySignedOAuthState(state);
  const fallbackSlug = stateCheck.data?.slug || "";
  const settingsRedirect = fallbackSlug
    ? `${origin}/admin/${fallbackSlug}/email-settings`
    : `${origin}/dashboards`;

  if (errorParam || !code || !stateCheck.valid || !stateCheck.data) {
    const reason = encodeURIComponent(errorParam || stateCheck.error || "OAuth authorization failed");
    return NextResponse.redirect(`${settingsRedirect}?oauthError=${reason}`);
  }

  try {
    const redirectUri = `${origin}/api/admin/email/oauth/${provider}/callback`;
    const tokens = await exchangeOAuthCodeForTokens({ provider, code, redirectUri });

    const encAccess = encryptEmailSecret(tokens.accessToken);
    const encRefresh = tokens.refreshToken ? encryptEmailSecret(tokens.refreshToken) : null;
    const dbProvider = provider === "google" ? "GMAIL_OAUTH" : "MS365_OAUTH";

    await prisma.emailAccount.upsert({
      where: {
        companyId_email: {
          companyId: stateCheck.data.companyId,
          email: tokens.email,
        },
      },
      create: {
        companyId: stateCheck.data.companyId,
        provider: dbProvider,
        email: tokens.email,
        displayName: tokens.displayName,
        accessTokenEncrypted: encAccess.value,
        accessTokenIv: encAccess.iv,
        accessTokenTag: encAccess.tag,
        refreshTokenEncrypted: encRefresh?.value || null,
        refreshTokenIv: encRefresh?.iv || null,
        refreshTokenTag: encRefresh?.tag || null,
        tokenExpiresAt: tokens.expiresAt,
        syncStatus: "HEALTHY",
        enabled: true,
        createdByUserId: stateCheck.data.userId,
      },
      update: {
        provider: dbProvider,
        displayName: tokens.displayName,
        accessTokenEncrypted: encAccess.value,
        accessTokenIv: encAccess.iv,
        accessTokenTag: encAccess.tag,
        ...(encRefresh
          ? {
              refreshTokenEncrypted: encRefresh.value,
              refreshTokenIv: encRefresh.iv,
              refreshTokenTag: encRefresh.tag,
            }
          : {}),
        tokenExpiresAt: tokens.expiresAt,
        syncStatus: "HEALTHY",
        lastError: null,
        enabled: true,
      },
    });

    return NextResponse.redirect(
      `${settingsRedirect}?oauthSuccess=${encodeURIComponent(tokens.email)}`
    );
  } catch (err: any) {
    console.error(`[EmailOAuth Callback:${provider}] error:`, err?.message || err);
    return NextResponse.redirect(
      `${settingsRedirect}?oauthError=${encodeURIComponent(err?.message || "Token exchange failed")}`
    );
  }
}
