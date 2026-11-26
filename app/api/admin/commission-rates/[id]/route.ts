import { cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { clampLimit } from "@/lib/api/pagination";

async function getTaskById(req: Request, context: any) {
  const amaId = context?.params?.id;
  if (!amaId || !isValidObjectId(amaId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const { searchParams } = new URL(req.url);
  const limit = clampLimit(searchParams.get("limit"), 10, 100);
  const offset = parseInt(searchParams.get("offset") || "0", 10);

  if (isNaN(limit) || isNaN(offset) || limit <= 0 || offset < 0) {
    return formatResponse(false, null, "Invalid pagination parameters.", 400);
  }

  const cacheKey = `tenant:${companyId}:get-task:${amaId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const task = await prisma.task.findFirst({
    where: {
      id: amaId,
      companyId,
    },
  });

  if (!task) {
    return formatResponse(false, null, `Task with ID ${amaId} not found.`, 404);
  }

  try {
    await cacheSet(cacheKey, task, 60);
  } catch (e) { }

  return formatResponse(true, task, "Task fetched successfully", 200);
}

export const GET = withApiHandler(getTaskById);
