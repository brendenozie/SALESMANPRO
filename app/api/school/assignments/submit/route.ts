/** POST /api/school/assignments/submit: hands in homework from the student portal. */
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { handInHomework } from "@/lib/school/handIn";
import { z } from "zod";

const portalPayloadSchema = z.object({}).passthrough();

export const POST = withApiHandler(async (request, context) => {
  const parsed = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed.success) return parsed.response;
  const result = await handInHomework(context.user, parsed.data as any);
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  return formatResponse(true, result.submission, `Homework handed in by ${result.student.firstName}.`, 200);
}, { requireAuth: true });
