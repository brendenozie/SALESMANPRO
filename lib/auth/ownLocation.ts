/**
 * lib/auth/ownLocation.ts
 *
 * A Location is either a shared place (a city or country many stores link to) or one store's own branch.
 * Only a store's own may be changed or deleted by that store. The platform team manages the shared ones.
 */
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { ownsRecords } from "@/lib/auth/tenantRecords";

export async function isOwnLocation(companyId: string | null | undefined, id: string): Promise<boolean> {
  if (!companyId || !isValidObjectId(id)) return false;
  const location = await prisma.location.findUnique({
    where: { id },
    select: { companyId: true, createdBy: true, CompanyLocation: { select: { companyId: true } }, _count: { select: { children: true } } },
  });
  if (!location || location.CompanyLocation.some((link) => link.companyId !== companyId)) return false;
  if (location.companyId) return location.companyId === companyId;
  // Places with others under them are part of the shared list.
  if (location._count.children > 0) return false;
  // Branches saved before `companyId` was filled in: linked by this store alone, or created by its people.
  if (location.CompanyLocation.length > 0) return true;
  return Boolean(location.createdBy) && (await ownsRecords(companyId, "user", location.createdBy));
}
