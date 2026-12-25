/** lib/school/documentAccess.ts: who may download a pupil's or a class's papers. */
import prisma from "@/server/db/prismadb";
import { authorizeStudent, schoolStaffAccess, teacherReaches, teacherScope } from "@/lib/school/portalAccess";

type Refusal = { status: number; message: string } | null;
const FINANCE = ["finance.view", "finance.transactions"];

/** Null when the person may have the document, or when it is not a school one. */
export async function schoolDocumentRefusal(docType: string, id: string, user: any, companyId: string): Promise<Refusal> {
  if (!["STUDENT_REPORT", "STUDENT_FEE_INVOICE", "STUDENT_FEE_RECEIPT", "CLASS_BROADSHEET", "CLASS_TIMETABLE"].includes(docType)) return null;
  if (!user?.id) return { status: 401, message: "Please sign in to open this document." };
  const [first, second] = id.split(":");

  if (docType === "STUDENT_REPORT") {
    const access = await authorizeStudent(user, first);
    if (!access.ok) return { status: access.status, message: access.message };
    if (access.viewer === "STAFF") return null;
    const term = second ? await prisma.term.findFirst({ where: { id: second, companyId }, select: { lifecycleStatus: true } }) : null;
    return term && ["PUBLISHED", "CLOSED"].includes(term.lifecycleStatus) ? null : { status: 403, message: "The school has not published this term's report yet." };
  }
  if (docType === "STUDENT_FEE_INVOICE" || docType === "STUDENT_FEE_RECEIPT") {
    if (await schoolStaffAccess(user, companyId, FINANCE)) return null;
    const record = await prisma.studentFeeRecord.findUnique({ where: { id: first }, select: { studentId: true } });
    const access = await authorizeStudent(user, record?.studentId);
    return access.ok && access.viewer !== "STAFF" ? null : { status: 403, message: "You are not authorized to view this fee record." };
  }
  const staff = await schoolStaffAccess(user, companyId);
  if (docType === "CLASS_BROADSHEET") {
    if (staff && (await teacherReaches(await teacherScope(user, companyId), { classroomId: first }))) return null;
    return { status: 403, message: "Only the school's staff can open class results." };
  }
  // Timetables: anyone of the school.
  if (staff) return null;
  const mine = { where: { userId: user.id, companyId }, select: { id: true } };
  return (await prisma.student.findFirst(mine)) || (await prisma.parent.findFirst(mine)) ? null : { status: 403, message: "This timetable belongs to another school." };
}
