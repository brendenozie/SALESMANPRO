import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { InquiryStatus } from "@prisma/client";
import { getAuthSession } from "@/lib/auth";
import { NotificationService } from "@/lib/notifications/notificationService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const inquirySchema = z.object({
  companyId: z.string().trim().min(1, "companyId is required").max(200),
  clientName: z.string().trim().min(1, "Enter your name").max(150),
  clientEmail: z.string().trim().email("Enter a valid email address").max(254),
  clientPhone: z.string().trim().max(40).optional().nullable(),
  message: z.string().trim().min(1, "Write a message").max(10_000),
  consumerId: z.string().max(60).optional().nullable(),
  propertyId: z.string().max(60).optional().nullable(),
  /** What the enquiry is about: a listing, a service or an article. */
  propertyName: z.string().trim().max(300).optional().nullable(),
  status: z.string().max(20).optional().nullable(),
  assignedToAgentId: z.string().max(60).optional().nullable(),
  assignedToAgentName: z.string().max(150).optional().nullable(),
});
async function resolvePublicCompany(idOrSlug: string) {
  return prisma.company.findFirst({
    where: isValidObjectId(idOrSlug) ? { id: idOrSlug } : { slug: idOrSlug },
    select: { id: true, slug: true },
  });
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
    include: { company: { select: { id: true, name: true, slug: true, logoUrl: true } } },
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
  const parsed_body = await parseJsonBody(request, inquirySchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data;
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

  const company = await resolvePublicCompany(rawCompanyId);
  if (!company) {
    return formatResponse(false, null, "Company not found.", 404);
  }
  const companyId = company.id;

  const userRole = String((session?.user as any)?.role || "").toUpperCase();
  const isPrivilegedStaff = Boolean(
    session?.user &&
    ["SUPER_ADMIN", "ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(userRole),
  );

  const validStatuses: InquiryStatus[] = ["New", "Read", "Responded", "Archived"] as InquiryStatus[];
  if (isPrivilegedStaff && status && !validStatuses.includes(status as InquiryStatus)) {
    return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
  }

  const safeStatus: InquiryStatus = (isPrivilegedStaff && status ? status : "New") as InquiryStatus;

  const newInquiry = await prisma.inquiry.create({
    data: {
      companyId,
      ...(consumerId ? { consumerId } : {}),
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

  void NotificationService.publishEvent({
    eventType: "CUSTOMER_MESSAGE",
    severity: "INFO",
    scope: "STORE",
    companyId,
    title: `New enquiry from ${clientName}`,
    message: `${propertyName ? `${propertyName}: ` : ""}${message.slice(0, 160)}`,
    actionUrl: `/admin/${company.slug || companyId}/inquiries`,
    resourceType: "message",
    resourceId: newInquiry.id,
    recipientPolicy: { type: "COMPANY_ADMINS" },
    channels: ["IN_APP", "EMAIL"],
    idempotencyKey: `inquiry:${newInquiry.id}`,
  }).catch((err) => console.warn("[INQUIRY_NOTIFY]", err));

  return formatResponse(true, newInquiry, "Inquiry created successfully", 201);
}

export const GET = withApiHandler(handleGetInquiries, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["customers.view"],
});
export const POST = withApiHandler(handlePostInquiry, { requireAuth: false, requireRateLimit: true });
