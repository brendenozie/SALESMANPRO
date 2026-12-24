import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { EmailService } from "@/lib/email/emailService";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { cacheDel } from "@/lib/cache";
import { leadEvent, visibleLeads } from "@/lib/properties/leads";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface RouteParams {
  params: Promise<{ inquiryId: string }>;
}

    export const POST = withApiHandler(
      async (req: NextRequest, context, routeContext: RouteParams) => {
        try {
          const { inquiryId } = await routeContext.params;
          if (!isValidObjectId(inquiryId)) {
            return formatResponse(false, null, "Invalid inquiry ID", 400);
          }

          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const { channel = "EMAIL", replyMessage, assignedToAgentName } = body;

          if (!replyMessage || typeof replyMessage !== "string" || !replyMessage.trim()) {
            return formatResponse(false, null, "Reply message content is required", 400);
          }

          const companyId = context.companyId!;

          // 2. Fetch inquiry and ensure tenant ownership
          const inquiry = await prisma.inquiry.findFirst({
            where: {
              id: inquiryId,
              companyId,
              ...visibleLeads(context, "inquiry"),
            },
          });

          if (!inquiry) {
            return formatResponse(false, null, "Inquiry not found or access denied", 404);
          }

          const results: { emailSent?: boolean; whatsappSent?: boolean; errors: string[] } = {
            errors: [],
          };

          // 3. Email Channel Dispatch
          if (channel === "EMAIL" || channel === "BOTH") {
            if (!inquiry.clientEmail) {
              results.errors.push("Customer does not have a valid email address");
            } else {
              try {
                const emailResult = await EmailService.sendEmail({
                  tenantType: "STORE",
                  companyId,
                  template: "INQUIRY_REPLY",
                  recipient: inquiry.clientEmail,
                  data: {
                    clientName: inquiry.clientName,
                    replyMessage: replyMessage.trim(),
                    propertyName: inquiry.propertyName,
                  },
                  async: true,
                });

                results.emailSent = emailResult.success;
                if (!emailResult.success && emailResult.error) {
                  results.errors.push(`Email error: ${emailResult.error}`);
                }
              } catch (err: any) {
                results.errors.push(`Email failed: ${err.message}`);
              }
            }
          }

          // 4. WhatsApp Channel Dispatch
          if (channel === "WHATSAPP" || channel === "BOTH") {
            if (!inquiry.clientPhone) {
              results.errors.push("Customer does not have a phone number for WhatsApp");
            } else {
              try {
                const whatsappAccount = await prisma.whatsAppAccount.findFirst({
                  where: { companyId, isActive: true },
                });

                if (!whatsappAccount || !whatsappAccount.phoneNumberId) {
                  results.errors.push("No active WhatsApp account configured for this store");
                } else {
                  const accessToken = decryptWhatsAppAccessToken(whatsappAccount);
                  if (!accessToken) {
                    results.errors.push("Store WhatsApp credentials cannot be decrypted");
                  } else {
                    const metaClient = new MetaWhatsAppClient({
                      accessToken,
                      phoneNumberId: whatsappAccount.phoneNumberId,
                    });

                    await metaClient.sendTextMessage({
                      to: inquiry.clientPhone,
                      body: replyMessage.trim(),
                    });

                    results.whatsappSent = true;
                  }
                }
              } catch (err: any) {
                results.errors.push(`WhatsApp failed: ${err.message}`);
              }
            }
          }

          // 5. Keep the reply and what happened to it. The inquiry is answered only if the customer was reached.
          const delivered = Boolean(results.emailSent || results.whatsappSent);
          const channels = [results.emailSent && "EMAIL", results.whatsappSent && "WHATSAPP"].filter(Boolean).join(", ");
          const updatedInquiry = await prisma.inquiry.update({
            where: { id: inquiry.id },
            data: {
              ...(delivered ? { status: "Responded" as const } : {}),
              assignedToAgentName: assignedToAgentName || inquiry.assignedToAgentName,
              activity: {
                push: leadEvent("REPLY", replyMessage.trim(), {
                  by: context.user?.name || context.user?.email,
                  channel: channels || channel,
                  status: delivered ? "SENT" : "FAILED",
                }) as any,
              },
            },
          });

          await prisma.communication.create({
            data: {
              companyId,
              subject: `Re: Inquiry from ${inquiry.clientName}`,
              content: replyMessage.trim(),
              communicationType: channel === "WHATSAPP" ? "SMS" : "EMAIL",
              status: delivered ? "SENT" : "FAILED",
              recipients: [inquiry.clientEmail, inquiry.clientPhone].filter(Boolean) as string[],
              ...(delivered ? { sentDate: new Date() } : {}),
            },
          }).catch(() => { });

          // Invalidate inquiry caches
          await cacheDel(`tenant:${companyId}:inquiries:*`);

          if (!delivered) {
            return formatResponse(false, { inquiry: updatedInquiry, delivery: results }, `The reply was not delivered. ${results.errors.join(". ")}`.trim(), 502);
          }

          return formatResponse(
            true,
            {
              inquiry: updatedInquiry,
              delivery: results,
            },
            "Reply transmitted successfully",
            200
          );
    } catch (error: any) {
    console.error("[InquiryReply] Error sending reply:", error);
    return formatResponse(false, null, "Failed to process reply", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"] }
);
