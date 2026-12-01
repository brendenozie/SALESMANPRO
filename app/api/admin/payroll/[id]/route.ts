import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();

async function updateSubmission(request: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  const existing = await prisma.assignmentSubmission.findUnique({
    where: { id },
    include: { assignment: { select: { companyId: true } } },
  });
  if (!existing) {
    return formatResponse(false, null, "Submission not found.", 404);
  }
  if (!isSuperAdmin && existing.assignment?.companyId && existing.assignment.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Submission belongs to another school", 403);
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
      if (questionGrades && Array.isArray(questionGrades)) {
        for (const qg of questionGrades) {
          await tx.assignmentQuestionResponse.update({
            where: { id: qg.responseId },
            data: { pointsAwarded: qg.pointsAwarded },
          });
        }
      }

      return tx.assignmentSubmission.update({
        where: { id },
        data: updateData,
        include: { assignmentQuestionResponses: true },
      });
    });

    try {
      await cacheDel(`tenant:${context.companyId || id}:payroll:*`);
      await cacheDel(`admin:payroll:*`);
    } catch {}
    return formatResponse(true, { data: updated }, "Grading updated successfully.", 200);
  } catch (error: any) {
    if (error.code === "P2025") return formatResponse(false, null, "Submission not found.", 404);
    throw error;
  }
}

async function deleteSubmission(_request: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  const existing = await prisma.assignmentSubmission.findUnique({
    where: { id },
    include: { assignment: { select: { companyId: true } } },
  });
  if (!existing) {
    return formatResponse(false, null, "Submission not found.", 404);
  }
  if (!isSuperAdmin && existing.assignment?.companyId && existing.assignment.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Submission belongs to another school", 403);
  }

  try {
    await prisma.assignmentSubmission.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${context.companyId || id}:payroll:*`);
      await cacheDel(`admin:payroll:*`);
    } catch {}
    return formatResponse(true, { message: "Submission deleted." }, null, 200);
  } catch {
    return formatResponse(false, null, "Failed to delete submission.", 500);
  }
}

export const PATCH = withApiHandler(updateSubmission, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["school.manage"],
});
export const DELETE = withApiHandler(deleteSubmission, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["school.manage"],
});
