import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isUnset } from "@/lib/isUnset";

const volunteerApplySchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  skills: z.array(z.string()).default([]),
  interests: z.array(z.string()).default([]),
  availability: z.string().optional().nullable(),
  preferredRegion: z.string().optional().nullable(),
  agreedToPolicies: z.boolean().refine((v) => v === true, "You must agree to volunteer safeguarding policies"),
});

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
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], AND: isUnset("deletedAt") },
      select: { id: true },
    });
    if (!company) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

    const raw = await request.json();
    const parsed = volunteerApplySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid volunteer application" }, { status: 400 });
    }

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || null;
    const d = parsed.data;

    const existing = await prisma.volunteerProfile.findFirst({
      where: { companyId: company.id, email: d.email },
    });
    if (existing) {
      return NextResponse.json({
        success: true,
        message: "Volunteer profile already registered.",
        volunteer: { id: existing.id, status: existing.status },
      }, { status: 200 });
    }

    const volunteer = await prisma.volunteerProfile.create({
      data: {
        companyId: company.id,
        userId,
        fullName: d.fullName,
        email: d.email,
        phone: d.phone || null,
        skills: d.skills,
        interests: d.interests,
        availability: d.availability || null,
        preferredRegion: d.preferredRegion || null,
        agreedToPolicies: true,
        status: "PENDING",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Volunteer application submitted for coordinator review.",
      volunteer,
    }, { status: 201 });
  } catch (error) {
    console.error("[VolunteerApply] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
