import crypto from "crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { enforceStaffLimit } from "@/lib/subscriptions/enforce-limits";
import { normalizePermissions, recordRbacAuditLog, grantProblem, permissionsFrom, scopeProblem } from "@/lib/rbac";
import { EmailService } from "@/lib/email/emailService";
import { HUB_URL } from "@/lib/auth/domain";

const createInviteSchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
  name: z.string().trim().min(1, "Name is required").max(120),
  jobTitle: z.string().trim().min(1, "Job title is required").max(100),
  department: z.string().trim().min(1, "Department is required").max(100),
  roleId: z.string().trim().optional().nullable(),
  accessScope: z
    .enum(["COMPANY", "ASSIGNED_STORES", "ASSIGNED_BRANCHES", "ASSIGNED_LOCATIONS", "OWN_RECORDS"])
    .default("COMPANY"),
  assignedLocationIds: z.array(z.string()).default([]),
  grantedPermissions: z.array(z.string()).default([]),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// GET /api/admin/staff/invite — list pending/recent invitations for this company
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId!;
    const invitations = await (prisma as any).staffInvitation.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        email: true,
        name: true,
        jobTitle: true,
        department: true,
        roleId: true,
        accessScope: true,
        assignedLocationIds: true,
        status: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
      },
    });
    return formatResponse(true, invitations, "Invitations fetched successfully", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["staff.view", "staff.create"], companyRecords: { roleId: "role" },
  },
);

// POST /api/admin/staff/invite — create a secure staff invitation & send onboarding email
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, createInviteSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    // Enforce plan staff limit
    const limitCheck = await enforceStaffLimit(companyId);
    if (!limitCheck.allowed) {
      return formatResponse(
        false,
        { upgradeRequired: limitCheck.upgradeRequired, currentCount: limitCheck.currentCount, limit: limitCheck.limit },
        limitCheck.message,
        403,
      );
    }

    const emailLower = data.email.toLowerCase();

    // Verify optional roleId belongs to this company
    let resolvedRoleId: string | undefined;
    let roleName = "Staff Member";
    if (data.roleId && isValidObjectId(data.roleId)) {
      const roleRec = await prisma.role.findFirst({
        where: { id: data.roleId, companyId },
        select: { id: true, name: true },
      });
      if (!roleRec) {
        return formatResponse(false, null, "Selected role does not belong to this company", 400);
      }
      resolvedRoleId = roleRec.id;
      roleName = roleRec.name;
    }

    // Validate assignedLocationIds belong to this company
    const chosenRole = resolvedRoleId
      ? await prisma.role.findFirst({ where: { id: resolvedRoleId, companyId }, select: { permissions: true } })
      : null;
    const newStaff = { userRole: "STAFF", posRole: "CASHIER" };
    const problem =
      grantProblem(
        context.authContext,
        permissionsFrom({
          ...newStaff,
          rolePermissions: chosenRole ? chosenRole.permissions : null,
          grantedPermissions: data.grantedPermissions,
          jobTitle: data.jobTitle,
        }),
        permissionsFrom(newStaff),
      ) || scopeProblem(context.authContext, data.accessScope, data.assignedLocationIds);
    if (problem) return formatResponse(false, null, problem, 403);

    let validatedLocationIds: string[] = [];
    if (data.assignedLocationIds.length > 0) {
      const locs = await prisma.companyLocation.findMany({
        where: { companyId, id: { in: data.assignedLocationIds.filter(isValidObjectId) } },
        select: { id: true },
      });
      validatedLocationIds = locs.map((l) => l.id);
    }

    // Revoke any previous pending invite for this email in this company
    await (prisma as any).staffInvitation.updateMany({
      where: { companyId, email: emailLower, status: "PENDING" },
      data: { status: "REVOKED" },
    });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000);

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, slug: true },
    });

    const invitation = await (prisma as any).staffInvitation.create({
      data: {
        companyId,
        email: emailLower,
        name: data.name,
        jobTitle: data.jobTitle,
        department: data.department,
        roleId: resolvedRoleId,
        accessScope: data.accessScope,
        assignedLocationIds: validatedLocationIds,
        grantedPermissions: normalizePermissions(data.grantedPermissions),
        tokenHash,
        invitedById: context.user!.id,
        status: "PENDING",
        expiresAt,
      },
    });

    const baseUrl = process.env.NEXTAUTH_URL || HUB_URL || "https://salesmanpro.store";
    const inviteUrl = `${baseUrl.replace(/\/$/, "")}/accept-invite?token=${rawToken}`;

    let emailSent = false;
    try {
      const inviteSubject = `You're invited to join ${company?.name || "SalesmanPro"} as ${data.jobTitle}`;
      const inviteHtml = `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
            <h2 style="color: #0f172a;">Welcome to ${company?.name || "SalesmanPro"}</h2>
            <p>Hi ${data.name},</p>
            <p><strong>${context.user?.name || "An administrator"}</strong> has invited you to join <strong>${company?.name || "the team"}</strong> as <strong>${data.jobTitle}</strong> (${roleName}).</p>
            <p>Click the button below to set your password and activate your staff account:</p>
            <p style="margin: 24px 0;">
              <a href="${inviteUrl}" style="background: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">
                Accept Invitation & Set Password
              </a>
            </p>
            <p style="font-size: 12px; color: #64748b;">This invitation link expires on ${expiresAt.toDateString()}. If you did not expect this invitation, you can safely ignore this email.</p>
          </div>
        `;
      const sendRes = await EmailService.sendEmail({
        tenantType: "STORE",
        companyId,
        category: "TRANSACTIONAL",
        billingCategory: "TRANSACTIONAL_AUTH",
        template: "DIRECT_MESSAGE",
        recipient: emailLower,
        data: {
          subject: inviteSubject,
          headline: `Welcome to ${company?.name || "SalesmanPro"}`,
          recipientName: data.name,
          bodyText: `You have been invited to join ${company?.name || "the team"} as ${data.jobTitle}. Accept invitation: ${inviteUrl}`,
          htmlContent: inviteHtml,
        },
        async: false,
      });
      emailSent = sendRes.success;
    } catch (err) {
      console.warn("[STAFF_INVITE_EMAIL_WARNING]", err);
    }

    await recordRbacAuditLog({
      companyId,
      actorUserId: context.user!.id,
      actorName: context.user!.name,
      actorEmail: context.user!.email,
      targetRoleId: resolvedRoleId,
      action: "STAFF_INVITED",
      summary: `Invited ${data.name} (${emailLower}) as ${data.jobTitle} [${roleName}]`,
      afterState: {
        email: emailLower,
        roleId: resolvedRoleId || null,
        accessScope: data.accessScope,
        assignedLocationIds: validatedLocationIds,
      },
    });

    return formatResponse(
      true,
      {
        id: invitation.id,
        email: emailLower,
        name: data.name,
        expiresAt: expiresAt.toISOString(),
        emailSent,
        inviteUrl,
      },
      emailSent ? "Staff invitation sent successfully" : "Invitation created (copy link to share manually)",
      201,
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["staff.create"], companyRecords: { roleId: "role" },
  },
);

// DELETE /api/admin/staff/invite?id=... — revoke a pending invitation
export const DELETE = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const id = new URL(req.url).searchParams.get("id");
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid invitation id is required", 400);
    }

    const existing = await (prisma as any).staffInvitation.findFirst({
      where: { id, companyId },
    });
    if (!existing) {
      return formatResponse(false, null, "Invitation not found", 404);
    }

    await (prisma as any).staffInvitation.update({
      where: { id },
      data: { status: "REVOKED" },
    });

    return formatResponse(true, null, "Invitation revoked", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["staff.create", "staff.delete"], companyRecords: { roleId: "role" },
  },
);
