import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma, RegistrationStatus } from "@prisma/client";

import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const checkInSchema = z.object({
  status: z.enum(["ATTENDED", "REGISTERED"]),
});

async function handlePut(request: Request, context: any) {
  const { registrationId } = context.params || {};
  if (!isValidObjectId(registrationId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const parsed_body = await parseJsonBody(request, checkInSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { status } = parsed_body.data;

  try {
    const existing = await prisma.eventRegistration.findFirst({
      where: { id: registrationId, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Attendee registration not found in this company", 404);
    }

    const updated = await prisma.eventRegistration.update({
      where: { id: registrationId },
      data: { status: status as RegistrationStatus },
      select: {
        id: true,
        status: true,
        user: { select: { name: true } },
      },
    });

    const isCheckedIn = updated.status === "ATTENDED";

    try {
      await cacheDel(`tenant:${companyId}:company-check-in:*`);
      await cacheDel(`admin:company-check-in:*`);
    } catch (e) { }
    return formatResponse(
      true,
      {
        id: updated.id,
        name: updated.user?.name || "N/A",
        status: updated.status,
        checkedIn: isCheckedIn,
      },
      `Attendee ${updated.user?.name || "N/A"} has been ${isCheckedIn ? "checked IN" : "checked OUT"}.`,
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Attendee registration not found in this company", 404);
    }
    throw error;
  }
}

export const PUT = withApiHandler(handlePut);
// import { NextResponse } from "next/server";