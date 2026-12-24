import { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { findLeadCompany } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { findPublicVehicle } from "@/lib/automotive/publicVehicles";

/** Vehicles a signed-in customer saved at this dealership. Kept in the account's wishlist, like other saved listings. */
async function handle(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`saved-vehicles:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return formatResponse(false, null, "Too many requests", 429);
  const userId = ((await getServerSession(authOptions))?.user as any)?.id as string | undefined;
  if (!userId) return formatResponse(false, null, "Sign in first", 401);
  const company = await findLeadCompany((await params).slug);
  if (!company || !isVehicleBusiness(company)) return formatResponse(false, null, "Dealership not found", 404);
  const mine = { wishlist: { userId }, marketplaceListings: { is: { companyId: company.id } } };

  if (req.method !== "GET") {
    const { vehicleId } = (await req.json().catch(() => ({}))) as { vehicleId?: string };
    if (!isValidObjectId(vehicleId as string)) return formatResponse(false, null, "Choose a vehicle", 400);
    if (req.method === "DELETE") {
      const items = await prisma.wishlistItem.findMany({ where: { ...mine, marketplaceListingId: vehicleId }, select: { id: true } });
      for (const item of items) await prisma.wishlistItem.delete({ where: { id: item.id } });
    } else {
      if (!(await findPublicVehicle(company.id, vehicleId!))) return formatResponse(false, null, "Vehicle not found", 404);
      if (!(await prisma.wishlistItem.findFirst({ where: { ...mine, marketplaceListingId: vehicleId }, select: { id: true } }))) {
        const list = (await prisma.wishlist.findFirst({ where: { userId }, select: { id: true } })) || (await prisma.wishlist.create({ data: { userId, name: "Saved" }, select: { id: true } }));
        await prisma.wishlistItem.create({ data: { wishlistId: list.id, marketplaceListingId: vehicleId } });
      }
    }
  }
  const saved = await prisma.wishlistItem.findMany({ where: mine, select: { marketplaceListingId: true }, orderBy: { addedAt: "desc" }, take: 50 });
  return formatResponse(true, { ids: saved.map((s) => s.marketplaceListingId) }, "OK", 200);
}
export { handle as GET, handle as POST, handle as DELETE };
