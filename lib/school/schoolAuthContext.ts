/**
 * lib/school/schoolAuthContext.ts
 *
 * Authoritative Server-Side School Actor, Tenant & Permission Resolver.
 *
 * Enforces strict multi-tenant & role-based access control across:
 * 1. NextAuth Admin/Staff/Teacher/Student/Parent sessions
 * 2. School Portal credential sessions (Educator loginCode, Student admissionNumber+loginCode, Parent loginCode)
 * 3. Programmatic / service calls with verified actor context
 *
 * Guarantees:
 * - Zero cross-school tenant leakage
 * - Teachers can only modify courses/classes/assessments assigned to them (unless SCHOOL_ADMIN)
 * - Parents can only access records of children where student.parentId === parent.id
 * - Students can only access their own learning companion, progress, and published activities/assignments
 * - Finance operations (bulk invoices, official receipts, fee adjustments) require FINANCE or SCHOOL_ADMIN
 */

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { AIPlatformError } from "@/lib/ai/types";
import { authorizeStudent, authorizeTeacher, schoolStaffAccess, teacherScope } from "@/lib/school/portalAccess";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";

export class SchoolAuthorizationError extends AIPlatformError {
  constructor(message: string, statusCode = 403, details?: unknown) {
    super("UNAUTHORIZED", message, statusCode, details);
    this.name = "SchoolAuthorizationError";
  }
}

export type SchoolActorRole =
  | "SCHOOL_ADMIN"
  | "TEACHER"
  | "FINANCE"
  | "STUDENT"
  | "PARENT"
  | "STAFF";

export interface SchoolActorContext {
  companyId: string;
  companySlug: string;
  companyName: string;
  educationModel?: string | null;
  actorId: string;
  actorName: string;
  actorEmail?: string;
  role: SchoolActorRole;
  availableRoles?: SchoolActorRole[];
  permissions?: string[];
  safetyProfile:
  | "SCHOOL_ADMIN"
  | "SCHOOL_TEACHER"
  | "SCHOOL_FINANCE"
  | "SCHOOL_STUDENT_SOCRATIC"
  | "SCHOOL_PARENT";
  // Role-specific scoped IDs
  userId?: string;
  educatorId?: string;
  studentId?: string;
  parentId?: string;
  assignedCourseIds: string[];
  assignedAcademicLevelIds: string[];
  assignedClassroomIds: string[];
  linkedChildIds: string[];
}

export interface ResolveSchoolActorInput {
  req?: Request;
  companyId?: string;
  slug?: string;
  // Optional explicit credentials from portal requests or headers
  actorRoleHint?: SchoolActorRole;
  explicitRole?: SchoolActorRole;
  userId?: string;
  educatorId?: string;
  educatorLoginCode?: string;
  studentId?: string;
  admissionNumber?: string;
  studentLoginCode?: string;
  parentId?: string;
  parentLoginCode?: string;
}

export async function resolveSchoolActorContext(
  input: ResolveSchoolActorInput = {},
): Promise<SchoolActorContext> {
  // 1. Extract headers if Request is provided
  let headerCompanyId = input.companyId;
  let headerSlug = input.slug;
  let headerRoleHint = input.actorRoleHint || input.explicitRole;
  let headerEducatorId = input.educatorId;
  let headerEducatorCode = input.educatorLoginCode;
  let headerStudentId = input.studentId;
  let headerAdmissionNo = input.admissionNumber;
  let headerStudentCode = input.studentLoginCode;
  let headerParentId = input.parentId;
  let headerParentCode = input.parentLoginCode;
  let headerUserId = input.userId;

  if (input.req) {
    const h = input.req.headers;
    headerCompanyId = headerCompanyId || h.get("x-company-id") || undefined;
    headerSlug = headerSlug || h.get("x-school-slug") || undefined;
    headerRoleHint = (headerRoleHint || h.get("x-school-role") || undefined) as SchoolActorRole | undefined;
    headerEducatorId = headerEducatorId || h.get("x-educator-id") || undefined;
    headerEducatorCode = headerEducatorCode || h.get("x-educator-code") || undefined;
    headerStudentId = headerStudentId || h.get("x-student-id") || undefined;
    headerAdmissionNo = headerAdmissionNo || h.get("x-admission-number") || undefined;
    headerStudentCode = headerStudentCode || h.get("x-student-code") || undefined;
    headerParentId = headerParentId || h.get("x-parent-id") || undefined;
    headerParentCode = headerParentCode || h.get("x-parent-code") || undefined;
    headerUserId = headerUserId || h.get("x-user-id") || h.get("x-actor-user-id") || undefined;
  }

  // 2. Try NextAuth Session
  let sessionUser: any = null;
  try {
    const session = await getServerSession(authOptions);
    sessionUser = session?.user || null;
  } catch {
    // Non-HTTP test environment or no NextAuth context
  }

  // Resolve target school tenant (Company)
  const targetCompanyId = headerCompanyId || sessionUser?.companyId;
  const targetSlug = headerSlug || sessionUser?.companySlug;

  let company: { id: string; slug: string; name: string; userId: string | null; educationModel?: string | null } | null = null;
  if (targetCompanyId && /^[0-9a-fA-F]{24}$/.test(targetCompanyId)) {
    company = await prisma.company.findUnique({
      where: { id: targetCompanyId },
      select: { id: true, slug: true, name: true, userId: true, educationModel: true },
    });
  }
  if (!company && targetSlug) {
    company = await prisma.company.findUnique({
      where: { slug: targetSlug },
      select: { id: true, slug: true, name: true, userId: true, educationModel: true },
    });
  }

  if (company?.educationModel === "ONLINE_COURSES") {
    throw new SchoolAuthorizationError(
      "School-specific AI and administration actions are disabled for Online Courses workspaces.",
      403
    );
  }

  if (!company) {
    throw new AIPlatformError(
      "SCHOOL_TENANT_NOT_FOUND",
      "A valid school tenant (companyId or school slug) is required.",
      401,
    );
  }

  // 3. Check Student Portal Authentication (Student ID / Admission Number + Login Code)
  if (
    headerStudentId ||
    (headerAdmissionNo && headerStudentCode) ||
    (headerRoleHint === "STUDENT" && !sessionUser)
  ) {
    if (!sessionUser && !headerStudentCode?.trim()) {
      throw new AIPlatformError(
        "UNAUTHORIZED_STUDENT",
        "Valid student login code is required for portal authentication.",
        401,
      );
    }

    const student = await prisma.student.findFirst({
      where: {
        companyId: company.id,
        ...(headerStudentId
          ? { id: headerStudentId }
          : {
            admissionNumber: headerAdmissionNo,
            ...(headerStudentCode ? { loginCode: headerStudentCode } : {}),
          }),
      },
      include: {
        StudentAcademicLevel: {
          select: { academicLevelId: true, classRoomId: true },
        },
        enrolledCourses: {
          select: { courseId: true },
        },
      },
    });

    if (!student) {
      throw new AIPlatformError(
        "UNAUTHORIZED_STUDENT",
        "Student credentials could not be verified for this school.",
        403,
      );
    }

    if (!sessionUser) {
      if (!student.loginCode || student.loginCode !== headerStudentCode?.trim()) {
        throw new AIPlatformError("UNAUTHORIZED_STUDENT", "Invalid student login code.", 403);
      }
    } else if (headerStudentCode?.trim()) {
      if (student.loginCode !== headerStudentCode.trim()) {
        throw new AIPlatformError("UNAUTHORIZED_STUDENT", "Invalid student login code.", 403);
      }
    } else if (!(await authorizeStudent(sessionUser, student.id)).ok) {
      // Being signed in is not enough: the id must be the caller's own record, their child's, or a pupil of their school.
      throw new AIPlatformError("UNAUTHORIZED_STUDENT", "You are not authorized to use this student's records.", 403);
    }

    return {
      companyId: company.id,
      companySlug: company.slug,
      companyName: company.name,
      actorId: student.id,
      actorName: `${student.firstName} ${student.lastName}`.trim(),
      actorEmail: student.contactEmail || undefined,
      role: "STUDENT",
      safetyProfile: "SCHOOL_STUDENT_SOCRATIC",
      studentId: student.id,
      userId: student.userId || undefined,
      assignedCourseIds: student.enrolledCourses.map((c) => c.courseId),
      assignedAcademicLevelIds: student.StudentAcademicLevel.map((l) => l.academicLevelId),
      assignedClassroomIds: student.StudentAcademicLevel
        .map((l) => l.classRoomId)
        .filter((id): id is string => Boolean(id)),
      linkedChildIds: [],
    };
  }

  // 4. Check Parent Portal Authentication (Parent ID or Login Code)
  if (headerParentId || headerParentCode || (headerRoleHint === "PARENT" && !sessionUser)) {
    if (!sessionUser && !headerParentCode?.trim()) {
      throw new AIPlatformError(
        "UNAUTHORIZED_PARENT",
        "Valid parent login code is required for portal authentication.",
        401,
      );
    }

    const parent = await prisma.parent.findFirst({
      where: {
        companyId: company.id,
        ...(headerParentId
          ? { id: headerParentId }
          : { loginCode: headerParentCode }),
      },
      include: {
        user: {
          select: { name: true, email: true },
        },
        children: {
          select: { id: true },
        },
      },
    });

    if (!parent) {
      throw new AIPlatformError(
        "UNAUTHORIZED_PARENT",
        "Parent credentials could not be verified for this school.",
        403,
      );
    }

    if (!sessionUser) {
      if (!parent.loginCode || parent.loginCode !== headerParentCode?.trim()) {
        throw new AIPlatformError("UNAUTHORIZED_PARENT", "Invalid parent login code.", 403);
      }
    } else if (headerParentCode?.trim()) {
      if (parent.loginCode !== headerParentCode.trim()) {
        throw new AIPlatformError("UNAUTHORIZED_PARENT", "Invalid parent login code.", 403);
      }
    } else if (parent.userId !== sessionUser.id) {
      const mayAct = (await schoolStaffAccess(sessionUser, company.id, ["school.manage"])) && !(await teacherScope(sessionUser, company.id));
      if (!mayAct) throw new AIPlatformError("UNAUTHORIZED_PARENT", "You are not authorized to use this parent's records.", 403);
    }

    return {
      companyId: company.id,
      companySlug: company.slug,
      companyName: company.name,
      actorId: parent.id,
      actorName: parent.user?.name || "Parent Guardian",
      actorEmail: parent.user?.email || undefined,
      role: "PARENT",
      safetyProfile: "SCHOOL_PARENT",
      parentId: parent.id,
      userId: parent.userId || undefined,
      assignedCourseIds: [],
      assignedAcademicLevelIds: [],
      assignedClassroomIds: [],
      linkedChildIds: parent.children.map((s) => s.id),
    };
  }

  // 5. Check Educator Portal Authentication (Educator ID or Login Code)
  if (headerEducatorId || headerEducatorCode) {
    if (!sessionUser && !headerEducatorCode?.trim()) {
      throw new AIPlatformError(
        "UNAUTHORIZED_EDUCATOR",
        "Valid educator login code is required for portal authentication.",
        401,
      );
    }

    const educator = await prisma.educator.findFirst({
      where: {
        companyId: company.id,
        ...(headerEducatorId
          ? { id: headerEducatorId }
          : { loginCode: headerEducatorCode }),
      },
      include: {
        user: {
          select: { name: true, email: true },
        },
        CourseEducatorAssignment: {
          select: { courseId: true, classRoomId: true },
        },
        academicLevelAssignments: {
          select: { academicLevelId: true, classRoomId: true },
        },
      },
    });

    if (!educator) {
      throw new AIPlatformError(
        "UNAUTHORIZED_EDUCATOR",
        "Educator credentials could not be verified for this school.",
        403,
      );
    }

    if (!sessionUser) {
      if (!educator.loginCode || educator.loginCode !== headerEducatorCode?.trim()) {
        throw new AIPlatformError("UNAUTHORIZED_EDUCATOR", "Invalid educator login code.", 403);
      }
    } else if (headerEducatorCode?.trim()) {
      if (educator.loginCode !== headerEducatorCode.trim()) {
        throw new AIPlatformError("UNAUTHORIZED_EDUCATOR", "Invalid educator login code.", 403);
      }
    } else if (!(await authorizeTeacher(sessionUser, educator.id)).ok) {
      throw new AIPlatformError("UNAUTHORIZED_EDUCATOR", "You are not authorized to act as this educator.", 403);
    }

    const courseIds = Array.from(
      new Set(educator.CourseEducatorAssignment.map((ca) => ca.courseId)),
    );
    const levelIds = Array.from(
      new Set(educator.academicLevelAssignments.map((a) => a.academicLevelId)),
    );
    const classroomIds = Array.from(
      new Set([
        ...educator.CourseEducatorAssignment.map((ca) => ca.classRoomId).filter(
          (id): id is string => Boolean(id),
        ),
        ...educator.academicLevelAssignments.map((a) => a.classRoomId).filter(
          (id): id is string => Boolean(id),
        ),
      ]),
    );

    return {
      companyId: company.id,
      companySlug: company.slug,
      companyName: company.name,
      actorId: educator.id,
      actorName: educator.user?.name || "School Educator",
      actorEmail: educator.user?.email || undefined,
      role: "TEACHER",
      safetyProfile: "SCHOOL_TEACHER",
      educatorId: educator.id,
      userId: educator.userId ?? undefined,
      assignedCourseIds: courseIds,
      assignedAcademicLevelIds: levelIds,
      assignedClassroomIds: classroomIds,
      linkedChildIds: [],
    };
  }

  // 6. Resolve strictly from verified NextAuth Session User
  // Do NOT trust input.userId, x-user-id, or x-actor-user-id unless backed by a matching NextAuth sessionUser (or SUPER_ADMIN)
  if (!sessionUser?.id && !sessionUser?.email) {
    throw new AIPlatformError(
      "UNAUTHENTICATED",
      "Authentication is required to access School AI services.",
      401,
    );
  }

  if (
    headerUserId &&
    sessionUser?.id &&
    headerUserId !== sessionUser.id &&
    sessionUser?.role !== "SUPER_ADMIN"
  ) {
    throw new AIPlatformError(
      "FORBIDDEN_ACTOR_OVERRIDE",
      "Cannot impersonate another user ID without Super Admin privileges.",
      403,
    );
  }

  const effectiveUserId =
    sessionUser?.role === "SUPER_ADMIN" && headerUserId
      ? headerUserId
      : sessionUser?.id;

  // Verify user belongs to this tenant (or is SUPER_ADMIN)
  const dbUser = await prisma.user.findUnique({
    where: effectiveUserId ? { id: effectiveUserId } : { email: sessionUser.email },
    include: {
      Educator: {
        where: { companyId: company.id },
        include: {
          CourseEducatorAssignment: { select: { courseId: true, classRoomId: true } },
          academicLevelAssignments: { select: { academicLevelId: true, classRoomId: true } },
        },
      },
      Student: {
        where: { companyId: company.id },
        include: {
          StudentAcademicLevel: {
            select: { academicLevelId: true, classRoomId: true },
          },
          enrolledCourses: { select: { courseId: true } },
        },
      },
      Parent: {
        where: { companyId: company.id },
        include: {
          children: { select: { id: true } },
        },
      },
      HeadTeacher: {
        where: { companyId: company.id },
      },
      staffProfile: true,
      userRoles: {
        include: { role: true },
      },
    },
  });

  if (!dbUser) {
    throw new AIPlatformError("USER_NOT_FOUND", "Authenticated user record not found.", 401);
  }
  if (dbUser.isActive === false) {
    throw new AIPlatformError(
      "ACCOUNT_DISABLED",
      "Your account is currently disabled. Please contact your school administrator.",
      403,
    );
  }

  const educatorRecord = dbUser.Educator?.[0];
  const studentRecord = dbUser.Student?.[0];
  const parentRecord = dbUser.Parent?.[0];
  const headTeacherRecord = dbUser.HeadTeacher?.[0];
  const activeStaffForCompany =
    dbUser.staffProfile &&
      dbUser.staffProfile.companyId === company.id &&
      dbUser.staffProfile.employmentStatus === "ACTIVE"
      ? dbUser.staffProfile
      : null;

  const isSuperAdmin = dbUser.role === "SUPER_ADMIN" || sessionUser?.role === "SUPER_ADMIN";
  const isCompanyOwner = company.userId === dbUser.id;
  const hasSchoolAffiliation =
    isSuperAdmin ||
    isCompanyOwner ||
    dbUser.companyId === company.id ||
    Boolean(educatorRecord) ||
    Boolean(studentRecord) ||
    Boolean(parentRecord) ||
    Boolean(headTeacherRecord) ||
    Boolean(activeStaffForCompany);

  if (!hasSchoolAffiliation) {
    throw new AIPlatformError(
      "CROSS_TENANT_FORBIDDEN",
      "Access denied: You do not belong to this school tenant.",
      403,
    );
  }

  // Rights come from the role held in this school. An administrator of another business has none here.
  const staffAuth = activeStaffForCompany ? await resolveAuthorizationContext({ id: dbUser.id }, company.id) : null;
  const staffMay = (...permissions: any[]) => Boolean(staffAuth?.authorized && hasAnyPermission(staffAuth, permissions));
  const isTeacher = Boolean(educatorRecord) || (dbUser.role === "EDUCATOR" && dbUser.companyId === company.id);
  const isSchoolAdmin =
    isSuperAdmin ||
    isCompanyOwner ||
    (["ADMIN", "HEADTEACHER"].includes(String(dbUser.role)) && dbUser.companyId === company.id) ||
    Boolean(headTeacherRecord) ||
    (isTeacher ? staffMay("staff.edit") : staffMay("school.manage"));
  const isFinance =
    staffMay("finance.view", "finance.transactions") ||
    Boolean(
      activeStaffForCompany &&
      dbUser.userRoles?.some((ur) => ur.role?.companyId === company!.id && /finance|account|bursar/i.test(ur.role?.name || "")),
    );

  // Every role this person really holds here, the strongest first. The hint picks among them and never adds one.
  const heldRoles: SchoolActorRole[] = [
    ...(isSchoolAdmin ? (["SCHOOL_ADMIN"] as const) : []),
    ...(isTeacher ? (["TEACHER"] as const) : []),
    ...(isFinance ? (["FINANCE"] as const) : []),
    ...(activeStaffForCompany ? (["STAFF"] as const) : []),
    ...(studentRecord ? (["STUDENT"] as const) : []),
    ...(parentRecord ? (["PARENT"] as const) : []),
  ];
  if (!heldRoles.length) {
    throw new AIPlatformError("CROSS_TENANT_FORBIDDEN", "Access denied: You do not have a role in this school.", 403);
  }
  const mayPreview = isSchoolAdmin && ["TEACHER", "FINANCE", "STAFF", "STUDENT", "PARENT"].includes(String(headerRoleHint));
  const resolvedRole: SchoolActorRole =
    headerRoleHint && (heldRoles.includes(headerRoleHint) || mayPreview) ? headerRoleHint : heldRoles[0];

  const safetyProfileMap: Record<SchoolActorRole, SchoolActorContext["safetyProfile"]> = {
    SCHOOL_ADMIN: "SCHOOL_ADMIN",
    TEACHER: "SCHOOL_TEACHER",
    FINANCE: "SCHOOL_FINANCE",
    STUDENT: "SCHOOL_STUDENT_SOCRATIC",
    PARENT: "SCHOOL_PARENT",
    STAFF: "SCHOOL_ADMIN",
  };

  const courseIds = educatorRecord
    ? Array.from(new Set(educatorRecord.CourseEducatorAssignment.map((ca) => ca.courseId)))
    : studentRecord
      ? studentRecord.enrolledCourses.map((ce) => ce.courseId)
      : [];

  const levelIds = educatorRecord
    ? Array.from(new Set(educatorRecord.academicLevelAssignments.map((a) => a.academicLevelId)))
    : studentRecord
      ? studentRecord.StudentAcademicLevel.map((al) => al.academicLevelId)
      : [];

  const classroomIds = educatorRecord
    ? Array.from(
      new Set([
        ...educatorRecord.CourseEducatorAssignment
          .map((ca) => ca.classRoomId)
          .filter((id): id is string => Boolean(id)),
        ...educatorRecord.academicLevelAssignments
          .map((a) => a.classRoomId)
          .filter((id): id is string => Boolean(id)),
      ]),
    )
    : studentRecord
      ? studentRecord.StudentAcademicLevel
        .map((al) => al.classRoomId)
        .filter((id): id is string => Boolean(id))
      : [];

  if (input.req) {
    try {
      const { evaluateRouteAccess } = await import("@/lib/route-access/evaluator");
      const reqUrl = new URL(input.req.url);
      const decision = await evaluateRouteAccess({
        pathname: reqUrl.pathname,
        httpMethod: input.req.method || "GET",
        user: {
          id: dbUser.id,
          email: dbUser.email,
          role: resolvedRole,
          companyId: company.id,
        },
        authoritativeCompanyId: company.id,
        authoritativeCompanySlug: company.slug,
        unverifiedCompanyId: headerCompanyId,
      });
      if (!decision.allowed) {
        throw new SchoolAuthorizationError(decision.publicMessage, decision.httpStatus);
      }
    } catch (err) {
      if (err instanceof SchoolAuthorizationError) throw err;
    }
  }

  const staffRoleStr = String(activeStaffForCompany ? `${activeStaffForCompany.jobTitle} ${activeStaffForCompany.position || ""}` : "").toLowerCase();
  const rolePermissionsMap: Record<SchoolActorRole, string[]> = {
    SCHOOL_ADMIN: [
      "school.manage",
      "academics.approve",
      "academics.teach",
      "finance.view",
      "finance.manage",
      "communications.send",
      "ai_studio.manage",
    ],
    TEACHER: [
      "academics.teach",
      "ai_studio.academic",
      "communications.send",
    ],
    FINANCE: [
      "finance.view",
      "finance.manage",
      "ai_studio.finance",
      "communications.send",
    ],
    STAFF: [
      "operations.view",
      ...(staffRoleStr.includes("librar") ? ["library.manage"] : []),
      ...(staffRoleStr.includes("secretar") ? ["admissions.manage", "communications.send"] : []),
      ...(staffRoleStr.includes("transport") ? ["transport.manage"] : []),
      ...(staffRoleStr.includes("bursar") || staffRoleStr.includes("account") ? ["finance.view", "finance.manage"] : []),
    ],
    STUDENT: ["learning.participate"],
    PARENT: ["parent.portal"],
  };

  const availableRoles: SchoolActorRole[] = Array.from(
    new Set<SchoolActorRole>([
      ...heldRoles,
      resolvedRole,
    ])
  );

  return {
    companyId: company.id,
    companySlug: company.slug,
    companyName: company.name,
    educationModel: company.educationModel,
    actorId:
      educatorRecord?.id ||
      studentRecord?.id ||
      parentRecord?.id ||
      headTeacherRecord?.id ||
      dbUser.id,
    actorName:
      dbUser.name ||
      (studentRecord ? `${studentRecord.firstName} ${studentRecord.lastName}` : "") ||
      "School User",
    actorEmail: dbUser.email || undefined,
    role: resolvedRole,
    availableRoles,
    permissions: rolePermissionsMap[resolvedRole] || [],
    safetyProfile: safetyProfileMap[resolvedRole],
    userId: dbUser.id,
    educatorId: educatorRecord?.id,
    studentId: studentRecord?.id,
    parentId: parentRecord?.id,
    assignedCourseIds: courseIds,
    assignedAcademicLevelIds: levelIds,
    assignedClassroomIds: classroomIds,
    linkedChildIds: parentRecord ? parentRecord.children.map((s) => s.id) : [],
  };
}

export function hasSchoolPermission(ctx: SchoolActorContext, permission: string): boolean {
  if (ctx.role === "SCHOOL_ADMIN") return true;
  return Array.isArray(ctx.permissions) && ctx.permissions.includes(permission);
}

/**
 * Asserts that the current actor holds one of the permitted roles.
 */
export function assertSchoolRole(
  ctx: SchoolActorContext,
  allowedRoles: SchoolActorRole[],
  operationDescription = "perform this operation",
): void {
  if (!allowedRoles.includes(ctx.role)) {
    throw new AIPlatformError(
      "FORBIDDEN_SCHOOL_ROLE",
      `Access denied: Role '${ctx.role}' is not authorized to ${operationDescription}. Required: ${allowedRoles.join(", ")}.`,
      403,
    );
  }
}

/**
 * Asserts that a teacher has access to the specified course (or is SCHOOL_ADMIN).
 * A teacher with no assigned courses reaches none.
 */
export function assertTeacherCourseAccess(
  ctx: SchoolActorContext,
  courseId?: string,
): void {
  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "manage academic courses or assessments");
  if (
    ctx.role === "TEACHER" &&
    courseId &&
    !ctx.assignedCourseIds.includes(courseId)
  ) {
    throw new AIPlatformError(
      "FORBIDDEN_COURSE_ACCESS",
      "Access denied: You are not assigned as an educator for the requested course/subject.",
      403,
    );
  }
}

/**
 * Asserts that a parent is strictly accessing one of their own linked children.
 */
export function assertParentChildAccess(
  ctx: SchoolActorContext,
  studentId: string,
): string {
  if (ctx.role === "SCHOOL_ADMIN" || ctx.role === "FINANCE") return studentId;
  if (ctx.role !== "PARENT") {
    throw new AIPlatformError(
      "FORBIDDEN_PARENT_ACCESS",
      "Only authorized parents or school administrators can access parent-child records.",
      403,
    );
  }
  if (!ctx.linkedChildIds.includes(studentId)) {
    throw new AIPlatformError(
      "FORBIDDEN_CHILD_RECORD",
      "Security violation: You can only view academic or fee information for your own linked children.",
      403,
    );
  }
  return studentId;
}

/**
 * Asserts that a student is strictly accessing their own student record.
 */
export function assertStudentSelfAccess(
  ctx: SchoolActorContext,
  studentId: string,
): void {
  if (ctx.role === "SCHOOL_ADMIN" || ctx.role === "TEACHER") return;
  if (ctx.role === "STUDENT" && ctx.studentId !== studentId) {
    throw new AIPlatformError(
      "FORBIDDEN_STUDENT_RECORD",
      "Security violation: Students can only access their own learning profile and academic records.",
      403,
    );
  }
}
