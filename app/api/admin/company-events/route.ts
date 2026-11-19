import { fetchWithCache, buildTenantCacheKey, cacheDel } from "@/lib/cache";

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";


import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
type HandlerContext = {
  params: { adminSlug: string };
  user?: any;
};

const VALID_SORT_FIELDS = ["startDateTime", "title", "eventStatus"] as const;
const VALID_SORT_ORDER = ["asc", "desc"] as const;


async function handleGet(req: Request, context: HandlerContext) {
  const { adminSlug } = context.params;
  const { searchParams } = new URL(req.url);

  const status = searchParams.get("status");
  const search = searchParams.get("search")?.trim();
  const page = Math.max(Number(searchParams.get("page") ?? 1), 1);
  const limit = Math.min(Number(searchParams.get("limit") ?? 10), 50);
  const sortBy = (searchParams.get("sortBy") ?? "startDateTime") as typeof VALID_SORT_FIELDS[number];
  const sortOrder = (searchParams.get("sortOrder") ?? "asc") as typeof VALID_SORT_ORDER[number];

  if (!VALID_SORT_FIELDS.includes(sortBy)) {
    return NextResponse.json({ message: "Invalid sortBy parameter" }, { status: 400 });
  }

  if (!VALID_SORT_ORDER.includes(sortOrder)) {
    return NextResponse.json({ message: "Invalid sortOrder parameter" }, { status: 400 });
  }

  const where: any = {
    company: { slug: adminSlug },
  };

  if (status) {
    where.eventStatus = status;
  }

  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { location: { contains: search, mode: "insensitive" } },
    ];
  }

  const cacheKey = buildTenantCacheKey(adminSlug, "company-events", {
    page,
    limit,
    status,
    search,
    sortBy,
    sortOrder,
  });

  const responseData = await fetchWithCache(
    cacheKey,
    async () => {
      const [events, totalItems] = await Promise.all([
        prisma.event.findMany({
          where,
          orderBy: { [sortBy]: sortOrder },
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            title: true,
            startDateTime: true,
            endDateTime: true,
            location: true,
            eventStatus: true,
          },
        }),
        prisma.event.count({ where }),
      ]);

      const formattedEvents = events.map((event) => ({
        ...event,
        date: event.startDateTime.toISOString(),
        ticketsSold: null,
      }));

      return {
        events: formattedEvents,
        totalItems,
        totalPages: Math.ceil(totalItems / limit),
        currentPage: page,
      };
    },
    { ttlSeconds: 60, swrSeconds: 60 },
  );

  return NextResponse.json(responseData, { status: 200 });
}



async function handlePost(req: Request, context: HandlerContext) {
  const { adminSlug } = context.params;
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const {
    title,
    summary,
    description,
    startDateTime,
    endDateTime,
    location,
    onlineMeetingLink,
    imageUrl,
    videoUrl,
    eventType,
    eventStatus,
    organizerId,
    isRegistrationRequired,
    maxCapacity,
    isPaid,
    price,
    contactPerson,
    contactEmail,
    contactPhone,
    audience,
    targetAcademicLevelIds,
    targetCourseIds,
    targetEducatorIds,
    targetStudentIds,
    targetDepartmentIds,
    targetParentIds,
  } = body;

  if (!title || !startDateTime || !location || !eventType || !eventStatus || !organizerId) {
    return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
  }

  const [organizer, company] = await Promise.all([
    prisma.user.findUnique({
      where: { id: organizerId },
      select: { id: true, role: true },
    }),
    prisma.company.findUnique({
      where: { slug: adminSlug },
      select: { id: true },
    }),
  ]);

  if (!company) {
    return NextResponse.json({ message: "Company not found" }, { status: 404 });
  }

  const companyId = company.id;

  if (!organizer || !organizer.role ||!["ADMIN", "EDUCATOR"].includes(organizer.role)) {
    return NextResponse.json(
      { message: "Invalid organizer or insufficient permissions" },
      { status: 403 }
    );
  }

  const event = await prisma.event.create({
    data: {
      companyId: company.id,
      title,
      summary,
      description,
      startDateTime: new Date(startDateTime),
      endDateTime: endDateTime ? new Date(endDateTime) : null,
      location,
      onlineMeetingLink,
      imageUrl,
      videoUrl,
      eventType,
      eventStatus,
      organizerId,
      isRegistrationRequired,
      maxCapacity,
      isPaid,
      price,
      contactPerson,
      contactEmail,
      contactPhone,
      audience,
      targetAcademicLevelIds,
      targetCourseIds,
      targetEducatorIds,
      targetStudentIds,
      targetDepartmentIds,
      targetParentIds,
    },
    select: {
      id: true,
      title: true,
      startDateTime: true,
      eventStatus: true,
    },
  });

  try {
    await cacheDel(`tenant:${adminSlug}:company-events:*`);
    await cacheDel(`tenant:${companyId}:company-events:*`);
    await cacheDel(`admin:company-events:*`);
  } catch (e) {}


  return NextResponse.json(
    { message: "Event created successfully", event },
    { status: 201 }
  );
}


export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireRateLimit: true,
});

// Scoped to context.companyId
export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireRateLimit: true,
});
