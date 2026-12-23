import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const text = z.string().nullable();
const locationSchema = z
  .object({
    name: z.string().min(1),
    address: text,
    addressLine1: text,
    addressLine2: text,
    city: text,
    state: text,
    postalCode: text,
    zipCode: text,
    country: text,
    description: text,
    imageUrl: text,
    phone: text,
    email: text,
    capacity: z.union([z.number(), z.string(), z.null()]),
    openHours: text,
    status: z.enum(["OPEN", "CLOSED", "MAINTENANCE", "ACTIVE"]),
  })
  .partial();

/**
 * The list returns CompanyLocation ids. A Location can be shared by several companies, so only one that
 * this company alone uses may be changed or deleted.
 */
async function findLocation(companyId: string, id: string) {
  if (!isValidObjectId(id)) return null;
  const link = await prisma.companyLocation.findFirst({
    where: { companyId, OR: [{ id }, { locationId: id }] },
    select: { id: true, locationId: true },
  });
  const location = await prisma.location.findUnique({
    where: { id: link?.locationId || id },
    select: { id: true, companyId: true, CompanyLocation: { select: { companyId: true } } },
  });
  if (!location || (!link && location.companyId !== companyId)) return null;
  const exclusive =
    (!location.companyId || location.companyId === companyId) &&
    location.CompanyLocation.every((l) => l.companyId === companyId);
  return { id: location.id, linkId: link?.id, exclusive };
}

const clearCache = (companyId: string) => cacheDel(`tenant:${companyId}:locationsv2:*`).catch(() => {});

export const PUT = withApiHandler(
  async (request, { params, companyId }) => {
    const found = await findLocation(companyId!, params.id);
    if (!found) return formatResponse(false, null, "Location not found or does not belong to this company.", 404);
    const parsed = await parseJsonBody(request, locationSchema);
    if (!parsed.success) return parsed.response;
    // The location form sends `address` and `zipCode`.
    const { name, address, zipCode, addressLine1 = address, addressLine2, city, state, postalCode = zipCode, country, capacity, ...rest } = parsed.data;

    if (!found.exclusive) {
      if (!found.linkId) return formatResponse(false, null, "This location is shared with another company.", 409);
      const link = await prisma.companyLocation.update({
        where: { id: found.linkId },
        data: {
          displayName: name,
          addressLine1Override: addressLine1,
          addressLine2Override: addressLine2,
          cityOverride: city,
          stateOverride: state,
          postalCodeOverride: postalCode,
          countryOverride: country,
        },
      });
      await clearCache(companyId!);
      return formatResponse(true, link, "Location updated successfully", 200);
    }

    const location = await prisma.location.update({
      where: { id: found.id },
      data: {
        name, addressLine1, addressLine2, city, state, postalCode, country, ...rest,
        capacity: capacity === undefined ? undefined : capacity ? parseInt(String(capacity), 10) || null : null,
      },
    });
    await clearCache(companyId!);
    return formatResponse(true, location, "Location updated successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"] },
);

export const DELETE = withApiHandler(
  async (_request, { params, companyId }) => {
    const found = await findLocation(companyId!, params.id);
    if (!found) return formatResponse(false, null, "Location not found or does not belong to this company.", 404);
    if (found.linkId) await prisma.companyLocation.delete({ where: { id: found.linkId } });
    if (found.exclusive) await prisma.location.delete({ where: { id: found.id } });
    await clearCache(companyId!);
    return formatResponse(true, null, "Location deleted successfully.", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"] },
);
