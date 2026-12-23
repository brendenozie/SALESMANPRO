import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createIdentitySchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
  displayName: z.string().trim().min(1, "Display name is required").max(120),
  kind: z.enum(["MAILBOX", "SHARED_INBOX", "SENDER_IDENTITY", "ALIAS"]).default("SENDER_IDENTITY"),
  replyTo: z.string().trim().email().optional().nullable().or(z.literal("")),
  department: z.string().trim().max(80).optional().nullable(),
  signatureId: z.string().trim().optional().nullable(),
  isDefault: z.boolean().default(false),
  dailySendLimit: z.number().int().min(1).max(50000).optional(),
  allowedRoleNames: z.array(z.string()).optional(),
  assignedUserIds: z.array(z.string()).optional(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const identities = await prisma.emailIdentity.findMany({
        where: { companyId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        include: {
          domain: {
            select: { id: true, domain: true, status: true, sendingEnabled: true },
          },
        },
      });
      return formatResponse(true, { identities }, "Email identities fetched successfully", 200);
    } catch (err: any) {
      console.error("[EmailIdentities API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email identities", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { signatureId: "emailSignature", domainId: "emailDomain" } }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createIdentitySchema);
      if (!parsed.success) return parsed.response;

      const {
        email: rawEmail,
        displayName,
        kind,
        replyTo,
        department,
        signatureId,
        isDefault,
        dailySendLimit,
        allowedRoleNames,
        assignedUserIds,
      } = parsed.data;

      const email = rawEmail.toLowerCase();
      const domainPart = email.split("@")[1];

      // Enforce maxIdentities quota
      const [count, quota, matchedDomain] = await Promise.all([
        prisma.emailIdentity.count({ where: { companyId } }),
        prisma.emailTenantQuota.findUnique({ where: { companyId } }),
        domainPart
          ? prisma.emailDomain.findFirst({ where: { companyId, domain: domainPart } })
          : null,
      ]);

      const maxIdentities = quota?.maxIdentities ?? 10;
      if (count >= maxIdentities) {
        return formatResponse(
          false,
          null,
          `Identity limit reached (${maxIdentities}). Upgrade your plan or contact support.`,
          403
        );
      }

      if (isDefault) {
        await prisma.emailIdentity.updateMany({
          where: { companyId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await prisma.emailIdentity.create({
        data: {
          companyId,
          domainId: matchedDomain?.id || null,
          email,
          displayName,
          kind,
          replyTo: replyTo || null,
          department: department || null,
          signatureId: signatureId || null,
          isDefault: Boolean(isDefault),
          isActive: true,
          dailySendLimit: dailySendLimit ?? 500,
          allowedRoleNames: allowedRoleNames && allowedRoleNames.length > 0 ? allowedRoleNames : ["ADMIN"],
          assignedUserIds: assignedUserIds || [],
        },
        include: {
          domain: {
            select: { id: true, domain: true, status: true, sendingEnabled: true },
          },
        },
      });

      return formatResponse(true, created, "Email identity created successfully", 201);
    } catch (err: any) {
      if (err?.code === "P2002") {
        return formatResponse(false, null, "This email identity already exists in your workspace", 409);
      }
      console.error("[EmailIdentities API] POST error:", err);
      return formatResponse(false, null, "Failed to create email identity", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { signatureId: "emailSignature", domainId: "emailDomain" } }
);
