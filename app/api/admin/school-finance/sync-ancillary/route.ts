import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  syncStudentAncillaryBilling,
  bulkSyncCompanyAncillaryBilling,
} from "@/lib/school/ancillaryBillingService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const postHandler = async (request: NextRequest, context: any) => {
  const sessionUser = context?.user;
  if (!sessionUser) {
    return formatResponse(false, null, "Authentication required", 401);
  }

  const raw_body = await request.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  const { studentId, bulk, academicYear = "2026", term = "Term 1" } = body;

  const companyId = context.companyId || sessionUser.companyId || body.companyId;
  if (!companyId) {
    return formatResponse(false, null, "School companyId is required", 400);
  }

  try {
    if (bulk) {
      const bulkResult = await bulkSyncCompanyAncillaryBilling({
        companyId,
        academicYear,
        term,
      });

      return formatResponse(
        true,
        bulkResult,
        `Consolidated ancillary billing across ${bulkResult.successfulSyncs} students.`,
        200,
      );
    } else {
      if (!studentId) {
        return formatResponse(
          false,
          null,
          "studentId is required for individual sync",
          400,
        );
      }

      const syncResult = await syncStudentAncillaryBilling({
        studentId,
        companyId,
        academicYear,
        term,
      });

      return formatResponse(
        true,
        syncResult,
        `Ancillary services successfully synced for ${syncResult.studentName}. Total Fees: KES ${syncResult.newTotalFeesDue.toLocaleString()}.`,
        200,
      );
    }
  } catch (error: any) {
    console.error("[SYNC_ANCILLARY_ERROR]", error);
    return formatResponse(
      false,
      null,
      "Failed to sync ancillary billing.",
      500,
    );
  }
};

export const POST = withApiHandler(postHandler, {
  requireAuth: true,
  roles: ["ADMIN", "SUPER_ADMIN", "ACCOUNTANT", "BURSAR"],
});

