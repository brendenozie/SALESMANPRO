import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { EmailService } from "@/lib/email/emailService";
import { sanitizeEnvEmail } from "@/lib/email/contextResolver";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const contactEmailSchema = z.object({
  fname: z.string().trim().max(100).optional(),
  lname: z.string().trim().max(100).optional(),
  email: z.string().trim().email("Valid email address is required"),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(150).optional(),
  message: z.string().trim().min(1, "Message is required").max(5000),
});

async function postHandler(request: Request) {
  try {
    const parsed_body = await parseJsonBody(request, contactEmailSchema);
    if (!parsed_body.success) return parsed_body.response;
    const { fname, lname, email, phone, company, message } = parsed_body.data;

    const fullName = [fname, lname].filter(Boolean).join(" ") || "Contact Submitter";

    // Security: Always route contact submissions to the platform support inbox,
    // never to an arbitrary caller-supplied recipient (prevents open email relay abuse).
    const platformInbox = sanitizeEnvEmail(
      process.env.CONTACT_INBOX_EMAIL || process.env.DEFAULT_REPLY_TO,
      "support@salesmanpro.store"
    );

    await EmailService.sendEmail({
      tenantType: "PLATFORM",
      template: "CONTACT_SUBMISSION",
      recipient: platformInbox,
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
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export const POST = withApiHandler(postHandler, {
  requireAuth: true,
  requireRateLimit: true,
});
