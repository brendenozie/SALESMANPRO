// app/api/teacher/events/[eventId]/route.ts
import prisma from "@/server/db/prismadb";
import { withTeacherApi } from "@/lib/school/teacherApi";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
export const DELETE = withTeacherApi(async (_request: Request, context) => {
  const { eventId } = context.params;
    if (!isValidObjectId(eventId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const eventToDelete = await prisma.event.findUnique({ where: { id: eventId }, select: { companyId: true, organizerId: true } });

    if (!eventToDelete || eventToDelete.companyId !== context.companyId || (context.scope && eventToDelete.organizerId !== context.teacher.userId)) {
      return formatResponse(false, null, 'Event not found or unauthorized', 404);
    }

    await prisma.event.delete({ where: { id: eventId } });
    return formatResponse(true, null, 'Event deleted successfully');
  } catch (error: any) {
    console.error('Error deleting event:', error);
    return formatResponse(false, null, "Failed to delete event", 500);
  }
});
