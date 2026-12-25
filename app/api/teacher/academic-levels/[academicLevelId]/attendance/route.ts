// // app/api/academic-levels/[academicLevelId]/attendance/route.ts
// app/api/academic-levels/[academicLevelId]/attendance/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { reachableStudentIds, withTeacherApi, type TeacherContext } from "@/lib/school/teacherApi";
import { isAttendanceStatus, registerDay, saveRegister } from "@/lib/school/register";
import { isUnset } from "@/lib/isUnset";
import { getAuthSession } from "@/lib/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// ======================== GET ========================
async function getAttendance(req: Request, { params }: { params: { academicLevelId: string } }) {
  const { academicLevelId } = params;
    if (!isValidObjectId(academicLevelId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(req.url);
  const dateStr = searchParams.get("date");
  // const educatorUserId = searchParams.get("educatorId");
  const classId = searchParams.get("classId"); // Not used currently, but may be in future
  //get user id from session
  const session = await getAuthSession();
  const educatorUserId = session?.user?.id;

  // 1. Validate ID Lengths to prevent "Malformed ObjectID" crashes
  // || !educatorUserId || educatorUserId.length !== 24
  if (!academicLevelId || academicLevelId.length !== 24 || !educatorUserId || educatorUserId.length !== 24) {
    return formatResponse(false, {}, "Invalid ID format. IDs must be 24 characters.", 400);
  }

  if (!dateStr) {
    return formatResponse(false, {}, "Date is required", 400);
  }

  try {
    const attendanceDate = new Date(dateStr);
    attendanceDate.setUTCHours(0, 0, 0, 0);

    // 2. Fetch Educator
    const recordingEducator = await prisma.educator.findUnique({
      where: { userId: educatorUserId },
      select: { id: true },
    });

    if (!recordingEducator) {
      return formatResponse(false, {}, "Educator not found", 403);
    }

    // 3. Verify Assignment
    const assignment = await prisma.educatorAcademicLevelAssignment.findFirst({
      where: { educatorId: recordingEducator.id, academicLevelId, classRoomId: classId },
    });

    if (!assignment) {
      return formatResponse(false, {}, "Educator is not assigned to this level", 403);
    }

    // 4. PREVENT CRASH: Fetch Mapping records first without "including" the student

    // console.log("Fetching student mappings for academicLevelId:", academicLevelId, "and classId:", classId);
    const studentMappings = await prisma.studentAcademicLevel.findMany({
      where: { academicLevelId, classRoomId: classId },
      select: { studentId: true },
    });

    const validStudentIds = studentMappings.map(m => m.studentId);

    // 5. Fetch Student Data & Attendance in one go, but only for existing students
    const students = await prisma.student.findMany({
      where: { id: { in: validStudentIds } },
      include: {
        user: { select: { id: true, name: true, image: true } },
        AttendanceRecord: {
          where: {
            date: { gte: attendanceDate, lt: new Date(attendanceDate.getTime() + 24 * 60 * 60 * 1000) },
            AND: isUnset("classScheduleId"),
          },
          select: { status: true, reason: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { firstName: "asc" },
    });

    const studentsForAttendance = students.map((s) => ({
      id: s.id,
      userId: s.userId,
      name: s.user?.name || `${s.firstName} ${s.lastName}`.trim(),
      profilePicture: s.profilePicture || s.user?.image || null,
      // Null until somebody has taken the register. Saying "absent" here would tell parents so on the next save.
      currentStatus: s.AttendanceRecord[0]?.status ?? null,
      reason: s.AttendanceRecord[0]?.reason ?? "",
    }));

    const academicLevel = await prisma.academicLevel.findUnique({
      where: { id: academicLevelId },
    });

    const responseData = {
      academicLevelInfo: {
        id: academicLevelId,
        name: academicLevel?.name || "N/A",
        description: academicLevel?.description || null,
        studentsCount: studentsForAttendance.length,
      },
      students: studentsForAttendance,
      themeSettings: {
        primaryColor: "#fd2121",
        accentColor: "#FFC107",
      },
    };

    return formatResponse(true, responseData, "Attendance data fetched", 200);
  } catch (error: any) {
    console.error("Attendance GET Error:", error);
    return formatResponse(false, {}, "Internal Server Error", 500);
  }
}

// ======================== POST ========================
async function postAttendance(req: Request, context: TeacherContext) {
  const { academicLevelId } = context.params;
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { date, attendanceRecords, classId } = parsed_body.data as any;
  const target = registerDay(date);
  if (!target || target.day.getTime() > Date.now()) return formatResponse(false, null, "Choose today or an earlier date.", 400);
  if (!classId || !attendanceRecords || typeof attendanceRecords !== "object") return formatResponse(false, null, "A class and its register are required.", 400);

  const allowed = await reachableStudentIds(context, Object.keys(attendanceRecords), classId);
  const entries = Object.entries(attendanceRecords as Record<string, any>)
    .filter(([studentId, record]) => allowed.has(studentId) && isAttendanceStatus(record?.status))
    .map(([studentId, record]) => ({ studentId, status: record.status, reason: record.reason, classroomId: classId, academicLevelId }));
  if (!entries.length) return formatResponse(false, null, "None of these pupils are in this class.", 400);

  const { saved } = await saveRegister({ companyId: context.companyId, recordedById: context.teacher.id, day: target.day, entries });
  return formatResponse(true, { recordsProcessed: saved }, "Attendance saved", 200);
}

export const GET = withTeacherApi(getAttendance);
export const POST = withTeacherApi(postAttendance);
// import prisma from "@/server/db/prismadb";
// import { formatResponse } from "@/lib/formatResponse";
// import { withApiHandler } from "@/lib/hooks/withApiHandler";

// // Define types for API request/response
// export type AttendanceStatus = "PRESENT" | "ABSENT" | "TARDY" | "EXCUSED";

// export type StudentForAttendance = {
//   id: string;
//   userId: string;
//   name: string;
//   profilePicture: string | null;
//   currentStatus: AttendanceStatus;
// };

// interface AcademicLevelInfo {
//   id: string;
//   name: string;
//   description: string | null;
//   studentsCount: number;
// }

// interface ThemeSettings {
//   primaryColor: string;
//   accentColor: string;
// }

// export interface TakeAttendancePageData {
//   academicLevelInfo: AcademicLevelInfo;
//   students: StudentForAttendance[];
//   themeSettings: ThemeSettings;
// }

// interface StudentAttendanceRecordPayload {
//   status: AttendanceStatus;
//   reason?: string | null;
// }

// // ======================== GET ========================
// // Fetch students and their attendance status
// async function getAttendance(req: Request, { params }: { params: { academicLevelId: string } }) {
//   const { academicLevelId } = params;
//   const { searchParams } = new URL(req.url);
//   const dateStr = searchParams.get("date");
//   const educatorUserId = searchParams.get("educatorId");

//   if (!dateStr || !educatorUserId) {
//     return formatResponse(false, null, "Date and educatorId are required", 400);
//   }

//   const attendanceDate = new Date(dateStr);
//   attendanceDate.setUTCHours(0, 0, 0, 0);

//   const recordingEducator = await prisma.educator.findUnique({
//     where: { userId: educatorUserId },
//     select: { id: true, companyId: true },
//   });

//   if (!recordingEducator) {
//     return formatResponse(false, null, "Educator not found or not authorized", 403);
//   }

//   const academicLevel = await prisma.academicLevel.findUnique({
//     where: { id: academicLevelId },
//     include: {
//       _count: {
//         select: { StudentAcademicLevel: true },
//       },
//     },
//   });

//   if (!academicLevel) {
//     return formatResponse(false, null, "Academic Level not found", 404);
//   }

//   const assignment = await prisma.educatorAcademicLevelAssignment.findFirst({
//     where: { educatorId: recordingEducator.id, academicLevelId },
//   });
//   if (!assignment) {
//     return formatResponse(
//       false,
//       null,
//       "Educator is not assigned to this academic level and cannot view/record attendance.",
//       403
//     );
//   }

//   const studentAcademicLevels = await prisma.studentAcademicLevel.findMany({
//     where: { academicLevelId },
//     include: {
//       student: {
//         include: {
//           user: { select: { id: true, name: true, image: true } },
//           AttendanceRecord: {
//             where: { date: attendanceDate, academicLevelId, classScheduleId: null },
//             select: { status: true, createdAt: true },
//             orderBy: { createdAt: "desc" },
//             take: 1,
//           },
//         },
//       },
//     },
//     orderBy: { student: { user: { name: "asc" } } },
//   });

//   const studentsForAttendance: StudentForAttendance[] = studentAcademicLevels.map((sal) => ({
//     id: sal.student.id,
//     userId: sal.student.userId,
//     name: sal.student.user?.name || "N/A",
//     profilePicture: sal.student.profilePicture || sal.student.user?.image || null,
//     currentStatus: (sal.student.AttendanceRecord[0]?.status ?? "ABSENT") as AttendanceStatus,
//   }));

//   const responseData: TakeAttendancePageData = {
//     academicLevelInfo: {
//       id: academicLevel.id,
//       name: academicLevel.name,
//       description: academicLevel.description,
//       studentsCount: academicLevel._count.StudentAcademicLevel,
//     },
//     students: studentsForAttendance,
//     themeSettings: {
//       primaryColor: "#fd2121",
//       accentColor: "#FFC107",
//     },
//   };

//   return formatResponse(true, responseData, "Attendance data fetched", 200);
// }

// // ======================== POST ========================
// // Save or update attendance records
// async function postAttendance(req: Request, { params }: { params: { academicLevelId: string } }) {
//   const { academicLevelId } = params;
//   const { date: dateStr, educatorId, attendanceRecords } = (await req.json()) as {
//     date: string;
//     educatorId: string;
//     attendanceRecords: Record<string, StudentAttendanceRecordPayload>;
//   };

//   const attendanceDate = new Date(dateStr);
//   attendanceDate.setUTCHours(0, 0, 0, 0);

//   const educator = await prisma.educator.findUnique({
//     where: { userId: educatorId },
//     select: { id: true, companyId: true },
//   });
//   if (!educator) {
//     return formatResponse(false, null, "Educator not found or not authorized", 403);
//   }

//   const academicLevelDetails = await prisma.academicLevel.findUnique({
//     where: { id: academicLevelId },
//     select: { companyId: true },
//   });
//   if (!academicLevelDetails) {
//     return formatResponse(false, null, "Academic Level not found", 404);
//   }

//   const assignment = await prisma.educatorAcademicLevelAssignment.findFirst({
//     where: { educatorId: educator.id, academicLevelId },
//   });
//   if (!assignment) {
//     return formatResponse(
//       false,
//       null,
//       "Educator is not assigned to this academic level and cannot record attendance.",
//       403
//     );
//   }

//   const companyIdToSet = academicLevelDetails.companyId;

//   const results = await prisma.$transaction(async (tx) => {
//     const ops: any[] = [];

//     for (const [studentId, recordData] of Object.entries(attendanceRecords)) {
//       const existing = await tx.attendanceRecord.findFirst({
//         where: { studentId, date: attendanceDate, classScheduleId: null, academicLevelId, companyId: companyIdToSet },
//       });

//       if (existing) {
//         ops.push(
//           tx.attendanceRecord.update({
//             where: { id: existing.id },
//             data: {
//               status: recordData.status,
//               reason: recordData.reason,
//               recordedById: educator.id,
//               academicLevelId,
//               companyId: companyIdToSet,
//             },
//           })
//         );
//       } else {
//         ops.push(
//           tx.attendanceRecord.create({
//             data: {
//               studentId,
//               date: attendanceDate,
//               status: recordData.status,
//               classScheduleId: null,
//               academicLevelId,
//               recordedById: educator.id,
//               reason: recordData.reason,
//               companyId: companyIdToSet,
//             },
//           })
//         );
//       }
//     }

//     return Promise.all(ops);
//   });

//   return formatResponse(true, { recordsProcessed: results.length }, "Attendance saved successfully", 200);
// }

// // ======================== HANDLERS ========================
// export const GET = withApiHandler(getAttendance, { requireAuth: true });
// export const POST = withApiHandler(postAttendance, { requireAuth: true });
