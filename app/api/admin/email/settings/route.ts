import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { encryptEmailSecret, validateSmtpHostWithDns } from "@/lib/email/security";
import { EmailConfigDTO } from "@/lib/email/types";

const emailSettingsSchema = z.object({
  provider: z.enum(["SMTP", "RESEND", "SENDGRID", "AWS_SES", "POSTMARK"]).default("SMTP"),
  fromName: z.string().trim().min(1, "From Name and From Email are required"),
  fromEmail: z.string().trim().email("Valid From Email is required"),
  replyTo: z.string().trim().optional().nullable(),
  host: z.string().trim().optional().nullable(),
  port: z.union([z.number(), z.string()]).optional().nullable(),
  secure: z.boolean().optional(),
  region: z.string().trim().optional().nullable(),
  username: z.string().optional().nullable(),
  password: z.string().optional().nullable(),
  apiKey: z.string().optional().nullable(),
  hasApiKey: z.boolean().optional(),
  enabled: z.boolean().default(true),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;

      const config = await prisma.emailConfiguration.findFirst({
        where: { companyId, scope: "STORE" },
      });

      if (!config) {
        const company = await prisma.company.findUnique({
          where: { id: companyId },
          select: { name: true },
        });
        // Return unconfigured default state
        const defaultState: EmailConfigDTO = {
          scope: "STORE",
          companyId,
          provider: "SMTP",
          fromName: company?.name || "",
          fromEmail: "",
          replyTo: "",
          host: "",
          port: 587,
          secure: false,
          username: "",
          hasPassword: false,
          hasApiKey: false,
          enabled: true,
          verified: false,
          verificationStatus: "UNVERIFIED",
        };
        return formatResponse(true, defaultState, "No custom email configuration found (using platform fallback)", 200);
      }

      const responseDto: EmailConfigDTO = {
        id: config.id,
        scope: "STORE",
        companyId: config.companyId,
        provider: config.provider as any,
        fromName: config.fromName,
        fromEmail: config.fromEmail,
        replyTo: config.replyTo || undefined,
        host: config.host || undefined,
        port: config.port || 587,
        secure: config.secure ?? false,
        region: config.region || undefined,
        username: config.usernameEncrypted ? "***" : undefined,
        hasPassword: Boolean(config.passwordEncrypted),
        hasApiKey: Boolean(config.apiKeyEncrypted),
        enabled: config.enabled,
        verified: config.verified,
        verificationStatus: (config.verificationStatus as any) || "UNVERIFIED",
        lastVerifiedAt: config.lastVerifiedAt?.toISOString() || null,
        lastError: config.lastError || null,
      };

      return formatResponse(true, responseDto, "Email configuration fetched successfully", 200);
    } catch (err: any) {
      console.error("[EmailSettings API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email settings", err?.statusCode || 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, emailSettingsSchema);
      if (!parsed.success) {
        return parsed.response;
      }

      const {
        provider,
        fromName,
        fromEmail,
        replyTo,
        host,
        port,
        secure,
        region,
        username,
        password,
        apiKey,
        hasApiKey,
        enabled,
      } = parsed.data;

      if (provider === "SMTP") {
        if (!host) {
          return formatResponse(false, null, "SMTP Host is required for SMTP provider", 400);
        }
        const hostCheck = await validateSmtpHostWithDns(host);
        if (!hostCheck.valid) {
          return formatResponse(false, null, `Invalid SMTP host: ${hostCheck.reason}`, 400);
        }
      }

        if ((provider === "RESEND" || provider === "SENDGRID" || provider === "POSTMARK") && !apiKey && !hasApiKey) {
          return formatResponse(false, null, `API Key / Server Token is required for ${provider}`, 400);
        }

        if (provider === "AWS_SES" && !apiKey && !hasApiKey && !password) {
          return formatResponse(false, null, "AWS SES Secret Access Key is required", 400);
        }

        // Existing config check to preserve existing credentials if not overwritten
        const existing = await prisma.emailConfiguration.findFirst({
          where: { companyId, scope: "STORE" },
        });

        let usernameEncrypted = existing?.usernameEncrypted || null;
        let usernameIv = existing?.usernameIv || null;
        let usernameTag = existing?.usernameTag || null;
        if (username && username !== "***") {
          const enc = encryptEmailSecret(username);
          usernameEncrypted = enc.value;
          usernameIv = enc.iv;
          usernameTag = enc.tag;
        }

        let passwordEncrypted = existing?.passwordEncrypted || null;
        let passwordIv = existing?.passwordIv || null;
        let passwordTag = existing?.passwordTag || null;
        if (password) {
          const enc = encryptEmailSecret(password);
          passwordEncrypted = enc.value;
          passwordIv = enc.iv;
          passwordTag = enc.tag;
        }

        let apiKeyEncrypted = existing?.apiKeyEncrypted || null;
        let apiKeyIv = existing?.apiKeyIv || null;
        let apiKeyTag = existing?.apiKeyTag || null;
        if (apiKey) {
          const enc = encryptEmailSecret(apiKey);
          apiKeyEncrypted = enc.value;
          apiKeyIv = enc.iv;
          apiKeyTag = enc.tag;
        }

        const parsedPort = port ? parseInt(String(port), 10) : 587;
        const safePort = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 587;

        const saved = await prisma.emailConfiguration.upsert({
          where: { id: existing?.id || "000000000000000000000000" },
          create: {
            scope: "STORE",
            companyId,
            provider,
            fromName,
            fromEmail,
            replyTo: replyTo || null,
            host: host || null,
            port: safePort,
            secure: Boolean(secure),
            region: region || null,
            usernameEncrypted,
            usernameIv,
            usernameTag,
            passwordEncrypted,
            passwordIv,
            passwordTag,
            apiKeyEncrypted,
            apiKeyIv,
            apiKeyTag,
            enabled: Boolean(enabled),
            verified: false,
            verificationStatus: "UNVERIFIED",
          },
          update: {
            provider,
            fromName,
            fromEmail,
            replyTo: replyTo || null,
            host: host || null,
            port: safePort,
            secure: Boolean(secure),
            region: region || null,
            usernameEncrypted,
            usernameIv,
            usernameTag,
            passwordEncrypted,
            passwordIv,
            passwordTag,
            apiKeyEncrypted,
            apiKeyIv,
            apiKeyTag,
            enabled: Boolean(enabled),
            verified: false,
            verificationStatus: "UNVERIFIED",
            lastError: null,
          },
        });

        return formatResponse(
          true,
          {
            id: saved.id,
            provider: saved.provider,
            fromName: saved.fromName,
            fromEmail: saved.fromEmail,
            enabled: saved.enabled,
            verified: saved.verified,
            verificationStatus: saved.verificationStatus,
          },
          "Email configuration updated successfully",
          200
        );
      } catch (err: any) {
        console.error("[EmailSettings API] POST error:", err);
        return formatResponse(false, null, "Failed to save email settings", err?.statusCode || 500);
      }
    },
    { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const existing = await prisma.emailConfiguration.findFirst({
        where: { companyId, scope: "STORE" },
        select: { id: true },
      });

      if (!existing) {
        return formatResponse(true, { disconnected: false }, "Store is already using platform fallback", 200);
      }

      await prisma.emailConfiguration.delete({
        where: { id: existing.id },
      });

      return formatResponse(
        true,
        { disconnected: true },
        "Custom email configuration disconnected. Store reverted to platform fallback.",
        200
      );
    } catch (err: any) {
      console.error("[EmailSettings API] DELETE error:", err);
      return formatResponse(false, null, "Failed to disconnect email configuration", err?.statusCode || 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
