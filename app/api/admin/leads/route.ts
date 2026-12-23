/**
 * app/api/admin/leads/route.ts
 *
 * Strictly tenant-isolated, scope-aware CRM Leads API.
 * - PLATFORM scope: Super Admin only (SalesmanPro Acquisition CRM on Ghuba Company ID).
 * - STORE scope: Isolated per-store CRM (including Ghuba store leads vs other stores).
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import {
  normalizeLeadStage,
  resolveAuthorizedCrmScope,
} from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";
import { calculateExplainableLeadScore } from "@/lib/crm/leadScoring";

const createLeadSchema = z.object({
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  name: z.string().trim().optional().nullable(),
  firstName: z.string().trim().optional().nullable(),
  lastName: z.string().trim().optional().nullable(),
  businessName: z.string().trim().optional().nullable(),
  contactName: z.string().trim().optional().nullable(),
  businessType: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  website: z.string().trim().optional().nullable(),
  source: z.string().trim().optional().nullable(),
  stage: z.string().trim().optional().nullable(),
  preferredChannel: z.enum(["EMAIL", "WHATSAPP", "SMS", "OMNICHANNEL"]).optional(),
  tags: z.array(z.string()).optional(),
  tag: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  assignedToUserId: z.string().trim().optional().nullable(),
  nextFollowUpAt: z.string().optional().nullable(),
});

async function getLeads(req: Request, context: any) {
  const { searchParams } = new URL(req.url);
  const role = context.user?.role;
  const authCompanyId = context.companyId;
  if (!authCompanyId) {
    return formatResponse(false, null, "Authorized company context is required", 400);
  }

  const scopeRes = resolveAuthorizedCrmScope({
    requestedScope: searchParams.get("scope"),
    userRole: role,
    companyId: authCompanyId,
  });

  if (scopeRes.forbidden) {
    return formatResponse(
      false,
      null,
      "Forbidden: Only Super Admin can access Platform Acquisition CRM.",
      403
    );
  }

  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = clampLimit(searchParams.get("limit"), 25, 200);
  const sortBy = (searchParams.get("sortBy") || "createdAt") as any;
  const sortOrder = searchParams.get("sortOrder") === "asc" ? "asc" : "desc";

  const result = await LeadService.listLeads({
    companyId: scopeRes.effectiveCompanyId,
    crmScope: scopeRes.scope,
    view: searchParams.get("view") || "all",
    stage: searchParams.get("stage") || undefined,
    search: searchParams.get("search") || undefined,
    businessType: searchParams.get("businessType") || undefined,
    source: searchParams.get("source") || undefined,
    city: searchParams.get("city") || undefined,
    scoreTier: searchParams.get("scoreTier") || undefined,
    assignedToUserId: searchParams.get("assignedToUserId") || undefined,
    tag: searchParams.get("tag") || undefined,
    sortBy,
    sortOrder,
    page,
    limit,
  });

  return formatResponse(
    true,
    {
      ...result,
      crmScope: scopeRes.scope,
      companyId: scopeRes.effectiveCompanyId,
    },
    "Leads fetched successfully",
    200
  );
}

async function createLead(req: Request, context: any) {
  const authCompanyId = context.companyId;
  const userId = context.user?.id;
  if (!authCompanyId) {
    return formatResponse(false, null, "Authorized company context is required", 400);
  }

  const parsed = await parseJsonBody(req, createLeadSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;

  const scopeRes = resolveAuthorizedCrmScope({
    requestedScope: body.scope,
    userRole: context.user?.role,
    companyId: authCompanyId,
  });
  if (scopeRes.forbidden) {
    return formatResponse(
      false,
      null,
      "Forbidden: Only Super Admin can create Platform Acquisition leads.",
      403
    );
  }

  const sanitizedPhone = body.phone ? body.phone.replace(/[^\d+]/g, "") : null;
  const normalizedEmail = body.email ? body.email.toLowerCase().trim() : null;

  if (!sanitizedPhone && !normalizedEmail) {
    return formatResponse(
      false,
      null,
      "At least an email address or phone number is required",
      400
    );
  }

  const resolvedName = (
    body.name ||
    body.contactName ||
    `${body.firstName || ""} ${body.lastName || ""}`
  ).trim() || null;

  const normalizedStage = normalizeLeadStage(body.stage || "new");

  // Safe duplicate check within the SAME (companyId, crmScope)
  const scopeWhere = LeadService.buildScopeWhere(scopeRes.effectiveCompanyId, scopeRes.scope);
  const orConditions: any[] = [];
  if (normalizedEmail) orConditions.push({ email: normalizedEmail });
  if (sanitizedPhone) orConditions.push({ phone: sanitizedPhone });

  const existingLead =
    orConditions.length > 0
      ? await prisma.lead.findFirst({ where: { ...scopeWhere, OR: orConditions } })
      : null;

  const scored = calculateExplainableLeadScore({
    name: resolvedName,
    businessName: body.businessName,
    email: normalizedEmail,
    phone: sanitizedPhone,
    businessType: body.businessType,
    city: body.city,
    location: body.location,
    website: body.website,
    source: body.source || "MANUAL",
    stage: normalizedStage,
  });

  let lead;
  if (existingLead) {
    lead = await prisma.lead.update({
      where: { id: existingLead.id },
      data: {
        name: resolvedName || existingLead.name,
        businessName: body.businessName || existingLead.businessName,
        contactName: body.contactName || existingLead.contactName,
        email: normalizedEmail || existingLead.email,
        phone: sanitizedPhone || existingLead.phone,
        businessType: body.businessType || existingLead.businessType,
        city: body.city || existingLead.city,
        location: body.location || existingLead.location,
        website: body.website || existingLead.website,
        notes: body.notes ?? existingLead.notes,
        preferredChannel: body.preferredChannel || existingLead.preferredChannel,
        leadScore: scored.score,
        scoreTier: scored.tier,
        scoreBreakdown: scored.factors as any,
        emailValid: scored.emailValid,
        emailValidationNote: scored.emailValidationNote || null,
        lastActivityAt: new Date(),
      },
    });
  } else {
    lead = await prisma.lead.create({
      data: {
        companyId: scopeRes.effectiveCompanyId,
        crmScope: scopeRes.scope,
        phone: sanitizedPhone,
        email: normalizedEmail,
        name: resolvedName,
        businessName: body.businessName || null,
        contactName: body.contactName || resolvedName,
        businessType: body.businessType || null,
        city: body.city || null,
        location: body.location || body.city || null,
        website: body.website || null,
        source: body.source || "MANUAL",
        stage: normalizedStage,
        preferredChannel:
          body.preferredChannel || (scopeRes.scope === "PLATFORM" ? "EMAIL" : "WHATSAPP"),
        tags: body.tags || (body.tag ? [body.tag] : []),
        tag: body.tag || null,
        notes: body.notes || null,
        assignedToUserId: body.assignedToUserId || null,
        nextFollowUpAt: body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : null,
        leadScore: scored.score,
        scoreTier: scored.tier,
        scoreBreakdown: scored.factors as any,
        emailValid: scored.emailValid,
        emailValidationNote: scored.emailValidationNote || null,
        lastActivityAt: new Date(),
      },
    });

    await LeadService.logActivity({
      companyId: scopeRes.effectiveCompanyId,
      leadId: lead.id,
      crmScope: scopeRes.scope,
      type: "STAGE_CHANGED",
      title: "Lead Created",
      description: `Added to ${scopeRes.scope} CRM (${normalizedStage}).`,
      channel: "INTERNAL",
      actorUserId: userId,
    });
  }

  await LeadService.invalidateCache(scopeRes.effectiveCompanyId);
  return formatResponse(true, lead, existingLead ? "Existing lead updated" : "Lead created successfully", 201);
}

export const GET = withApiHandler(getLeads, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.view"], companyRecords: { leadId: "lead", assignedToUserId: "user" },
});

export const POST = withApiHandler(createLead, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.create"], companyRecords: { leadId: "lead", assignedToUserId: "user" },
});
