import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isUnset } from "@/lib/isUnset";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (_request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const userEmail = session.user.email;
    if (!userId) {
      return NextResponse.json({ error: "User ID not found in session" }, { status: 401 });
    }

    const { slug } = await params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: { OR: [...(isObjectId ? [{ id: slug }] : []), { slug }], AND: isUnset("deletedAt") },
      select: { id: true, currency: true, name: true },
    });

    if (!company) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const companyId = company.id;

    const [donations, membership, volunteer, groupMemberships] = await Promise.all([
      prisma.donation.findMany({
        where: {
          companyId,
          OR: [{ userId }, ...(userEmail ? [{ donorEmail: userEmail }] : [])],
        },
        include: {
          campaign: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
        },
        orderBy: { donationDate: "desc" },
        take: 50,
      }),
      prisma.nonprofitMember.findFirst({
        where: {
          companyId,
          OR: [{ userId }, ...(userEmail ? [{ email: userEmail }] : [])],
        },
      }),
      prisma.volunteerProfile.findFirst({
        where: {
          companyId,
          OR: [{ userId }, ...(userEmail ? [{ email: userEmail }] : [])],
        },
        include: {
          assignments: {
            include: { opportunity: { select: { id: true, title: true, location: true } } },
          },
        },
      }),
      prisma.communityGroupMember.findMany({
        where: {
          companyId,
          OR: [{ userId }, ...(userEmail ? [{ email: userEmail }] : [])],
        },
        include: {
          group: { select: { id: true, name: true, category: true, region: true } },
        },
      }),
    ]);

    const confirmedDonations = donations.filter((d) => d.status === "SUCCESS");
    const totalDonations = confirmedDonations.reduce((sum, d) => sum + d.amount, 0);

    return NextResponse.json({
      currency: company.currency || "KES",
      organizationName: company.name,
      items: donations.map((d) => ({
        id: d.id,
        amount: d.amount,
        currency: d.currency,
        status: d.status,
        paymentMethod: d.paymentMethod,
        receiptNumber: d.receiptNumber,
        transactionId: d.transactionId,
        campaignName: d.campaign?.name || d.project?.name || "General Fund",
        donationDate: d.donationDate.toISOString(),
      })),
      total: donations.length,
      totalDonations,
      hoursVolunteered: volunteer?.totalHours || 0,
      membership: membership
        ? {
          id: membership.id,
          membershipNumber: membership.membershipNumber,
          category: membership.category,
          status: membership.status,
          joinedAt: membership.joinedAt,
        }
        : null,
      volunteer: volunteer
        ? {
          id: volunteer.id,
          status: volunteer.status,
          totalHours: volunteer.totalHours,
          assignments: volunteer.assignments,
        }
        : null,
      groups: groupMemberships.map((gm) => ({
        id: gm.group.id,
        name: gm.group.name,
        category: gm.group.category,
        region: gm.group.region,
        status: gm.status,
      })),
    });
  } catch (error) {
    console.error("Error fetching user nonprofit contributions:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
