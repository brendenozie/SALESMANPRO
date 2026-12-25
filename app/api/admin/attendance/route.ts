import { NextResponse } from "next/server";
import { z } from "zod";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { isUnset } from "@/lib/isUnset";
import { registerDay, saveRegister } from "@/lib/school/register";
import { scopedStudentWhere, teacherScope } from "@/lib/school/portalAccess";

const attendancePostSchema = z.object({
  date: z.string().optional(),
  records: z
    .array(
      z.object({
        studentId: objectIdSchema,
        status: z.enum(["PRESENT", "ABSENT", "TARDY", "EXCUSED"]),
        reason: z.string().optional().nullable(),
        classroomId: z.string().optional().nullable(),
        academicLevelId: z.string().optional().nullable(),
      })
    )
    .min(1, "Records array is required")
    .max(500, "Maximum 500 records per batch"),
});

export const GET = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Company ID is required", 400);
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type"); // "student" | "staff"
    const dateStr = searchParams.get("date"); // YYYY-MM-DD
    const classroomId = searchParams.get("classroomId");

    // If explicitly requested staff attendance
    if (type === "staff") {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const cacheKey = buildTenantCacheKey(companyId, "staff-attendance", { date: today.toISOString() });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

      const [logs, totalUsers] = await Promise.all([
        prisma.staffAttendanceRecord.findMany({
          where: { date: today, companyId },
          select: {
            id: true,
            checkInTime: true,
            checkOutTime: true,
            status: true,
            user: { select: { name: true, image: true, email: true } },
          },
          orderBy: { checkInTime: "desc" },
          take: 200,
        }),
        prisma.user.count({ where: { companyId, role: "STAFF" } }),
      ]);

      let presentCount = 0;
      let lateCount = 0;
      for (const log of logs) {
        if (log.checkInTime) presentCount++;
        if (log.status === "LATE") lateCount++;
      }

      const stats = {
        total: totalUsers,
        present: presentCount,
        late: lateCount,
        absent: Math.max(0, totalUsers - presentCount),
      };

      try {
        await cacheSet(cacheKey, { logs, stats }, 30);
      } catch { }

      return NextResponse.json({ logs, stats });
    }

    // --- STUDENT ATTENDANCE (Default) ---
    const target = registerDay(dateStr);
    if (!target) {
      return formatResponse(false, null, "Invalid date parameter", 400);
    }
    const startOfDay = target.day;
    const scope = await teacherScope(context.user, companyId);

    try {
      const [classrooms, students, records] = await Promise.all([
        prisma.classroom.findMany({
          where: { companyId, ...(scope ? { OR: [{ id: { in: scope.classroomIds } }, { academicLevelId: { in: scope.levelIds } }] } : {}) },
          select: { id: true, name: true, academicLevelId: true },
          orderBy: { name: "asc" },
          take: 200,
        }),
        prisma.student.findMany({
          where: {
            companyId,
            AND: [
              scopedStudentWhere(scope),
              classroomId && classroomId !== "All"
                ? isValidObjectId(classroomId)
                  ? { OR: [{ StudentAcademicLevel: { some: { classRoomId: classroomId } } }, { id: classroomId }] }
                  : { currentClass: classroomId }
                : {},
            ],
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            loginCode: true,
            admissionNumber: true,
            currentClass: true,
            academicLevel: true,
            user: { select: { id: true, name: true, email: true, image: true } },
          },
          orderBy: { firstName: "asc" },
          take: 500,
        }),
        prisma.attendanceRecord.findMany({
          where: {
            date: target.range,
            student: { companyId },
            // The day's register. A single lesson's register is kept beside it.
            AND: isUnset("classScheduleId"),
          },
          select: {
            id: true,
            studentId: true,
            status: true,
            reason: true,
            date: true,
            classroomId: true,
            recordedById: true,
            updatedAt: true,
          },
          take: 1000,
        }),
      ]);

      // Build unique class list
      const classList = [...classrooms];
      const existingNames = new Set(classList.map((c) => c.name));
      for (const st of students) {
        if (st.currentClass && !existingNames.has(st.currentClass)) {
          classList.push({ id: st.currentClass, name: st.currentClass, academicLevelId: null });
          existingNames.add(st.currentClass);
        }
      }

      const recordsByStudent = new Map<string, any>(records.map((r) => [r.studentId, r]));

      let present = 0;
      let absent = 0;
      let tardy = 0;
      let excused = 0;
      let unmarked = 0;

      const studentRoster = students.map((s) => {
        const rec = recordsByStudent.get(s.id);
        const studentName =
          `${s.firstName || ""} ${s.lastName || ""}`.trim() || s.user?.name || "Student";
        const status = rec?.status || "UNMARKED";

        if (status === "PRESENT") present++;
        else if (status === "ABSENT") absent++;
        else if (status === "TARDY") tardy++;
        else if (status === "EXCUSED") excused++;
        else unmarked++;

        return {
          id: s.id,
          name: studentName,
          admissionNumber: s.admissionNumber || s.loginCode || s.id.slice(-6).toUpperCase(),
          classroomId: s.currentClass || null,
          classroomName: s.currentClass || "Unassigned",
          academicLevelName: s.academicLevel || "Standard",
          avatar: s.user?.image || null,
          attendanceRecordId: rec?.id || null,
          status,
          reason: rec?.reason || "",
          updatedAt: rec?.updatedAt || null,
        };
      });

      const totalStudents = students.length;
      const markedStudents = present + absent + tardy + excused;
      const attendanceRate =
        markedStudents > 0 ? Math.round(((present + tardy) / markedStudents) * 100) : 0;

      const stats = {
        total: totalStudents,
        present,
        absent,
        tardy,
        excused,
        unmarked,
        rate: attendanceRate,
      };

      return formatResponse(
        true,
        {
          date: startOfDay.toISOString().split("T")[0],
          stats,
          classrooms: classList,
          students: studentRoster,
        },
        "Student attendance fetched",
        200
      );
    } catch (error) {
      console.error("[ATTENDANCE_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch attendance", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "staff.view"], companyRecords: { studentId: "student", classroomId: "classroom", academicLevelId: "academicLevel", recordedById: "educator", attendanceRecordId: "attendanceRecord" } }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, attendancePostSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { date, records } = parsed.data;

      const target = registerDay(date);
      if (!target) {
        return formatResponse(false, null, "Invalid date format", 400);
      }
      const startOfDay = target.day;
      if (startOfDay.getTime() > Date.now()) {
        return formatResponse(false, null, "The register cannot be taken for a future date.", 400);
      }

      // Attendance lock: past dates require Principal/Admin approval. Yesterday stays open, whatever the school's time zone.
      const ageMs = Date.now() - startOfDay.getTime();
      const userRole = (context.user?.role || "").toUpperCase();
      const canAmendLocked = [
        "SUPER_ADMIN",
        "ADMIN",
        "PRINCIPAL",
        "HEAD_TEACHER",
        "HEADTEACHER",
        "SCHOOL_HEAD",
        "HEAD_OF_SCHOOL",
        "EDUCATIONAL_ADMIN",
      ].includes(userRole);
      if (ageMs > 48 * 60 * 60 * 1000 && !canAmendLocked) {
        return formatResponse(
          false,
          null,
          "Attendance register for past dates is locked. Request Principal approval to amend.",
          403
        );
      }

      // Verify all studentIds belong to this company, and to the classes of a teacher
      const requestedStudentIds = Array.from(new Set(records.map((r) => r.studentId)));
      const companyStudents = await prisma.student.findMany({
        where: { id: { in: requestedStudentIds }, companyId, ...scopedStudentWhere(await teacherScope(context.user, companyId)) },
        select: { id: true },
        take: 500,
      });
      const allowedStudentIds = new Set(companyStudents.map((s) => s.id));
      const validRecords = records.filter((r) => allowedStudentIds.has(r.studentId));
      if (validRecords.length === 0) {
        return formatResponse(false, null, "None of these pupils are in your classes.", 403);
      }

      // Resolve recorder educator id
      let educator =
        (await prisma.educator.findFirst({ where: { companyId, userId: context.user!.id }, select: { id: true } })) ||
        (await prisma.educator.findFirst({ where: { companyId }, select: { id: true } }));
      if (!educator) {
        educator = await prisma.educator.create({
          data: {
            companyId,
            loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
          },
          select: { id: true },
        });
      }
      const recordedById = educator.id;

      // Preload company classrooms so string class names (e.g. s.currentClass) resolve to real ObjectIds
      const companyClassrooms = await prisma.classroom.findMany({
        where: { companyId },
        select: { id: true, name: true },
      });
      const classroomIdByName = new Map<string, string>(
        companyClassrooms.map((c) => [c.name.trim().toLowerCase(), c.id])
      );

      const resolveClassroomId = (raw?: string | null): string | undefined => {
        if (!raw) return undefined;
        if (isValidObjectId(raw)) return raw;
        return classroomIdByName.get(raw.trim().toLowerCase());
      };

      await saveRegister({
        companyId,
        recordedById,
        day: startOfDay,
        entries: validRecords.map((item) => ({
          studentId: item.studentId,
          status: item.status,
          reason: item.reason,
          classroomId: resolveClassroomId(item.classroomId),
          academicLevelId: item.academicLevelId && isValidObjectId(item.academicLevelId) ? item.academicLevelId : undefined,
        })),
      });

      try {
        await cacheDel(buildTenantCacheKey(companyId, "attendance", {}));
      } catch { }

      return formatResponse(
        true,
        { updatedCount: validRecords.length },
        "Attendance updated successfully",
        200
      );
    } catch (error) {
      console.error("[ATTENDANCE_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to update attendance", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "staff.edit"], companyRecords: { studentId: "student", classroomId: "classroom", academicLevelId: "academicLevel", recordedById: "educator", attendanceRecordId: "attendanceRecord" } }
);
