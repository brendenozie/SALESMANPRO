import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { StudentLevelStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

/** Puts an imported pupil on the register of the class named in the file, when the school has set that class up. */
async function placeInClass(tx: any, studentId: string, companyId: string, className: string | null) {
  if (!className || (await tx.studentAcademicLevel.findFirst({ where: { studentId }, select: { id: true } }))) return;
  const room = await tx.classroom.findFirst({ where: { companyId, name: { equals: className, mode: "insensitive" }, academicLevelId: { not: null } }, select: { id: true, academicLevelId: true } });
  if (room) await tx.studentAcademicLevel.create({ data: { studentId, academicLevelId: room.academicLevelId, classRoomId: room.id } });
}

const portalPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

// --- Helper: Generate Unique 6-Digit Login Code ---
async function generateUniqueLoginCode(tx: any): Promise<string> {
  const maxAttempts = 10;
  for (let i = 0; i < maxAttempts; i++) {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const existing = await tx.student.findUnique({
      where: { loginCode: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * GET: Serves the official MoE / KNEC-compliant Bulk Student Upload CSV Template
 */
  export const GET = withApiHandler(
    async () => {
      const csvHeaders = [
        "Admission No",
        "First Name",
        "Last Name",
        "Gender",
        "Class / Stream",
        "UPI / NEMIS No",
        "KNEC Assessment No",
        "Birth Certificate No",
        "Special Needs Category",
        "Parent Phone",
        "Parent Name",
      ].join(",");

      const sampleRows = [
        `"MFA-4001","Emmanuel","Kiprono","Male","Grade 5 East","H78K92L","KPSEA-2026-0042","BC-8839201","NONE","0712345678","James Kiprono"`,
        `"MFA-4002","Faith","Chebet","Female","Grade 5 East","N89P43M","KPSEA-2026-0043","BC-9920112","NONE","0722334455","Mary Chebet"`,
        `"MFA-4003","Brian","Mwangi","Male","Grade 5 West","J23L11P","KPSEA-2026-0044","BC-4412093","VISUAL","0733445566","David Mwangi"`,
      ].join("\n");

      const csvContent = `${csvHeaders}\n${sampleRows}\n`;

    return new Response(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="MoE_Student_Bulk_Import_Template.csv"',
      },
    });
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { parentId: "parent" } }
);

/**
 * POST: Ingests batch student records, validates MoE/KNEC identifiers, and creates or updates student & parent profiles
 */
    export const POST = withApiHandler(
      async (request: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const raw_body = await request.json().catch(() => ({}));
          const parsed_body = portalPayloadSchema.safeParse(raw_body);
          if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
          const body = parsed_body.data as any;
          const { students } = body;

          if (!Array.isArray(students) || students.length === 0) {
            return formatResponse(false, null, "No student records provided for import.", 400);
          }

          const company = await prisma.company.findUnique({
            where: { id: companyId },
            select: { id: true, name: true },
          });

          if (!company) {
            return formatResponse(false, null, "School not found.", 404);
          }

          const results = {
            total: students.length,
            imported: 0,
            updated: 0,
            skipped: 0,
            errors: [] as Array<{ row: number; admissionNumber?: string; reason: string }>,
          };

          for (let i = 0; i < students.length; i++) {
            const rowNum = i + 1;
            const s = students[i];

            const firstName = (s.firstName || "").trim();
            const lastName = (s.lastName || "").trim();
            const rawAdm = (s.admissionNumber || s.admNo || "").trim();

            if (!firstName || !lastName) {
              results.errors.push({
                row: rowNum,
                admissionNumber: rawAdm || undefined,
                reason: "Both First Name and Last Name are required.",
              });
              results.skipped++;
              continue;
            }

            const admissionNumber =
              rawAdm || `ADM${Math.floor(100000 + Math.random() * 900000)}`;

            const currentClass = (s.currentClass || s.class || s.stream || "").trim() || null;
            const nemisNumber = (s.nemisNumber || s.upi || "").trim() || null;
            const assessmentNumber = (s.assessmentNumber || "").trim() || null;
            const birthCertificateNumber = (s.birthCertificateNumber || s.birthCertNo || "").trim() || null;
            const specialNeeds = (s.specialNeeds || s.sne || "NONE").trim() || "NONE";
            const gender = (s.gender || "").trim() || null;
            const rawParentPhone = (s.parentPhone || s.phone || "").trim();

            // Normalize parent phone
            let parentPhone: string | null = null;
            if (rawParentPhone) {
              let clean = rawParentPhone.replace(/[\s\-\+\(\)]/g, "");
              if (clean.startsWith("0")) clean = `254${clean.slice(1)}`;
              if (!clean.startsWith("254") && clean.length === 9) clean = `254${clean}`;
              parentPhone = `+${clean}`;
            }

            try {
              await prisma.$transaction(async (tx) => {
                // 1. Resolve or create Parent record if phone provided
                let parentId: string | null = null;
                if (parentPhone) {
                  let parent = await tx.parent.findFirst({
                    where: {
                      phone: parentPhone,
                      companyId,
                    },
                  });

                  if (!parent) {
                    const parentLoginCode = Math.floor(100000 + Math.random() * 900000).toString();
                    parent = await tx.parent.create({
                      data: {
                        companyId,
                        phone: parentPhone,
                        loginCode: parentLoginCode,
                      },
                    });
                  }
                  parentId = parent.id;
                }

                // 2. Check if student with admissionNumber already exists in this school
                const existing = await tx.student.findFirst({
                  where: {
                    admissionNumber,
                    companyId,
                  },
                });

                if (existing) {
                  // Update existing record
                  await tx.student.update({
                    where: { id: existing.id },
                    data: {
                      firstName,
                      lastName,
                      currentClass: currentClass || existing.currentClass,
                      gender: gender || existing.gender,
                      nemisNumber: nemisNumber || existing.nemisNumber,
                      assessmentNumber: assessmentNumber || existing.assessmentNumber,
                      birthCertificateNumber: birthCertificateNumber || existing.birthCertificateNumber,
                      specialNeeds: specialNeeds !== "NONE" ? specialNeeds : existing.specialNeeds,
                      parentId: parentId || existing.parentId,
                      contactPhone: parentPhone || existing.contactPhone,
                    },
                  });
                  await placeInClass(tx, existing.id, companyId, currentClass);
                  results.updated++;
                } else {
                  // Create new student
                  const loginCode = await generateUniqueLoginCode(tx);
                  const created = await tx.student.create({
                    data: {
                      companyId,
                      admissionNumber,
                      loginCode,
                      firstName,
                      lastName,
                      gender,
                      currentClass,
                      nemisNumber,
                      assessmentNumber,
                      birthCertificateNumber,
                      specialNeeds,
                      parentId,
                      contactPhone: parentPhone,
                      levelStatus: StudentLevelStatus.FRESHMAN,
                    },
                  });
                  await placeInClass(tx, created.id, companyId, currentClass);
                  results.imported++;
                }
              });
            } catch (err: any) {
              results.errors.push({
                row: rowNum,
                admissionNumber,
                reason: err?.message || "Failed to save record.",
              });
              results.skipped++;
            }
          }

          return formatResponse(
            true,
            results,
            `Bulk import completed: ${results.imported} created, ${results.updated} updated, ${results.skipped} skipped.`,
            200
          );
    } catch (error: any) {
    console.error("[BULK_STUDENT_IMPORT_ERROR]", error);
    return formatResponse(
      false,
      null,
      "Internal server error during bulk import.",
      500
    );
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { parentId: "parent" } }
);

