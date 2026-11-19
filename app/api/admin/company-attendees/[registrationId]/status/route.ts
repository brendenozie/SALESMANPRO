import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma, RegistrationStatus } from "@prisma/client"; // Assuming RegistrationStatus enum exists

async function handlePut(request: Request, context: { params: { adminSlug: string, registrationId: string } }) {
  const { adminSlug, registrationId } = context.params;
    if (!isValidObjectId(registrationId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { status, notes } = body;

  // 1. Basic Validation
  if (!status) return formatResponse(false, null, "Status is required", 400);

  try {
    // 2. ATOMIC UPDATE: Security check and update in one query
    const updated = await prisma.eventRegistration.update({
      where: { 
        id: registrationId,
        company: { slug: adminSlug } // Enforces that the registration belongs to this admin slug
      },
      data: { 
        status: status as RegistrationStatus,
        // notes: notes // Add back if schema supports it
      },
      select: {
        id: true,
        status: true,
        user: { select: { name: true, email: true } },
        event: { select: { title: true } }
      }
    });

    // 3. Structured Response
    
    try {
      await cacheDel(`tenant:${adminSlug}:status:*`);
      await cacheDel(`admin:status:*`);
    } catch (e) {}
    return formatResponse(true, {
      id: updated.id,
      name: updated.user?.name || 'N/A',
      email: updated.user?.email || 'N/A',
      status: updated.status,
      eventTitle: updated.event?.title || 'N/A',
    }, "Attendee status updated successfully", 200);

  } catch (error) {
    // 4. Optimized Error Handling
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, "Registration record not found within this company", 404);
    }
    throw error; // Let withApiHandler handle 500s
  }
}

export const PUT = withApiHandler(handlePut);
// import { NextResponse } from "next/server";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();