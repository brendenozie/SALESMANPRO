import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          const url = new URL(req.url);
          const parsedLimit = parseInt(url.searchParams.get("limit") || "20", 10);
          const limit = Math.min(Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 20), 100);
          const status = url.searchParams.get("status");

          const where: any = { companyId };
          if (status && status !== "ALL") {
            where.status = status;
          }

          const logs = await prisma.emailDispatchLog.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: limit,
            select: {
              id: true,
              recipientEmail: true,
              subject: true,
              provider: true,
              status: true,
              errorMessage: true,
              attempts: true,
              createdAt: true,
              sentAt: true,
            },
          });

      return formatResponse(true, logs, "Email logs fetched successfully", 200);
  } catch (err: any) {
    console.error("[EmailLogs API] GET error:", err);
    return formatResponse(false, null, "Failed to fetch email logs", err?.statusCode || 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
