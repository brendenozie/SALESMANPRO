/**
 * lib/school/communication.ts: messages between a family and the school, and the notices both sides receive.
 *
 * A parent's message about a child opens a Conversation with the child's teachers, so staff read and answer it on their
 * ordinary Messages page. Notices go through NotificationService, which refuses to send the same key twice.
 */
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { NotificationService } from "@/lib/notifications/notificationService";

const uniqueIds = (ids: Array<string | null | undefined>) => Array.from(new Set(ids.filter((id): id is string => Boolean(id))));

/** Never holds up or undoes the change it reports. */
export function notifySchoolUsers(input: { companyId: string; userIds: Array<string | null | undefined>; title: string; message: string; path: string; key: string; type?: string; resourceId?: string; severity?: "INFO" | "WARNING" }) {
  const userIds = uniqueIds(input.userIds);
  if (!userIds.length) return;
  void (async () => {
    const school = await prisma.company.findUnique({ where: { id: input.companyId }, select: { slug: true } });
    await NotificationService.publishEvent({
      eventType: input.type || "STORE_ANNOUNCEMENT",
      severity: input.severity || "INFO",
      scope: "STORE",
      companyId: input.companyId,
      title: input.title,
      message: input.message.slice(0, 500),
      actionUrl: `/admin/${school?.slug}/${input.path}`,
      resourceType: "school",
      resourceId: input.resourceId,
      recipientPolicy: { type: "SPECIFIC_USERS", userIds },
      channels: ["IN_APP"],
      idempotencyKey: input.key,
    } as any);
  })().catch((err: any) => console.warn("[schoolNotice]", err?.message || err));
}

/** The people who run the school: owner, administrators and head teachers. */
export async function schoolLeaderIds(companyId: string): Promise<string[]> {
  const [company, admins, heads] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { userId: true } }),
    prisma.user.findMany({ where: { companyId, role: { in: ["ADMIN", "HEADTEACHER"] }, isActive: true }, select: { id: true } }),
    prisma.headTeacher.findMany({ where: { companyId }, select: { userId: true } }),
  ]);
  return uniqueIds([company?.userId, ...admins.map((a) => a.id), ...heads.map((h) => h.userId)]);
}

/** Active teachers of a pupil's classroom or, when none is assigned to it, of their level. */
export async function teachersOfStudent(studentId: string, companyId: string) {
  const placement = await prisma.studentAcademicLevel.findFirst({
    where: { studentId, student: { companyId } },
    orderBy: { assignedAt: "desc" },
    select: { academicLevelId: true, classRoomId: true },
  });
  if (!placement) return [];
  const find = (where: any) =>
    prisma.educatorAcademicLevelAssignment.findMany({
      where: { ...where, educator: { companyId, status: "ACTIVE" } },
      select: { roleInLevel: true, educator: { select: { id: true, userId: true, specialty: true, user: { select: { name: true } } } } },
    });
  const inRoom = placement.classRoomId ? await find({ classRoomId: placement.classRoomId }) : [];
  const rows = inRoom.length ? inRoom : await find({ academicLevelId: placement.academicLevelId });
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    if (!r.educator.userId || seen.has(r.educator.userId)) return [];
    seen.add(r.educator.userId);
    return [{ userId: r.educator.userId, educatorId: r.educator.id, name: r.educator.user?.name || "Teacher", role: r.roleInLevel || r.educator.specialty || "Class Teacher" }];
  });
}

// The admission number is unique across all schools, so the title names exactly one pupil.
const threadTitle = (student: { firstName: string; lastName: string; admissionNumber: string }) =>
  `Parent message: ${student.firstName} ${student.lastName} (${student.admissionNumber})`;
const isFamilyThread = (title?: string | null) => Boolean(title?.startsWith("Parent message: "));

async function threadOf(companyId: string, parentUserId: string, admissionNumber: string) {
  // MongoDB filters read brackets as a pattern, so the number is compared here.
  const threads = await prisma.conversation.findMany({
    where: { companyId, title: { startsWith: "Parent message: " }, participants: { some: { userId: parentUserId } } },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, participants: { select: { userId: true } } },
  });
  return threads.find((t) => t.title?.endsWith(`(${admissionNumber})`)) || null;
}

export interface FamilyMessage { id: string; senderName: string; senderRole: "PARENT" | "SCHOOL"; message: string; createdAt: Date | null }

/** The messages about one pupil between their parent and the school, newest first. */
export async function readFamilyThread(companyId: string, studentId: string, options: { markReadFor?: string } = {}): Promise<FamilyMessage[]> {
  const student = await prisma.student.findFirst({
    where: { id: studentId, companyId },
    select: { admissionNumber: true, parent: { select: { userId: true } } },
  });
  if (!student) return [];
  const parentUserId = student.parent?.userId;
  const thread = parentUserId ? await threadOf(companyId, parentUserId, student.admissionNumber) : null;
  if (!thread) return [];
  const messages = await prisma.message.findMany({ where: { conversationId: thread.id }, orderBy: { createdAt: "desc" }, take: 100, include: { sender: { select: { name: true } } } });
  if (options.markReadFor) {
    await prisma.conversationParticipant.updateMany({ where: { conversationId: thread.id, userId: options.markReadFor }, data: { unreadCount: 0 } });
  }
  return messages.map((m) => ({
    id: m.id,
    senderName: m.sender?.name || (m.senderId === parentUserId ? "Parent" : "School"),
    senderRole: m.senderId === parentUserId ? ("PARENT" as const) : ("SCHOOL" as const),
    message: m.content,
    createdAt: m.createdAt,
  }));
}

/**
 * Adds a message about a pupil. The thread is the parent's with the pupil's teachers; without an assigned teacher it goes
 * to the people who run the school, so that somebody always receives it.
 */
export async function sendFamilyMessage(input: { companyId: string; studentId: string; senderUserId: string; message: string }): Promise<FamilyMessage> {
  const { companyId, studentId, senderUserId } = input;
  const student = await prisma.student.findFirst({
    where: { id: studentId, companyId },
    select: { firstName: true, lastName: true, admissionNumber: true, parent: { select: { userId: true } } },
  });
  const parentUserId = student?.parent?.userId;
  if (!student || !parentUserId) throw Object.assign(new Error("This pupil has no parent account to write to yet."), { statusCode: 400 });

  const fromParent = senderUserId === parentUserId;
  const teachers = await teachersOfStudent(studentId, companyId);
  const staff = teachers.length ? teachers.map((t) => t.userId) : await schoolLeaderIds(companyId);
  let thread = await threadOf(companyId, parentUserId, student.admissionNumber);
  const wanted = uniqueIds([parentUserId, senderUserId, ...staff]);
  if (!thread) {
    thread = await prisma.conversation.create({
      data: { companyId, title: threadTitle(student), participants: { create: wanted.map((userId) => ({ userId })) } },
      select: { id: true, title: true, participants: { select: { userId: true } } },
    });
  } else {
    // A pupil may have moved class since the thread began.
    const present = new Set(thread.participants.map((p) => p.userId));
    for (const userId of wanted.filter((id) => !present.has(id))) {
      await prisma.conversationParticipant.create({ data: { conversationId: thread.id, userId } });
    }
  }

  const saved = await prisma.message.create({
    data: { conversationId: thread.id, senderId: senderUserId, content: input.message.trim(), attachmentUrls: [], readBy: [{ channel: "PLATFORM" }] },
    include: { sender: { select: { name: true } } },
  });
  await prisma.conversation.update({ where: { id: thread.id }, data: { lastMessageAt: saved.createdAt } });
  await prisma.conversationParticipant.updateMany({ where: { conversationId: thread.id, userId: { not: senderUserId }, isDeleted: false }, data: { unreadCount: { increment: 1 } } });
  await cacheDel(`admin:conversations:${companyId}:*`).catch(() => {});
  await cacheDel(`admin:messages:${thread.id}:*`).catch(() => {});

  const about = `${student.firstName} ${student.lastName}`.trim();
  const name = saved.sender?.name || (fromParent ? "A parent" : "The school");
  if (fromParent) {
    notifySchoolUsers({ companyId, userIds: staff.filter((id) => id !== senderUserId), title: `Message from ${name} about ${about}`, message: saved.content, path: "messages", key: `family-message:${saved.id}`, type: "CUSTOMER_MESSAGE", resourceId: thread.id });
  } else {
    notifySchoolUsers({ companyId, userIds: [parentUserId], title: `Message from ${name} about ${about}`, message: saved.content, path: "parentmessages", key: `family-message:${saved.id}`, type: "CUSTOMER_MESSAGE", resourceId: thread.id });
  }
  return { id: saved.id, senderName: name, senderRole: fromParent ? "PARENT" : "SCHOOL", message: saved.content, createdAt: saved.createdAt };
}

/** Tells the parent when staff answer from the Messages page. Does nothing for other conversations. */
export async function notifyFamilyOfReply(input: { conversationId: string; messageId: string; senderId: string; content: string }) {
  const thread = await prisma.conversation.findUnique({ where: { id: input.conversationId }, select: { title: true, companyId: true, participants: { select: { userId: true } } } });
  if (!thread || !isFamilyThread(thread.title)) return;
  const parents = await prisma.parent.findMany({ where: { companyId: thread.companyId, userId: { in: thread.participants.map((p) => p.userId) } }, select: { userId: true } });
  const sender = await prisma.user.findUnique({ where: { id: input.senderId }, select: { name: true } });
  notifySchoolUsers({
    companyId: thread.companyId,
    userIds: parents.map((p) => p.userId).filter((id) => id !== input.senderId),
    title: `Reply from ${sender?.name || "the school"}`,
    message: input.content,
    path: "parentmessages",
    key: `family-message:${input.messageId}`,
    type: "CUSTOMER_MESSAGE",
    resourceId: input.conversationId,
  });
}

const familyOf = (students: Array<{ userId: string | null; parent: { userId: string | null } | null }>) => ({
  pupils: uniqueIds(students.map((s) => s.userId)),
  parents: uniqueIds(students.map((s) => s.parent?.userId)),
});

/** Tells the people an announcement is meant for, once, when it is live. */
export async function announceToSchool(announcementId: string) {
  const a = await prisma.announcement.findUnique({ where: { id: announcementId } });
  if (!a || a.status !== "PUBLISHED" || a.publishedAt.getTime() > Date.now() || (a.expiresAt && a.expiresAt.getTime() <= Date.now())) return;
  const { companyId } = a;
  const studentWhere: any =
    a.audience === "ACADEMIC_LEVEL" ? { StudentAcademicLevel: { some: { academicLevelId: { in: a.targetAcademicLevelIds } } } }
    : a.audience === "COURSE" ? { enrolledCourses: { some: { courseId: { in: a.targetCourseIds } } } }
    : a.audience === "STUDENT" && a.targetStudentIds.length ? { id: { in: a.targetStudentIds } }
    : {};
  const [students, parents, educators] = await Promise.all([
    ["ALL", "ACADEMIC_LEVEL", "COURSE", "STUDENT"].includes(a.audience)
      ? prisma.student.findMany({ where: { companyId, ...studentWhere }, select: { userId: true, parent: { select: { userId: true } } } })
      : Promise.resolve([]),
    ["ALL", "PARENT"].includes(a.audience)
      ? prisma.parent.findMany({ where: { companyId, ...(a.audience === "PARENT" && a.targetParentIds.length ? { id: { in: a.targetParentIds } } : {}) }, select: { userId: true } })
      : Promise.resolve([]),
    ["ALL", "STAFF", "EDUCATOR", "ACADEMIC_LEVEL", "DEPARTMENT"].includes(a.audience)
      ? prisma.educator.findMany({
          where: {
            companyId,
            status: "ACTIVE",
            ...(a.audience === "EDUCATOR" && a.targetEducatorIds.length ? { id: { in: a.targetEducatorIds } } : {}),
            ...(a.audience === "DEPARTMENT" ? { departmentId: { in: a.targetDepartmentIds } } : {}),
            ...(a.audience === "ACADEMIC_LEVEL" ? { academicLevelAssignments: { some: { academicLevelId: { in: a.targetAcademicLevelIds } } } } : {}),
          },
          select: { userId: true },
        })
      : Promise.resolve([]),
  ]);
  const family = familyOf(students);
  const base = { companyId, title: a.title, message: a.summary || a.content || a.title, resourceId: a.id, severity: a.type === "ALERT" ? ("WARNING" as const) : ("INFO" as const) };
  notifySchoolUsers({ ...base, userIds: family.pupils, path: "studentmessages", key: `announcement:${a.id}:students` });
  notifySchoolUsers({ ...base, userIds: [...family.parents, ...parents.map((p) => p.userId)], path: "parentmessages", key: `announcement:${a.id}:parents` });
  notifySchoolUsers({ ...base, userIds: educators.map((e) => e.userId).filter((id) => id !== a.authorId), path: "notifications", key: `announcement:${a.id}:staff` });
}

/** Tells pupils and parents that results can be read. */
export async function announceResults(companyId: string, input: { studentIds: string[]; title: string; message: string; key: string }) {
  if (!input.studentIds.length) return;
  const family = familyOf(await prisma.student.findMany({ where: { companyId, id: { in: input.studentIds } }, select: { userId: true, parent: { select: { userId: true } } } }));
  const base = { companyId, title: input.title, message: input.message };
  notifySchoolUsers({ ...base, userIds: family.pupils, path: "studentgrades", key: `${input.key}:students` });
  notifySchoolUsers({ ...base, userIds: family.parents, path: "parentgrades", key: `${input.key}:parents` });
}

/** Tells the office and the pupil's parent that a school fee payment has arrived. */
export async function announceFeePayment(input: { companyId?: string | null; studentId: string; title: string; message: string; receipt: string }) {
  if (!input.companyId) return;
  const student = await prisma.student.findFirst({ where: { id: input.studentId, companyId: input.companyId }, select: { parent: { select: { userId: true } } } });
  notifySchoolUsers({ companyId: input.companyId, userIds: [student?.parent?.userId], title: input.title, message: input.message, path: "parent-portal", key: `school_fee_parent_${input.receipt}`, type: "PAYMENT_COMPLETED", resourceId: input.receipt });
}
