import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { InquiryStatus } from "@prisma/client";
import { leadEvent, visibleLeads } from "@/lib/properties/leads";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handlePatchInquiryStatus(request: Request, context: HandlerContext) {
  const { inquiryId } = context.params || {};
  if (!isValidObjectId(inquiryId)) {
    return formatResponse(false, null, "Invalid inquiry ID.", 400);
  }
  if (!context.companyId) {
    return formatResponse(false, null, "Tenant context is required.", 403);
  }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { status } = body;

    if (!status) {
      return formatResponse(false, null, "Status is required in the request body.", 400);
    }

    const validStatuses: InquiryStatus[] = ["New", "Read", "Responded", "Archived"] as InquiryStatus[];

    if (!validStatuses.includes(status)) {
      return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
    }

    const existing = await prisma.inquiry.findFirst({
      where: { id: inquiryId, companyId: context.companyId, ...visibleLeads(context, "inquiry") },
      select: { id: true, companyId: true },
    });

    if (!existing) {
      return formatResponse(false, null, "Inquiry not found.", 404);
    }

    const updatedInquiry = await prisma.inquiry.update({
      where: { id: inquiryId },
      data: { status, activity: { push: leadEvent("STATUS", `Marked ${status}`, { by: context.user?.name || context.user?.email }) as any } },
    });

    try {
      await cacheDel(`tenant:${updatedInquiry.companyId}:inquiries:*`);
    } catch (e) { }

  return formatResponse(true, updatedInquiry, "Inquiry status updated successfully.", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view" as const] };
export const PATCH = withApiHandler(handlePatchInquiryStatus, handlerOptions);
export const PUT = withApiHandler(handlePatchInquiryStatus, handlerOptions);
