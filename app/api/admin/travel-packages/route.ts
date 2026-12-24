import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { answerError } from "@/lib/travel/adminBookings";
import { clearTravelCaches, packageFields, packageProblem, packageSlug } from "@/lib/travel/packages";

const LINKS = { destinationIds: "destination" };

async function handleGET(_request: Request, context: HandlerContext) {
  try {
    const [packages, places] = await Promise.all([prisma.tourPackage.findMany({
      where: { companyId: context.companyId! },
      take: 200,
      include: { departures: { orderBy: { departureDate: "asc" } }, _count: { select: { Booking: true } } },
      orderBy: { createdAt: "desc" },
    }), prisma.destination.findMany({ where: { companyId: context.companyId! }, take: 500 })]);
    return formatResponse(true, packages.map(({ _count, ...p }) => ({ ...p, destinations: places.filter((d) => d.tourPackageId === p.id || p.destinationIds.includes(d.id)), bookingsCount: _count.Booking })));
  } catch (error) {
    return answerError(error, "[TRAVEL_PACKAGES_GET]");
  }
}

const newPackage = packageFields.required({ name: true, description: true, duration: true, price: true, imageUrl: true });

async function handlePOST(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  try {
    const parsed = await parseJsonBody(request, newPackage);
    if (!parsed.success) return parsed.response;
    const problem = packageProblem(parsed.data);
    if (problem) return formatResponse(false, null, problem, 400);
    const { destinationIds = [], supplierCost, itinerary, seasonalPricing, groupDiscounts, currency, ...data } = parsed.data;
    const company = currency ? null : await prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } });
    const slug = await packageSlug(companyId, data.name);
    const created = await prisma.$transaction(async (tx) => {
      const pkg = await tx.tourPackage.create({
        data: {
          ...data, companyId, slug, destinationIds, supplierCost: supplierCost ?? 0, currency: currency || company?.currency || "KES",
          ...(itinerary ? { itinerary: itinerary as any } : {}), ...(seasonalPricing ? { seasonalPricing: seasonalPricing as any } : {}), ...(groupDiscounts ? { groupDiscounts: groupDiscounts as any } : {}),
        },
      });
      if (destinationIds.length) await tx.destination.updateMany({ where: { id: { in: destinationIds }, companyId }, data: { tourPackageId: pkg.id } });
      return tx.tourPackage.findUniqueOrThrow({ where: { id: pkg.id }, include: { destinations: true, departures: true } });
    });
    await clearTravelCaches(companyId);
    return formatResponse(true, created, "Package created", 201);
  } catch (error) {
    return answerError(error, "[TRAVEL_PACKAGES_POST]");
  }
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"] });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: LINKS });
