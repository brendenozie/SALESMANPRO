import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthenticated" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");

    const consumer = await prisma.consumer.findFirst({
      where: {
        userId,
        ...(companyId ? { companyId } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, image: true, address: true } },
        fitnessMemberships: {
          where: { status: "ACTIVE" },
          include: { plan: true },
          take: 1,
        },
      },
    });

    if (!consumer) {
      // Return basic user info if consumer record not yet created for this company
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, phone: true, image: true, address: true },
      });
      return NextResponse.json({
        success: true,
        profile: {
          id: user?.id,
          name: user?.name,
          email: user?.email,
          phone: user?.phone,
          avatar: user?.image,
          membershipType: "Guest",
          membershipStatus: "INACTIVE",
        },
      });
    }

    const activeMembership = consumer.fitnessMemberships[0];

    return NextResponse.json({
      success: true,
      profile: {
        id: consumer.id,
        userId: consumer.userId,
        name: consumer.user?.name,
        email: consumer.user?.email,
        phone: consumer.user?.phone,
        avatar: consumer.user?.image,
        membershipType: activeMembership?.plan?.name || consumer.membershipType || "Standard",
        membershipStatus: activeMembership ? "ACTIVE" : consumer.membershipStatus,
        membershipEndDate: activeMembership?.endDate,
        hasGymAccess: activeMembership?.plan?.hasGymAccess ?? false,
        hasClassAccess: activeMembership?.plan?.hasClassAccess ?? false,
        hasDigitalAccess: activeMembership?.plan?.hasDigitalAccess ?? true,
      },
    });
  } catch (error: any) {
    console.error("Failed to fetch member profile:", error);
    return NextResponse.json({ success: false, error: "Member profile operation failed" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthenticated" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    // Update user record
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        name: body.name,
        phone: body.phone,
        address: body.address,
      },
    });

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error: any) {
    console.error("Failed to update member profile:", error);
    return NextResponse.json({ success: false, error: "Member profile operation failed" }, { status: 500 });
  }
}
