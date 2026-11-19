import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma, RegistrationStatus } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handlePut(request: Request, context: { params: { adminSlug: string, registrationId: string } }) {
  const { adminSlug, registrationId } = context.params;
    if (!isValidObjectId(registrationId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { status } = body;

  // 1. Validation
  if (!status) {
    return formatResponse(false, null, "Status is required", 400);
  }

  // Ensure status is valid for a toggle operation
  const validToggleStatuses: RegistrationStatus[] = ["ATTENDED", "REGISTERED"];
  if (!validToggleStatuses.includes(status)) {
    return formatResponse(false, null, "Invalid status for check-in toggle", 400);
  }

  try {
    // 2. ATOMIC UPDATE: Security check and update in one DB round-trip
    const updated = await prisma.eventRegistration.update({
      where: { 
        id: registrationId,
        company: { slug: adminSlug } // Enforces ownership security
      },
      data: { status: status as RegistrationStatus },
      select: {
        id: true,
        status: true,
        user: { select: { name: true } },
      }
    });

    const isCheckedIn = updated.status === "ATTENDED";

    
    try {
      await cacheDel(`tenant:${adminSlug}:company-check-in:*`);
      await cacheDel(`admin:company-check-in:*`);
    } catch (e) {}
    return formatResponse(true, {
      id: updated.id,
      name: updated.user?.name || 'N/A',
      status: updated.status,
      checkedIn: isCheckedIn,
    }, `Attendee ${updated.user?.name || 'N/A'} has been ${isCheckedIn ? 'checked IN' : 'checked OUT'}.`);

  } catch (error) {
    // 3. Precise Error Handling
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, "Attendee registration not found in this company", 404);
    }
    throw error;
  }
}

export const PUT = withApiHandler(handlePut);
// import { NextResponse } from "next/server";