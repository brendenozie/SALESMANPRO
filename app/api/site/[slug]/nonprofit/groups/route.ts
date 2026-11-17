import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { z } from "zod";

const joinGroupSchema = z.object({
  groupId: z.string().min(1),
  fullName: z.string().min(2),
  email: z.string().email(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], deletedAt: null },
      select: { id: true },
    });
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
