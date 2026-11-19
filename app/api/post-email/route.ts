import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { EmailService } from "@/lib/email/emailService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
async function postHandler(request: Request) {
  try {
    const parsed_body = await parseJsonBody(request, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { fname, lname, email, phone, company, message } = body;

    if (!email || !message) {
      return formatResponse(false, null, "Email and message are required", 400);
    }

    const fullName = [fname, lname].filter(Boolean).join(" ") || "Contact Submitter";

    await EmailService.sendEmail({
      tenantType: "PLATFORM",
      template: "CONTACT_SUBMISSION",
      recipient: email,
      replyTo: email,
      data: {
        name: fullName,
        clientName: fullName,
        email,
        phone,
        company,
        message,
      },
      async: true,
    });

    return formatResponse(true, { delivered: true }, "Message sent successfully");
  } catch (err: any) {
    console.error("POST /api/post-email error:", err);
    return formatResponse(false, null, "Internal server error",
      500
    );
  }
}

export const POST = withApiHandler(postHandler);
