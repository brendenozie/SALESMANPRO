import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { EmailService } from "@/lib/email/emailService";
import { EmailTenantType } from "@/lib/email/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

    const testEmailSchema = z.object({
      tenantType: z.string().trim().optional().default("PLATFORM"),
      toEmail: z.string().trim().optional(),
    });

    export const POST = withApiHandler(
      async (req, context) => {
        try {
          const parsed = await parseJsonBody(req, testEmailSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { tenantType, toEmail } = parsed.data;
          const recipient = toEmail || context.user?.email;

          if (!recipient || !recipient.includes("@")) {
            return formatResponse(false, null, "Valid recipient email address is required", 400);
          }

            const result = await EmailService.sendTestEmail({
              tenantType: tenantType as EmailTenantType,
              toEmail: recipient,
            });

            if (!result.success) {
              return formatResponse(
                false,
                { error: result.error },
                result.error || "Platform test email failed",
                400
              );
            }

            return formatResponse(
              true,
              {
                tenantType,
                recipient,
                messageId: result.messageId,
                provider: result.provider,
              },
              `Platform test email (${tenantType}) delivered successfully to ${recipient}`,
              200
            );
          } catch (err) {
            console.error("[SuperAdmin Email Test] POST error:", err);
            return formatResponse(false, null, "Failed to dispatch test email", 500);
          }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
