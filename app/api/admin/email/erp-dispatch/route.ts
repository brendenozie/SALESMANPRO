import { NextRequest } from "next/server";
import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { sendErpDocumentEmail } from "@/lib/email/crmErpBridge";

const erpDispatchSchema = z.object({
  entityType: z.enum(["ORDER", "INVOICE", "BOOKING", "LEAD", "CUSTOMER"]),
  entityId: z.string().min(6),
  recipientEmail: z.string().trim().email(),
  subject: z.string().trim().min(1).max(300),
  htmlBody: z.string().min(1).max(150_000),
  textBody: z.string().optional(),
  accountId: z.string().optional().nullable(),
  identityId: z.string().optional().nullable(),
  signatureId: z.string().optional().nullable(),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const userId = context.user!.id;
      const parsed = await parseJsonBody(req, erpDispatchSchema);
      if (!parsed.success) return parsed.response;

      const result = await sendErpDocumentEmail({
        companyId,
        userId,
        ...parsed.data,
      });

      if (!result.success) {
        return formatResponse(false, result, result.error || "Failed to send ERP document email", 400);
      }

      return formatResponse(true, result, "Email dispatched and linked to business record", 200);
    } catch (err: any) {
      console.error("[ErpEmailDispatch API] POST error:", err);
      return formatResponse(false, null, "Failed to dispatch ERP email", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { accountId: "emailAccount", identityId: "emailIdentity", signatureId: "emailSignature" } }
);
