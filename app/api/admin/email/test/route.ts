import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EmailService } from "@/lib/email/emailService";

    const testEmailSchema = z.object({
      toEmail: z.string().trim().email("Invalid email address").optional(),
    });

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, testEmailSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const recipient = parsed.data.toEmail || context.user?.email;

          if (!recipient) {
            return formatResponse(false, null, "No target email provided for test dispatch", 400);
          }

              // 1. Force verify connection first
              const config = await prisma.emailConfiguration.findFirst({
                where: { companyId, scope: "STORE" },
              });

                if(!config) {
                  return formatResponse(
                    false,
                    null,
                    "No custom store email settings configured yet. Please save settings first.",
                    404
                  );
                }

      const verifyRes = await EmailService.verifyConfiguration(config.id);
                if(!verifyRes.success) {
              return formatResponse(
                false,
                { verified: false, error: verifyRes.error },
                `SMTP/API Connection verification failed: ${verifyRes.error}`,
                400
              );
            }

      // 2. Dispatch real test email
      const sendRes = await EmailService.sendEmail({
              companyId,
              to: recipient,
              subject: "SalesmanPro Email Configuration Test",
              html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
            <h2 style="color: #0070f3;">Email Connection Successful!</h2>
            <p>Your store's email provider (<strong>${config.provider}</strong>) is configured correctly and verified.</p>
            <p>Automated receipts, onboarding notices, and campaigns will be sent seamlessly.</p>
            <hr style="border:none; border-top:1px solid #eee; margin: 20px 0;"/>
            <p style="font-size: 12px; color: #888;">Sent via SalesmanPro Mail Dispatch Engine</p>
          </div>
        `,
            });

            if (!sendRes.success) {
              return formatResponse(false, null, `Test email failed to send: ${sendRes.error}`, 400);
            }

            return formatResponse(
              true,
              { verified: true, messageId: sendRes.messageId },
              `Test email sent successfully to ${recipient}`,
              200
            );
          } catch (err: any) {
            console.error("[EmailTest API] POST error:", err);
            return formatResponse(false, null, "Failed to dispatch test email", err?.statusCode || 500);
          }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
