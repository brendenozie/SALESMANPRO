import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

/** Retired: it sold product listings, not tickets, and issued nothing that could be scanned. */
export const POST = withApiHandler(
  async () => formatResponse(false, null, "This endpoint has been retired. Use /api/events/checkout.", 410),
  { requireAuth: true, requireTenant: true },
);
