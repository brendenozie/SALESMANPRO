import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";


import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const eventUpdateSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(10000).optional().nullable(),
  location: z.string().max(500).optional().nullable(),
  venue: z.string().max(500).optional().nullable(),
  startDateTime: z.string().optional(),
  endDateTime: z.string().optional(),
  capacity: z.number().int().nonnegative().optional().nullable(),
  status: z.string().max(60).optional(),
  isPublished: z.boolean().optional(),
  imageUrl: z.string().max(2000).optional().nullable(),
  category: z.string().max(120).optional().nullable(),
});

async function handleGet(request: Request, context: any) {
  const { eventId } = context.params || {};
  if (!isValidObjectId(eventId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const cacheKey = `tenant:${companyId}:company-events:${eventId}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const event = await prisma.event.findFirst({
    where: { id: eventId, companyId },
  });

  if (!event) return formatResponse(false, null, "Event not found", 404);

  try {
    await cacheSet(cacheKey, event, 60);
  } catch (e) { }

  return formatResponse(true, event);
}

async function handlePut(request: Request, context: any) {
  const { eventId } = context.params || {};
  if (!isValidObjectId(eventId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const parsed_body = await parseJsonBody(request, eventUpdateSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data;

  try {
    const existing = await prisma.event.findFirst({
      where: { id: eventId, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Event not found or unauthorized", 404);
    }

    const updateData: Record<string, any> = {};
    if (body.title !== undefined) updateData.title = body.title;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.location !== undefined) updateData.location = body.location;
    if (body.venue !== undefined) updateData.venue = body.venue;
    if (body.capacity !== undefined) updateData.capacity = body.capacity;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.isPublished !== undefined) updateData.isPublished = body.isPublished;
    if (body.imageUrl !== undefined) updateData.imageUrl = body.imageUrl;
    if (body.category !== undefined) updateData.category = body.category;
    if (body.startDateTime) updateData.startDateTime = new Date(body.startDateTime);
    if (body.endDateTime) updateData.endDateTime = new Date(body.endDateTime);

    const updatedEvent = await prisma.event.update({
      where: { id: eventId },
      data: updateData,
    });

    try {
      await cacheDel(`tenant:${companyId}:company-events:*`);
      await cacheDel(`admin:company-events:*`);
    } catch (e) { }
    return formatResponse(true, updatedEvent, "Event updated successfully");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Event not found or unauthorized", 404);
    }
    throw error;
  }
}

async function handleDelete(request: Request, context: any) {
  const { eventId } = context.params || {};
  if (!isValidObjectId(eventId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  try {
    const existing = await prisma.event.findFirst({
      where: { id: eventId, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Event not found", 404);
    }

    await prisma.event.delete({
      where: { id: eventId },
    });

    try {
      await cacheDel(`tenant:${companyId}:company-events:*`);
      await cacheDel(`admin:company-events:*`);
    } catch (e) { }
    return formatResponse(true, null, "Event deleted successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Event not found", 404);
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGet);
export const PUT = withApiHandler(handlePut);
export const DELETE = withApiHandler(handleDelete);
// import { NextResponse } from "next/server";
