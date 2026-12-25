/** lib/school/familyAccounts.ts: the login accounts of pupils and parents a school adds. */
import { normalizeRole } from "@/lib/auth/authorization";

export class AccountInUseError extends Error {
  statusCode = 409;
}

/** Accounts with no work behind them, which may become a pupil's or a parent's. */
const PLAIN_ROLES = new Set(["USER", "CONSUMER", "CLIENT"]);

/**
 * The user account for a pupil or parent with this email address. An address in use elsewhere is never taken over: it may
 * be a teacher's, an owner's or another school's, and changing its role would lock that person out of their work.
 */
export async function familyAccount(tx: any, input: { email: string; name: string; role: "STUDENT" | "PARENT"; companyId: string; image?: string | null }) {
  const email = input.email.trim().toLowerCase();
  const taken = await tx.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    include: { Student: { select: { id: true } }, Parent: { select: { id: true, companyId: true } }, staffProfile: { select: { id: true } } },
  });
  if (!taken) {
    return tx.user.create({ data: { email, name: input.name, role: input.role, companyId: input.companyId, ...(input.image ? { image: input.image } : {}) } });
  }
  const role = normalizeRole(taken.role);
  const profiles = input.role === "STUDENT" ? taken.Student : taken.Parent;
  if (profiles.length) throw new AccountInUseError(`A ${input.role === "STUDENT" ? "student" : "parent"} profile already uses this email address.`);

  if (input.role === "PARENT") {
    // Staff may have children at the school. They keep their role, and open the parent portal with the parent code.
    if (PLAIN_ROLES.has(role) && !taken.companyId && !taken.staffProfile) {
      return tx.user.update({ where: { id: taken.id }, data: { role: "PARENT", companyId: input.companyId } });
    }
    return taken;
  }
  const free = PLAIN_ROLES.has(role) && !taken.staffProfile && !taken.Parent.length && (!taken.companyId || taken.companyId === input.companyId);
  if (!free && role !== "STUDENT") throw new AccountInUseError("This email address belongs to another account. Use the pupil's own address, or leave it empty.");
  if (taken.companyId && taken.companyId !== input.companyId) throw new AccountInUseError("This email address is registered with another school.");
  return tx.user.update({ where: { id: taken.id }, data: { role: "STUDENT", companyId: input.companyId } });
}
