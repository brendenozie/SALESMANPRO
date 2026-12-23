import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const groupActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_GROUP"),
    name: z.string().min(2),
    description: z.string().optional().nullable(),
    category: z.enum(["GEOGRAPHICAL", "YOUTH", "WOMEN", "PROJECT", "VOLUNTEER", "INTEREST", "CHAPTER"]).default("INTEREST"),
    region: z.string().optional().nullable(),
    isPrivate: z.boolean().default(false),
    leaderName: z.string().optional().nullable(),
    leaderEmail: z.string().email().optional().nullable(),
  }),
  z.object({
    action: z.literal("REVIEW_MEMBER"),
    memberId: z.string().min(1),
    status: z.enum(["APPROVED", "REJECTED", "REMOVED"]),
  }),
  z.object({
    action: z.literal("CREATE_POST"),
    groupId: z.string().min(1),
    title: z.string().optional().nullable(),
    content: z.string().min(2),
    postType: z.enum(["ANNOUNCEMENT", "DISCUSSION", "EVENT_UPDATE"]).default("ANNOUNCEMENT"),
  }),
  z.object({
    action: z.literal("MODERATE_POST"),
    postId: z.string().min(1),
    status: z.enum(["PUBLISHED", "FLAGGED", "HIDDEN"]),
  }),
]);

export const GET = withApiHandler(
  async (_request: Request, { companyId, user, permissions }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(user, "COMMUNITY_MODERATE", permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const groups = await prisma.communityGroup.findMany({
      where: { companyId },
      include: {
        members: { orderBy: { createdAt: "desc" }, take: 100 },
        posts: { orderBy: { createdAt: "desc" }, take: 20 },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return formatResponse(true, { data: groups }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "services.view"], companyRecords: { groupId: "communityGroup" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "COMMUNITY_MODERATE", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = groupActionSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid payload", 400);
    }

    const body = parsed.data;

    if (body.action === "CREATE_GROUP") {
      const group = await prisma.communityGroup.create({
        data: {
          companyId,
          name: body.name,
          description: body.description || null,
          category: body.category,
          region: body.region || null,
          isPrivate: body.isPrivate,
          leaderName: body.leaderName || null,
          leaderEmail: body.leaderEmail || null,
        },
      });
      return formatResponse(true, { data: group }, "Community group created", 201);
    }

    if (body.action === "REVIEW_MEMBER") {
      const gm = await prisma.communityGroupMember.findFirst({ where: { id: body.memberId, companyId } });
      if (!gm) return formatResponse(false, null, "Group member request not found", 404);
      const updated = await prisma.communityGroupMember.update({
        where: { id: gm.id },
        data: { status: body.status, joinedAt: body.status === "APPROVED" ? new Date() : gm.joinedAt },
      });
      return formatResponse(true, { data: updated }, "Group membership updated", 200);
    }

    if (body.action === "CREATE_POST") {
      const group = await prisma.communityGroup.findFirst({ where: { id: body.groupId, companyId } });
      if (!group) return formatResponse(false, null, "Group not found", 404);
      const post = await prisma.communityPost.create({
        data: {
          companyId,
          groupId: group.id,
          authorId: user.id,
          authorName: user.name || user.email || "Moderator",
          title: body.title || null,
          content: body.content,
          postType: body.postType,
        },
      });
      return formatResponse(true, { data: post }, "Post published", 201);
    }

    if (body.action === "MODERATE_POST") {
      const post = await prisma.communityPost.findFirst({ where: { id: body.postId, companyId } });
      if (!post) return formatResponse(false, null, "Post not found", 404);
      const updated = await prisma.communityPost.update({
        where: { id: post.id },
        data: { status: body.status },
      });
      await recordNonprofitAudit({
        action: "COMMUNITY_POST_MODERATED",
        userId: user.id,
        companyId,
        entityType: "CommunityPost",
        entityId: post.id,
        metadata: { status: body.status },
      });
      return formatResponse(true, { data: updated }, "Post moderated", 200);
    }

    return formatResponse(false, null, "Unsupported action", 400);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "customers.edit"], companyRecords: { groupId: "communityGroup" } }
);
