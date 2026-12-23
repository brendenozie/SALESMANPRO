import { NextRequest } from "next/server";
import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { sendFromUnifiedInbox } from "@/lib/email/mailbox/mailboxSyncService";

const attachmentSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().max(120).default("application/octet-stream"),
  contentBase64: z.string().max(14_000_000, "Attachment exceeds 10MB limit"),
});

const sendMessageSchema = z.object({
  accountId: z.string().optional().nullable(),
  identityId: z.string().optional().nullable(),
  threadId: z.string().optional().nullable(),
  to: z.array(z.string().trim().email()).min(1, "At least one valid recipient is required"),
  cc: z.array(z.string().trim().email()).optional(),
  bcc: z.array(z.string().trim().email()).optional(),
  subject: z.string().trim().max(300).default("(No Subject)"),
  htmlBody: z.string().min(1, "Email body is required").max(200_000),
  textBody: z.string().max(200_000).optional(),
  signatureId: z.string().optional().nullable(),
  inReplyTo: z.string().optional().nullable(),
  references: z.array(z.string()).optional(),
  attachments: z.array(attachmentSchema).max(5).optional(),
  mode: z.enum(["SEND", "DRAFT", "SCHEDULE"]).default("SEND"),
  scheduledFor: z.string().optional().nullable(),
  idempotencyKey: z.string().max(120).optional(),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const userId = context.user!.id;
      const parsed = await parseJsonBody(req, sendMessageSchema);
      if (!parsed.success) return parsed.response;

      const result = await sendFromUnifiedInbox({
        companyId,
        userId,
        ...parsed.data,
      });

      if (!result.success) {
        return formatResponse(false, result, result.error || "Failed to send email", 400);
      }

      const msg =
        parsed.data.mode === "DRAFT"
          ? "Draft saved"
          : parsed.data.mode === "SCHEDULE"
          ? "Email scheduled"
          : "Email sent successfully";

      return formatResponse(true, result, msg, 200);
    } catch (err: any) {
      console.error("[UnifiedEmailSend API] POST error:", err);
      return formatResponse(false, null, err?.message || "Failed to process email", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { accountId: "emailAccount", identityId: "emailIdentity", threadId: "emailThread", signatureId: "emailSignature" } }
);
