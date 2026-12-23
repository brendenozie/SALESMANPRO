import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const bulkActionSchema = z.object({
  threadIds: z.array(z.string().min(12)).min(1).max(100),
  action: z.enum(["MARK_READ", "MARK_UNREAD", "ARCHIVE", "TRASH", "MOVE_INBOX", "STAR", "UNSTAR"]),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, bulkActionSchema);
      if (!parsed.success) return parsed.response;

      const { threadIds, action } = parsed.data;
      const where = { id: { in: threadIds }, companyId };

      let data: Record<string, any> = {};
      switch (action) {
        case "MARK_READ":
          data = { isUnread: false, unreadCount: 0 };
          break;
        case "MARK_UNREAD":
          data = { isUnread: true, unreadCount: 1 };
          break;
        case "ARCHIVE":
          data = { folder: "ARCHIVE" };
          break;
        case "TRASH":
          data = { folder: "TRASH" };
          break;
        case "MOVE_INBOX":
          data = { folder: "INBOX" };
          break;
        case "STAR":
          data = { isStarred: true };
          break;
        case "UNSTAR":
          data = { isStarred: false };
          break;
      }

      const result = await prisma.emailThread.updateMany({ where, data });
      return formatResponse(true, { updatedCount: result.count }, `Updated ${result.count} thread(s)`, 200);
    } catch (err: any) {
      console.error("[EmailBulk API] POST error:", err);
      return formatResponse(false, null, "Failed to apply bulk action", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { threadIds: "emailThread" } }
);
