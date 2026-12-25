import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { InquiryStatus } from "@prisma/client";
import { isSchoolBusiness } from "@/lib/lms/courseBusiness";
import { getAuthSession } from "@/lib/auth";
import {
  afterwards, findLeadCompany, findListingAgent, findTeamMember, leadEvent, leadKind, notifyTeam, resolveLeadListing, tellCustomer, visibleLeads,
} from "@/lib/properties/leads";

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
  /** Hidden on the page. Only a bot fills it in. */
  website: z.string().max(500).optional().nullable(),
  /** Dealerships: a question, or a request for a written price. Trade-ins and financing have their own form. */
  kind: z.enum(["ENQUIRY", "QUOTE", "ADMISSION"]).optional().nullable(),
  /** Schools: the child a family applies for. */
  application: z.object({
    childFirstName: z.string().trim().min(1, "Enter the child's first name").max(100),
    childLastName: z.string().trim().min(1, "Enter the child's last name").max(100),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    level: z.string().trim().min(1, "Enter the class").max(100),
    previousSchool: z.string().trim().max(200).optional(),
  }).optional(),
});
const STATUSES: InquiryStatus[] = ["New", "Read", "Responded", "Archived"];
const STAFF_ROLES = ["SUPER_ADMIN", "ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"];
type Application = { childFirstName: string; childLastName: string; dateOfBirth?: string; level: string; previousSchool?: string };
const applicationTitle = (a: Application) => `${a.childFirstName} ${a.childLastName}, ${a.level}`;
const describeApplication = (a: Application) =>
  [`Child: ${a.childFirstName} ${a.childLastName}`, a.dateOfBirth && `Born: ${a.dateOfBirth}`, `Class: ${a.level}`, a.previousSchool && `Previous school: ${a.previousSchool}`].filter(Boolean).join("\n");
const REPEAT_WINDOW_MS = 10 * 60 * 1000;

async function handleGetInquiries(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required.", 403);
  }

  const own = visibleLeads(context, "inquiry");
  const cacheKey = buildTenantCacheKey(companyId, "inquiries", own);
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const inquiries = await prisma.inquiry.findMany({
    where: { companyId, ...own },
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
  // Answer a bot as if it worked, so it does not adapt.
  if (body.website) return formatResponse(true, null, "Inquiry created successfully", 201);
  const { clientName, clientEmail, clientPhone, message, propertyId, status } = body;

  const company = await findLeadCompany(body.companyId);
  if (!company) {
    return formatResponse(false, null, "Company not found.", 404);
  }
  const companyId = company.id;

  let application: NonNullable<typeof body.application> | null = null;
  if (body.kind === "ADMISSION") {
    const school = await prisma.company.findUnique({ where: { id: companyId } });
    if (!isSchoolBusiness(school)) return formatResponse(false, null, "This business does not take school applications.", 400);
    if (!body.application) return formatResponse(false, null, "Tell us about the child.", 400);
    application = body.application;
  }

  const sessionUserId = (session?.user as any)?.id as string | undefined;
  const isStaff = Boolean(
    session?.user &&
    STAFF_ROLES.includes(String((session.user as any).role || "").toUpperCase()) &&
    (await resolveAuthorizedCompany(session.user as any, companyId)).authorized,
  );
  if (isStaff && status && !STATUSES.includes(status as InquiryStatus)) {
    return formatResponse(false, null, `Invalid status. Must be one of: ${STATUSES.join(", ")}`, 400);
  }

  const { listing, problem } = await resolveLeadListing(company, propertyId);
  if (problem && !isStaff) return formatResponse(false, null, problem.message, problem.status);

  const repeat = await prisma.inquiry.findFirst({
    where: {
      companyId, clientEmail, message,
      ...(listing ? { propertyId: listing.id } : {}),
      // Two children may be applied for with the same words.
      ...(application ? { propertyName: applicationTitle(application) } : {}),
      receivedAt: { gte: new Date(Date.now() - REPEAT_WINDOW_MS) },
    },
  });
  if (repeat) return formatResponse(true, isStaff ? repeat : { id: repeat.id }, "We already have this message", 200);

  // Visitors do not choose who they are or who handles them.
  const consumerId = isStaff ? body.consumerId || undefined : sessionUserId;
  const managed = leadKind(company);
  const agent = isStaff && body.assignedToAgentId
    ? await findTeamMember(companyId, body.assignedToAgentId)
    : managed ? await findListingAgent(companyId, listing) : null;
  const propertyName = application ? applicationTitle(application) : listing?.name || body.propertyName;
  const kind = application ? "ADMISSION" : managed === "VEHICLE" ? body.kind || "ENQUIRY" : null;

  const newInquiry = await prisma.inquiry.create({
    data: {
      companyId,
      ...(consumerId ? { consumerId } : {}),
      clientName,
      clientEmail,
      clientPhone,
      message,
      ...(listing ? { propertyId: listing.id } : isValidObjectId(propertyId) && !problem ? { propertyId } : {}),
      propertyName,
      status: isStaff && status ? (status as InquiryStatus) : "New",
      ...(agent ? { assignedToAgentId: agent.id, assignedToAgentName: agent.name } : {}),
      ...(kind ? { kind } : {}),
      ...(application ? { activity: [{ ...leadEvent("CUSTOMER_MESSAGE", describeApplication(application)), application }] as any } : {}),
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:inquiries:*`);
    await cacheDel(`admin:inquiries:*`);
  } catch (e) { }

  notifyTeam({
    company, model: "inquiry", id: newInquiry.id, key: "new", agentId: agent?.id,
    title: `${kind === "QUOTE" ? "Quote request" : kind === "ADMISSION" ? "Application for a place" : "New enquiry"} from ${clientName}`,
    message: `${propertyName ? `${propertyName}: ` : ""}${message}`,
  });
  if ((managed || kind === "ADMISSION") && !isStaff) {
    afterwards(tellCustomer({
      company, model: "inquiry", id: newInquiry.id, key: "received", name: clientName, email: clientEmail, phone: clientPhone,
      subject: propertyName ? `Your inquiry about ${propertyName}` : "We received your inquiry",
      text: `Thank you for your ${kind === "QUOTE" ? "quote request" : kind === "ADMISSION" ? "application" : "inquiry"}${propertyName ? ` about ${propertyName}` : ""}. We have received it and will reply shortly.`,
    }));
  }

  // The full record names the agent and holds their notes. A dealership's visitor gets a receipt.
  return formatResponse(true, (managed === "VEHICLE" || kind === "ADMISSION") && !isStaff ? { id: newInquiry.id, status: newInquiry.status, propertyName } : newInquiry, "Inquiry created successfully", 201);
}

export const GET = withApiHandler(handleGetInquiries, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["customers.view"],
});
export const POST = withApiHandler(handlePostInquiry, { requireAuth: false, requireRateLimit: true });
