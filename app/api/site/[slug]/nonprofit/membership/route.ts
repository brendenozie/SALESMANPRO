import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { generateReferenceCode } from "@/lib/nonprofit/audit";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isUnset } from "@/lib/isUnset";

const applySchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  category: z.enum(["REGULAR", "YOUTH", "CORPORATE", "HONORARY", "LIFE"]).default("REGULAR"),
  region: z.string().optional().nullable(),
  interests: z.array(z.string()).default([]),
  agreedToPolicies: z.boolean().refine((v) => v === true, "You must agree to organizational policies"),
});

async function resolveCompany(slug: string) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
  return prisma.company.findFirst({
    where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], AND: isUnset("deletedAt") },
    include: { nonprofitOrgProfile: true },
  });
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
    const parsed = applySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid application" }, { status: 400 });
    }

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || null;
    const d = parsed.data;

    const existing = await prisma.nonprofitMember.findFirst({
      where: { companyId: company.id, email: d.email },
    });
    if (existing) {
      return NextResponse.json({
        message: "An application or membership already exists for this email.",
        membership: { id: existing.id, status: existing.status, membershipNumber: existing.membershipNumber },
      }, { status: 200 });
    }

    const autoApprove = Boolean(company.nonprofitOrgProfile?.autoApproveMembers);
    const status = autoApprove ? "ACTIVE" : "PENDING";
    const membershipNumber = autoApprove ? generateReferenceCode("MEM") : null;

    const member = await prisma.nonprofitMember.create({
      data: {
        companyId: company.id,
        userId,
        membershipNumber,
        fullName: d.fullName,
        email: d.email,
        phone: d.phone || null,
        category: d.category,
        region: d.region || null,
        interests: d.interests,
        status,
        feeAmount: company.nonprofitOrgProfile?.membershipFeeAmount ?? 0,
        agreedToPolicies: true,
        joinedAt: autoApprove ? new Date() : null,
      },
    });

    return NextResponse.json({
      success: true,
      message: autoApprove ? "Membership activated!" : "Application submitted for review.",
      membership: member,
    }, { status: 201 });
  } catch (error) {
    console.error("[MembershipApply] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
