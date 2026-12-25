import { findForeignLink } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

import { StaffRole } from "@prisma/client";

const portalPayloadSchema = z.object({}).passthrough();
  async function onboardStaff(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { name, role, phoneNumber, staffId, shiftLabel, userId: chosenUserId } = body;
      const email = String(body.email || "").trim().toLowerCase();
      // The login must already be a team member's: an email typed here proves nothing about whose it is.
      const account = email
        ? await prisma.user.findFirst({ where: { email, OR: [{ staffProfile: { is: { companyId } } }, { companyId, role: { in: ["ADMIN", "STAFF", "AGENT"] } }] }, select: { id: true } })
        : null;
      if (email && !account) return formatResponse(false, null, "No team member signs in with this email. Add them under Staff first, or leave the email empty", 404);
      const userId = chosenUserId || account?.id;
      const foreign = await findForeignLink(companyId, { user: userId });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

        if (!name || !staffId || !phoneNumber || !shiftLabel) {
          return formatResponse(false, null, "Enter the name, staff ID, phone number and shift", 400);
        }
        if (role && !(role in StaffRole)) return formatResponse(false, null, "Choose a valid role", 400);

        const existing = await prisma.hostelStaff.findUnique({
      where: { staffId },
        });
        if (existing) {
          return formatResponse(false, null, "Staff ID already exists", 400);
        }

        const newStaff = await prisma.hostelStaff.create({
          data: {
            name,
            role,
            phoneNumber,
            staffId,
            shiftLabel,
            companyId,
            isOnDuty: false,
        ...(userId && { userId }),
          },
      include: { user: { select: { id: true, name: true, email: true } } },
        });


        try {
          await cacheDel(`tenant:${companyId}:staff:*`);
          await cacheDel(`tenant:${companyId}:onboard:*`);
          await cacheDel(`admin:onboard:*`);
        } catch (e) { }

        return formatResponse(true, newStaff, "Staff onboarded successfully", 201);
      } catch (error: any) {
        console.error("ONBOARD_ERROR", error);
        return formatResponse(false, null, "Failed to onboard staff", 500);
      }
    }

export const POST = withApiHandler(onboardStaff, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["property.manage"],
    });
