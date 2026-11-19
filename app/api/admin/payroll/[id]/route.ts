import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();
interface Params {
  params: { id: string };
}

// PATCH: Update grade and feedback
async function updateSubmission(request: Request, { params }: Params) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsedBody = await parseJsonBody(request, adminPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { grade, comments, reviewedById, questionGrades } = body;

  const updateData: any = {
    grade,
    comments,
    reviewedById,
    gradedAt: new Date(),
    reviewedAt: new Date(),
  };

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // 1. Update individual question points if provided
      if (questionGrades && Array.isArray(questionGrades)) {
        for (const qg of questionGrades) {
          await tx.assignmentQuestionResponse.update({
            where: { id: qg.responseId },
            data: { pointsAwarded: qg.pointsAwarded }
          });
        }
      }

      // 2. Update the main submission
      return tx.assignmentSubmission.update({
        where: { id },
        data: updateData,
        include: { assignmentQuestionResponses: true }
      });
    });

    try {
      await cacheDel(`tenant:${params.id}:payroll:*`);
      await cacheDel(`admin:payroll:*`);
    } catch (e) {}
    return formatResponse(true, { data: updated }, "Grading updated successfully.", 200);
  } catch (error: any) {
    if (error.code === 'P2025') return formatResponse(false, null, "Submission not found.", 404);
    throw error;
  }
}

async function deleteSubmission(request: Request, { params }: Params) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  try {
    await prisma.assignmentSubmission.delete({ where: { id } });
    
    try {
      await cacheDel(`tenant:${params.id}:payroll:*`);
      await cacheDel(`admin:payroll:*`);
    } catch (e) {}
    return formatResponse(true, { message: "Submission deleted." }, null, 200);
  } catch (error) {
    return formatResponse(false, null, "Failed to delete submission.", 500);
  }
}

export const PATCH = withApiHandler(updateSubmission);
export const DELETE = withApiHandler(deleteSubmission);