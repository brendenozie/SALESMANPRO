import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const auth = await verifyAuth(request);
    if (!auth.success || !auth.user?.id) {
      return formatResponse(false, null, auth.error || "Unauthorized", 401);
    }

    const { courseId } = await Promise.resolve(context.params);
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsedBody = await parseJsonBody(request, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { action, notes } = body;
    const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;

    const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(false, null, scope.error || "Forbidden", scope.status);
    }
    const companyId = scope.companyId;

    if (!courseId || !action) {
      return formatResponse(false, null, "courseId and action are required", 400);
    }

    try {
      await assertEducationModel(
        companyId,
        ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
        "Course publication review"
      );
    } catch (err: any) {
      if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
      throw err;
    }

    const course = await prisma.course.findFirst({
      where: { id: courseId, companyId },
      include: { modules: { include: { lessons: { select: { id: true } } } } },
    });

    if (!course) {
      return formatResponse(false, null, "Course not found", 404);
    }

    const userRole = (auth.user.role || "").toUpperCase();

    if (action === "SUBMIT_FOR_REVIEW") {
      if (course.modules.length === 0) {
        return formatResponse(
          false,
          null,
          "Add at least one module and lesson before submitting for review.",
          400
        );
      }
      const reviewAgent = await prisma.aIAgent.upsert({
        where: {
          companyId_agentKey: {
            companyId,
            agentKey: "COURSE_REVIEW_ASSISTANT",
          },
        },
        update: {},
        create: {
          companyId,
          agentKey: "COURSE_REVIEW_ASSISTANT",
          name: "Course Review Assistant",
          description: "Tracks LMS course publication review approvals.",
        },
        select: { id: true },
      });

      const approval = await prisma.aIAgentApproval.create({
        data: {
          agentId: reviewAgent.id,
          companyId,
          actionType: "COURSE_PUBLISH_REVIEW",
          title: `Publish Review: ${course.title}`,
          description: `Course "${course.title}" submitted for publication review`,
          proposedAction: {
            courseId: course.id,
            courseTitle: course.title,
            requestedById: auth.user.id,
            targetEntityType: "Course",
            modulesCount: course.modules.length,
            notes: notes || "",
          },
          status: "PENDING",
        },
      });
      return formatResponse(true, approval, "Course submitted for academy admin review", 201);
    }

    if (action === "APPROVE" || action === "REQUEST_CHANGES") {
      if (!["SUPER_ADMIN", "ADMIN"].includes(userRole)) {
        return formatResponse(false, null, "Forbidden: Only Academy Admins can approve or reject courses", 403);
      }

      const newStatus = action === "APPROVE" ? "PUBLISHED" : "DRAFT";
      const updated = await prisma.course.update({
        where: { id: course.id },
        data: {
          status: newStatus,
          ...(action === "APPROVE" ? { isPublicStorefront: true } : {}),
        },
      });

      const pendingApprovals = await prisma.aIAgentApproval.findMany({
        where: {
          companyId,
          actionType: "COURSE_PUBLISH_REVIEW",
          status: "PENDING",
        },
        select: { id: true, proposedAction: true },
      });

      const matchingIds = pendingApprovals
        .filter((a) => (a.proposedAction as any)?.courseId === course.id)
        .map((a) => a.id);

      if (matchingIds.length > 0) {
        await prisma.aIAgentApproval.updateMany({
          where: { id: { in: matchingIds } },
          data: {
            status: action === "APPROVE" ? "APPROVED" : "REJECTED",
            reviewedBy: auth.user.id,
            reviewedAt: new Date(),
            rejectionReason: action === "REQUEST_CHANGES" ? (notes || null) : null,
          },
        });
      }

      return formatResponse(
        true,
        updated,
        action === "APPROVE" ? "Course approved and published" : "Changes requested; course returned to draft",
        200
      );
    }

    return formatResponse(false, null, "Invalid review action", 400);
  }
);
