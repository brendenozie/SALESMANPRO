import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { scopedStudentWhere, teacherScope } from "@/lib/school/portalAccess";

export interface SchoolPageAuthResult {
  authorized: boolean;
  status: 200 | 401 | 403 | 404;
  reason?: string;
  /** Pupils and parents see only what the school has released. */
  viewer?: "STAFF" | "PARENT" | "SELF";
  company?: {
    id: string;
    name: string;
    slug: string;
    userId: string | null;
    logoUrl: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    address: string | null;
  };
}

/**
 * Authorizes server-rendered school document pages (report cards, batch class reports, student IDs).
 * Enforces:
 * - Authenticated session
 * - Strict companyId === student.companyId tenant isolation
 * - Role-based ownership (Parent -> linked child only; Student -> own record only; Teacher/Principal -> same school only)
 */
export async function authorizeSchoolDocumentAccess(
  slug: string,
  options: { studentId?: string; requireStaffOrEducator?: boolean } = {}
): Promise<SchoolPageAuthResult> {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  const userRole = String((session?.user as any)?.role || "").toUpperCase();

  if (!userId) {
    return { authorized: false, status: 401, reason: "Authentication required." };
  }

  const company = await prisma.company.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      userId: true,
      logoUrl: true,
      contactPhone: true,
      contactEmail: true,
      address: true,
    },
  });

  if (!company) {
    return { authorized: false, status: 404, reason: "School not found." };
  }

  const [dbUser, educator, staff, headTeacher, parent, studentSelf] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, companyId: true } }),
    prisma.educator.findFirst({ where: { userId, companyId: company.id }, select: { id: true } }),
    prisma.staffProfile.findFirst({
      where: { userId, companyId: company.id, employmentStatus: "ACTIVE" },
      select: { id: true },
    }),
    prisma.headTeacher.findFirst({ where: { userId, companyId: company.id }, select: { id: true } }),
    prisma.parent.findFirst({ where: { userId, companyId: company.id }, select: { id: true } }),
    prisma.student.findFirst({ where: { userId, companyId: company.id }, select: { id: true } }),
  ]);

  const effectiveRole = String(dbUser?.role || userRole).toUpperCase();
  const isSuperAdmin = effectiveRole === "SUPER_ADMIN";
  const isSchoolAdminOrStaff =
    isSuperAdmin ||
    company.userId === userId ||
    Boolean(headTeacher) ||
    Boolean(educator) ||
    Boolean(staff) ||
    (dbUser?.companyId === company.id &&
      ["ADMIN", "PRINCIPAL", "HEAD_TEACHER", "HEADTEACHER", "TEACHER", "EDUCATOR", "STAFF"].includes(effectiveRole));

  if (options.requireStaffOrEducator && !isSchoolAdminOrStaff) {
    return {
      authorized: false,
      status: 403,
      reason: "Only school administrators or educators can access class-wide reports.",
      company,
    };
  }

  if (options.studentId) {
    const targetStudent = await prisma.student.findUnique({
      where: { id: options.studentId },
      select: { id: true, companyId: true, parentId: true, userId: true },
    });

    if (!targetStudent || targetStudent.companyId !== company.id) {
      return {
        authorized: false,
        status: 403,
        reason: "Student record does not belong to this school.",
        company,
      };
    }

    // A person may be on the staff and also a parent here, so being out of a teacher's classes is not the last word.
    if (isSchoolAdminOrStaff) {
      const scope = await teacherScope({ id: userId }, company.id);
      const reaches = !scope || (await prisma.student.findFirst({ where: { id: targetStudent.id, ...scopedStudentWhere(scope) }, select: { id: true } }));
      if (reaches) return { authorized: true, status: 200, viewer: "STAFF", company };
    }

    if (parent && targetStudent.parentId === parent.id) {
      return { authorized: true, status: 200, viewer: "PARENT", company };
    }

    if (studentSelf && targetStudent.id === studentSelf.id) {
      return { authorized: true, status: 200, viewer: "SELF", company };
    }

    return {
      authorized: false,
      status: 403,
      reason: "Access denied: you are not authorized to view this student's records.",
      company,
    };
  }

  if (!isSchoolAdminOrStaff && !parent && !studentSelf) {
    return {
      authorized: false,
      status: 403,
      reason: "Access denied: you do not belong to this school.",
      company,
    };
  }

  return { authorized: true, status: 200, company };
}
