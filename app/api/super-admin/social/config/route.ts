/**
 * app/api/super-admin/social/config/route.ts
 *
 * Super Admin Social Platform App Credentials & Killswitch Management.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { socialCrypto } from "@/lib/social/socialCrypto";
import { SocialPlatform } from "@/lib/social/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const ALL_PLATFORMS: SocialPlatform[] = ["FACEBOOK", "INSTAGRAM", "TIKTOK", "YOUTUBE"];

    const socialConfigSchema = z.object({
      platform: z.string().trim().min(1),
      clientId: z.string().optional().nullable(),
      clientSecret: z.string().optional().nullable(),
      enabled: z.boolean().optional(),
      redirectUri: z.string().optional().nullable(),
      requiredScopes: z.array(z.string()).optional(),
      rateLimitPerMinute: z.coerce.number().int().min(1).max(10000).optional(),
    });

    export const GET = withApiHandler(
      async () => {
        try {
          const configs = await prisma.platformSocialAppConfig.findMany({ take: 50 });

          // Ensure all 4 platforms have representation in the response
          const platformsData = ALL_PLATFORMS.map((platform) => {
            const cfg = configs.find((c) => c.platform === platform);
            return {
              platform,
              enabled: cfg ? cfg.enabled : true,
              clientId: cfg?.clientId || null,
              hasSecret: Boolean(cfg?.clientSecretEncrypted),
              redirectUri: cfg?.redirectUri || null,
              requiredScopes: cfg?.requiredScopes || [],
              rateLimitPerMinute: cfg?.rateLimitPerMinute || 60,
              updatedAt: cfg?.updatedAt || null,
            };
          });

      return NextResponse.json({
        success: true,
        platforms: platformsData,
      });
  } catch (error: any) {
    console.error("[GET /api/super-admin/social/config] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch social configs" },
      { status: error?.statusCode || 500 }
    );
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const admin = context.user!;
          const parsed = await parseJsonBody(req, socialConfigSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { platform: rawPlatform, clientId, clientSecret, enabled, redirectUri, requiredScopes, rateLimitPerMinute } =
            parsed.data;
          const platform = rawPlatform.toUpperCase() as SocialPlatform;

          if (!ALL_PLATFORMS.includes(platform)) {
            return NextResponse.json({ success: false, error: `Invalid platform: ${rawPlatform}` }, { status: 400 });
          }

          let secretBundle: any = undefined;
          if (clientSecret && clientSecret.trim()) {
            const enc = socialCrypto.encryptToken(clientSecret.trim());
            secretBundle = {
              clientSecretEncrypted: enc.encrypted,
              clientSecretIv: enc.iv,
              clientSecretTag: enc.tag,
            };
          }

          const updated = await prisma.platformSocialAppConfig.upsert({
            where: { platform },
            update: {
              enabled: enabled !== undefined ? enabled : undefined,
              clientId: clientId !== undefined ? clientId : undefined,
              redirectUri: redirectUri !== undefined ? redirectUri : undefined,
              requiredScopes: requiredScopes !== undefined ? requiredScopes : undefined,
              rateLimitPerMinute: rateLimitPerMinute !== undefined ? rateLimitPerMinute : undefined,
              ...(secretBundle || {}),
            },
            create: {
              platform,
              enabled: enabled !== undefined ? enabled : true,
              clientId: clientId || null,
              redirectUri: redirectUri || null,
              requiredScopes: requiredScopes || [],
              rateLimitPerMinute: rateLimitPerMinute || 60,
              ...(secretBundle || {}),
            },
          });

          // Record audit log
          await prisma.aIAuditLog.create({
            data: {
              action: `SOCIAL_PLATFORM_CONFIG_UPDATED_${platform}`,
              actorId: admin.id,
              actorEmail: admin.email,
              target: platform,
              details: {
                enabled: updated.enabled,
                hasClientId: Boolean(updated.clientId),
                hasSecret: Boolean(updated.clientSecretEncrypted),
              },
            },
          });

          return NextResponse.json({
            success: true,
            config: {
              platform: updated.platform,
              enabled: updated.enabled,
              clientId: updated.clientId,
              hasSecret: Boolean(updated.clientSecretEncrypted),
              redirectUri: updated.redirectUri,
            },
          });
    } catch (error: any) {
    console.error("[POST /api/super-admin/social/config] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save social config" },
      { status: error?.statusCode || 500 }
    );
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
