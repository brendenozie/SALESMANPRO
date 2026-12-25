/** POST /api/student/submit-assignment: hands in homework from the student's assignment page. */
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { handInHomework } from "@/lib/school/handIn";
import { z } from "zod";

const requestPayloadSchema = z.object({}).passthrough();

export const POST = withApiHandler(async (request, context) => {
  const parsed = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed.success) return parsed.response;
  const result = await handInHomework(context.user, parsed.data as any);
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  return formatResponse(true, { submission: result.submission, ...result.submission }, "Assignment submitted successfully.", 201);
}, { requireAuth: true });
