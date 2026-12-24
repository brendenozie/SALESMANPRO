/**
 * lib/automotive/deals.ts
 *
 * Reservations, offers and sales of vehicles. A deal is an `OfferContract`:
 *
 *   Pending (asked for) -> Accepted (the vehicle is held) -> Closed (handed over and sold), or Rejected at any point.
 *
 * A request never takes a vehicle off sale: only staff accepting it, or recording money for it, does. The deal and
 * the vehicle change in one transaction that always writes the vehicle, so two deals for it cannot both succeed.
 */
import { randomBytes } from "crypto";
import type { OfferContract, OfferStatus, Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { afterwards, findCustomerContact, formatViewingTime, leadEvent, notifyTeam, tellCustomer, type LeadCompany } from "@/lib/properties/leads";
import { refreshVehiclePages } from "./refresh";
import { getVehicleStage, vehicleStatusFields, vehicleTitle, VEHICLE_STAGE_LABELS, type VehicleStage } from "./vehicleStatus";

export class DealError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

export const DEAL_STEPS: Record<OfferStatus, OfferStatus[]> = {
  Pending: ["Accepted", "Rejected", "Closed"],
  Accepted: ["Closed", "Rejected", "Pending"],
  Rejected: ["Pending"],
  Closed: [],
};

export const PAYMENT_KINDS = ["DEPOSIT", "BALANCE", "REFUND"] as const;
export const PAYMENT_METHODS = ["CASH", "MPESA", "BANK_TRANSFER", "CARD", "CHEQUE", "FINANCE"] as const;
export interface DealPayment { id: string; kind: (typeof PAYMENT_KINDS)[number]; amount: number; method: string; reference?: string | null; at: string; by?: string | null; requestId?: string | null }

type Money = Pick<OfferContract, "offerAmount" | "tradeInValue" | "depositAmount"> & { payments?: unknown };
const paymentsOf = (deal: Money) => (Array.isArray(deal.payments) ? (deal.payments as unknown as DealPayment[]) : []);

/** What has been paid and what is still owed. Deals from before payments were recorded have only a typed deposit. */
export function dealMoney(deal: Money) {
  const payments = paymentsOf(deal);
  const paid = payments.length
    ? payments.reduce((sum, p) => sum + (p.kind === "REFUND" ? -p.amount : p.amount), 0)
    : Number(deal.depositAmount || 0);
  return { paid, balance: Math.max(0, Number(deal.offerAmount) - Number(deal.tradeInValue || 0) - paid) };
}

export const newDealReference = (prefix = "RES") => `${prefix}-${randomBytes(4).toString("hex").toUpperCase()}`;

const VEHICLE = {
  id: true, name: true, make: true, model: true, year: true, quantity: true, productId: true, companyId: true,
  status: true, listingMarketStatus: true, fulfillmentStatus: true, isAvailable: true,
} as const;
type Tx = Prisma.TransactionClient;
type Vehicle = Prisma.marketplaceListingsGetPayload<{ select: typeof VEHICLE }>;

/** Writes the stage to the listing, and to the stock record behind it so a later catalogue sync agrees. */
async function writeStage(tx: Tx, vehicle: Vehicle, stage: VehicleStage, quantity?: number) {
  const fields = vehicleStatusFields(stage);
  await tx.marketplaceListings.update({ where: { id: vehicle.id }, data: { ...fields, ...(quantity !== undefined ? { quantity } : {}) } });
  if (vehicle.productId) {
    // A single-record write, so desktop sync sees it.
    const product = await tx.product.findFirst({ where: { id: vehicle.productId, companyId: vehicle.companyId }, select: { id: true } });
    if (product) await tx.product.update({ where: { id: product.id }, data: { isAvailable: fields.isAvailable, ...(quantity !== undefined ? { quantity } : {}) } });
  }
}

/** People waiting for a vehicle that has gone: their open offers and test drives end, and they are told why. */
async function releaseWaiting(tx: Tx, companyId: string, vehicleId: string, soldOfferId: string | null, by?: string | null) {
  const [offers, drives] = await Promise.all([
    tx.offerContract.findMany({ where: { companyId, propertyId: vehicleId, status: { in: ["Pending", "Accepted"] }, ...(soldOfferId ? { id: { not: soldOfferId } } : {}) } }),
    tx.showing.findMany({ where: { companyId, propertyId: vehicleId, status: { in: ["Requested", "Scheduled"] } } }),
  ]);
  const note = leadEvent("STATUS", "Ended because the vehicle was sold", { by });
  for (const o of offers) await tx.offerContract.update({ where: { id: o.id }, data: { status: "Rejected", activity: { push: note } } });
  for (const d of drives) await tx.showing.update({ where: { id: d.id }, data: { status: "Canceled", activity: { push: note } } });
  return { offers, drives };
}
type Waiting = Awaited<ReturnType<typeof releaseWaiting>>;

function tellWaiting(company: LeadCompany, waiting: Waiting | null) {
  for (const o of waiting?.offers || []) {
    tellDealCustomer(company, o, "sold-elsewhere", `${o.propertyName} has been sold`, `${o.propertyName} has been sold to another buyer, so we could not go ahead with your ${dealWord(o)}.${dealMoney(o).paid > 0 ? " We will contact you about the money you paid." : ""} Reply if you would like to see something similar.`);
  }
  for (const d of waiting?.drives || []) {
    if (!d.clientEmail && !d.clientPhone) continue;
    afterwards(tellCustomer({
      company, model: "showing", id: d.id, key: "sold", name: d.clientName, email: d.clientEmail, phone: d.clientPhone,
      subject: `${d.propertyName} has been sold`,
      text: `${d.propertyName} has been sold, so your test drive on ${formatViewingTime(d.dateTime)} will not go ahead. Reply if you would like to see something similar.`,
    }));
  }
}

const dealWord = (deal: { kind?: string | null }) => (deal.kind === "RESERVATION" ? "reservation" : "offer");

export function tellDealCustomer(company: LeadCompany, deal: OfferContract, key: string, subject: string, text: string) {
  afterwards((async () => {
    const contact = deal.clientEmail || deal.clientPhone ? { email: deal.clientEmail, phone: deal.clientPhone } : await findCustomerContact(company.id, deal.clientId);
    if (!contact.email && !contact.phone) return;
    await tellCustomer({ company, model: "offerContract", id: deal.id, key, name: deal.clientName, ...contact, subject, text });
  })());
}

const units = (vehicle: { quantity: number | null }) => Math.max(1, vehicle.quantity || 0);

/** Moves the vehicle to match a deal's new status. Always writes it, so simultaneous deals conflict and are retried. */
async function moveVehicle(tx: Tx, deal: OfferContract, next: OfferStatus) {
  const vehicle = await tx.marketplaceListings.findFirst({ where: { id: deal.propertyId, companyId: deal.companyId }, select: VEHICLE });
  if (!vehicle) {
    if (next === "Rejected" || next === "Pending") return { vehicle: null, sold: false };
    throw new DealError("This vehicle is no longer in your stock", 404);
  }
  const stage = getVehicleStage(vehicle);
  const others = await tx.offerContract.count({ where: { companyId: deal.companyId, propertyId: vehicle.id, status: "Accepted", id: { not: deal.id } } });
  const held = deal.status === "Accepted";

  if (next === "Accepted" || (next === "Closed" && !held)) {
    if (stage === "SOLD") throw new DealError("This vehicle has already been sold");
    if (stage !== "AVAILABLE" && stage !== "RESERVED") throw new DealError(`This vehicle is ${VEHICLE_STAGE_LABELS[stage].toLowerCase()}. Put it on sale first`);
    if (others >= units(vehicle)) throw new DealError("This vehicle is already reserved for another customer");
  }
  if (next === "Accepted") {
    await writeStage(tx, vehicle, others + 1 >= units(vehicle) ? "RESERVED" : "AVAILABLE");
  } else if (next === "Closed") {
    if (stage === "SOLD") throw new DealError("This vehicle has already been sold");
    const left = units(vehicle) - 1;
    await writeStage(tx, vehicle, left === 0 ? "SOLD" : others >= left ? "RESERVED" : "AVAILABLE", left);
    return { vehicle, sold: left === 0 };
  } else if (held && stage === "RESERVED") {
    await writeStage(tx, vehicle, others >= units(vehicle) ? "RESERVED" : "AVAILABLE");
  }
  return { vehicle, sold: false };
}

const inTransaction = <T>(work: (tx: Tx) => Promise<T>) => retryOnConflict(() => prisma.$transaction(work, { timeout: 20_000, maxWait: 10_000 }));

type Actor = { by?: string | null; allowOutstanding?: boolean };

/** Every change of a deal's status goes through here. `extra` is saved with it. */
export async function changeDealStatus(company: LeadCompany, offerId: string, next: OfferStatus, actor: Actor = {}, extra: Prisma.OfferContractUncheckedUpdateInput = {}) {
  const result = await inTransaction(async (tx) => {
    const deal = await tx.offerContract.findFirst({ where: { id: offerId, companyId: company.id } });
    if (!deal) throw new DealError("Deal not found", 404);
    if (deal.status === next) return { deal, before: deal.status, waiting: null, sold: false };
    if (!DEAL_STEPS[deal.status].includes(next)) throw new DealError(`A deal that is ${deal.status.toLowerCase()} cannot become ${next.toLowerCase()}`);
    if (next === "Closed") {
      const agreed = { ...deal, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => typeof v === "number")) } as OfferContract;
      const { balance } = dealMoney(agreed);
      const financed = (extra.financingStatus ?? deal.financingStatus) === "APPROVED";
      if (balance > 0 && !financed && !actor.allowOutstanding) {
        throw new DealError(`${(company.currency || "KES")} ${balance.toLocaleString("en-US")} is still owed. Record the payment first, or confirm that the vehicle leaves with a balance`, 422);
      }
    }
    const { sold } = await moveVehicle(tx, deal, next);
    const saved = await tx.offerContract.update({
      where: { id: deal.id },
      data: {
        ...extra,
        status: next,
        ...(next === "Closed" ? { closureDate: new Date(), handoverCompletedAt: new Date() } : {}),
        activity: { push: leadEvent("STATUS", `${{ Accepted: "Accepted. The vehicle is held", Closed: "Sold and handed over", Rejected: "Declined or cancelled", Pending: "Reopened" }[next]}`, { by: actor.by }) },
      },
    });
    const waiting = sold ? await releaseWaiting(tx, company.id, deal.propertyId, deal.id, actor.by) : null;
    return { deal: saved, before: deal.status, waiting, sold };
  });

  if (result.before !== next) {
    const { deal } = result;
    await refreshVehiclePages(company, deal.propertyId);
    const word = dealWord(deal);
    const { paid } = dealMoney(deal);
    const messages: Partial<Record<OfferStatus, [string, string]>> = {
      Accepted: [`Your ${word} is confirmed: ${deal.propertyName}`, `Your ${word} for ${deal.propertyName} is confirmed and the vehicle is being held for you.${deal.reference ? ` Reference: ${deal.reference}.` : ""} We will contact you about the next steps.`],
      Rejected: [`Your ${word} for ${deal.propertyName}`, `We could not go ahead with your ${word} for ${deal.propertyName}.${paid > 0 ? " We will contact you about the money you paid." : ""} Reply if you would like to see something else.`],
      Closed: [`Congratulations on your ${deal.propertyName}`, `Thank you for buying ${deal.propertyName} from us. Keep this message as a record of the handover, and contact us whenever it needs a service.`],
    };
    if (messages[next]) tellDealCustomer(company, deal, `${next}-${deal.updatedAt.getTime()}`, ...messages[next]!);
    tellWaiting(company, result.waiting);
  }
  return result.deal;
}

/** Money staff received or gave back. The first payment on a request also confirms it. */
export async function recordDealPayment(company: LeadCompany, offerId: string, input: { kind: DealPayment["kind"]; amount: number; method: string; reference?: string | null; requestId?: string | null; by?: string | null }) {
  const amount = Math.round(input.amount * 100) / 100;
  if (!(amount > 0)) throw new DealError("Enter an amount greater than zero", 400);
  const result = await inTransaction(async (tx) => {
    const deal = await tx.offerContract.findFirst({ where: { id: offerId, companyId: company.id } });
    if (!deal) throw new DealError("Deal not found", 404);
    const before = paymentsOf(deal);
    // The same click sent twice.
    if (input.requestId && before.some((p) => p.requestId === input.requestId)) return { deal, repeated: true, confirmed: false };
    // A deposit typed on an older deal is kept as its first payment.
    const opening: DealPayment[] = !before.length && Number(deal.depositAmount) > 0
      ? [{ id: randomBytes(6).toString("hex"), kind: "DEPOSIT", amount: Number(deal.depositAmount), method: "CASH", reference: "Entered on the deal", at: deal.createdAt.toISOString() }]
      : [];
    const { paid, balance } = dealMoney(deal);
    if (input.kind === "REFUND") {
      if (amount > paid) throw new DealError("That is more than the customer has paid", 400);
    } else {
      if (deal.status === "Rejected") throw new DealError("This deal was cancelled. Reopen it before recording a payment");
      if (amount > balance) throw new DealError(`Only ${balance.toLocaleString("en-US")} is still owed`, 400);
    }
    const confirmed = deal.status === "Pending" && input.kind !== "REFUND";
    if (confirmed) await moveVehicle(tx, deal, "Accepted");
    const entry: DealPayment = { id: randomBytes(6).toString("hex"), kind: input.kind, amount, method: input.method, reference: input.reference || null, at: new Date().toISOString(), by: input.by || null, requestId: input.requestId || null };
    const payments = [...before, ...opening, entry];
    const money = dealMoney({ ...deal, payments });
    const saved = await tx.offerContract.update({
      where: { id: deal.id },
      data: {
        payments: payments as unknown as Prisma.InputJsonValue[],
        depositAmount: money.paid,
        balanceDue: money.balance,
        ...(confirmed ? { status: "Accepted" as const } : {}),
        activity: { push: leadEvent("STATUS", `${input.kind === "REFUND" ? "Refund" : "Payment"} of ${amount.toLocaleString("en-US")} recorded (${input.method.replace("_", " ").toLowerCase()}${input.reference ? `, ${input.reference}` : ""})${confirmed ? ". The vehicle is held" : ""}`, { by: input.by }) },
      },
    });
    return { deal: saved, repeated: false, confirmed };
  });
  if (!result.repeated) {
    const { deal } = result;
    await refreshVehiclePages(company, deal.propertyId);
    const currency = company.currency || "KES";
    const { balance } = dealMoney(deal);
    const text = input.kind === "REFUND"
      ? `We have returned ${currency} ${amount.toLocaleString("en-US")} to you for ${deal.propertyName}.`
      : `We have received ${currency} ${amount.toLocaleString("en-US")} for ${deal.propertyName}.${result.confirmed ? " The vehicle is now held for you." : ""} ${balance > 0 ? `Balance: ${currency} ${balance.toLocaleString("en-US")}.` : "It is fully paid."}`;
    tellDealCustomer(company, deal, `payment-${paymentsOf(deal).at(-1)!.id}`, `${input.kind === "REFUND" ? "Refund" : "Payment received"}: ${deal.propertyName}`, text);
  }
  return result.deal;
}

/** Staff set a vehicle's stage by hand. A vehicle held or sold through a deal is released through that deal. */
export async function setVehicleStage(company: LeadCompany, vehicleId: string, stage: VehicleStage, by?: string | null) {
  const result = await inTransaction(async (tx) => {
    const vehicle = await tx.marketplaceListings.findFirst({ where: { id: vehicleId, companyId: company.id }, select: VEHICLE });
    if (!vehicle) throw new DealError("Vehicle not found", 404);
    const before = getVehicleStage(vehicle);
    const deal = await tx.offerContract.findFirst({ where: { companyId: company.id, propertyId: vehicle.id, status: "Accepted" }, select: { clientName: true } });
    if (deal && stage !== "RESERVED") throw new DealError(`${vehicleTitle(vehicle)} is held for ${deal.clientName}. Complete or cancel that deal first`);
    // Back on sale after being sold: there is a vehicle again.
    const quantity = stage === "SOLD" ? 0 : (vehicle.quantity || 0) < 1 ? 1 : undefined;
    await writeStage(tx, vehicle, stage, quantity);
    const waiting = stage === "SOLD" && before !== "SOLD" ? await releaseWaiting(tx, company.id, vehicle.id, null, by) : null;
    return { vehicle: { ...vehicle, ...vehicleStatusFields(stage), stage }, before, waiting };
  });
  await refreshVehiclePages(company, vehicleId);
  tellWaiting(company, result.waiting);
  return result;
}

/** A customer asks to reserve a vehicle. It stays on sale until staff confirm. */
export async function requestReservation(company: LeadCompany, input: {
  vehicle: { id: string; name: string; price: number };
  client: { id: string; name: string; email?: string | null; phone?: string | null };
  agent: { id: string; name: string };
  listingAgentId?: string | null;
  notes?: string | null;
}) {
  const repeat = await prisma.offerContract.findFirst({
    where: { companyId: company.id, propertyId: input.vehicle.id, clientId: input.client.id, kind: "RESERVATION", status: { in: ["Pending", "Accepted"] } },
  });
  if (repeat) return { deal: repeat, repeated: true };
  const deal = await prisma.offerContract.create({
    data: {
      companyId: company.id, propertyId: input.vehicle.id, propertyName: input.vehicle.name,
      clientId: input.client.id, clientName: input.client.name, clientEmail: input.client.email || null, clientPhone: input.client.phone || null,
      agentId: input.agent.id, agentName: input.agent.name,
      offerAmount: input.vehicle.price, balanceDue: input.vehicle.price, depositAmount: 0,
      status: "Pending", offerDate: new Date(), kind: "RESERVATION", reference: newDealReference(), notes: input.notes || null,
      activity: [leadEvent("STATUS", "Reservation requested on the website")],
    },
  });
  notifyTeam({
    company, model: "offerContract", id: deal.id, key: "new", agentId: input.listingAgentId,
    title: `Reservation request from ${deal.clientName}`, message: `${deal.propertyName} (${deal.reference}). Confirm it to hold the vehicle.`,
  });
  tellDealCustomer(company, deal, "received", `Reservation request received: ${deal.propertyName}`, `We have received your request to reserve ${deal.propertyName}. Reference: ${deal.reference}. The vehicle is not held yet: we will contact you to confirm it and agree how to pay the deposit.`);
  return { deal, repeated: false };
}
