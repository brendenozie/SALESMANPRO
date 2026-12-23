import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateIdentitySchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  kind: z.enum(["MAILBOX", "SHARED_INBOX", "SENDER_IDENTITY", "ALIAS"]).optional(),
  replyTo: z.string().trim().email().optional().nullable().or(z.literal("")),
  department: z.string().trim().max(80).optional().nullable(),
  signatureId: z.string().trim().optional().nullable(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  dailySendLimit: z.number().int().min(1).max(50000).optional(),
  allowedRoleNames: z.array(z.string()).optional(),
  assignedUserIds: z.array(z.string()).optional(),
});

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailIdentity.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Email identity not found", 404);
      }

      const parsed = await parseJsonBody(req, updateIdentitySchema);
      if (!parsed.success) return parsed.response;

      if (parsed.data.isDefault) {
        await prisma.emailIdentity.updateMany({
          where: { companyId, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const updated = await prisma.emailIdentity.update({
        where: { id },
        data: {
          ...parsed.data,
          ...(parsed.data.replyTo === "" ? { replyTo: null } : {}),
        },
      });

      return formatResponse(true, updated, "Email identity updated successfully", 200);
    } catch (err: any) {
      console.error("[EmailIdentities API] PATCH error:", err);
      return formatResponse(false, null, "Failed to update email identity", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailIdentity", signatureId: "emailSignature" } }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailIdentity.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Email identity not found", 404);
      }

      await prisma.emailIdentity.delete({ where: { id } });
      return formatResponse(true, { deleted: true }, "Email identity removed", 200);
    } catch (err: any) {
      console.error("[EmailIdentities API] DELETE error:", err);
      return formatResponse(false, null, "Failed to delete email identity", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailIdentity", signatureId: "emailSignature" } }
);
