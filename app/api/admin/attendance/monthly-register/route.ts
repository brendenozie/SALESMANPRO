import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return new Response("companyId is required", { status: 400 });
      }

      const { searchParams } = new URL(request.url);
      const classFilter = searchParams.get("class");
      const yearParam = searchParams.get("year");
      const monthParam = searchParams.get("month");

      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { name: true },
      });

      const now = new Date();
      const year = yearParam ? parseInt(yearParam, 10) : now.getFullYear();
      const month = monthParam ? parseInt(monthParam, 10) : now.getMonth() + 1; // 1-based (1..12)

      if (Number.isNaN(year) || Number.isNaN(month) || month < 1 || month > 12) {
        return new Response("Invalid year or month parameter", { status: 400 });
      }

      const daysInMonth = new Date(year, month, 0).getDate();
      const monthStart = new Date(year, month - 1, 1, 0, 0, 0);
      const monthEnd = new Date(year, month - 1, daysInMonth, 23, 59, 59);

      // Month Name for title
      const monthName = monthStart.toLocaleString("en-US", { month: "long" });

      // Build Student Filter
      const studentWhere: any = { companyId };
      if (classFilter && classFilter !== "All") {
        studentWhere.currentClass = { contains: classFilter, mode: "insensitive" };
      }

      const students = await prisma.student.findMany({
        where: studentWhere,
        select: {
          id: true,
          admissionNumber: true,
          firstName: true,
          lastName: true,
          gender: true,
          currentClass: true,
          nemisNumber: true,
        },
        orderBy: [{ currentClass: "asc" }, { firstName: "asc" }],
        take: 500,
      });

      if (students.length === 0) {
        return new Response("No students found matching the selected class or criteria.", {
          status: 404,
        });
      }

      const studentIds = students.map((s) => s.id);

      // Fetch all attendance records in this month for these learners
      const records = await prisma.attendanceRecord.findMany({
        where: {
          studentId: { in: studentIds },
          date: {
            gte: monthStart,
            lte: monthEnd,
          },
        },
        select: {
          studentId: true,
          date: true,
          status: true,
        },
        take: 15000,
      });

      // Map by studentId -> dayOfMonth (1..daysInMonth) -> status
      const attendanceMap: Record<string, Record<number, string>> = {};
      studentIds.forEach((id) => {
        attendanceMap[id] = {};
      });

      records.forEach((rec) => {
        const recDay = new Date(rec.date).getDate();
        // Map status enum to short symbol
        let symbol = "P";
        if (rec.status === "ABSENT") symbol = "A";
        else if (rec.status === "TARDY") symbol = "T";
        else if (rec.status === "EXCUSED") symbol = "E";
        else symbol = "P";

        if (attendanceMap[rec.studentId]) {
          attendanceMap[rec.studentId][recDay] = symbol;
        }
      });

      // Generate CSV Header
      const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => `Day ${i + 1}`).join(",");
      const csvHeaders = `S/No,Admission No,Learner Name,Gender,UPI / NEMIS,Class,${dayHeaders},Total Present,Total Absent,Total Tardy,Total Excused,Attendance Rate %`;

      const csvRows = students.map((s, idx) => {
        const sMap = attendanceMap[s.id] || {};
        let totalPresent = 0;
        let totalAbsent = 0;
        let totalTardy = 0;
        let totalExcused = 0;

        const dayCols: string[] = [];
        for (let day = 1; day <= daysInMonth; day++) {
          const d = new Date(year, month - 1, day);
          const isWeekend = d.getDay() === 0 || d.getDay() === 6;

          const val = sMap[day];
          if (val) {
            dayCols.push(val);
            if (val === "P") totalPresent++;
            else if (val === "A") totalAbsent++;
            else if (val === "T") {
              totalTardy++;
              totalPresent++; // Tardy counted present in MoE guidelines
            } else if (val === "E") totalExcused++;
          } else {
            dayCols.push(isWeekend ? "-" : "—");
          }
        }

        const totalSchoolDays = totalPresent + totalAbsent + totalExcused;
        const rate = totalSchoolDays > 0 ? Math.round((totalPresent / totalSchoolDays) * 100) : 100;

        const fullName = `"${s.firstName} ${s.lastName}"`;
        const adm = `"${s.admissionNumber || ""}"`;
        const nemis = `"${s.nemisNumber || "Pending"}"`;
        const cl = `"${s.currentClass || ""}"`;
        const g = `"${s.gender || "Unspecified"}"`;

        return `${idx + 1},${adm},${fullName},${g},${nemis},${cl},${dayCols.join(",")},${totalPresent},${totalAbsent},${totalTardy},${totalExcused},${rate}%`;
      });

      const schoolTitle = `"${company?.name || "School"} - Official Kenya MoE 30-Day Monthly Attendance Register"`;
      const periodTitle = `"Period: ${monthName} ${year} | Stream: ${classFilter || "All Classes"}"`;
      const metadata = `${schoolTitle}\n${periodTitle}\n"Generated on: ${new Date().toISOString()}"\n\n`;

      const fullCsv = `${metadata}${csvHeaders}\n${csvRows.join("\n")}\n`;

      const safeSchoolName = (company?.name || "School").replace(/[^a-zA-Z0-9]/g, "_");
      const safeClass = (classFilter || "All").replace(/[^a-zA-Z0-9]/g, "_");
      const filename = `MoE_Attendance_Register_${safeSchoolName}_${safeClass}_${monthName}_${year}.csv`;

      return new Response(fullCsv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    } catch (error) {
      console.error("[MONTHLY_ATTENDANCE_REGISTER_EXPORT_ERROR]", error);
      return new Response("Internal Server Error generating attendance register.", { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"] }
);
