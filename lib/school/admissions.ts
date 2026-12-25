/** lib/school/admissions.ts: from a family's website application (an Inquiry of kind ADMISSION) to an enrolled pupil. */
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { leadEvent } from "@/lib/properties/leads";
import { AccountInUseError, familyAccount } from "@/lib/school/familyAccounts";

export interface SchoolApplication { id: string; childFirstName: string; childLastName: string; dateOfBirth?: string; level: string; previousSchool?: string; parentName: string; parentEmail: string; parentPhone: string | null }

async function findApplication(db: any, companyId: string, id: string) {
  if (!isValidObjectId(id)) return null;
  const inquiry = await db.inquiry.findFirst({ where: { id, companyId, kind: "ADMISSION" } });
  const activity = (inquiry?.activity || []) as any[];
  const details = activity.find((a) => a?.application)?.application;
  return inquiry && details ? { inquiry, details, enrolled: activity.some((a) => a?.studentId) } : null;
}

/** An application that has not been turned into a pupil yet. */
export async function openApplication(companyId: string, id: string): Promise<SchoolApplication | null> {
  const found = await findApplication(prisma, companyId, id);
  if (!found || found.enrolled) return null;
  const { inquiry, details } = found;
  return { id: inquiry.id, ...details, parentName: inquiry.clientName, parentEmail: inquiry.clientEmail, parentPhone: inquiry.clientPhone };
}

/** The school's parent record for whoever applied, made when there is none. */
export async function parentOfApplication(tx: any, companyId: string, id: string, newLoginCode: () => Promise<string>): Promise<string> {
  const found = await findApplication(tx, companyId, id);
  if (!found) throw new AccountInUseError("This application was not found.");
  if (found.enrolled) throw new AccountInUseError("This child has already been enrolled from this application.");
  const { clientEmail, clientName, clientPhone } = found.inquiry;
  const known = await tx.parent.findFirst({ where: { companyId, user: { email: { equals: clientEmail, mode: "insensitive" } } }, select: { id: true } });
  if (known) return known.id;
  const user = await familyAccount(tx, { email: clientEmail, name: clientName, role: "PARENT", companyId });
  return (await tx.parent.create({ data: { userId: user.id, companyId, phone: clientPhone, loginCode: await newLoginCode() }, select: { id: true } })).id;
}

export async function closeApplication(tx: any, companyId: string, id: string, student: { id: string; firstName: string; lastName: string; admissionNumber: string }) {
  const found = await findApplication(tx, companyId, id);
  if (!found) return;
  await tx.inquiry.update({
    where: { id },
    data: { status: "Responded", activity: { push: { ...leadEvent("STATUS", `Enrolled as ${student.firstName} ${student.lastName} (${student.admissionNumber})`), studentId: student.id } } },
  });
}
