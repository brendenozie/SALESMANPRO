/**
 * lib/automotive/adminPages.ts
 *
 * What the dealership's admin pages load on the server: the people a lead can be given to, customers and vehicles.
 */
import prisma from "@/server/db/prismadb";
import { getVehicleStage, vehiclePrice, vehicleTitle } from "./vehicleStatus";

export type Option = { id: string; name: string };
export type VehicleOption = Option & { price: number; stage: string };

/** Everyone who can be assigned a lead: sales agents and staff accounts. */
export async function loadTeam(companyId: string): Promise<Option[]> {
  const [agents, staff] = await Promise.all([
    prisma.salesAgent.findMany({ where: { companyId, isActive: true, userId: { not: null } }, select: { userId: true, user: { select: { name: true, email: true } } }, take: 200 }),
    prisma.staffProfile.findMany({ where: { companyId, employmentStatus: "ACTIVE", userId: { not: null } }, select: { userId: true, jobTitle: true, user: { select: { name: true, email: true } } }, take: 200 }),
  ]);
  const team = new Map<string, Option>();
  for (const p of [...agents, ...staff]) if (p.userId && p.user && !team.has(p.userId)) team.set(p.userId, { id: p.userId, name: p.user.name || p.user.email });
  return [...team.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadCustomers(companyId: string): Promise<Option[]> {
  const people = await prisma.consumer.findMany({ where: { companyId }, select: { userId: true, user: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 300 });
  return people.filter((p) => p.user).map((p) => ({ id: p.userId, name: p.user.name || p.user.email }));
}

export async function loadVehicleOptions(companyId: string): Promise<VehicleOption[]> {
  const rows = await prisma.marketplaceListings.findMany({
    where: { companyId, itemType: "PRODUCT", status: { in: ["ACTIVE", "DRAFT"] } },
    select: { id: true, name: true, make: true, model: true, year: true, finalPrice: true, sellingPrice: true, status: true, listingMarketStatus: true, fulfillmentStatus: true, isAvailable: true },
    orderBy: { createdAt: "desc" }, take: 500,
  });
  return rows.map((v) => ({ id: v.id, name: vehicleTitle(v), price: vehiclePrice(v), stage: getVehicleStage(v) })).filter((v) => v.stage !== "SOLD");
}
