import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailAccount.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Email account not found", 404);
      }

      await prisma.emailAccount.delete({ where: { id } });
      return formatResponse(true, { disconnected: true, email: existing.email }, "Mailbox disconnected", 200);
    } catch (err: any) {
      console.error("[EmailAccounts API] DELETE error:", err);
      return formatResponse(false, null, "Failed to disconnect mailbox", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailAccount" } }
);
