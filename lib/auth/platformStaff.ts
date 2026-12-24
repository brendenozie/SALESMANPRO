import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { evaluateGlobalStorageRole, type AuthorizedStorageAdminRole } from "@/lib/auth/cloudStorageAuth";

/**
 * The person's platform role, read from the database, or null. `ADMIN` is what every store owner has, so it is not one.
 * The rule itself is `evaluateGlobalStorageRole`, which the super admin area uses too.
 */
export async function platformRoleOf(user: { id?: string | null } | null | undefined): Promise<AuthorizedStorageAdminRole | null> {
  if (!user?.id) return null;
  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { id: true, email: true, role: true, isActive: true } });
  return dbUser ? evaluateGlobalStorageRole(dbUser) : null;
}

/** Call in a page that shows figures or records of the whole platform, after `requireAdminPage` and before loading anything. */
export async function requirePlatformStaff(user: { id?: string | null } | null | undefined): Promise<AuthorizedStorageAdminRole> {
  const role = await platformRoleOf(user);
  if (!role) redirect("/unauthorized?reason=forbidden");
  return role;
}
