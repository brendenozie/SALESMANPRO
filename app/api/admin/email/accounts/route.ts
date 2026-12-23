import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { encryptEmailSecret, validateSmtpHostWithDns } from "@/lib/email/security";
import { verifyImapConnection } from "@/lib/email/mailbox/imapClient";
import { SmtpProvider } from "@/lib/email/providers/SmtpProvider";

const connectImapSmtpSchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
  displayName: z.string().trim().min(1, "Display name is required").max(120),
  imapHost: z.string().trim().min(3, "IMAP host is required"),
  imapPort: z.coerce.number().int().min(1).max(65535).default(993),
  imapSecure: z.boolean().default(true),
  smtpHost: z.string().trim().min(3, "SMTP host is required"),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(587),
  smtpSecure: z.boolean().default(false),
  username: z.string().trim().optional(),
  password: z.string().min(1, "Password or App Password is required"),
  skipLiveVerify: z.boolean().optional(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const accounts = await prisma.emailAccount.findMany({
        where: { companyId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          companyId: true,
          provider: true,
          email: true,
          displayName: true,
          isDefault: true,
          enabled: true,
          imapHost: true,
          imapPort: true,
          smtpHost: true,
          smtpPort: true,
          syncStatus: true,
          lastSyncedAt: true,
          lastError: true,
          createdAt: true,
        },
      });
      return formatResponse(true, { accounts }, "Connected email accounts fetched", 200);
    } catch (err: any) {
      console.error("[EmailAccounts API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch connected email accounts", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, connectImapSmtpSchema);
      if (!parsed.success) return parsed.response;

      const d = parsed.data;
      const email = d.email.toLowerCase();
      const username = d.username?.trim() || email;

      // DNS-safe SSRF verification for both IMAP and SMTP hosts
      const [imapDns, smtpDns] = await Promise.all([
        validateSmtpHostWithDns(d.imapHost),
        validateSmtpHostWithDns(d.smtpHost),
      ]);
      if (!imapDns.valid) {
        return formatResponse(false, null, `Invalid IMAP host: ${imapDns.reason}`, 400);
      }
      if (!smtpDns.valid) {
        return formatResponse(false, null, `Invalid SMTP host: ${smtpDns.reason}`, 400);
      }

      if (!d.skipLiveVerify) {
        const imapVerify = await verifyImapConnection({
          host: d.imapHost,
          port: d.imapPort,
          secure: d.imapSecure,
          username,
          password: d.password,
        });
        if (!imapVerify.success) {
          return formatResponse(
            false,
            null,
            `IMAP login failed: ${imapVerify.error}`,
            400
          );
        }

        const smtp = new SmtpProvider({
          host: d.smtpHost,
          port: d.smtpPort,
          secure: d.smtpSecure,
          username,
          password: d.password,
        });
        const smtpVerify = await smtp.verifyConnection();
        if (!smtpVerify.success) {
          return formatResponse(
            false,
            null,
            `SMTP login failed: ${smtpVerify.error}`,
            400
          );
        }
      }

      const encUser = encryptEmailSecret(username);
      const encPass = encryptEmailSecret(d.password);

      const saved = await prisma.emailAccount.upsert({
        where: { companyId_email: { companyId, email } },
        create: {
          companyId,
          provider: "IMAP_SMTP",
          email,
          displayName: d.displayName,
          imapHost: d.imapHost,
          imapPort: d.imapPort,
          imapSecure: d.imapSecure,
          smtpHost: d.smtpHost,
          smtpPort: d.smtpPort,
          smtpSecure: d.smtpSecure,
          usernameEncrypted: encUser.value,
          usernameIv: encUser.iv,
          usernameTag: encUser.tag,
          passwordEncrypted: encPass.value,
          passwordIv: encPass.iv,
          passwordTag: encPass.tag,
          syncStatus: "HEALTHY",
          enabled: true,
          createdByUserId: context.user?.id || null,
        },
        update: {
          displayName: d.displayName,
          imapHost: d.imapHost,
          imapPort: d.imapPort,
          imapSecure: d.imapSecure,
          smtpHost: d.smtpHost,
          smtpPort: d.smtpPort,
          smtpSecure: d.smtpSecure,
          usernameEncrypted: encUser.value,
          usernameIv: encUser.iv,
          usernameTag: encUser.tag,
          passwordEncrypted: encPass.value,
          passwordIv: encPass.iv,
          passwordTag: encPass.tag,
          syncStatus: "HEALTHY",
          lastError: null,
          enabled: true,
        },
        select: {
          id: true,
          provider: true,
          email: true,
          displayName: true,
          syncStatus: true,
        },
      });

      return formatResponse(true, saved, `Mailbox ${email} connected and verified!`, 201);
    } catch (err: any) {
      console.error("[EmailAccounts API] POST error:", err);
      return formatResponse(false, null, err?.message || "Failed to connect mailbox", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
