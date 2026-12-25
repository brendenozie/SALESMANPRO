/**
 * Bulk School Reports & Broadsheet Zip Export API
 * Route: GET /api/school/reports/bulk-zip?classroomId=...&termId=...
 *
 * Bundles:
 * 1. Stream Class Broadsheet Matrix PDF
 * 2. Ranked Merit List PDF
 * 3. Individual Student Report Cards (PDF per student)
 * into a single compressed PKZip archive for instant download.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { generateDocument } from "@/lib/documents/engine";
import { createZipArchive, ZipFileInput } from "@/lib/documents/zipArchive";
import { bulkGenerateReportCards } from "@/lib/school/schoolService";
import { schoolDocumentRefusal } from "@/lib/school/documentAccess";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const classroomId = searchParams.get("classroomId");
    const termId = searchParams.get("termId");
    const reportTemplateId = searchParams.get("reportTemplateId") || undefined;
    const requestedCompanyId = searchParams.get("companyId");

    if (!classroomId || !termId) {
      return NextResponse.json(
        { error: "Both classroomId and termId are required query parameters." },
        { status: 400 }
      );
    }

    const session: any = await getServerSession(authOptions);

    // 1. Resolve Classroom & Company ID
    const classroom = await prisma.classroom.findUnique({
      where: { id: classroomId },
      include: {
        company: { select: { id: true, name: true } },
        academicLevel: { select: { name: true } },
      },
    });

    if (!classroom) {
      return NextResponse.json({ error: "Classroom stream not found." }, { status: 404 });
    }

    const companyId = classroom.companyId;
    if (!companyId || (requestedCompanyId && requestedCompanyId !== companyId)) {
      return NextResponse.json({ error: "Unable to resolve school tenant." }, { status: 400 });
    }
    const refusal = await schoolDocumentRefusal("CLASS_BROADSHEET", classroomId, session?.user, companyId);
    if (refusal) {
      return NextResponse.json({ error: refusal.message }, { status: refusal.status });
    }

    // 2. Resolve Term
    const term = await prisma.term.findFirst({
      where: { id: termId, companyId },
      include: { academicYear: { select: { name: true } } },
    });

    if (!term) {
      return NextResponse.json({ error: "Academic term not found." }, { status: 404 });
    }

    const schoolName = classroom.company?.name || "School";
    const cleanSchool = schoolName.replace(/[^a-zA-Z0-9]+/g, "-");
    const cleanClass = classroom.name.replace(/[^a-zA-Z0-9]+/g, "-");
    const cleanTerm = `${term.name}-${term.academicYear?.name || ""}`.replace(/[^a-zA-Z0-9]+/g, "-");

    const zipFiles: ZipFileInput[] = [];

    // 3. Generate Broadsheet Matrix PDF
    try {
      const broadsheetRes = await generateDocument({
        type: "CLASS_BROADSHEET",
        companyId,
        sourceId: `${classroomId}:${termId}`,
        templateId: "broadsheet-matrix",
        isPreview: false,
      });

      zipFiles.push({
        name: `01-Broadsheet-${cleanClass}-${cleanTerm}.pdf`,
        content: broadsheetRes.buffer,
      });
    } catch (err: any) {
      console.warn("[BulkZip] Failed to generate broadsheet matrix:", err.message);
    }

    // 4. Generate Broadsheet Merit List PDF
    try {
      const meritRes = await generateDocument({
        type: "CLASS_BROADSHEET",
        companyId,
        sourceId: `${classroomId}:${termId}`,
        templateId: "broadsheet-merit-list",
        isPreview: false,
      });

      zipFiles.push({
        name: `02-Merit-List-${cleanClass}-${cleanTerm}.pdf`,
        content: meritRes.buffer,
      });
    } catch (err: any) {
      console.warn("[BulkZip] Failed to generate merit list:", err.message);
    }

    // 5. Fetch Students and Generate Individual Report Cards
    try {
      const reportCards = await bulkGenerateReportCards(classroomId, termId, companyId);

      for (let i = 0; i < reportCards.length; i++) {
        const card = reportCards[i];
        const student = card.student;
        const adm = (student.admissionNumber || `ADM-${i + 1}`).replace(/[^a-zA-Z0-9]+/g, "-");
        const studentFullName =
          `${student.firstName || ""} ${student.lastName || ""}`.trim() || "Student";
        const studentName = studentFullName.replace(/[^a-zA-Z0-9]+/g, "-");

        try {
          const reportDoc = await generateDocument({
            type: "STUDENT_REPORT",
            companyId,
            sourceId: `${student.id}:${termId}`,
            templateId: reportTemplateId,
            isPreview: false,
          });

          zipFiles.push({
            name: `Individual-Reports/ReportCard-${adm}-${studentName}.pdf`,
            content: reportDoc.buffer,
          });
        } catch (cardErr: any) {
          console.warn(`[BulkZip] Error generating report for ${studentName}:`, cardErr.message);
        }
      }
    } catch (err: any) {
      console.warn("[BulkZip] Error fetching student cards:", err.message);
    }

    if (zipFiles.length === 0) {
      return NextResponse.json(
        { error: "No academic documents could be compiled for this stream." },
        { status: 500 }
      );
    }

    // 6. Build the PKZip Archive Buffer
    const zipBuffer = createZipArchive(zipFiles);
    const downloadFileName = `${cleanSchool}-${cleanClass}-${cleanTerm}-Academic-Dossier.zip`;

    // 7. Return ZIP Response
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${downloadFileName}"`,
        "Content-Length": zipBuffer.length.toString(),
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("[BULK_SCHOOL_ZIP_EXPORT_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to generate bulk report cards archive" },
      { status: 500 }
    );
  }
}

