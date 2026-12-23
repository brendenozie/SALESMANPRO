/**
 * app/api/admin/leads/[id]/route.ts
 *
 * Tenant-isolated, scope-enforced Lead Detail, Update (whitelisted fields only), and Archive API.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import {
  CrmScope,
  isSuperAdminRole,
  normalizeLeadStage,
  resolveAuthorizedCrmScope,
} from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";

const updateLeadSchema = z.object({
  name: z.string().trim().optional().nullable(),
  businessName: z.string().trim().optional().nullable(),
  contactName: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  businessType: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  website: z.string().trim().optional().nullable(),
  source: z.string().trim().optional().nullable(),
  stage: z.string().trim().optional(),
  preferredChannel: z.enum(["EMAIL", "WHATSAPP", "SMS", "OMNICHANNEL"]).optional(),
  consentStatus: z.enum(["OPTED_IN", "UNSUBSCRIBED", "PENDING", "BOUNCED"]).optional(),
  doNotContact: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  tag: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  assignedToUserId: z.string().trim().optional().nullable(),
  nextFollowUpAt: z.string().optional().nullable(),
  onboardingStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]).optional().nullable(),
});

async function getLeadById(req: Request, context: any) {
  const resolvedParams = await context.params;
  const id = resolvedParams?.id;
  if (!id || !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid Lead ID format", 400);
  }

  const { searchParams } = new URL(req.url);
  const scopeRes = resolveAuthorizedCrmScope({
    requestedScope: searchParams.get("scope"),
    userRole: context.user?.role,
    companyId: context.companyId!,
  });
  if (scopeRes.forbidden) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  const profile = await LeadService.getLeadProfile(
    id,
    scopeRes.effectiveCompanyId,
    scopeRes.scope
  );
  if (!profile) {
    return formatResponse(false, null, "Lead not found", 404);
  }

  return formatResponse(true, profile, "Lead profile fetched", 200);
}

async function updateLead(req: Request, context: any) {
  const resolvedParams = await context.params;
  const id = resolvedParams?.id;
  if (!id || !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid Lead ID format", 400);
  }

  const parsed = await parseJsonBody(req, updateLeadSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;

  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Lead not found", 404);
  }

  const isSuperAdmin = isSuperAdminRole(context.user?.role);
  if (existing.crmScope === "PLATFORM" && !isSuperAdmin) {
    return formatResponse(false, null, "Forbidden: Platform leads are Super Admin only", 403);
  }
  if (existing.companyId !== context.companyId && !isSuperAdmin) {
    return formatResponse(false, null, "Forbidden: Cross-tenant modification denied", 403);
  }

  const updateData: Record<string, any> = {};
  if (body.name !== undefined) updateData.name = body.name;
  if (body.businessName !== undefined) updateData.businessName = body.businessName;
  if (body.contactName !== undefined) updateData.contactName = body.contactName;
  if (body.email !== undefined) updateData.email = body.email ? body.email.toLowerCase().trim() : null;
  if (body.phone !== undefined) updateData.phone = body.phone ? body.phone.replace(/[^\d+]/g, "") : null;
  if (body.businessType !== undefined) updateData.businessType = body.businessType;
  if (body.city !== undefined) updateData.city = body.city;
  if (body.location !== undefined) updateData.location = body.location;
  if (body.website !== undefined) updateData.website = body.website;
  if (body.source !== undefined) updateData.source = body.source;
  if (body.preferredChannel !== undefined) updateData.preferredChannel = body.preferredChannel;
  if (body.tags !== undefined) updateData.tags = body.tags;
  if (body.tag !== undefined) updateData.tag = body.tag;
  if (body.notes !== undefined) updateData.notes = body.notes;
  if (body.assignedToUserId !== undefined) updateData.assignedToUserId = body.assignedToUserId || null;
  if (body.nextFollowUpAt !== undefined) {
    updateData.nextFollowUpAt = body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : null;
  }
  if (body.onboardingStatus !== undefined) updateData.onboardingStatus = body.onboardingStatus;

  if (body.consentStatus !== undefined) {
    updateData.consentStatus = body.consentStatus;
    updateData.consentUpdatedAt = new Date();
    if (body.consentStatus === "UNSUBSCRIBED") {
      updateData.doNotContact = true;
    }
  }
  if (body.doNotContact !== undefined) {
    updateData.doNotContact = body.doNotContact;
    if (body.doNotContact) updateData.stage = "do_not_contact";
  }
  if (body.stage !== undefined) {
    updateData.stage = normalizeLeadStage(body.stage);
  }

  updateData.lastActivityAt = new Date();

  const updated = await prisma.lead.update({
    where: { id },
    data: updateData,
  });

  const crmScope = (existing.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;
  if (body.stage && normalizeLeadStage(body.stage) !== normalizeLeadStage(existing.stage)) {
    await LeadService.logActivity({
      companyId: existing.companyId,
      leadId: id,
      crmScope,
      type: "STAGE_CHANGED",
      title: `Stage changed to ${updateData.stage}`,
      description: `Moved from "${existing.stage}" to "${updateData.stage}".`,
      channel: "INTERNAL",
      actorUserId: context.user?.id,
    });
  }

  await LeadService.recalculateAndSaveScore(id);
  await LeadService.invalidateCache(existing.companyId);

  return formatResponse(true, updated, "Lead updated successfully", 200);
}

async function archiveLead(_req: Request, context: any) {
  const resolvedParams = await context.params;
  const id = resolvedParams?.id;
  if (!id || !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid Lead ID format", 400);
  }

  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Lead not found", 404);
  }

  const isSuperAdmin = isSuperAdminRole(context.user?.role);
  if (existing.crmScope === "PLATFORM" && !isSuperAdmin) {
    return formatResponse(false, null, "Forbidden", 403);
  }
  if (existing.companyId !== context.companyId && !isSuperAdmin) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  // Safe archive (never permanently destroys historical lead data)
  const archived = await prisma.lead.update({
    where: { id },
    data: { archivedAt: new Date() },
  });

  await LeadService.invalidateCache(existing.companyId);
  return formatResponse(true, archived, "Lead archived safely", 200);
}

export const GET = withApiHandler(getLeadById, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.view"], companyRecords: { id: "lead", leadId: "lead", assignedToUserId: "user" },
});

export const PUT = withApiHandler(updateLead, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "lead", leadId: "lead", assignedToUserId: "user" },
});

export const DELETE = withApiHandler(archiveLead, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.delete"], companyRecords: { id: "lead", leadId: "lead", assignedToUserId: "user" },
});
