/**
 * lib/school/portalAccess.ts: who may see or act on a pupil's records, and as which teacher.
 *
 * Routes under /api/student, /api/parent and /api/teacher take a pupil's or a teacher's id from the caller. These helpers
 * decide from the signed-in person and the database whether that id is theirs to use. An id alone proves nothing.
 */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { isUnset } from "@/lib/isUnset";

const TEACHER_ROLES = new Set(["EDUCATOR", "TEACHER", "TUTOR", "LECTURER"]);

export interface TeacherScope {
  educatorId: string | null;
  courseIds: string[];
  /** Levels the teacher has in full. A level assigned together with a classroom counts as that classroom only. */
  levelIds: string[];
  /** Every level the teacher has any part of. */
  assignedLevelIds: string[];
  classroomIds: string[];
  classroomNames: string[];
}

/** Whether this person works for the school with rights over its academics. */
export async function schoolStaffAccess(user: any, companyId: string, permissions: any[] = ["school.view", "school.manage"]) {
  if (!user?.id || !isValidObjectId(companyId)) return null;
  // A role alone gives default permissions in any company, so the tie to this school is checked first.
  const tenant = await resolveAuthorizedCompany(user, companyId);
  if (!tenant.authorized) return null;
  const auth = await resolveAuthorizationContext(user, companyId);
  if (!auth.authorized || auth.isCustomer || !hasAnyPermission(auth, permissions)) return null;
  return auth;
}

/**
 * What a class teacher may reach. Null means no limit: owners, administrators, head teachers and office staff.
 * A teacher nobody has assigned to a class or subject reaches no pupils.
 */
export async function teacherScope(user: any, companyId: string): Promise<TeacherScope | null> {
  const auth = await resolveAuthorizationContext(user, companyId);
  if (auth.isSuperAdmin || auth.isCompanyOwner || !TEACHER_ROLES.has(auth.userRole)) return null;
  // Someone may teach and also hold an office role, such as a deputy head.
  if (hasAnyPermission(auth, ["staff.edit", "settings.company"])) return null;
  const [head, educator] = await Promise.all([
    prisma.headTeacher.findFirst({ where: { userId: user.id, companyId }, select: { id: true } }),
    prisma.educator.findFirst({
      where: { userId: user.id, companyId },
      select: {
        id: true,
        CourseEducatorAssignment: { select: { courseId: true, classRoomId: true, classRoom: { select: { name: true } } } },
        academicLevelAssignments: { select: { academicLevelId: true, classRoomId: true, classRoom: { select: { name: true } } } },
      },
    }),
  ]);
  if (head) return null;
  const all = [...(educator?.CourseEducatorAssignment || []), ...(educator?.academicLevelAssignments || [])];
  const unique = (values: any[]) => Array.from(new Set(values.filter(Boolean))) as string[];
  return {
    educatorId: educator?.id || null,
    courseIds: unique((educator?.CourseEducatorAssignment || []).map((a) => a.courseId)),
    levelIds: unique((educator?.academicLevelAssignments || []).filter((a) => !a.classRoomId).map((a) => a.academicLevelId)),
    assignedLevelIds: unique((educator?.academicLevelAssignments || []).map((a) => a.academicLevelId)),
    classroomIds: unique(all.map((a) => a.classRoomId)),
    classroomNames: unique(all.map((a) => a.classRoom?.name)),
  };
}

/** The pupils a teacher may reach, as a filter. Empty when there is no limit. */
export function scopedStudentWhere(scope: TeacherScope | null): Prisma.StudentWhereInput {
  if (!scope) return {};
  return {
    OR: [
      { StudentAcademicLevel: { some: { classRoomId: { in: scope.classroomIds } } } },
      { StudentAcademicLevel: { some: { academicLevelId: { in: scope.levelIds } } } },
      { currentClass: { in: scope.classroomNames } },
      { enrolledCourses: { some: { courseId: { in: scope.courseIds } } } },
    ],
  };
}

export type StudentAccess =
  | { ok: true; viewer: "SELF" | "PARENT" | "STAFF"; student: { id: string; userId: string | null; companyId: string; parentId: string | null; firstName: string; lastName: string; admissionNumber: string } }
  | { ok: false; status: number; message: string };

/** `ref` is the pupil's id, or the id of their user account; screens send either. */
export async function authorizeStudent(user: any, ref: string | null | undefined): Promise<StudentAccess> {
  if (!user?.id) return { ok: false, status: 401, message: "Please sign in." };
  if (!isValidObjectId(ref)) return { ok: false, status: 400, message: "A valid student is required." };
  const student = await prisma.student.findFirst({
    where: { OR: [{ id: ref! }, { userId: ref! }] },
    select: { id: true, userId: true, companyId: true, parentId: true, firstName: true, lastName: true, admissionNumber: true },
  });
  const refused = { ok: false as const, status: 403, message: "You are not authorized to view this student's records." };
  if (!student?.companyId) return user.role === "SUPER_ADMIN" ? { ok: false, status: 404, message: "Student not found." } : refused;
  const found = { ...student, companyId: student.companyId };

  if (student.userId === user.id) return { ok: true, viewer: "SELF", student: found };
  if (student.parentId) {
    const parent = await prisma.parent.findFirst({ where: { id: student.parentId, userId: user.id, companyId: found.companyId }, select: { id: true } });
    if (parent) return { ok: true, viewer: "PARENT", student: found };
  }
  if (await schoolStaffAccess(user, found.companyId)) {
    const scope = await teacherScope(user, found.companyId);
    if (!scope || (await prisma.student.findFirst({ where: { id: student.id, ...scopedStudentWhere(scope) }, select: { id: true } }))) {
      return { ok: true, viewer: "STAFF", student: found };
    }
  }
  return refused;
}

export type TeacherAccess =
  | { ok: true; educator: { id: string; userId: string; companyId: string }; scope: TeacherScope | null }
  | { ok: false; status: number; message: string };

/**
 * The teacher a request acts for: the caller. A school's administrator may name one of its own teachers.
 * `ref` is the teacher's user id or educator id, as sent by the page.
 */
export async function authorizeTeacher(user: any, ref?: string | null): Promise<TeacherAccess> {
  if (!user?.id) return { ok: false, status: 401, message: "Please sign in." };
  if (ref && !isValidObjectId(ref)) return { ok: false, status: 400, message: "Invalid teacher." };
  const educator = await prisma.educator.findFirst({
    where: ref ? { OR: [{ userId: ref }, { id: ref }] } : { userId: user.id },
    select: { id: true, userId: true, companyId: true },
  });
  const refused = { ok: false as const, status: 403, message: "You can only use your own teaching records." };
  if (!educator?.companyId || !educator.userId) return refused;
  if (!(await schoolStaffAccess(user, educator.companyId))) return refused;
  const scope = await teacherScope(user, educator.companyId);
  if (educator.userId !== user.id && scope) return refused;
  return { ok: true, educator: { id: educator.id, userId: educator.userId, companyId: educator.companyId }, scope };
}

/** Whether a teacher may work with this subject, class or level. Always true without a scope. */
export async function teacherReaches(scope: TeacherScope | null, target: { courseId?: string | null; classroomId?: string | null; academicLevelId?: string | null }): Promise<boolean> {
  if (!scope) return true;
  const { courseId, classroomId, academicLevelId } = target;
  if (courseId) {
    if (scope.courseIds.includes(courseId)) return true;
    // A class teacher also follows the subjects taught to their level.
    const taught = await prisma.courseAcademicLevel.findFirst({ where: { courseId, academicLevelId: { in: scope.assignedLevelIds } }, select: { id: true } });
    if (taught) return true;
  }
  if (classroomId) {
    if (scope.classroomIds.includes(classroomId)) return true;
    const room = await prisma.classroom.findFirst({ where: { id: classroomId, academicLevelId: { in: scope.levelIds } }, select: { id: true } });
    return Boolean(room);
  }
  if (academicLevelId) {
    return scope.assignedLevelIds.includes(academicLevelId);
  }
  return false;
}

/**
 * Marks a pupil and their parent may see: released with the term, belonging to an exam whose results are shown, or given
 * back on homework. Marks entered on their own stay with the teachers until the school publishes the term.
 */
export const RELEASED_GRADES: Prisma.GradeWhereInput = {
  OR: [{ isPublished: true }, { exam: { is: { isPublished: true } } }, { AND: [{ courseAssignmentId: { not: null } }, isUnset("examId") as any] }],
};

/** Notices one person may read now. `levels` and `courses` are those of the pupil, or of all of a parent's children. */
export function visibleAnnouncements(
  companyId: string,
  who: { studentIds?: string[]; parentId?: string | null; educatorId?: string | null; levels?: string[]; courses?: string[] },
): Prisma.AnnouncementWhereInput {
  const now = new Date();
  const none = (field: string) => ({ [field]: { isEmpty: true } });
  const audience: any[] = [{ audience: "ALL" }];
  const { studentIds = [], parentId, educatorId, levels = [], courses = [] } = who;
  if (levels.length) audience.push({ audience: "ACADEMIC_LEVEL", targetAcademicLevelIds: { hasSome: levels } });
  if (courses.length) audience.push({ audience: "COURSE", targetCourseIds: { hasSome: courses } });
  // Sent to pupils in general when nobody is named; otherwise only to those named.
  if (studentIds.length) audience.push({ audience: "STUDENT", OR: [none("targetStudentIds"), { targetStudentIds: { hasSome: studentIds } }] });
  if (parentId) audience.push({ audience: "PARENT", OR: [none("targetParentIds"), { targetParentIds: { has: parentId } }] });
  if (educatorId) audience.push({ audience: "STAFF" }, { audience: "EDUCATOR", OR: [none("targetEducatorIds"), { targetEducatorIds: { has: educatorId } }] });
  return {
    companyId,
    status: "PUBLISHED",
    publishedAt: { lte: now },
    AND: [{ OR: audience }, { OR: [isUnset("expiresAt") as any, { expiresAt: { gt: now } }] }],
  };
}

/** The pupils who take a subject: enrolled in it, or in a class that has it on the timetable, or in a level it is taught to. */
export async function pupilsOfCourse(courseId: string, companyId: string): Promise<Prisma.StudentWhereInput> {
  const [lessons, levels] = await Promise.all([
    prisma.classSchedule.findMany({ where: { courseId, course: { companyId } }, take: 500, select: { classroomId: true } }),
    prisma.courseAcademicLevel.findMany({ where: { courseId, course: { companyId } }, select: { academicLevelId: true } }),
  ]);
  const classroomIds = Array.from(new Set(lessons.map((l) => l.classroomId).filter(Boolean))) as string[];
  return {
    OR: [
      { enrolledCourses: { some: { courseId } } },
      ...(classroomIds.length ? [{ StudentAcademicLevel: { some: { classRoomId: { in: classroomIds } } } }] : [{ StudentAcademicLevel: { some: { academicLevelId: { in: levels.map((l) => l.academicLevelId) } } } }]),
    ],
  };
}
