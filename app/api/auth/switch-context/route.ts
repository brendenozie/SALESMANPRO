import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import {
  listUserAuthorizedContexts,
  switchAuthorizedContext,
} from "@/lib/rbac/contextSwitcher";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const switchSchema = z.object({
  companyId: z.string().min(1, "companyId is required"),
  targetRole: z.string().optional(),
});

export const GET = withApiHandler(async (request: NextRequest) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const contexts = await listUserAuthorizedContexts(auth.user.id);
  return formatResponse(true, { contexts }, "Authorized contexts retrieved", 200);
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsed = await parseJsonBody(request, switchSchema);
  if (!parsed.success) return parsed.response;

  const result = await switchAuthorizedContext({
    user: auth.user as any,
    targetCompanyId: parsed.data.companyId,
    targetRole: parsed.data.targetRole,
  });

  if (!result.authorized) {
    return formatResponse(false, null, result.reason || "Context switch denied", 403);
  }

  return formatResponse(true, result, "Context switched and permissions recalculated", 200);
});
