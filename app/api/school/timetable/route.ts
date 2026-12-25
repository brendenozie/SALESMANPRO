import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { schoolStaffAccess } from "@/lib/school/portalAccess";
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

    // Anyone of this school: its staff, and the pupils and parents linked to it.
    const mine = { where: { userId: auth.user.id, companyId }, select: { id: true } };
    const belongs =
      isValidObjectId(companyId) &&
      ((await schoolStaffAccess(auth.user, companyId)) || (await prisma.student.findFirst(mine)) || (await prisma.parent.findFirst(mine)));
    if (!belongs) {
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
      const named = await prisma.classroom.findMany({ where: { companyId, name: { equals: currentClass, mode: "insensitive" } }, select: { id: true } });
      // A class nobody has set up has no lessons. Never show the whole school's instead.
      whereClause.classroomId = { in: named.map((c) => c.id) };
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

    // Lesson times are a time of day kept in UTC, so they are read back in UTC wherever the server runs.
    const timeOf = (value?: Date | null) => (value ? new Date(value).toISOString().slice(11, 16) : "");
    const formattedSchedules = rawSchedules.map((s) => ({
      id: s.id,
      dayOfWeek: s.dayOfWeek,
      startTime: timeOf(s.startTime),
      endTime: timeOf(s.endTime),
      subject: s.course?.title || s.topic || "Lesson",
      subjectCode: s.course?.code || "",
      classroom: s.classroom?.name || currentClass || "",
      teacher: s.educator?.user?.name || "Not assigned yet",
      topic: s.topic || null,
    }));

    return NextResponse.json({
      success: true,
      data: formattedSchedules,
    });
  } catch (error: any) {
    console.error("[TIMETABLE_API_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch class timetable" },
      { status: 500 }
    );
  }
}

