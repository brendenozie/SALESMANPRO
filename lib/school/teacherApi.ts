/**
 * lib/school/teacherApi.ts: the wrapper of every /api/teacher route.
 *
 * Pages send the teacher's id and the class, subject or lesson they are on. This checks all of them before the route runs:
 * the teacher is the caller (or one of the school's, named by its administrator), and everything named belongs to that
 * school and to that teacher's classes and subjects.
 */
import { withApiHandler, type HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { peekJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { ownsRecords } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import { authorizeTeacher, scopedStudentWhere, teacherReaches, type TeacherScope } from "./portalAccess";

export interface TeacherContext extends HandlerContext {
  companyId: string;
  teacher: { id: string; userId: string; companyId: string };
  scope: TeacherScope | null;
}

const refused = (message = "This is not one of your classes or subjects.") => formatResponse(false, null, message, 403);

export function withTeacherApi(handler: (request: any, context: TeacherContext) => Promise<Response>) {
  return withApiHandler(
    async (request: Request, context: HandlerContext) => {
      const params = (await context.params) || {};
      const query = new URL(request.url).searchParams;
      const body = request.method === "GET" || request.method === "DELETE" ? {} : (await peekJsonBody(request)) || {};
      const pick = (...names: string[]) => {
        for (const name of names) {
          const value = params[name] ?? query.get(name) ?? body[name];
          if (typeof value === "string" && value && value !== "All") return value;
        }
        return null;
      };

      const access = await authorizeTeacher(context.user, pick("teacherId", "educatorId", "teacherUserId", "organizerId"));
      if (!access.ok) return formatResponse(false, null, access.message, access.status);
      const { educator, scope } = access;

      const courseId = pick("courseId", "courseIdFromRoute");
      const classroomId = pick("classroomId", "classId");
      const academicLevelId = pick("academicLevelId");
      const scheduleId = pick("scheduleId");
      for (const [model, id] of [["course", courseId], ["classroom", classroomId], ["academicLevel", academicLevelId], ["classSchedule", scheduleId]] as const) {
        if (!id) continue;
        if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid ID format", 400);
        if (!(await ownsRecords(educator.companyId, model, id))) return formatResponse(false, null, "Not found in this school.", 404);
      }
      if (scope) {
        // The narrowest thing named decides: a class within a level, a subject on its own.
        const target = courseId ? { courseId } : classroomId ? { classroomId } : academicLevelId ? { academicLevelId } : null;
        if (target && !(await teacherReaches(scope, target))) {
          const own = scheduleId && (await prisma.classSchedule.findFirst({ where: { id: scheduleId, educatorId: educator.id }, select: { id: true } }));
          if (!own) return refused();
        }
      }
      return handler(request, { ...context, params, companyId: educator.companyId, teacher: educator, scope });
    },
    { requireAuth: true },
  );
}

/** Of these pupils, the ones this teacher may write about. */
export async function reachableStudentIds(context: TeacherContext, ids: string[], classroomId?: string | null): Promise<Set<string>> {
  const rows = await prisma.student.findMany({
    where: {
      id: { in: ids.filter((id) => isValidObjectId(id)) },
      companyId: context.companyId,
      AND: [
        scopedStudentWhere(context.scope),
        classroomId ? { StudentAcademicLevel: { some: { classRoomId: classroomId } } } : {},
      ],
    },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}
