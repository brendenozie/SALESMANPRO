import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { findForeignLink } from "@/lib/auth/tenantRecords";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { afterwards, findCustomerContact, findLeadCompany, followOffer, leadEvent, tellCustomer } from "@/lib/properties/leads";
import { propertyPageUrl } from "@/lib/properties/links";
import { startTenancy } from "@/lib/properties/tenancies";
import { publicUnits, PropertyError, unitTypeLabel } from "@/lib/properties/units";

/** What the form starts with: the vacant units, those of this property first. */
async function options(_req: Request, context: HandlerContext) {
  const { offerId } = context.params || {};
  const companyId = context.companyId;
  if (!companyId || !isValidObjectId(offerId)) return formatResponse(false, null, "Application not found", 404);
  const offer = await prisma.offerContract.findFirst({ where: { id: offerId, companyId }, select: { propertyId: true, offerAmount: true, closureDate: true, leaseId: true } });
  if (!offer) return formatResponse(false, null, "Application not found", 404);
  const [rooms, own] = await Promise.all([
    prisma.hostelRoom.findMany({ where: { block: { companyId }, isAvailable: true }, select: { id: true, roomNumber: true, type: true, rentPerMonth: true, block: { select: { name: true } } }, orderBy: { roomNumber: "asc" }, take: 500 }),
    publicUnits(companyId, offer.propertyId),
  ]);
  const mine = new Set(own?.units.map((u) => u.id));
  const units = rooms.map((r) => ({ id: r.id, name: `${r.block.name} · ${r.roomNumber}`, type: unitTypeLabel(r.type), rent: r.rentPerMonth, ofThisProperty: mine.has(r.id) })).sort((a, b) => Number(b.ofThisProperty) - Number(a.ofThisProperty));
  return formatResponse(true, { units, rent: offer.offerAmount, moveIn: offer.closureDate, leaseId: offer.leaseId }, "Vacant units", 200);
}

/** An accepted application becomes a tenancy: resident, unit, lease and, when received, the deposit. */
async function start(req: Request, context: HandlerContext) {
  const { offerId } = context.params || {};
  const companyId = context.companyId;
  if (!companyId || !isValidObjectId(offerId)) return formatResponse(false, null, "Application not found", 404);
  const body: any = await req.json().catch(() => null);
  if (!isValidObjectId(body?.roomId) || !body.startDate || !body.endDate || body.rentAmount === undefined) return formatResponse(false, null, "Choose the unit, the dates and the rent", 400);
  if (await findForeignLink(companyId, { propertyOwner: body.ownerId })) return formatResponse(false, null, "Landlord not found", 404);
  const company = await findLeadCompany(companyId);
  if (!company) return formatResponse(false, null, "Company not found", 404);
  try {
    const { lease, offer, repeated } = await startTenancy(companyId, offerId, { ...body, currency: company.currency || "KES" });
    let activity = offer.activity;
    if (!repeated) {
      ({ activity } = await prisma.offerContract.update({ where: { id: offer.id }, select: { activity: true }, data: { activity: { push: leadEvent("STATUS", `Tenancy started under lease ${lease.leaseNumber}`, { by: context.user?.name || context.user?.email }) as any } } }));
      await followOffer(company, offer, "Closed");
      await cacheDel(`tenant:${companyId}:offers:*`).catch(() => {});
      afterwards((async () => {
        const [contact, room] = await Promise.all([
          offer.clientEmail || offer.clientPhone ? { email: offer.clientEmail, phone: offer.clientPhone } : findCustomerContact(companyId, offer.clientId),
          prisma.hostelRoom.findUnique({ where: { id: lease.roomId }, select: { roomNumber: true, block: { select: { name: true } } } }),
        ]);
        const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        const money = (n: number) => `${lease.currency} ${n.toLocaleString("en-US")}`;
        await tellCustomer({
          company, model: "offerContract", id: offer.id, key: `tenancy-${lease.id}`, name: offer.clientName, ...contact, subject: `Welcome to ${room?.block.name || offer.propertyName}`,
          text: `Welcome! Your lease ${lease.leaseNumber} for unit ${room?.roomNumber || ""} runs from ${day(lease.startDate)} to ${day(lease.endDate)}. Rent: ${money(lease.rentAmount)}, due on day ${lease.dueDay}.${lease.depositAmount > 0 ? ` Deposit: ${money(lease.depositAmount)}${body.depositReceived === true ? " (received)" : ""}.` : ""}\n\nPay rent, see your lease and report repairs here: ${propertyPageUrl(company, "profile?tab=tenancies")}`,
        });
      })());
    }
    return formatResponse(true, { lease, offerId: offer.id, repeated, activity }, repeated ? "This tenancy has already started" : "Tenancy started", repeated ? 200 : 201);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

export const GET = withApiHandler(options, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"], companyRecords: { offerId: "offerContract" } });
export const POST = withApiHandler(start, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"], companyRecords: { offerId: "offerContract" } });
