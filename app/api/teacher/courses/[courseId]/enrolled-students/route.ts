
// //enrolled students route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withTeacherApi, type TeacherContext } from "@/lib/school/teacherApi";
import { isAttendanceStatus, registerDay, saveRegister } from "@/lib/school/register";
import { AttendanceStatus } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getAttendanceData(request: Request, { params }: { params: { courseId: string } }) {
  const { courseId } = params;
    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const educatorUserId = searchParams.get('educatorId');
  const scheduleId = searchParams.get('scheduleId');
  // const dateStr = searchParams.get('date');
  // || !dateStr

  if (!courseId || !educatorUserId || !scheduleId ) {
    return formatResponse(false, null, 'Missing required parameters', 400);
  }

  try {
    // 1. Verify Educator
    const educator = await prisma.educator.findUnique({
      where: { userId: educatorUserId },
      select: { id: true }
    });
    if (!educator) return formatResponse(false, null, 'Educator not found', 404);

    // 2. Get Schedule & Classroom context
    const schedule = await prisma.classSchedule.findUnique({
      where: { id: scheduleId },
      select: {
        classroomId: true,
        academicLevelId: true,
        course: { select: { title: true } }
      }
    });

    if (!schedule || !schedule.classroomId) {
      return formatResponse(false, null, 'Schedule or Classroom assignment not found', 404);
    }

    // 3. Fetch Students from the specific Classroom/Level Junction
    const classroomAssignments = await prisma.studentAcademicLevel.findMany({
      take: 500,
      where: {
        classRoomId: schedule.classroomId,
        // academicLevelId: schedule.academicLevelId
      },
      include: {
        student: {
          include: {
            user: { select: { image: true, email: true } }
          }
        }
      },
      orderBy: { student: { lastName: 'asc' } } // Standard roster sorting
    });

    // 4. Fetch existing records for this specific day
    // const targetDate = new Date(dateStr);
    // targetDate.setUTCHours(0, 0, 0, 0);

    const existingRecords = await prisma.attendanceRecord.findMany({
      take: 500,
      where: {
        classScheduleId: scheduleId,
        // date: targetDate,
      },
      select: { studentId: true, status: true }
    });

    const attendanceMap = existingRecords.reduce((acc, curr) => {
      acc[curr.studentId] = curr.status;
      return acc;
    }, {} as Record<string, string>);

    // 5. Map to UI-friendly Roster
    const students = classroomAssignments
      .filter(item => item.student !== null)
      .map(item => ({
        id: item.student.id,
        // Prioritize Student model names over User model names for academic accuracy
        name: `${item.student.firstName} ${item.student.lastName}`,
        admissionNumber: item.student.admissionNumber,
        email: item.student.contactEmail || item.student.user?.email,
        image: item.student.profilePicture || item.student.user?.image,
        levelStatus: item.levelStatus || item.student.academicLevel
      }));

    return formatResponse(true, {
      courseTitle: schedule.course.title,
      classroomId: schedule.classroomId,
      academicLevelId: schedule.academicLevelId,
      students,
      existingAttendance: attendanceMap
    }, 'Student roster and attendance loaded');

  } catch (error: any) {
    console.error("[ATTENDANCE_GET_ERROR]", error);
    return formatResponse(false, null, "Failed to fetch enrolled students", 500);
  }
}

async function postAttendanceData(request: Request, context: TeacherContext) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { courseId, scheduleId, date, attendance } = parsed_body.data as any;
  const target = registerDay(date);
  if (!target || target.day.getTime() > Date.now()) return formatResponse(false, null, "Choose today or an earlier date.", 400);
  if (!scheduleId || !attendance || typeof attendance !== "object") return formatResponse(false, null, "A lesson and its register are required.", 400);

  const schedule = await prisma.classSchedule.findFirst({ where: { id: scheduleId, companyId: context.companyId }, select: { classroomId: true, academicLevelId: true, courseId: true } });
  if (!schedule?.classroomId || (courseId && schedule.courseId !== courseId)) return formatResponse(false, null, "Lesson not found.", 404);

  // Those in the lesson's classroom. A subject teacher takes the register of pupils they may not reach otherwise.
  const inRoom = new Set(
    (await prisma.studentAcademicLevel.findMany({ where: { classRoomId: schedule.classroomId, student: { companyId: context.companyId } }, select: { studentId: true } })).map((r) => r.studentId),
  );
  const entries = Object.entries(attendance as Record<string, unknown>).flatMap(([studentId, status]) =>
    inRoom.has(studentId) && isAttendanceStatus(status) ? [{ studentId, status, classroomId: schedule.classroomId, academicLevelId: schedule.academicLevelId }] : [],
  );
  if (!entries.length) return formatResponse(false, null, "None of these pupils are in this lesson.", 400);

  const { saved } = await saveRegister({ companyId: context.companyId, recordedById: context.teacher.id, day: target.day, entries, classScheduleId: scheduleId, courseId: schedule.courseId });
  return formatResponse(true, { recordsProcessed: saved }, "Attendance saved successfully", 200);
}

export const GET = withTeacherApi(getAttendanceData);
export const POST = withTeacherApi(postAttendanceData);

// import prisma from "@/server/db/prismadb";
// import { withApiHandler } from "@/lib/hooks/withApiHandler";
// import { formatResponse } from "@/lib/formatResponse";
// import { verifyAuth } from "@/lib/verifyAuth";

// export const GET = withApiHandler(async (request: Request, { params }: { params: { courseId: string } }) => {
//   const auth = await verifyAuth(request);
//   if (!auth.success) return formatResponse(false, null, auth.error, 401);
//   const { courseId } = params;

//   if (!courseId) {
//     return formatResponse(false, null, "Missing courseId", 400);
//   }

//   try {
//     // Fetch enrolled students for the course
//     const enrollments = await prisma.courseEnrollment.findMany({
//       where: { courseId },
//       select: {
//         student: {
//           select: {
//             id: true,
//             user: {
//               select: {
//                 name: true,
//                 email: true,
//                 image: true,
//               },
//             },
//             profilePicture: true,
//           },
//         },
//       },
//       orderBy: { student: { user: { name: "asc" } } },
//     });
//     const enrolledStudents = enrollments.map(enrollment => ({
//       studentId: enrollment.student.id,
//       name: enrollment.student.user?.name || "Unknown",
//       email: enrollment.student.user?.email || "N/A",
//       avatarUrl: enrollment.student.profilePicture || enrollment.student.user?.image || null,
//     }));
//     return formatResponse(true, { students: enrolledStudents }, null, 200);
//   } catch (error) {
//     console.error("Error fetching enrolled students:", error);
//     return formatResponse(false, null, "Internal server error", 500);
//   };
// });