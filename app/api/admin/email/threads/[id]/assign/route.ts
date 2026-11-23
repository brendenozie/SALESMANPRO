import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const assignSchema = z.object({
  assignedToUserId: z.string().nullable(),
  status: z.enum(["OPEN", "PENDING", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const actor = context.user!;
      const params = await context.params;
      const threadId = params?.id;

      const thread = await prisma.emailThread.findFirst({ where: { id: threadId, companyId } });
      if (!thread) return formatResponse(false, null, "Thread not found", 404);

      const parsed = await parseJsonBody(req, assignSchema);
      if (!parsed.success) return parsed.response;

      let assigneeName = "Unassigned";
      if (parsed.data.assignedToUserId) {
        const assignee = await prisma.user.findFirst({
          where: { id: parsed.data.assignedToUserId, companyId },
          select: { id: true, name: true, email: true },
        });
        if (!assignee) {
          return formatResponse(false, null, "Assigned staff member does not belong to this workspace", 403);
        }
        assigneeName = assignee.name || assignee.email || "Staff";
      }

      const [updated] = await Promise.all([
        prisma.emailThread.update({
          where: { id: threadId },
          data: {
            assignedToUserId: parsed.data.assignedToUserId,
            assignedAt: parsed.data.assignedToUserId ? new Date() : null,
            ...(parsed.data.status ? { status: parsed.data.status } : {}),
            ...(parsed.data.priority ? { priority: parsed.data.priority } : {}),
          },
        }),
        prisma.emailThreadNote.create({
          data: {
            companyId,
            threadId,
            authorId: actor.id,
            authorName: actor.name || actor.email || "Admin",
            body: `Assigned conversation to ${assigneeName}${parsed.data.status ? ` · Status: ${parsed.data.status}` : ""}`,
            activityType: "ASSIGNMENT",
          },
        }),
      ]);

      return formatResponse(true, updated, `Conversation assigned to ${assigneeName}`, 200);
    } catch (err: any) {
      console.error("[EmailThreadAssign API] POST error:", err);
      return formatResponse(false, null, "Failed to assign thread", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["ADMIN", "SUPER_ADMIN", "STAFF", "AGENT"] }
);
