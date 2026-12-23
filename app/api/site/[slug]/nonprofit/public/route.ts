import { NextRequest, NextResponse } from "next/server";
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
    const { slug } = await params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: {
        OR: [...(isObjectId ? [{ id: slug }] : []), { slug }],
        AND: isUnset("deletedAt"),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        tagline: true,
        description: true,
        logoUrl: true,
        contactEmail: true,
        contactPhone: true,
        address: true,
        currency: true,
        nonprofitOrgProfile: {
          select: {
            organizationType: true,
            legalName: true,
            missionStatement: true,
            visionStatement: true,
            objectives: true,
            operatingRegions: true,
            foundedYear: true,
            membershipFeeAmount: true,
            membershipCurrency: true,
          },
        },
      },
    });

    if (!company) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const companyId = company.id;

    const [campaigns, projects, opportunities, groups, events, impactIndicators] = await Promise.all([
      prisma.campaign.findMany({
        where: { companyId, isPublic: true, status: { in: ["ACTIVE", "COMPLETED"] } },
        select: {
          id: true,
          name: true,
          description: true,
          cause: true,
          imageUrl: true,
          currency: true,
          goalAmount: true,
          currentAmount: true,
          status: true,
          startDate: true,
          endDate: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.project.findMany({
        where: { companyId, status: { in: ["ONGOING", "COMPLETED", "PLANNING"] } },
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
          location: true,
          status: true,
          startDate: true,
          endDate: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.volunteerOpportunity.findMany({
        where: { companyId, status: "OPEN" },
        select: { id: true, title: true, description: true, location: true, slots: true, startDate: true },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.communityGroup.findMany({
        where: { companyId, status: "ACTIVE" },
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
          region: true,
          isPrivate: true,
          _count: { select: { members: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.event.findMany({
        where: { companyId, eventStatus: "SCHEDULED", startDateTime: { gte: new Date() } },
        select: { id: true, title: true, description: true, location: true, startDateTime: true, endDateTime: true },
        orderBy: { startDateTime: "asc" },
        take: 10,
      }),
      prisma.impactIndicator.findMany({
        where: { companyId, isPublic: true, isVerified: true },
        select: { id: true, name: true, unit: true, targetValue: true, actualValue: true, measurementPeriod: true },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    return NextResponse.json({
      organization: company,
      campaigns,
      projects,
      opportunities,
      groups: groups.map((g) => ({ ...g, memberCount: g._count.members })),
      events,
      impactIndicators,
    });
  } catch (error) {
    console.error("[PublicNonprofitAPI] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
