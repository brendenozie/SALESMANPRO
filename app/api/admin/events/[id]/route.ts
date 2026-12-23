import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define valid Enum values (must match Prisma enums)
const VALID_EVENT_TYPES = [
  "GENERAL",
  "ACADEMIC",
  "SPORTS",
  "CULTURAL",
  "MEETING",
  "WORKSHOP",
  "ORIENTATION",
  "FUNDRAISER",
  "OTHER",
];
const VALID_EVENT_STATUSES = [
  "DRAFT",
  "SCHEDULED",
  "POSTPONED",
  "CANCELLED",
  "COMPLETED",
];
const VALID_EVENT_AUDIENCES = [
  "ALL",
  "ACADEMIC_LEVEL",
  "COURSE",
  "EDUCATOR",
  "STUDENT",
  "DEPARTMENT",
  "STAFF",
  "PARENT",
];

interface Params {
  params: Promise<{ id: string }> | { id: string };
}

// Helper to transform the Prisma event object into the desired API structure
function transformEventResponse(event: any) {
  return {
    id: event.id,
    title: event.title,
    summary: event.summary,
    description: event.description,
    startDateTime: event.startDateTime?.toISOString() || null,
    endDateTime: event.endDateTime?.toISOString() || null,
    location: event.location,
    onlineMeetingLink: event.onlineMeetingLink,
    imageUrl: event.imageUrl,
    videoUrl: event.videoUrl,
    eventType: event.eventType,
    eventStatus: event.eventStatus,
    organizerId: event.organizerId,
    organizerName: event.organizer?.name || "N/A",
    organizerEmail: event.organizer?.email || "N/A",
    companyId: event.companyId,
    companyName: event.company?.name || "N/A",
    audience: event.audience,
    targetAcademicLevelIds: event.targetAcademicLevelIds || [],
    targetCourseIds: event.targetCourseIds || [],
    targetEducatorIds: event.targetEducatorIds || [],
    targetStudentIds: event.targetStudentIds || [],
    targetDepartmentIds: event.targetDepartmentIds || [],
    targetParentIds: event.targetParentIds || [],
    isRegistrationRequired: event.isRegistrationRequired,
    maxCapacity: event.maxCapacity,
    isPaid: event.isPaid,
    price: event.price,
    contactPerson: event.contactPerson,
    contactEmail: event.contactEmail,
    contactPhone: event.contactPhone,
    tickets: event.tickets || [],
    createdAt: event.createdAt?.toISOString() || null,
    updatedAt: event.updatedAt?.toISOString() || null,
  };
}

// =======================================================================
// GET /api/admin/events/[id]
// Fetches a single Event by its ID.
// =======================================================================
async function getEvent(request: Request, context: any) {
  const resolvedParams = await (context.params as any);
  const id = resolvedParams?.id;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  if (!id) {
    return formatResponse(false, null, "Event ID parameter missing", 400);
  }

  const companyId = context.companyId;
  const cacheKey = buildTenantCacheKey(companyId || id, "event-detail", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const event = await prisma.event.findFirst({
    where: { id, ...(companyId ? { companyId } : {}) },
    include: {
      organizer: { select: { id: true, name: true, email: true } },
      company: { select: { id: true, name: true } },
      tickets: true,
    },
  });

  if (!event) {
    return formatResponse(false, null, "Event not found", 404);
  }

  const responseData = transformEventResponse(event);

  try {
    if (responseData) {
      await cacheSet(cacheKey, { data: responseData }, 60);
    }
  } catch (e) {}

  return formatResponse(true, { data: responseData }, null, 200);
}

// =======================================================================
// PATCH / PUT /api/admin/events/[id]
// Updates an existing Event by ID.
// =======================================================================
async function updateEvent(request: Request, context: any) {
  const resolvedParams = await (context.params as any);
  const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) {
    return formatResponse(false, null, "Event ID parameter missing", 400);
  }

  const raw_body = await request.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  const companyId = context.companyId;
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
    audience,
    targetAcademicLevelIds,
    targetCourseIds,
    targetEducatorIds,
    targetStudentIds,
    targetDepartmentIds,
    targetParentIds,
    isRegistrationRequired,
    maxCapacity,
    isPaid,
    price,
    contactPerson,
    contactEmail,
    contactPhone,
  } = body;

  const existingEvent = await prisma.event.findFirst({
    where: { id, ...(companyId ? { companyId } : {}) },
  });

  if (!existingEvent) {
    return formatResponse(false, null, "Event not found", 404);
  }

  const updateData: any = {};

  if (title !== undefined) updateData.title = title;
  if (summary !== undefined) updateData.summary = summary;
  if (description !== undefined) updateData.description = description;
  if (location !== undefined) updateData.location = location;
  if (onlineMeetingLink !== undefined)
    updateData.onlineMeetingLink = onlineMeetingLink;
  if (imageUrl !== undefined) updateData.imageUrl = imageUrl;
  if (videoUrl !== undefined) updateData.videoUrl = videoUrl;

  // Validate and update enums
  if (eventType !== undefined) {
    if (!VALID_EVENT_TYPES.includes(eventType)) {
      return formatResponse(
        false,
        null,
        `Invalid event type: ${eventType}. Must be one of ${VALID_EVENT_TYPES.join(", ")}.`,
        400,
      );
    }
    updateData.eventType = eventType;
  }
  if (eventStatus !== undefined) {
    if (!VALID_EVENT_STATUSES.includes(eventStatus)) {
      return formatResponse(
        false,
        null,
        `Invalid event status: ${eventStatus}. Must be one of ${VALID_EVENT_STATUSES.join(", ")}.`,
        400,
      );
    }
    updateData.eventStatus = eventStatus;
  }
  if (audience !== undefined) {
    if (!VALID_EVENT_AUDIENCES.includes(audience)) {
      return formatResponse(
        false,
        null,
        `Invalid audience: ${audience}. Must be one of ${VALID_EVENT_AUDIENCES.join(", ")}.`,
        400,
      );
    }
    updateData.audience = audience;
  }

  // Parse and update date fields
  if (startDateTime !== undefined) {
    const parsedStartDateTime = new Date(startDateTime);
    if (isNaN(parsedStartDateTime.getTime())) {
      return formatResponse(false, null, "Invalid startDateTime format.", 400);
    }
    updateData.startDateTime = parsedStartDateTime;
  }

  if (endDateTime !== undefined) {
    if (endDateTime === null || endDateTime === "") {
      updateData.endDateTime = null;
    } else {
      const parsedEndDateTime = new Date(endDateTime);
      if (isNaN(parsedEndDateTime.getTime())) {
        return formatResponse(false, null, "Invalid endDateTime format.", 400);
      }
      updateData.endDateTime = parsedEndDateTime;
    }
  }

  // Re-validate start/end date/time relationship
  const finalStartDateTime =
    updateData.startDateTime || existingEvent.startDateTime;
  const finalEndDateTime =
    updateData.endDateTime === null
      ? null
      : updateData.endDateTime || existingEvent.endDateTime;

  if (
    finalStartDateTime &&
    finalEndDateTime &&
    finalEndDateTime <= finalStartDateTime
  ) {
    return formatResponse(
      false,
      null,
      "End date/time must be after start date/time.",
      400,
    );
  }

  // Update audience IDs
  if (targetAcademicLevelIds !== undefined)
    updateData.targetAcademicLevelIds = Array.isArray(targetAcademicLevelIds)
      ? targetAcademicLevelIds
      : [];
  if (targetCourseIds !== undefined)
    updateData.targetCourseIds = Array.isArray(targetCourseIds)
      ? targetCourseIds
      : [];
  if (targetEducatorIds !== undefined)
    updateData.targetEducatorIds = Array.isArray(targetEducatorIds)
      ? targetEducatorIds
      : [];
  if (targetStudentIds !== undefined)
    updateData.targetStudentIds = Array.isArray(targetStudentIds)
      ? targetStudentIds
      : [];
  if (targetDepartmentIds !== undefined)
    updateData.targetDepartmentIds = Array.isArray(targetDepartmentIds)
      ? targetDepartmentIds
      : [];
  if (targetParentIds !== undefined)
    updateData.targetParentIds = Array.isArray(targetParentIds)
      ? targetParentIds
      : [];

  // Update registration and payment fields
  if (isRegistrationRequired !== undefined)
    updateData.isRegistrationRequired = Boolean(isRegistrationRequired);
  if (maxCapacity !== undefined)
    updateData.maxCapacity =
      typeof maxCapacity === "number" && maxCapacity > 0 ? maxCapacity : null;

  if (isPaid !== undefined) {
    updateData.isPaid = Boolean(isPaid);
    if (isPaid === true) {
      if (typeof price !== "number" || price < 0) {
        return formatResponse(
          false,
          null,
          "Price must be a non-negative number for paid events.",
          400,
        );
      }
      updateData.price = price;
    } else {
      updateData.price = null;
    }
  } else if (price !== undefined) {
    if (existingEvent.isPaid !== true) {
      return formatResponse(
        false,
        null,
        "Cannot set price if event is not marked as paid.",
        400,
      );
    }
    if (typeof price !== "number" || price < 0) {
      return formatResponse(
        false,
        null,
        "Price must be a non-negative number.",
        400,
      );
    }
    updateData.price = price;
  }

  if (contactPerson !== undefined) updateData.contactPerson = contactPerson;
  if (contactEmail !== undefined) updateData.contactEmail = contactEmail;
  if (contactPhone !== undefined) updateData.contactPhone = contactPhone;

  // Validate organizer if updated
  if (organizerId && organizerId !== existingEvent.organizerId) {
    const user = await prisma.user.findUnique({
      where: { id: organizerId },
      select: { id: true },
    });
    if (user) {
      updateData.organizerId = user.id;
    }
  }

  if (Object.keys(updateData).length === 0) {
    return formatResponse(
      false,
      null,
      "No valid fields provided for update.",
      400,
    );
  }

  try {
    const updatedEvent = await prisma.event.update({
      where: { id },
      data: updateData,
      include: {
        organizer: { select: { id: true, name: true, email: true } },
        company: { select: { id: true, name: true } },
        tickets: true,
      },
    });

    const responseData = transformEventResponse(updatedEvent);

    try {
      if (existingEvent.companyId) {
        await cacheDel(`tenant:${existingEvent.companyId}:events:*`);
      }
      await cacheDel(`admin:events:*`);
    } catch (e) {}

    return formatResponse(
      true,
      { data: responseData },
      "Event updated successfully",
      200,
    );
  } catch (error: any) {
    if (error.code === "P2025") {
      return formatResponse(false, null, "Event not found.", 404);
    }
    throw error;
  }
}

// =======================================================================
// DELETE /api/admin/events/[id]
// Safely deletes or archives an Event by ID.
// =======================================================================
async function deleteEvent(request: Request, context: any) {
  const resolvedParams = await (context.params as any);
  const id = resolvedParams?.id;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  if (!id) {
    return formatResponse(false, null, "Event ID parameter missing", 400);
  }

  const companyId = context.companyId;
  const existingEvent = await prisma.event.findFirst({
    where: { id, ...(companyId ? { companyId } : {}) },
  });

  if (!existingEvent) {
    return formatResponse(false, null, "Event not found", 404);
  }

  // Safety lifecycle rule: Do not hard delete if paid orders or checked-in attendees exist
  const paidPurchases = await prisma.eventTicketPurchase.count({
    where: { eventId: id, paymentStatus: "PAID" },
  });

  if (paidPurchases > 0) {
    await prisma.event.update({
      where: { id },
      data: { eventStatus: "CANCELLED" },
    });

    try {
      if (existingEvent.companyId) {
        await cacheDel(`tenant:${existingEvent.companyId}:events:*`);
      }
      await cacheDel(`admin:events:*`);
    } catch (e) {}

    return formatResponse(
      true,
      {
        message:
          "Event has paid orders; safely archived and transitioned status to CANCELLED.",
        id,
      },
      null,
      200,
    );
  }

  try {
    const deletedEvent = await prisma.event.delete({
      where: { id },
    });

    try {
      if (existingEvent.companyId) {
        await cacheDel(`tenant:${existingEvent.companyId}:events:*`);
      }
      await cacheDel(`admin:events:*`);
    } catch (e) {}
    return formatResponse(
      true,
      { message: "Event deleted successfully", deletedId: deletedEvent.id },
      null,
      200,
    );
  } catch (error: any) {
    if (error.code === "P2003") {
      return formatResponse(
        false,
        null,
        "Cannot delete event: It has associated registrations or records preventing deletion.",
        409,
      );
    }
    throw error;
  }
}

export const GET = withApiHandler(getEvent, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "event", eventId: "event", organizerId: ["user", "salesAgent", "staffProfile"] },
});
export const PATCH = withApiHandler(updateEvent, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.manage"], companyRecords: { id: "event", eventId: "event", organizerId: ["user", "salesAgent", "staffProfile"] },
});
export const PUT = withApiHandler(updateEvent, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.manage"], companyRecords: { id: "event", eventId: "event", organizerId: ["user", "salesAgent", "staffProfile"] },
});
export const DELETE = withApiHandler(deleteEvent, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.manage"], companyRecords: { id: "event", eventId: "event", organizerId: ["user", "salesAgent", "staffProfile"] },
});
