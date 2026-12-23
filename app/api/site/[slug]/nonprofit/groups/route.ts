import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isUnset } from "@/lib/isUnset";

const joinGroupSchema = z.object({
  groupId: z.string().min(1),
  fullName: z.string().min(2),
  email: z.string().email(),
});

const engageSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_POST"),
    groupId: z.string().min(1),
    title: z.string().optional().nullable(),
    content: z.string().min(2).max(2000),
  }),
  z.object({
    action: z.literal("REPORT_POST"),
    postId: z.string().min(1),
  }),
]);

async function resolveCompany(slug: string) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
  return prisma.company.findFirst({
    where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], AND: isUnset("deletedAt") },
    select: { id: true },
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (_request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || null;
    const userEmail = session?.user?.email || null;

    const groups = await prisma.communityGroup.findMany({
      where: { companyId: company.id, status: "ACTIVE" },
      include: {
        _count: { select: { members: true } },
        members: userId || userEmail
          ? {
            where: {
              OR: [...(userId ? [{ userId }] : []), ...(userEmail ? [{ email: userEmail }] : [])],
            },
            select: { status: true, role: true },
          }
          : false,
        posts: {
          where: { status: "PUBLISHED" },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            title: true,
            content: true,
            authorName: true,
            postType: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const sanitized = groups.map((g: any) => {
      const myMembership = Array.isArray(g.members) && g.members.length > 0 ? g.members[0] : null;
      const canViewFeed = !g.isPrivate || myMembership?.status === "APPROVED";
      return {
        id: g.id,
        name: g.name,
        description: g.description,
        category: g.category,
        region: g.region,
        isPrivate: g.isPrivate,
        memberCount: g._count?.members || 0,
        myStatus: myMembership?.status || null,
        posts: canViewFeed ? g.posts : [],
      };
    });

    return NextResponse.json({ groups: sanitized });
  } catch (error) {
    console.error("[CommunityGroups GET] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

    const raw = await request.json();
    const parsed = joinGroupSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid request" }, { status: 400 });
    }

    const group = await prisma.communityGroup.findFirst({
      where: { id: parsed.data.groupId, companyId: company.id, status: "ACTIVE" },
    });
    if (!group) return NextResponse.json({ error: "Community group not found" }, { status: 404 });

    const existing = await prisma.communityGroupMember.findFirst({
      where: { groupId: group.id, email: parsed.data.email },
    });
    if (existing) {
      return NextResponse.json({ success: true, message: "Membership request already exists.", member: existing });
    }

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || null;
    const status = group.isPrivate ? "PENDING" : "APPROVED";

    const member = await prisma.communityGroupMember.create({
      data: {
        companyId: company.id,
        groupId: group.id,
        userId,
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        status,
        joinedAt: status === "APPROVED" ? new Date() : null,
      },
    });

    return NextResponse.json({
      success: true,
      message: status === "APPROVED" ? "Joined community group!" : "Join request submitted for group leader approval.",
      member,
    }, { status: 201 });
  } catch (error) {
    console.error("[CommunityGroupJoin] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await resolveCompany(slug);
    if (!company) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Please sign in to participate in group discussions." }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const userEmail = session.user.email;

    const raw = await request.json();
    const parsed = engageSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid request" }, { status: 400 });
    }

    if (parsed.data.action === "CREATE_POST") {
      const membership = await prisma.communityGroupMember.findFirst({
        where: {
          companyId: company.id,
          groupId: parsed.data.groupId,
          status: "APPROVED",
          OR: [...(userId ? [{ userId }] : []), ...(userEmail ? [{ email: userEmail }] : [])],
        },
      });
      if (!membership) {
        return NextResponse.json({ error: "Only approved group members can post discussions." }, { status: 403 });
      }

      const post = await prisma.communityPost.create({
        data: {
          companyId: company.id,
          groupId: parsed.data.groupId,
          authorId: userId,
          authorName: session.user.name || userEmail || "Member",
          title: parsed.data.title || null,
          content: parsed.data.content,
          postType: "DISCUSSION",
        },
      });
      return NextResponse.json({ success: true, post }, { status: 201 });
    }

    if (parsed.data.action === "REPORT_POST") {
      const post = await prisma.communityPost.findFirst({
        where: { id: parsed.data.postId, companyId: company.id },
      });
      if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });

      const nextCount = post.reportCount + 1;
      await prisma.communityPost.update({
        where: { id: post.id },
        data: {
          reportCount: nextCount,
          status: nextCount >= 3 ? "FLAGGED" : post.status,
        },
      });
      return NextResponse.json({ success: true, message: "Post reported to group moderators." });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    console.error("[CommunityGroups PATCH] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
