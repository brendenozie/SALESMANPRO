/**
 * lib/school/register.ts: the one way to save a day's attendance, for the office and for teachers.
 * A pupil has one entry a day per classroom register, whoever saves it, and one per lesson for a lesson's register.
 */
import type { AttendanceStatus } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { sendStudentAttendanceAlert } from "@/lib/school/whatsappSchoolService";
import { notifySchoolUsers } from "@/lib/school/communication";

const STATUSES = ["PRESENT", "ABSENT", "TARDY", "EXCUSED"];
export const isAttendanceStatus = (value: unknown): value is AttendanceStatus => STATUSES.includes(String(value));

/** A calendar day, stored as midnight UTC, and the range that finds entries saved at any hour of it. */
export function registerDay(value?: string | Date | null) {
  const given = value ? new Date(value) : new Date();
  if (Number.isNaN(given.getTime())) return null;
  const day = new Date(given);
  day.setUTCHours(0, 0, 0, 0);
  return { day, range: { gte: day, lt: new Date(day.getTime() + 24 * 60 * 60 * 1000) } };
}

export interface RegisterEntry { studentId: string; status: AttendanceStatus; reason?: string | null; classroomId?: string | null; academicLevelId?: string | null }

export async function saveRegister(input: { companyId: string; recordedById: string; day: Date; entries: RegisterEntry[]; classScheduleId?: string; courseId?: string }) {
  const { companyId, recordedById, day, classScheduleId, courseId } = input;
  const range = { gte: day, lt: new Date(day.getTime() + 24 * 60 * 60 * 1000) };
  const lesson: any = classScheduleId ? { classScheduleId } : { AND: isUnset("classScheduleId") };
  const existing = new Map(
    (
      await prisma.attendanceRecord.findMany({
        where: { studentId: { in: input.entries.map((e) => e.studentId) }, date: range, ...lesson },
        orderBy: { createdAt: "asc" },
        select: { id: true, studentId: true, status: true },
      })
    ).map((r) => [r.studentId, r]),
  );
  const newlyAway: RegisterEntry[] = [];
  await Promise.all(
    input.entries.map((entry) => {
      const before = existing.get(entry.studentId);
      if ((entry.status === "ABSENT" || entry.status === "TARDY") && before?.status !== entry.status) newlyAway.push(entry);
      const data = {
        status: entry.status,
        reason: entry.reason || null,
        recordedById,
        companyId,
        ...(entry.classroomId ? { classroomId: entry.classroomId } : {}),
        ...(entry.academicLevelId ? { academicLevelId: entry.academicLevelId } : {}),
        ...(classScheduleId ? { classScheduleId } : {}),
        ...(courseId ? { courseId } : {}),
      };
      return before
        ? prisma.attendanceRecord.update({ where: { id: before.id }, data })
        // Lessons are kept apart by their time of day, because a pupil may have several on one date.
        : prisma.attendanceRecord.create({ data: { ...data, studentId: entry.studentId, date: classScheduleId ? new Date(day.getTime() + lessonOffset(classScheduleId)) : day } });
    }),
  );
  void alertParents(companyId, day, newlyAway).catch((err) => console.warn("[register alerts]", err?.message || err));
  return { saved: input.entries.length };
}

/** A fixed second of the day for each lesson, since the database allows one entry per pupil, class and exact time. */
function lessonOffset(classScheduleId: string): number {
  return (1 + (parseInt(classScheduleId.slice(-6), 16) % 86_000)) * 1000;
}

async function alertParents(companyId: string, day: Date, away: RegisterEntry[]) {
  // Only for the register of today or yesterday. Correcting an old one is not news.
  if (!away.length || Date.now() - day.getTime() > 48 * 60 * 60 * 1000) return;
  const students = await prisma.student.findMany({ where: { id: { in: away.map((a) => a.studentId) }, companyId }, select: { id: true, firstName: true, parent: { select: { userId: true } } } });
  for (const student of students) {
    const absent = away.find((a) => a.studentId === student.id)?.status === "ABSENT";
    const date = day.toISOString().slice(0, 10);
    notifySchoolUsers({
      companyId,
      userIds: [student.parent?.userId],
      title: absent ? `${student.firstName} was marked absent` : `${student.firstName} arrived late`,
      message: `Recorded in the school register on ${date}. Send the school a message if this is not right.`,
      path: "parentchildren",
      key: `register:${student.id}:${date}:${absent ? "ABSENT" : "TARDY"}`,
      severity: "WARNING",
    });
    await sendStudentAttendanceAlert(student.id, absent ? "ABSENT" : "LATE", day).catch(() => null);
  }
}
