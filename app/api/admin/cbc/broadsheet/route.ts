import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { scoreToCbcRating } from "@/lib/school/cbcEngine";
import { currentTerm } from "@/lib/school/marks";
import { markPercent } from "@/lib/school/portalData";
import { scopedStudentWhere, teacherScope } from "@/lib/school/portalAccess";
import { isValidObjectId } from "@/lib/auth/tenantScope";

    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const { searchParams } = new URL(req.url);
          const currentClass = searchParams.get("class") || searchParams.get("classroomId");
          const termId = searchParams.get("termId");
          const termName = searchParams.get("term");
          const yearName = searchParams.get("academicYear");
          const termSelect = { id: true, name: true, academicYear: { select: { name: true } } } as const;
          // The term asked for by id or name, else the running one.
          const termRow = await prisma.term.findFirst({
            where: termId && isValidObjectId(termId)
              ? { id: termId, companyId }
              : termName
                ? { companyId, name: termName, ...(yearName ? { academicYear: { name: yearName } } : {}) }
                : { companyId, id: (await currentTerm(companyId))?.id || companyId },
            orderBy: { startDate: "desc" },
            select: termSelect,
          });
          if ((termId || termName) && !termRow) return NextResponse.json({ success: false, message: "This term does not exist." }, { status: 404 });
          const term = termRow?.name || null;
          const academicYear = termRow?.academicYear?.name || null;
          const scope = await teacherScope(context.user, companyId);
          const exportFormat = searchParams.get("format"); // "csv" | null

          const company = await prisma.company.findUnique({
            where: { id: companyId },
            select: { id: true, name: true, slug: true },
          });

          if (!company) {
            return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
          }

          // 1. Fetch Students
          const students = await prisma.student.findMany({
            where: {
              companyId,
              ...(currentClass && currentClass !== "All"
                ? { AND: [scopedStudentWhere(scope), isValidObjectId(currentClass) ? { StudentAcademicLevel: { some: { classRoomId: currentClass } } } : { currentClass }] }
                : scopedStudentWhere(scope)),
            },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNumber: true,
              currentClass: true,
              academicLevel: true,
            },
            orderBy: [{ currentClass: "asc" }, { firstName: "asc" }],
            take: 1000,
          });

          const studentIds = students.map((s) => s.id);

          // 2. Fetch Courses / Learning Areas
          const courses = await prisma.course.findMany({
            where: { companyId },
            select: { id: true, title: true, code: true },
            orderBy: { title: "asc" },
            take: 200,
          });

          // 3. Fetch Grades for these students
          const grades = await prisma.grade.findMany({
            where: {
              studentId: { in: studentIds },
              companyId,
              assessmentStatus: "ASSESSED",
              ...(termRow ? { termId: termRow.id } : {}),
            },
            select: {
              id: true,
              studentId: true,
              courseId: true,
              score: true,
              maxScore: true,
              gradeValue: true,
              comments: true,
            },
            take: 10000,
          });

          // 4. Construct Matrix
          const marks = new Map<string, number[]>();
          for (const g of grades) {
            const key = `${g.studentId}_${g.courseId}`;
            marks.set(key, [...(marks.get(key) || []), markPercent(g.score, g.maxScore)]);
          }
          // A subject's figure is the average of its marks in the term, each as a percentage.
          const gradeMap = new Map<string, { score: number | null; rating: string }>();
          marks.forEach((list, key) => {
            const score = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
            gradeMap.set(key, { score, rating: scoreToCbcRating(score).code });
          });

          const unranked = students.map((student) => {
            let totalScore = 0;
            let gradedSubjectsCount = 0;

            const subjectScores = courses.map((course) => {
              const entry = gradeMap.get(`${student.id}_${course.id}`);
              if (entry?.score !== null && entry?.score !== undefined) {
                totalScore += entry.score;
                gradedSubjectsCount++;
              }
              return {
                courseId: course.id,
                courseTitle: course.title,
                score: entry?.score ?? null,
                rating: entry?.rating || "N/A",
              };
            });

            const meanScore = gradedSubjectsCount > 0 ? Math.round(totalScore / gradedSubjectsCount) : null;
            const overallRating = meanScore !== null ? scoreToCbcRating(meanScore).code : "N/A";

            return {
              studentId: student.id,
              name: `${student.firstName} ${student.lastName}`.trim(),
              admissionNumber: student.admissionNumber,
              currentClass: student.currentClass || "Standard",
              subjectScores,
              meanScore,
              overallRating,
            };
          });

          // Best first; pupils on the same mean share a place, and one without marks has none.
          const ranked = unranked.sort((a, b) => (b.meanScore ?? -1) - (a.meanScore ?? -1));
          const rows = ranked.map((r) => ({ rank: r.meanScore === null ? null : ranked.findIndex((x) => x.meanScore === r.meanScore) + 1, ...r }));

          // CSV Export option
          if (exportFormat === "csv") {
            const headers = ["Rank", "Adm No", "Student Name", "Class", ...courses.map((c) => c.title), "Mean Score", "Overall CBC"];
            const cell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
            const csvLines = [headers.map(cell).join(",")];

            rows.forEach((r) => {
              const line = [
                r.rank ?? "-",
                cell(r.admissionNumber),
                cell(r.name),
                cell(r.currentClass),
                ...r.subjectScores.map((s) => (s.score !== null ? `"${s.score}% (${s.rating})"` : `"-"`)),
                r.meanScore !== null ? `"${r.meanScore}%"` : `"-"`,
                `"${r.overallRating}"`,
              ];
              csvLines.push(line.join(","));
            });

            const csvContent = csvLines.join("\n");
            return new NextResponse(csvContent, {
              headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="CBC_Broadsheet_${currentClass || "All"}_${academicYear}.csv"`,
              },
            });
          }

          return NextResponse.json({
            success: true,
            data: {
              school: company,
              term,
              academicYear,
              classroom: currentClass || "All Classes",
              subjects: courses,
              studentsCount: students.length,
              broadsheet: rows,
            },
          });
    } catch (error: any) {
    console.error("[CBC_BROADSHEET_ERROR]", error);
    return NextResponse.json({ success: false, message: "Failed to load broadsheet" }, { status: 500 });
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage"] }
);

