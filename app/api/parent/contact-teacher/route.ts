import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
const postHandler = async (request: Request) => {
  const parsed_body = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { parentId, educatorId, studentId, message } = body;

  try {
    // This assumes you have a 'Communication' or 'Message' model
    const newMessage = await prisma.notification.create({
      data: {
        // userId: educatorId, // Sending to teacher
        title: `Message from Parent regarding Student`,
        message: message,
        // type: "INBOX",
        // status: "Unread",
        // Metadata to link the conversation
        // metadata: { parentId, studentId }
      }
    });

    return formatResponse(true, newMessage, "Message sent to teacher", 201);
  } catch (error) {
    return formatResponse(false, null, "Failed to send message", 500);
  }
};

export const POST = withApiHandler(postHandler);