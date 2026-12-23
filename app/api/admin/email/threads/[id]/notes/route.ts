import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createNoteSchema = z.object({
  body: z.string().trim().min(1, "Note content is required").max(4000),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const user = context.user!;
      const params = await context.params;
      const threadId = params?.id;

      const thread = await prisma.emailThread.findFirst({ where: { id: threadId, companyId } });
      if (!thread) {
        return formatResponse(false, null, "Email thread not found", 404);
      }

      const parsed = await parseJsonBody(req, createNoteSchema);
      if (!parsed.success) return parsed.response;

      const note = await prisma.emailThreadNote.create({
        data: {
          companyId,
          threadId,
          authorId: user.id,
          authorName: user.name || user.email || "Team Member",
          body: parsed.data.body,
          activityType: "NOTE",
        },
      });

      return formatResponse(true, note, "Internal note added", 201);
    } catch (err: any) {
      console.error("[EmailThreadNotes API] POST error:", err);
      return formatResponse(false, null, "Failed to add internal note", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"], companyRecords: { id: "emailThread", threadId: "emailThread" } }
);
