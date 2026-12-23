import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const url = new URL(req.url);
      const folder = (url.searchParams.get("folder") || "INBOX").toUpperCase();
      const search = (url.searchParams.get("search") || "").trim();
      const unreadOnly = url.searchParams.get("unread") === "true";
      const accountId = url.searchParams.get("accountId") || undefined;
      const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "25", 10) || 25));

      const where: any = { companyId };

      if (folder === "STARRED") {
        where.isStarred = true;
        where.folder = { not: "TRASH" };
      } else if (folder === "SCHEDULED") {
        where.messages = { some: { isScheduled: true, deliveryStatus: "SCHEDULED" } };
      } else if (folder !== "ALL") {
        where.folder = folder;
      }

      if (unreadOnly) where.isUnread = true;
      if (accountId) where.accountId = accountId;

      if (search) {
        where.OR = [
          { subject: { contains: search, mode: "insensitive" } },
          { snippet: { contains: search, mode: "insensitive" } },
          { linkedContactName: { contains: search, mode: "insensitive" } },
          { participants: { has: search.toLowerCase() } },
        ];
      }

      const [threads, total, folderGroups, unreadInboxCount, starredCount] = await Promise.all([
        prisma.emailThread.findMany({
          where,
          orderBy: { lastMessageAt: "desc" },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            account: { select: { id: true, email: true, provider: true } },
            _count: { select: { notes: true } },
          },
        }),
        prisma.emailThread.count({ where }),
        prisma.emailThread.groupBy({
          by: ["folder"],
          where: { companyId },
          _count: { id: true },
        }),
        prisma.emailThread.count({
          where: { companyId, folder: "INBOX", isUnread: true },
        }),
        prisma.emailThread.count({
          where: { companyId, isStarred: true, folder: { not: "TRASH" } },
        }),
      ]);

      const folderCounts: Record<string, number> = {
        INBOX: 0,
        SENT: 0,
        DRAFTS: 0,
        ARCHIVE: 0,
        SPAM: 0,
        TRASH: 0,
        STARRED: starredCount,
        UNREAD_INBOX: unreadInboxCount,
      };
      for (const g of folderGroups) {
        folderCounts[g.folder] = g._count.id;
      }

      return formatResponse(
        true,
        {
          threads,
          total,
          page,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          folderCounts,
        },
        "Inbox threads fetched",
        200
      );
    } catch (err: any) {
      console.error("[EmailThreads API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email threads", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { accountId: "emailAccount" } }
);
