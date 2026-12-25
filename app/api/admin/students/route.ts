import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { StudentLevelStatus, ROLES } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { AccountInUseError, familyAccount } from "@/lib/school/familyAccounts";
import { closeApplication, parentOfApplication } from "@/lib/school/admissions";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// --- Helper: Cache Key Builder ---
const getCacheKey = (companyId: string | null) =>
  `admin:students:${companyId || "global"}:all`;

// --- Helper: Generate Unique Login Code ---
async function generateUniqueLoginCode(tx: any): Promise<string> {
  const maxAttempts = 5;
  for (let i = 0; i < maxAttempts; i++) {
    const code = Math.floor(100000 + Math.random() * 900000)
      .toString()
      .padStart(6, "0");
    const existing = await tx.student.findUnique({
      where: { loginCode: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new Error(
    "Failed to generate a unique login code after multiple attempts.",
  );
}

// --- Helper: Generate Unique Admission Number ---
async function generateUniqueAdmissionNumber(tx: any): Promise<string> {
  const maxAttempts = 5;
  for (let i = 0; i < maxAttempts; i++) {
    const number =
      "ADM" + Math.floor(100000 + Math.random() * 900000).toString();
    const existing = await tx.student.findUnique({
      where: { admissionNumber: number },
      select: { id: true },
    });
    if (!existing) return number;
  }
  throw new Error(
    "Failed to generate a unique admission number after multiple attempts.",
  );
}

// --- Helper: Format Student Response Payload ---
const formatStudentResponse = (student: any) => ({
  id: student.id,
  userId: student.userId || null,
  loginCode: student.loginCode,
  firstName: student.firstName,
  lastName: student.lastName,
  name: `${student.firstName} ${student.lastName}`.trim(),
  email: student.contactEmail || student.user?.email || null,
  profilePicture: student.profilePicture || student.user?.image || null,
  phone: student.phone || student.contactPhone || student.parent?.phone || null,
  address: student.address || null,
  companyId: student.companyId,
  admissionNumber: student.admissionNumber,
  nemisNumber: student.nemisNumber || null,
  assessmentNumber: student.assessmentNumber || null,
  birthCertificateNumber: student.birthCertificateNumber || null,
  specialNeeds: student.specialNeeds || null,
  currentClass:
    student.currentClass ||
    student.StudentAcademicLevel?.[0]?.classRoom?.name ||
    student.StudentAcademicLevel?.[0]?.academicLevel?.name ||
    null,
  parentId: student.parentId || null,
  parentName: student.parent?.user?.name || null,
  parentEmail: student.parent?.user?.email || null,
  parentPhone: student.parent?.phone || null,
  academicRecords: (student.StudentAcademicLevel || []).map((sal: any) => ({
    academicLevelId: sal.academicLevel?.id || "",
    academicLevelName: sal.academicLevel?.name || "Unassigned",
    classRoomId: sal.classRoom?.id || null,
    classRoomName: sal.classRoom?.name || null,
    year: sal.year,
    term: sal.term,
    levelStatus: sal.levelStatus,
  })),
  userRole: student.user?.role || ROLES.STUDENT,
  levelStatus: student.levelStatus,
  totalCourses: student._count?.enrolledCourses ?? 0,
  completedCourses: 0,
  certificatesEarned: 0,
  averageProgress: 0.0,
  totalAssignmentSubmissions: student._count?.assignmentSubmission ?? 0,
  totalAttendanceRecords: student._count?.AttendanceRecord ?? 0,
  totalExamSubmissions: student._count?.ExamSubmission ?? 0,
  createdAt: student.createdAt,
  updatedAt: student.updatedAt,
});

// --- Core Prisma Select Include Block ---
const studentIncludeConfig = {
  user: {
    select: { id: true, name: true, email: true, image: true, role: true },
  },
  parent: {
    select: {
      id: true,
      phone: true,
      user: { select: { id: true, name: true, email: true } },
    },
  },
  StudentAcademicLevel: {
    orderBy: [
      { year: "desc" as const },
      { term: "desc" as const },
      { createdAt: "desc" as const },
    ],
    take: 1,
    include: {
      academicLevel: true,
      classRoom: true,
    },
  },
  _count: {
    select: {
      enrolledCourses: true,
      assignmentSubmission: true,
      AttendanceRecord: true,
      ExamSubmission: true,
    },
  },
};

// --- GET /api/students ---
async function handleGET(request: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }
  const cacheKey = getCacheKey(companyId);

  // 1. Check Cache
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (error) {
    console.error("Cache fetch failure:", error);
  }

  // 2. Database Fetch (strictly tenant-scoped)
  const students = await prisma.student.findMany({
    where: { companyId },
    include: studentIncludeConfig,
  });

  const responseData = students.map(formatStudentResponse);

  // 3. Write Cache Async
  try {
    await cacheSet(cacheKey, responseData, 60);
  } catch (error) {
    console.error("Cache write failure:", error);
  }

  return formatResponse(
    true,
    responseData,
    "Students fetched successfully",
    200,
  );
}

// --- POST /api/students ---
async function handlePOST(request: Request, context: { companyId?: string }) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    email,
    companyId: bodyCompanyId,
    firstName,
    lastName,
    academicLevelId,
    classRoomId,
    levelStatus,
    year,
    term,
    phone,
    parentId: chosenParentId,
    admissionNumber: customAdmissionNumber,
    address,
    bio,
    profilePicture,
    gender,
    dateOfBirth,
    nemisNumber,
    assessmentNumber,
    birthCertificateNumber,
    specialNeeds,
    applicationId,
  } = body;
  const companyId = context.companyId || bodyCompanyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required.", 400);
  }

  // Validation: First name and last name are required. Email is optional (supporting primary/CBC learners).
  if (!firstName || !lastName) {
    return formatResponse(
      false,
      null,
      "FirstName and LastName are required.",
      400,
    );
  }

  // Atomic pipeline transaction
  let finalizedStudentData: any;
  try {
  finalizedStudentData = await prisma.$transaction(async (tx) => {
    let resolvedUserId: string | null = null;
    // A child enrolled from a website application is linked to the parent who applied.
    const parentId = chosenParentId || (applicationId ? await parentOfApplication(tx, companyId, applicationId, () => generateUniqueLoginCode(tx)) : null);

    // 1. If email is provided, create/upsert User account for older students
    const trimmedEmail = email?.trim();
    if (trimmedEmail && trimmedEmail.length > 0) {
      const user = await familyAccount(tx, { email: trimmedEmail, name: `${firstName} ${lastName}`.trim(), role: "STUDENT", companyId, image: profilePicture });
      resolvedUserId = user.id;
    }

    // 2. Safely resolve system codes using transactional context
    const loginCode = await generateUniqueLoginCode(tx);
    const admissionNumber =
      customAdmissionNumber?.trim() ||
      (await generateUniqueAdmissionNumber(tx));

    // 3. Resolve parent phone as emergency fallback if student phone is empty
    let studentPhone = phone?.trim() || null;
    if (!studentPhone && parentId) {
      const parentRecord = await tx.parent.findUnique({
        where: { id: parentId },
        select: { phone: true },
      });
      if (parentRecord?.phone) {
        studentPhone = parentRecord.phone;
      }
    }

    // 4. Resolve classroom name for currentClass
    let currentClassName: string | null = null;
    if (classRoomId) {
      const room = await tx.classroom.findUnique({
        where: { id: classRoomId },
        select: { name: true },
      });
      if (room?.name) currentClassName = room.name;
    } else if (academicLevelId) {
      const lvl = await tx.academicLevel.findUnique({
        where: { id: academicLevelId },
        select: { name: true },
      });
      if (lvl?.name) currentClassName = lvl.name;
    }

    // 5. Save Student profile
    const newStudent = await tx.student.create({
      data: {
        userId: resolvedUserId,
        loginCode,
        admissionNumber,
        companyId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: studentPhone,
        contactEmail: trimmedEmail || null,
        contactPhone: studentPhone,
        parentId: parentId || null,
        currentClass: currentClassName,
        gender: gender || null,
        dateOfBirth: dateOfBirth || null,
        address: address?.trim() || null,
        bio: bio?.trim() || null,
        profilePicture: profilePicture || null,
        nemisNumber: nemisNumber?.trim() || null,
        assessmentNumber: assessmentNumber?.trim() || null,
        birthCertificateNumber: birthCertificateNumber?.trim() || null,
        specialNeeds: specialNeeds?.trim() || null,
        levelStatus: (levelStatus as StudentLevelStatus) || StudentLevelStatus.FRESHMAN,
      },
    });

    // 6. Save Academic track record if provided
    if (academicLevelId) {
      await tx.studentAcademicLevel.create({
        data: {
          studentId: newStudent.id,
          academicLevelId,
          classRoomId: classRoomId || null,
          year: year || new Date().getFullYear().toString(),
          term: term || "Term 1",
          levelStatus: (levelStatus as StudentLevelStatus) || StudentLevelStatus.FRESHMAN,
        },
      });
    }

    if (applicationId) await closeApplication(tx, companyId, applicationId, newStudent);

    // 7. Query fully populated model matching the structure expected by GET
    return await tx.student.findUnique({
      where: { id: newStudent.id },
      include: studentIncludeConfig,
    });
  });
  } catch (error: any) {
    if (error instanceof AccountInUseError) return formatResponse(false, null, error.message, error.statusCode);
    if (error?.code === "P2002") return formatResponse(false, null, "This admission number or email address is already in use.", 409);
    throw error;
  }

  // Invalidate global list view cache cleanly
  try {
    await cacheDel(getCacheKey(companyId));
  } catch (error) {
    console.error("Cache invalidation failure:", error);
  }

  return formatResponse(
    true,
    formatStudentResponse(finalizedStudentData),
    "Student created successfully",
    201,
  );
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { parentId: "parent", academicLevelId: "academicLevel", classRoomId: "classroom", studentId: "student" } });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { parentId: "parent", academicLevelId: "academicLevel", classRoomId: "classroom", studentId: "student" } });
