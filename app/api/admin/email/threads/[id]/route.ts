import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateThreadSchema = z.object({
  folder: z.enum(["INBOX", "SENT", "DRAFTS", "ARCHIVE", "TRASH", "SPAM"]).optional(),
  isStarred: z.boolean().optional(),
  isUnread: z.boolean().optional(),
  labels: z.array(z.string().trim().max(40)).optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
  status: z.enum(["OPEN", "PENDING", "RESOLVED", "CLOSED"]).optional(),
  assignedToUserId: z.string().nullable().optional(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const thread = await prisma.emailThread.findFirst({
        where: { id, companyId },
        include: {
          account: { select: { id: true, email: true, displayName: true, provider: true } },
          messages: {
            orderBy: { createdAt: "asc" },
            include: { attachments: true },
          },
          notes: {
            orderBy: { createdAt: "asc" },
          },
        },
      });

      if (!thread) {
        return formatResponse(false, null, "Email thread not found", 404);
      }

      // Mark unread thread as read when opened
      if (thread.isUnread) {
        await Promise.all([
          prisma.emailThread.update({
            where: { id: thread.id },
            data: { isUnread: false, unreadCount: 0 },
          }),
          prisma.emailMessage.updateMany({
            where: { threadId: thread.id, companyId, isRead: false },
            data: { isRead: true },
          }),
        ]);
      }

      return formatResponse(true, thread, "Email thread fetched", 200);
    } catch (err: any) {
      console.error("[EmailThreadDetail API] GET error:", err);
      return formatResponse(false, null, "Failed to load email thread", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { id: "emailThread", threadId: "emailThread" } }
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailThread.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Email thread not found", 404);
      }

      const parsed = await parseJsonBody(req, updateThreadSchema);
      if (!parsed.success) return parsed.response;

      const data: any = { ...parsed.data };
      if (parsed.data.isUnread !== undefined) {
        data.unreadCount = parsed.data.isUnread ? Math.max(1, existing.unreadCount) : 0;
      }
      if (parsed.data.assignedToUserId !== undefined) {
        data.assignedAt = parsed.data.assignedToUserId ? new Date() : null;
      }

      const updated = await prisma.emailThread.update({
        where: { id },
        data,
      });

      return formatResponse(true, updated, "Email thread updated", 200);
    } catch (err: any) {
      console.error("[EmailThreadDetail API] PATCH error:", err);
      return formatResponse(false, null, "Failed to update email thread", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { id: "emailThread", threadId: "emailThread" } }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailThread.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Email thread not found", 404);
      }

      if (existing.folder !== "TRASH") {
        await prisma.emailThread.update({
          where: { id },
          data: { folder: "TRASH" },
        });
        return formatResponse(true, { trashed: true }, "Thread moved to Trash", 200);
      }

      await prisma.emailThread.delete({ where: { id } });
      return formatResponse(true, { deleted: true }, "Thread permanently deleted", 200);
    } catch (err: any) {
      console.error("[EmailThreadDetail API] DELETE error:", err);
      return formatResponse(false, null, "Failed to delete email thread", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { id: "emailThread", threadId: "emailThread" } }
);
