import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertSchoolRole, resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import {
  closeOrPublishTerm,
  getTermReadinessSummary,
  reopenClosedTerm,
} from "@/lib/school/termClosingService";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const termActionSchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  termId: z.string().min(1),
  action: z.enum(["PUBLISH", "CLOSE", "REOPEN"]),
  forceClose: z.boolean().optional(),
  reason: z.string().optional(),
});

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const termId = searchParams.get("termId");
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: searchParams.get("companyId") || undefined,
    slug: searchParams.get("slug") || undefined,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "view term readiness");
  if (!termId) {
    return formatResponse(false, null, "termId is required", 400);
  }

  const readiness = await getTermReadinessSummary(ctx.companyId, termId);
  return formatResponse(true, readiness, "Term readiness retrieved", 200);
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, termActionSchema);
  if (!parsed.success) return parsed.response;

  const { companyId, slug, termId, action, forceClose, reason } = parsed.data;
  const ctx = await resolveSchoolActorContext({ req: request, companyId, slug });
  assertSchoolRole(ctx, ["SCHOOL_ADMIN"], "publish, close, or reopen an academic term");

  if (action === "REOPEN") {
    const term = await reopenClosedTerm({
      companyId: ctx.companyId,
      termId,
      reason: reason || "Authorized administrative reopening",
    });
    return formatResponse(true, { term }, "Term reopened for review", 200);
  }

  let res: Awaited<ReturnType<typeof closeOrPublishTerm>>;
  try {
    res = await closeOrPublishTerm({
      companyId: ctx.companyId,
      termId,
      actorUserId: ctx.userId || ctx.actorId,
      targetStatus: action === "CLOSE" ? "CLOSED" : "PUBLISHED",
      forceClose,
    });
  } catch (err: any) {
    // The service explains what is still missing.
    if (err?.constructor === Error) return formatResponse(false, null, err.message, 409);
    throw err;
  }

  return formatResponse(
    true,
    res,
    action === "CLOSE"
      ? `Term closed and ${res.snapshotsCreated} report card snapshot(s) locked.`
      : `Term published and ${res.snapshotsCreated} report card snapshot(s) generated.`,
    200
  );
});
