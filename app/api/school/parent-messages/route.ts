/**
 * /api/school/parent-messages: the messages about one pupil, for their parent and for staff who reach that pupil.
 * Staff may also answer from their Messages page; both write to the same conversation (lib/school/communication.ts).
 */
import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import { authorizeStudent } from "@/lib/school/portalAccess";
import { readFamilyThread, sendFamilyMessage } from "@/lib/school/communication";

const messageSchema = z.object({ studentId: objectIdSchema, message: z.string().trim().min(1, "Write a message").max(5000) });

export const GET = withApiHandler(async (request, context) => {
  const access = await authorizeStudent(context.user, new URL(request.url).searchParams.get("studentId"));
  if (!access.ok) return formatResponse(false, null, access.message, access.status);
  if (access.viewer === "SELF") return formatResponse(false, null, "These messages are between your parent and the school.", 403);
  const thread = await readFamilyThread(access.student.companyId, access.student.id, { markReadFor: context.user!.id });
  return formatResponse(true, thread, "Messages loaded", 200);
}, { requireAuth: true });

export const POST = withApiHandler(async (request, context) => {
  const parsed = await parseJsonBody(request, messageSchema);
  if (!parsed.success) return parsed.response;
  const access = await authorizeStudent(context.user, parsed.data.studentId);
  if (!access.ok) return formatResponse(false, null, access.message, access.status);
  if (access.viewer === "SELF") return formatResponse(false, null, "Only a parent or the school can write here.", 403);
  try {
    const sent = await sendFamilyMessage({ companyId: access.student.companyId, studentId: access.student.id, senderUserId: context.user!.id, message: parsed.data.message });
    return formatResponse(true, sent, "Message sent", 201);
  } catch (err: any) {
    if (err?.statusCode) return formatResponse(false, null, err.message, err.statusCode);
    throw err;
  }
}, { requireAuth: true });
