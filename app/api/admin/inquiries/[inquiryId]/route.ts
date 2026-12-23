import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { InquiryStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function resolveParamId(context: HandlerContext): Promise<string | null> {
  const params = await context.params;
  return params?.inquiryId || null;
}

  async function handleGetInquiry(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant context is required", 403);
    }

    const inquiryId = await resolveParamId(context);
      if (!isValidObjectId(inquiryId)) {
        return formatResponse(false, null, "Invalid Inquiry ID", 400);
      }

        const inquiry = await prisma.inquiry.findFirst({
          where: { id: inquiryId!, companyId },
          include: { company: { select: { id: true, name: true, slug: true, logoUrl: true } } },
        });

        if(!inquiry) {
          return formatResponse(false, null, "Inquiry not found", 404);
        }

  return formatResponse(true, inquiry, "Inquiry fetched successfully", 200);
      }

async function handleUpdateInquiry(req: Request, context: HandlerContext) {
          const companyId = context.companyId;
          if (!companyId) {
            return formatResponse(false, null, "Tenant context is required", 403);
          }

          const inquiryId = await resolveParamId(context);
            if (!isValidObjectId(inquiryId)) {
              return formatResponse(false, null, "Invalid Inquiry ID", 400);
            }

            const existing = await prisma.inquiry.findFirst({
              where: { id: inquiryId!, companyId },
              select: { id: true },
            });
            if (!existing) {
              return formatResponse(false, null, "Inquiry not found", 404);
            }

            const parsed_body = await parseJsonBody(req, portalPayloadSchema);
            if (!parsed_body.success) return parsed_body.response;
            const body = parsed_body.data as any;
            const { status, assignedToAgentId, assignedToAgentName, message, clientPhone, clientEmail, clientName } = body;

            const validStatuses: InquiryStatus[] = ["New", "Read", "Responded", "Archived"] as InquiryStatus[];
            if (status && !validStatuses.includes(status)) {
              return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
            }

            const updateData: any = {};
            if (status !== undefined) updateData.status = status;
            if (assignedToAgentId !== undefined) updateData.assignedToAgentId = assignedToAgentId;
            if (assignedToAgentName !== undefined) updateData.assignedToAgentName = assignedToAgentName;
            if (message !== undefined) updateData.message = message;
            if (clientPhone !== undefined) updateData.clientPhone = clientPhone;
            if (clientEmail !== undefined) updateData.clientEmail = clientEmail;
            if (clientName !== undefined) updateData.clientName = clientName;

            const updated = await prisma.inquiry.update({
              where: { id: inquiryId! },
              data: updateData,
            });

            try {
              await cacheDel(`tenant:${companyId}:inquiries:*`);
              await cacheDel(`admin:inquiries:*`);
            } catch (e) { }

            return formatResponse(true, updated, "Inquiry updated successfully", 200);
          }

          async function handleDeleteInquiry(_req: Request, context: HandlerContext) {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Tenant context is required", 403);
            }

            const inquiryId = await resolveParamId(context);
              if (!isValidObjectId(inquiryId)) {
                return formatResponse(false, null, "Invalid Inquiry ID", 400);
              }

              const existing = await prisma.inquiry.findFirst({
                where: { id: inquiryId!, companyId },
                select: { id: true },
              });
              if (!existing) {
                return formatResponse(false, null, "Inquiry not found", 404);
              }

              await prisma.inquiry.delete({ where: { id: inquiryId! } });

              try {
                await cacheDel(`tenant:${companyId}:inquiries:*`);
                await cacheDel(`admin:inquiries:*`);
              } catch (e) { }

            return formatResponse(true, null, "Inquiry deleted successfully", 200);
          }

          const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view" as const] };
          export const GET = withApiHandler(handleGetInquiry, handlerOptions);
          export const PATCH = withApiHandler(handleUpdateInquiry, handlerOptions);
          export const PUT = withApiHandler(handleUpdateInquiry, handlerOptions);
          export const DELETE = withApiHandler(handleDeleteInquiry, handlerOptions);
