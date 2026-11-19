import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";


import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handleGet(request: Request, context: { params: { adminSlug: string, eventId: string } }) {
  const { adminSlug, eventId } = context.params;
    if (!isValidObjectId(eventId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const cacheKey = `admin:company-events:${adminSlug || 'global'}:${eventId}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const event = await prisma.event.findFirst({
    where: { 
      id: eventId, 
      company: { slug: adminSlug } 
    },
  });

  if (!event) return formatResponse(false, null, "Event not found", 404);

  try {
    await cacheSet(cacheKey, event, 60);
  }
  catch (e) {}

  return formatResponse(true, event);
}


async function handlePut(request: Request, context: { params: { adminSlug: string, eventId: string } }) {
  const { adminSlug, eventId } = context.params;
    if (!isValidObjectId(eventId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  try {
    const updatedEvent = await prisma.event.update({
      where: { 
        id: eventId,
        company: { slug: adminSlug } 
      },
      data: {
        ...body,
        // Ensure date strings are parsed into Date objects
        startDateTime: body.startDateTime ? new Date(body.startDateTime) : undefined,
        endDateTime: body.endDateTime ? new Date(body.endDateTime) : undefined,
      },
    });

    
    try {
      await cacheDel(`tenant:${adminSlug}:company-events:*`);
      await cacheDel(`admin:company-events:*`);
    } catch (e) {}
    return formatResponse(true, updatedEvent, "Event updated successfully");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, "Event not found or unauthorized", 404);
    }
    throw error;
  }
}


async function handleDelete(request: Request, context: { params: { adminSlug: string, eventId: string } }) {
  const { adminSlug, eventId } = context.params;
    if (!isValidObjectId(eventId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    await prisma.event.delete({
      where: { 
        id: eventId,
        company: { slug: adminSlug } 
      },
    });

    
    try {
      await cacheDel(`tenant:${adminSlug}:company-events:*`);
      await cacheDel(`admin:company-events:*`);
    } catch (e) {}
    return formatResponse(true, null, "Event deleted successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, "Event not found", 404);
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGet);
export const PUT = withApiHandler(handlePut);
export const DELETE = withApiHandler(handleDelete);
// import { NextResponse } from "next/server";
