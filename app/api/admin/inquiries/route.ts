import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { InquiryStatus } from "@prisma/client";
import { getAuthSession } from "@/lib/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function resolvePublicCompanyId(idOrSlug: string): Promise<string | null> {
  if (isValidObjectId(idOrSlug)) {
    const comp = await prisma.company.findUnique({ where: { id: idOrSlug }, select: { id: true } });
    return comp?.id || null;
  }
  const comp = await prisma.company.findFirst({
    where: { slug: idOrSlug },
    select: { id: true },
  });
  return comp?.id || null;
}

async function handleGetInquiries(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required.", 403);
  }

  const cacheKey = buildTenantCacheKey(companyId, "inquiries", {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const inquiries = await prisma.inquiry.findMany({
    where: { companyId },
    include: { company: true },
    orderBy: { receivedAt: "desc" },
    take: 200,
  });

  try {
    await cacheSet(cacheKey, { results: inquiries }, 60);
  } catch (e) { }

  return formatResponse(true, { results: inquiries }, "Inquiries fetched successfully", 200);
}

async function handlePostInquiry(request: Request) {
  const session = await getAuthSession().catch(() => null);
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    consumerId: rawConsumerId,
    companyId: rawCompanyId,
    clientName,
    clientEmail,
    clientPhone,
    message,
    propertyId,
    propertyName,
    status,
    assignedToAgentId,
    assignedToAgentName,
  } = body;

  const consumerId = rawConsumerId || (session?.user as any)?.id || undefined;

  if (!rawCompanyId || !clientName || !clientEmail || !message) {
    return formatResponse(false, null, "Missing required fields (companyId, clientName, clientEmail, message).", 400);
  }

  const companyId = await resolvePublicCompanyId(rawCompanyId);
  if (!companyId) {
    return formatResponse(false, null, "Company not found.", 404);
  }

  const userRole = String((session?.user as any)?.role || "").toUpperCase();
  const isPrivilegedStaff = Boolean(
    session?.user &&
    ["SUPER_ADMIN", "ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(userRole),
  );

  const validStatuses: InquiryStatus[] = ["New", "Read", "Responded", "Archived"] as InquiryStatus[];
  if (isPrivilegedStaff && status && !validStatuses.includes(status)) {
    return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
  }

  const safeStatus: InquiryStatus = (isPrivilegedStaff && status ? status : "New") as InquiryStatus;

  const newInquiry = await prisma.inquiry.create({
    data: {
      companyId,
      ...(consumerId && { consumerId }),
      clientName,
      clientEmail,
      clientPhone,
      message,
      ...(propertyId && isValidObjectId(propertyId) ? { propertyId } : {}),
      propertyName,
      status: safeStatus,
      ...(isPrivilegedStaff && assignedToAgentId && isValidObjectId(assignedToAgentId)
        ? { assignedToAgentId }
        : {}),
      ...(isPrivilegedStaff && assignedToAgentName ? { assignedToAgentName } : {}),
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:inquiries:*`);
    await cacheDel(`admin:inquiries:*`);
  } catch (e) { }

  return formatResponse(true, newInquiry, "Inquiry created successfully", 201);
}

export const GET = withApiHandler(handleGetInquiries, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
});
export const POST = withApiHandler(handlePostInquiry, { requireAuth: false, requireRateLimit: true });
