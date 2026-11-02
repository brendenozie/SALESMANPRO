import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { scoreToCbcRating } from "@/lib/school/cbcEngine";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const currentClass = searchParams.get("class") || searchParams.get("classroomId");
    const term = searchParams.get("term") || "Term 1";
    const academicYear = searchParams.get("academicYear") || "2026";
    const exportFormat = searchParams.get("format"); // "csv" | null

    if (!companyId) {
      return NextResponse.json({ success: false, message: "companyId is required" }, { status: 400 });
    }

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
          ? {
              OR: [
                { currentClass },
                { id: currentClass },
              ],
            }
          : {}),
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
    });

    const studentIds = students.map((s) => s.id);

    // 2. Fetch Courses / Learning Areas
    const courses = await prisma.course.findMany({
      where: { companyId },
      select: { id: true, title: true, code: true },
      orderBy: { title: "asc" },
    });

    // 3. Fetch Grades for these students
    const grades = await prisma.grade.findMany({
      where: {
        studentId: { in: studentIds },
        companyId,
      },
      select: {
        id: true,
        studentId: true,
        courseId: true,
        score: true,
        gradeValue: true,
        comments: true,
      },
    });

    // 4. Construct Matrix
    const gradeMap = new Map<string, { score: number | null; rating: string }>();
    grades.forEach((g) => {
      if (g.studentId && g.courseId) {
        const key = `${g.studentId}_${g.courseId}`;
        const score = typeof g.score === "number" ? g.score : null;
        let rating = g.gradeValue || "";
        if (!rating && score !== null) {
          rating = scoreToCbcRating(score).code;
        }
        gradeMap.set(key, { score, rating });
      }
    });

    const rows = students.map((student, idx) => {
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
        rank: idx + 1,
        studentId: student.id,
        name: `${student.firstName} ${student.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        currentClass: student.currentClass || "Standard",
        subjectScores,
        meanScore,
        overallRating,
      };
    });

    // CSV Export option
    if (exportFormat === "csv") {
      const headers = ["Rank", "Adm No", "Student Name", "Class", ...courses.map((c) => c.title), "Mean Score", "Overall CBC"];
      const csvLines = [headers.join(",")];

      rows.forEach((r) => {
        const line = [
          r.rank,
          `"${r.admissionNumber}"`,
          `"${r.name}"`,
          `"${r.currentClass}"`,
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
    return NextResponse.json({ success: false, message: error.message || "Failed to load broadsheet" }, { status: 500 });
  }
}

