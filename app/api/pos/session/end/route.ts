import { endPOSSession } from "@/lib/pos/posSessionService";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const posSessionEndSchema = z
  .object({
    sessionId: objectIdSchema,
    countedCash: z.coerce.number().finite().nonnegative().optional(),
    closingBalance: z.coerce.number().finite().nonnegative().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .passthrough();

export const dynamic = "force-dynamic";

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const parsedBody = await parseJsonBody(req, posSessionEndSchema);
      if (!parsedBody.success) return parsedBody.response;
      const body = parsedBody.data as any;
      const companyId = context.companyId;
      const { sessionId, countedCash, closingBalance, notes } = body;

      if (!sessionId || !companyId) {
        return formatResponse(
          false,
          null,
          "Missing required fields: sessionId and companyId",
          400,
        );
      }

      const session = await endPOSSession(
        sessionId,
        companyId,
        countedCash != null ? Number(countedCash) : closingBalance != null ? Number(closingBalance) : undefined,
        closingBalance != null ? Number(closingBalance) : undefined,
        notes,
      );

      return formatResponse(true, session, "POS session closed successfully", 200);
    } catch (error: any) {
      console.error("[POS_SESSION_END_ERROR]", error);
      return formatResponse(false, null, "Failed to end POS session", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["pos.access", "pos.close_shift"] },
);
