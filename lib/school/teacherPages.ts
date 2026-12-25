/** lib/school/teacherPages.ts: the data of a teacher's own pages. Office staff see the whole school through the same functions. */
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { pupilsOfCourse, scopedStudentWhere, teacherScope } from "@/lib/school/portalAccess";

export interface TeachingMaterial { id: string; title: string; description: string | null; type: string; url: string | null; courseId: string; courseTitle: string; addedAt: string | null }
export interface TeacherHomework { id: string; title: string; courseId: string; courseTitle: string; className: string | null; dueDate: string; status: "Draft" | "Open" | "To mark" | "Closed"; handedIn: number; toMark: number }
export interface TeacherPupil { id: string; name: string; admissionNumber: string; className: string; parentName: string | null; parentPhone: string | null; canMessageParent: boolean }

async function reach(user: any, companyId: string) {
  const [scope, educator] = await Promise.all([teacherScope(user, companyId), prisma.educator.findFirst({ where: { userId: user.id, companyId }, select: { id: true } })]);
  const courses = await prisma.course.findMany({
    where: { companyId, ...(scope ? { OR: [{ id: { in: scope.courseIds } }, { academicLevels: { some: { academicLevelId: { in: scope.assignedLevelIds } } } }] } : {}) },
    orderBy: { title: "asc" },
    select: { id: true, title: true },
  });
  return { scope, educatorId: educator?.id || null, courses };
}

export async function getTeachingMaterials(user: any, companyId: string) {
  const { educatorId, courses } = await reach(user, companyId);
  const rows = await prisma.courseMaterial.findMany({
    where: { courseId: { in: courses.map((c) => c.id) } },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { id: true, title: true, description: true, type: true, fileUrl: true, linkUrl: true, courseId: true, createdAt: true, course: { select: { title: true } } },
  });
  const materials: TeachingMaterial[] = rows.map((m) => ({ id: m.id, title: m.title, description: m.description, type: String(m.type), url: m.fileUrl || m.linkUrl, courseId: m.courseId, courseTitle: m.course.title, addedAt: m.createdAt?.toISOString() || null }));
  return { educatorId, courses, materials };
}

export async function getTeacherHomework(user: any, companyId: string) {
  const { scope, educatorId, courses } = await reach(user, companyId);
  const [classrooms, rows] = await Promise.all([
    prisma.classroom.findMany({
      where: { companyId, ...(scope ? { OR: [{ id: { in: scope.classroomIds } }, { academicLevelId: { in: scope.levelIds } }] } : {}) },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.courseAssignment.findMany({
      where: { courseId: { in: courses.map((c) => c.id) }, status: { not: "Archived" } },
      orderBy: { dueDate: "desc" },
      take: 200,
      select: { id: true, title: true, courseId: true, dueDate: true, status: true, course: { select: { title: true } }, classroom: { select: { name: true } }, submissions: { select: { grade: true } } },
    }),
  ]);
  const homework: TeacherHomework[] = rows.map((h) => {
    const toMark = h.submissions.filter((s) => s.grade === null || s.grade === undefined).length;
    const status = h.status !== "Published" ? "Draft" : toMark ? "To mark" : h.dueDate >= new Date() ? "Open" : "Closed";
    return { id: h.id, title: h.title, courseId: h.courseId, courseTitle: h.course.title, className: h.classroom?.name || null, dueDate: h.dueDate.toISOString(), status, handedIn: h.submissions.length, toMark };
  });
  return { educatorId, courses, classrooms, homework };
}

/** `only` narrows the list to one subject or class. It never widens what the teacher may reach. */
export async function getTeacherPupils(user: any, companyId: string, only: { courseId?: string; academicLevelId?: string; classroomId?: string } = {}): Promise<TeacherPupil[]> {
  const narrow: any[] = [];
  if (only.courseId) {
    if (!isValidObjectId(only.courseId)) return [];
    narrow.push(await pupilsOfCourse(only.courseId, companyId));
  }
  if (only.academicLevelId && isValidObjectId(only.academicLevelId)) narrow.push({ StudentAcademicLevel: { some: { academicLevelId: only.academicLevelId } } });
  // The class list links a level without classrooms with a placeholder instead of an id.
  if (only.classroomId && isValidObjectId(only.classroomId) && only.classroomId !== only.academicLevelId) narrow.push({ StudentAcademicLevel: { some: { classRoomId: only.classroomId } } });
  const rows = await prisma.student.findMany({
    where: { companyId, AND: [scopedStudentWhere(await teacherScope(user, companyId)), ...narrow] },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: 1000,
    select: {
      id: true, firstName: true, lastName: true, admissionNumber: true, currentClass: true,
      parent: { select: { phone: true, userId: true, user: { select: { name: true } } } },
      StudentAcademicLevel: { orderBy: { assignedAt: "desc" }, take: 1, select: { academicLevel: { select: { name: true } }, classRoom: { select: { name: true } } } },
    },
  });
  return rows.map((s) => ({
    id: s.id,
    name: `${s.firstName} ${s.lastName}`.trim(),
    admissionNumber: s.admissionNumber,
    className: s.currentClass || s.StudentAcademicLevel[0]?.classRoom?.name || s.StudentAcademicLevel[0]?.academicLevel.name || "Not placed",
    parentName: s.parent?.user?.name || null,
    parentPhone: s.parent?.phone || null,
    canMessageParent: Boolean(s.parent?.userId),
  }));
}
