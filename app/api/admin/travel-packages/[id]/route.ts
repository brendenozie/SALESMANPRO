import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { answerError } from "@/lib/travel/adminBookings";
import { clearTravelCaches, packageFields, packageProblem, packageSlug } from "@/lib/travel/packages";

const LINKS = { id: "tourPackage", destinationIds: "destination" };
const missing = () => formatResponse(false, null, "Package not found", 404);
const INCLUDE = { destinations: true, departures: { orderBy: { departureDate: "asc" as const } } };

async function handleGET(_request: Request, context: HandlerContext) {
  const id = context.params?.id;
  try {
    if (!isValidObjectId(id)) return missing();
    const pkg = await prisma.tourPackage.findFirst({ where: { id, companyId: context.companyId! }, include: INCLUDE });
    return pkg ? formatResponse(true, pkg) : missing();
  } catch (error) {
    return answerError(error, "[TRAVEL_PACKAGE_GET]");
  }
}

async function handlePUT(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  const id = context.params?.id;
  try {
    if (!isValidObjectId(id)) return missing();
    const parsed = await parseJsonBody(request, packageFields);
    if (!parsed.success) return parsed.response;
    const existing = await prisma.tourPackage.findFirst({ where: { id, companyId } });
    if (!existing) return missing();
    const problem = packageProblem({ ...existing, ...parsed.data });
    if (problem) return formatResponse(false, null, problem, 400);
    const { destinationIds, supplierCost, ...data } = parsed.data;
    // The address changes only with the name, so links people have shared keep working.
    const slug = data.name && data.name !== existing.name ? await packageSlug(companyId, data.name, id) : undefined;
    const updated = await prisma.$transaction(async (tx) => {
      if (destinationIds) {
        await tx.destination.updateMany({ where: { tourPackageId: id, companyId, id: { notIn: destinationIds } }, data: { tourPackageId: null } });
        if (destinationIds.length) await tx.destination.updateMany({ where: { id: { in: destinationIds }, companyId }, data: { tourPackageId: id } });
      }
      return tx.tourPackage.update({
        where: { id },
        data: { ...(data as any), ...(slug ? { slug } : {}), ...(supplierCost !== undefined ? { supplierCost: supplierCost ?? 0 } : {}), ...(destinationIds ? { destinationIds } : {}) },
        include: INCLUDE,
      });
    });
    await clearTravelCaches(companyId);
    return formatResponse(true, updated, "Package saved");
  } catch (error) {
    return answerError(error, "[TRAVEL_PACKAGE_PUT]");
  }
}

async function handleDELETE(_request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  const id = context.params?.id;
  try {
    if (!isValidObjectId(id) || !(await prisma.tourPackage.findFirst({ where: { id, companyId }, select: { id: true } }))) return missing();
    // Deleting it would also delete its departures and reviews, and leave bookings without a trip.
    if (await prisma.booking.count({ where: { tourPackageId: id, companyId } })) {
      return formatResponse(false, null, "People have booked this package, so it must stay on record. Archive it instead to take it off your website.", 409);
    }
    await prisma.$transaction(async (tx) => {
      await tx.destination.updateMany({ where: { tourPackageId: id, companyId }, data: { tourPackageId: null } });
      await tx.tourPackage.delete({ where: { id } });
    });
    await clearTravelCaches(companyId);
    return formatResponse(true, null, "Package deleted");
  } catch (error) {
    return answerError(error, "[TRAVEL_PACKAGE_DELETE]");
  }
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: LINKS });
export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: LINKS });
export const DELETE = withApiHandler(handleDELETE, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: LINKS });
