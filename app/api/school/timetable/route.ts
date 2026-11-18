import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json(
        { success: false, message: auth.error || "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const classroomId = searchParams.get("classroomId");
    const currentClass = searchParams.get("class");

    if (!companyId) {
      return NextResponse.json(
        { success: false, message: "companyId is required" },
        { status: 400 }
      );
    }

    const userRole = (auth.user.role || "").toUpperCase();
    if (userRole !== "SUPER_ADMIN" && auth.user.companyId && auth.user.companyId !== companyId) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Cross-tenant timetable access denied" },
        { status: 403 }
      );
    }

    const whereClause: any = { companyId };

    if (classroomId && classroomId !== "All") {
      whereClause.classroomId = classroomId;
    } else if (currentClass && currentClass !== "All") {
      // Find matching classroom by name
      const matchedClassroom = await prisma.classroom.findFirst({
        where: {
          companyId,
          OR: [
            { name: currentClass },
            { name: { contains: currentClass } },
          ],
        },
      });

      if (matchedClassroom) {
        whereClause.classroomId = matchedClassroom.id;
      }
    }

    const rawSchedules = await prisma.classSchedule.findMany({
      where: whereClause,
      include: {
        course: { select: { id: true, title: true, code: true } },
        educator: {
          include: {
            user: { select: { name: true } },
          },
        },
        classroom: { select: { id: true, name: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      take: 200,
    });

    // If no explicit schedules yet in the DB for this company/class, provide standard CBC bell schedule default template
    const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const standardBellSchedule = [
      { period: "Period 1", startTime: "08:00", endTime: "08:45", course: "Mathematics", room: "Stream Room 4", teacher: "Mr. Otieno" },
      { period: "Period 2", startTime: "08:45", endTime: "09:30", course: "English Literacy", room: "Stream Room 4", teacher: "Ms. Wanjiku" },
      { period: "Period 3", startTime: "09:30", endTime: "10:15", course: "Kiswahili Lugha", room: "Stream Room 4", teacher: "Mwl. Juma" },
      { period: "Break", startTime: "10:15", endTime: "10:45", course: "Morning Break / Snacks", room: "Dining Hall", teacher: "Duty Teacher" },
      { period: "Period 4", startTime: "10:45", endTime: "11:30", course: "Science & Technology", room: "Science Lab", teacher: "Mr. Mutua" },
      { period: "Period 5", startTime: "11:30", endTime: "12:15", course: "Social Studies & CRE", room: "Stream Room 4", teacher: "Mrs. Kariuki" },
      { period: "Lunch", startTime: "12:15", endTime: "13:30", course: "Lunch & Supervised Play", room: "Dining & Grounds", teacher: "Duty Master" },
      { period: "Period 6", startTime: "13:30", endTime: "14:15", course: "Creative Arts & Sports", room: "School Field / Art Room", teacher: "Coach Baraza" },
      { period: "Period 7", startTime: "14:15", endTime: "15:00", course: "Agriculture & Nutrition", room: "Demo Farm / Home Sci", teacher: "Ms. Chebet" },
      { period: "Remedial/Clubs", startTime: "15:00", endTime: "16:00", course: "Co-Curricular Clubs & Mentorship", room: "Various", teacher: "Club Patrons" },
    ];

    const formattedSchedules = rawSchedules.length > 0
      ? rawSchedules.map((s) => ({
        id: s.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime ? new Date(s.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "08:00",
        endTime: s.endTime ? new Date(s.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "08:45",
        subject: s.course?.title || s.topic || "Core Subject",
        subjectCode: s.course?.code || "CBC",
        classroom: s.classroom?.name || currentClass || "Classroom",
        teacher: s.educator?.user?.name || "Assigned Teacher",
        topic: s.topic || null,
      }))
      : DAYS.flatMap((day) =>
        standardBellSchedule.map((slot, idx) => ({
          id: `template-${day}-${idx}`,
          dayOfWeek: day,
          startTime: slot.startTime,
          endTime: slot.endTime,
          subject: slot.course,
          subjectCode: `P${idx + 1}`,
          classroom: slot.room,
          teacher: slot.teacher,
          topic: slot.period,
        }))
      );

    return NextResponse.json({
      success: true,
      data: formattedSchedules,
      isTemplate: rawSchedules.length === 0,
    });
  } catch (error: any) {
    console.error("[TIMETABLE_API_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch class timetable" },
      { status: 500 }
    );
  }
}

