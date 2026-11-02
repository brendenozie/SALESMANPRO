import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const classFilter = searchParams.get("class");

    if (!companyId) {
      return NextResponse.json(
        { success: false, message: "companyId is required" },
        { status: 400 }
      );
    }

    const whereClause: any = { companyId };
    if (classFilter && classFilter !== "All") {
      whereClause.OR = [
        { currentClass: classFilter },
        { currentClass: { contains: classFilter } },
      ];
    }

    const students = await prisma.student.findMany({
      where: whereClause,
      include: {
        parent: {
          include: {
            user: { select: { name: true, phone: true } },
          },
        },
        Company: { select: { name: true } },
      },
      orderBy: [{ currentClass: "asc" }, { lastName: "asc" }],
    });

    // Build CSV Headers matching official KNEC / MoE NEMIS format
    const headers = [
      "UPI_NEMIS_NO",
      "ASSESSMENT_NO",
      "ADMISSION_NO",
      "BIRTH_CERTIFICATE_NO",
      "SURNAME",
      "FIRST_NAME",
      "OTHER_NAMES",
      "GENDER",
      "DATE_OF_BIRTH",
      "CURRENT_GRADE_STREAM",
      "ACADEMIC_LEVEL",
      "SPECIAL_NEEDS_CATEGORY",
      "PARENT_GUARDIAN_NAME",
      "PARENT_PHONE",
      "ENROLLMENT_DATE",
      "REGISTRATION_STATUS",
    ];

    const escapeCsv = (str: string | null | undefined) => {
      if (!str) return '""';
      const clean = String(str).replace(/"/g, '""');
      return `"${clean}"`;
    };

    const rows = students.map((s, idx) => {
      // Split names
      const surname = s.lastName || "";
      const nameParts = (s.firstName || "").split(" ");
      const firstName = nameParts[0] || "";
      const otherNames = nameParts.slice(1).join(" ");

      // Persisted NEMIS / UPI, or fallback to admission number if pending MoE allocation
      const upiNemis = s.nemisNumber || s.admissionNumber;
      // Persisted KNEC Assessment No or unassigned
      const assessmentNo = s.assessmentNumber || "UNASSIGNED";
      const birthCert = s.birthCertificateNumber || "N/A";
      const sneCategory = s.specialNeeds || "NONE";

      const gender = s.gender ? (s.gender.toUpperCase().startsWith("M") ? "M" : "F") : "UNSPECIFIED";
      const parentName = s.parent?.user?.name || "Parent/Guardian";
      const parentPhone =
        s.parent?.phone ||
        s.parent?.user?.phone ||
        s.phone ||
        s.contactPhone ||
        "N/A";

      return [
        escapeCsv(upiNemis),
        escapeCsv(assessmentNo),
        escapeCsv(s.admissionNumber),
        escapeCsv(birthCert),
        escapeCsv(surname),
        escapeCsv(firstName),
        escapeCsv(otherNames),
        escapeCsv(gender),
        escapeCsv(s.dateOfBirth || "2014-01-01"),
        escapeCsv(s.currentClass || "Grade 4"),
        escapeCsv(s.academicLevel || "PRIMARY"),
        escapeCsv(sneCategory),
        escapeCsv(parentName),
        escapeCsv(parentPhone),
        escapeCsv(s.enrollmentDate || (s.createdAt ? s.createdAt.toISOString().split("T")[0] : "2026-01-05")),
        escapeCsv(s.nemisNumber ? "VERIFIED_NEMIS" : "PENDING_NEMIS_SYNC"),
      ].join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const sanitizedClass = (classFilter || "All").replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `KNEC_NEMIS_Candidate_Register_${sanitizedClass}_${new Date().toISOString().split("T")[0]}.csv`;

    return new Response(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    console.error("[NEMIS_EXPORT_ERROR]", error);
    return NextResponse.json(
      { success: false, message: error.message || "Failed to generate NEMIS/KPSEA export" },
      { status: 500 }
    );
  }
}

