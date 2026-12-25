import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// // app/api/course-assignments/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const assignmentId = params.id;
    if (!isValidObjectId(assignmentId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const parsedBody = await parseJsonBody(req, portalPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { questions } = body;

    if (!assignmentId) {
      return formatResponse(false, null, "Assignment ID is required", 400);
    }

    if (!Array.isArray(questions)) {
      return formatResponse(false, null, "Questions must be an array", 400);
    }

    // Optional: sanitize & validate question structure
    const sanitizedQuestions = questions
      .filter((q: any) => q && typeof q === "object")
      .map((q: any) => ({
        assignmentId,
        questionText: q.questionText || "",
        questionType: q.questionType || "short_answer",
        imageUrl: q.imageUrl || null,
        videoUrl: q.videoUrl || null,
        hint: q.hint || null,
        options: q.options ? q.options : [],
        correctAnswer: q.correctAnswer || null,
        points: typeof q.points === "number" ? q.points : 0,
        order: typeof q.order === "number" ? q.order : 0,
      }));

    await prisma.$transaction(async (tx) => {
      // Delete existing questions
      await tx.courseAssignmentQuestion.deleteMany({
        where: { assignmentId },
      });

      if (sanitizedQuestions.length > 0) {
        await tx.courseAssignmentQuestion.createMany({
          data: sanitizedQuestions,
        });
      }
    });

    const cacheKey = buildTenantCacheKey(assignmentId, "questions", {});
    try { await cacheDel(cacheKey); } catch (e) {}

    return formatResponse(
      true,
      null,
      "Questions synced successfully",
      200
    );
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "courseAssignment" } },
);

//  => {
//   const { questions } = parsedBody.data as any; // Expecting an array of questions

//   // Example: Delete old questions and replace with new ones (Syncing)
//   await prisma.$transaction([
//     prisma.courseAssignmentQuestion.deleteMany({ where: { assignmentId: params.id } }),
//     prisma.courseAssignmentQuestion.createMany({
//       data: questions.map((q: any) => ({
//         ...q,
//         assignmentId: params.id
//       }))
//     })
//   ]);

//   return formatResponse(true, null, "Questions synced successfully", 200);
// });

//  => {
//   const { id } = params;

//   const assignment = await prisma.courseAssignment.findUnique({
//     where: { id },
//     include: {
//       course: {
//         select: {
//           id: true,
//           title: true,
//           CourseEducatorAssignment:{
//             include:{
//               educator:{
//                 select:{
//                   user:{
//                     select:{  
//                       name:true
//                     }
//                   }
//                 }
//               }
//             }
//           },
//           academicLevels: {
//             include: { academicLevel: { select: { id: true, name: true, sortOrder: true } } },
//           },
//         },
//       },
//       _count: { select: { submissions: true } },
//     },
//   });

//   if (!assignment) {
//     return formatResponse(false, null, "Course assignment not found", 404);
//   }

//   const responseData = {
//     id: assignment.id,
//     courseId: assignment.courseId,
//     courseTitle: assignment.course?.title || "N/A",
//     courseInstructorName: assignment.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "N/A",
//     courseAcademicLevels:
//       assignment.course?.academicLevels
//         .map((al) => al.academicLevel)
//         .filter(Boolean)
//         .sort((a, b) => (a?.sortOrder || 0) - (b?.sortOrder || 0))
//         .map((level) => ({ id: level!.id, name: level!.name })) || [],
//     title: assignment.title,
//     description: assignment.description,
//     dueDate: assignment.dueDate,
//     maxGrade: assignment.maxGrade,
//     createdAt: assignment.createdAt,
//     updatedAt: assignment.updatedAt,
//     totalSubmissions: assignment._count.submissions,
//   };

//   return formatResponse(true, responseData, null, 200);
// };
// export const GET = withApiHandler(getHandler);

// // ---------------- PATCH ----------------
// // /api/course-assignments/[id]
// const patchHandler = async (req: Request, { params }: { params: { id: string } }) => {
//   const { id } = params;
//   const body = await req.json();
//   const { courseId, title, description, dueDate, maxGrade, ...rest } = body;

//   if (Object.keys(rest).length > 0) {
//     console.warn("Unexpected fields in PATCH request for course assignment:", rest);
//   }

//   const existingAssignment = await prisma.courseAssignment.findUnique({ where: { id } });
//   if (!existingAssignment) {
//     return formatResponse(false, null, "Course assignment not found", 404);
//   }

//   // validate reassignment if courseId changed
//   if (courseId !== undefined && courseId !== existingAssignment.courseId) {
//     const newCourse = await prisma.course.findUnique({ where: { id: courseId } });
//     if (!newCourse) {
//       return formatResponse(false, null, "Provided courseId does not exist for reassignment.", 400);
//     }
//   }

//   const updatedAssignment = await prisma.courseAssignment.update({
//     where: { id },
//     data: {
//       title,
//       description,
//       dueDate: dueDate ? new Date(dueDate) : undefined,
//       maxGrade,
//       courseId,
//     },
//     include: {
//       course: {
//         select: {
//           id: true,
//           title: true,
//           CourseEducatorAssignment: {
//               include:{
//                   educator: { select: { user: { select: { name: true } } } },
//               }
//           },
//           academicLevels: {
//             include: { academicLevel: { select: { id: true, name: true, sortOrder: true } } },
//           },
//         },
//       },
//       _count: { select: { submissions: true } },
//     },
//   });

//   const responseData = {
//     id: updatedAssignment.id,
//     courseId: updatedAssignment.courseId,
//     courseTitle: updatedAssignment.course?.title || "N/A",
//     courseInstructorName: updatedAssignment.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "N/A",
//     courseAcademicLevels:
//       updatedAssignment.course?.academicLevels
//         .map((al) => al.academicLevel)
//         .filter(Boolean)
//         .sort((a, b) => (a?.sortOrder || 0) - (b?.sortOrder || 0))
//         .map((level) => ({ id: level!.id, name: level!.name })) || [],
//     title: updatedAssignment.title,
//     description: updatedAssignment.description,
//     dueDate: updatedAssignment.dueDate,
//     maxGrade: updatedAssignment.maxGrade,
//     createdAt: updatedAssignment.createdAt,
//     updatedAt: updatedAssignment.updatedAt,
//     totalSubmissions: updatedAssignment._count.submissions,
//   };

//   
    // try { await cacheDel(`admin:questions:${'global' || 'global'}:*`); } catch (e) {}
    // return formatResponse(true, responseData, null, 200);
// };
// export const PATCH = withApiHandler(patchHandler);

// // ---------------- DELETE ----------------
// // /api/course-assignments/[id]
// const deleteHandler = async (_req: Request, { params }: { params: { id: string } }) => {
//   const { id } = params;

//   const existingAssignment = await prisma.courseAssignment.findUnique({ where: { id } });
//   if (!existingAssignment) {
//     return formatResponse(false, null, "Course assignment not found", 404);
//   }

//   try {
//     const deletedAssignment = await prisma.courseAssignment.delete({ where: { id } });
//     
    // try { await cacheDel(`admin:questions:${'global' || 'global'}:*`); } catch (e) {}
    // return formatResponse(true, { deletedId: deletedAssignment.id }, "Course assignment deleted successfully", 200);
//   } catch (error: any) {
//     if (error.code === "P2003") {
//       return formatResponse(false, null, "Cannot delete assignment: It has associated submissions.", 409);
//     }
//     throw error; // handled by withApiHandler
//   }
// };
// export const DELETE = withApiHandler(deleteHandler);
