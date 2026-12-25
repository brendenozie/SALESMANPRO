import { getChildClasses } from "@/lib/school/childClasses";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeStudent } from "@/lib/school/portalAccess";
import { cacheGet, cacheSet } from "@/lib/cache";

const getHandler = async (request: Request, context: any) => {
  const sessionUser = context?.user;
  if (!sessionUser) {
    return formatResponse(false, null, "Unauthorized: Valid session required", 401);
  }

  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("studentId");

  if (!studentId) {
    return formatResponse(false, null, "Missing studentId", 400);
  }

  // Security: If caller is a PARENT, verify this student belongs to the parent
  const access = await authorizeStudent(sessionUser, studentId);
  if (!access.ok) return formatResponse(false, null, access.message, access.status);

  const cacheKey = `parent:studentClasses:${studentId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const data = await getChildClasses(access.student);
  try {
    await cacheSet(cacheKey, data, 60);
  } catch (e) {}
  return formatResponse(true, data);
};

export const GET = withApiHandler(getHandler, { requireAuth: true });
