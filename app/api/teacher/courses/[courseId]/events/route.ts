// app/api/teacher/courses/[courseId]/events/route.ts
import prisma from "@/server/db/prismadb";
import { withTeacherApi } from "@/lib/school/teacherApi";
import { findForeignLink, writableFields } from "@/lib/auth/tenantRecords";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withTeacherApi(async (request: Request, context) => {
  const { params } = context;

  const { courseId } = params;
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const educatorId = searchParams.get('educatorId');
  const companyId = searchParams.get('companyId');

  if (!courseId || !educatorId) {
    return formatResponse(false, null, 'Missing courseId, educatorId, or companyId', 400);
  }

  try {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        academicLevels: { select: { academicLevel: { select: { id: true, name: true } } } },
      },
    });

    if (!course) return formatResponse(false, null, 'Course not found', 404);

    const academicLevel = course.academicLevels.length > 0
      ? course.academicLevels[0].academicLevel
      : { id: 'N/A', name: 'No Academic Level' };

    const events = await prisma.event.findMany({
      take: 200,
      where: { companyId: context.companyId, targetCourseIds: { has: courseId } },
      orderBy: { startDateTime: 'asc' },
    });

    const formattedEvents = events.map(event => ({
      ...event,
      startDateTime: event.startDateTime.toISOString(),
      endDateTime: event.endDateTime?.toISOString() || null,
    }));

    return formatResponse(true, { course: { id: course.id, title: course.title, academicLevelId: academicLevel.id, academicLevelName: academicLevel.name }, events: formattedEvents });
  } catch (error: any) {
    console.error('Error fetching course events:', error);
    return formatResponse(false, null, "Failed to fetch events", 500);
  }
});

export const POST = withTeacherApi(async (request: Request, context: any) => {
  const { companyId } = context;

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, title, startDateTime, endDateTime, eventType, eventStatus } = body;
  const courseId = context.params.courseId;

  if (!title || !startDateTime || !eventType || !eventStatus) {
    return formatResponse(false, null, 'Missing required event data', 400);
  }

  try {
    const parsedStart = new Date(startDateTime);
    const parsedEnd = endDateTime ? new Date(endDateTime) : null;

    const finalTargetCourseIds = Array.from(new Set([...(body.targetCourseIds || []), courseId]));

    if (isNaN(parsedStart.getTime()) || (parsedEnd && !(parsedEnd > parsedStart))) return formatResponse(false, null, 'The event must end after it starts.', 400);
    if (await findForeignLink(companyId, { course: finalTargetCourseIds })) return formatResponse(false, null, 'Course not found', 404);
    if (id && !(await prisma.event.findFirst({ where: { id, companyId, ...(context.scope ? { organizerId: context.teacher.userId } : {}) }, select: { id: true } }))) return formatResponse(false, null, 'Event not found', 404);

    const eventData: any = { ...writableFields('event', body), startDateTime: parsedStart, endDateTime: parsedEnd, targetCourseIds: finalTargetCourseIds };

    let event;
    if (id) {
      event = await prisma.event.update({ where: { id }, data: { ...eventData, updatedAt: new Date() } });
    } else {
      event = await prisma.event.create({ data: { ...eventData, companyId, organizerId: context.teacher.userId } });
    }

    return formatResponse(true, { ...event, startDateTime: event.startDateTime.toISOString(), endDateTime: event.endDateTime?.toISOString() || null });
  } catch (error: any) {
    console.error('Error saving event:', error);
    return formatResponse(false, null, "Failed to save event", 500);
  }
});
