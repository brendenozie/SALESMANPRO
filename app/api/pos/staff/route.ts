import { NextResponse } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import {
  listCompanyPOSStaff,
  updateStaffPOSCode,
  listActiveCompanyPOSSessions,
  forceClosePOSSession,
} from "@/lib/pos/posStaffService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async (req: Request, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const companyId = context.companyId;
      const view = searchParams.get("view"); // "staff" or "sessions"

      if (!companyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      if (view === "sessions") {
        const sessions = await listActiveCompanyPOSSessions(companyId);
        return formatResponse(true, sessions, "Active POS sessions retrieved", 200);
      }

      const staff = await listCompanyPOSStaff(companyId);
      return formatResponse(true, staff, "POS staff retrieved", 200);
    } catch (error: any) {
      console.error("[POS_STAFF_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to get POS staff", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const parsedBody = await parseJsonBody(req, posBodySchema);
      if (!parsedBody.success) return parsedBody.response;
      const body = parsedBody.data as any;
      const companyId = context.companyId;
      const { action } = body;

      if (!companyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      if (action === "FORCE_CLOSE") {
        const { sessionId, adminName } = body;
        if (!sessionId) {
          return formatResponse(false, null, "Missing sessionId", 400);
        }
        const closed = await forceClosePOSSession(companyId, sessionId, adminName);
        return formatResponse(true, closed, "Session terminated successfully", 200);
      }

      // Default action: UPDATE_CODE or toggle status
      const { staffProfileId, code, posRole, posPermissions, isPosActive } = body;
      if (!staffProfileId) {
        return formatResponse(false, null, "Missing staffProfileId", 400);
      }

      const result = await updateStaffPOSCode({
        companyId,
        staffProfileId,
        code,
        posRole,
        posPermissions,
        isPosActive,
      });

      return formatResponse(true, result, "Staff POS credentials updated successfully", 200);
    } catch (error: any) {
      console.error("[POS_STAFF_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to update staff credentials", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
