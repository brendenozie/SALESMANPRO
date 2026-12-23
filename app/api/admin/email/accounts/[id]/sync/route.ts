import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { syncEmailAccount } from "@/lib/email/mailbox/mailboxSyncService";

export const POST = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      if (!id) {
        return formatResponse(false, null, "Account ID is required", 400);
      }

      const result = await syncEmailAccount(id, companyId);
      if (!result.success) {
        return formatResponse(false, result, result.error || "Mailbox sync failed", 400);
      }

      return formatResponse(
        true,
        result,
        `Synced ${result.ingested} new message(s) (${result.skippedDuplicates} already up to date)`,
        200
      );
    } catch (err: any) {
      console.error("[EmailAccountSync API] POST error:", err);
      return formatResponse(false, null, "Failed to synchronize mailbox", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { id: "emailAccount" } }
);
