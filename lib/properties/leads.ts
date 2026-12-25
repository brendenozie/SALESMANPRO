/**
 * lib/properties/leads.ts
 *
 * Shared by inquiries, viewings and offers: which listing and agent a lead belongs to, who may see it, who is
 * told, and the history kept on the record. Property businesses and car dealerships work leads this way
 * (`leadKind`); the endpoints also serve other verticals, which keep their simpler rules.
 */
import { randomBytes } from "crypto";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { normalizeCategory } from "@/lib/features/featureRegistry";
import { NotificationService } from "@/lib/notifications/notificationService";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { holdsEverything, type AuthorizationContext } from "@/lib/rbac";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { getVehicleStage } from "@/lib/automotive/vehicleStatus";
import { getPropertyStage, isPropertyOpen, isRental, propertyStatusFields, type PropertyStage } from "./propertyStatus";

export type LeadModel = "inquiry" | "showing" | "offerContract";
export type LeadEvent = "NOTE" | "REPLY" | "STATUS" | "ASSIGNED" | "CUSTOMER_UPDATE" | "CUSTOMER_MESSAGE" | "REQUEST" | "DOCUMENT";
const ADMIN_PAGE: Record<LeadModel, string> = { inquiry: "properties-inquiries", showing: "properties-showings", offerContract: "properties-offers" };

export const LEAD_COMPANY = { id: true, name: true, slug: true, userId: true, category: true, variant: true, currency: true, domain: true } as const;
export type LeadCompany = { id: string; name: string; slug: string | null; userId: string | null; category: string | null; variant: string | null; currency?: string | null };

export async function findLeadCompany(idOrSlug: unknown): Promise<LeadCompany | null> {
  if (typeof idOrSlug !== "string" || !idOrSlug.trim()) return null;
  return prisma.company.findFirst({
    where: isValidObjectId(idOrSlug) ? { id: idOrSlug } : { slug: idOrSlug },
    select: LEAD_COMPANY,
  }) as Promise<LeadCompany | null>;
}

export const isPropertyBusiness = (company: { category?: string | null; variant?: string | null } | null) =>
  Boolean(company && ["realestate", "propertymanagement"].includes(normalizeCategory(company.category, company.variant)));

/** How a business sells: properties, vehicles, or neither. */
export function leadKind(company: { category?: string | null; variant?: string | null } | null): "PROPERTY" | "VEHICLE" | null {
  if (isPropertyBusiness(company)) return "PROPERTY";
  return isVehicleBusiness(company) ? "VEHICLE" : null;
}

/** What each business calls the same thing, in messages to staff and customers. */
export const LEAD_WORDS = {
  PROPERTY: { visit: "viewing", Visit: "Viewing", visitOf: "viewing of" },
  VEHICLE: { visit: "test drive", Visit: "Test drive", visitOf: "test drive of" },
} as const;

/**
 * The listing a visitor is asking about, or why they cannot. Never trust the name or agent they send.
 * Questions about a reserved vehicle are welcome; test drives and reservations are not.
 */
export async function resolveLeadListing(company: LeadCompany, propertyId: unknown, use: "ASK" | "VISIT" | "BUY" = "ASK") {
  if (!isValidObjectId(propertyId as string)) return { listing: null };
  const listing = await prisma.marketplaceListings.findUnique({
    where: { id: propertyId as string },
    select: { id: true, companyId: true, name: true, sellerId: true, email: true, contactName: true, status: true, isAvailable: true, listingMarketStatus: true, fulfillmentStatus: true, listingTransactionType: true, type: true, finalPrice: true, sellingPrice: true },
  });
  const kind = leadKind(company);
  if (listing && listing.companyId !== company.id) return { listing: null, problem: { status: 404, message: kind === "VEHICLE" ? "Vehicle not found" : "Property not found" } };
  if (kind === "VEHICLE") {
    const stage = listing ? getVehicleStage(listing) : "ARCHIVED";
    if (["DRAFT", "ARCHIVED", "UNDER_INSPECTION"].includes(stage)) return { listing: null, problem: { status: 404, message: "This vehicle is no longer listed" } };
    if (stage === "SOLD") return { listing, problem: { status: 409, message: "This vehicle has been sold" } };
    if (stage === "RESERVED" && use !== "ASK") return { listing, problem: { status: 409, message: "This vehicle is reserved for another customer. Send us a question and we will tell you if it becomes available" } };
    return { listing };
  }
  if (isPropertyBusiness(company)) {
    if (!listing || ["DRAFT", "ARCHIVED"].includes(getPropertyStage(listing))) {
      return { listing: null, problem: { status: 404, message: "This property is no longer listed" } };
    }
    if (!isPropertyOpen(listing)) return { listing: null, problem: { status: 409, message: "This property is no longer available" } };
  }
  return { listing };
}

/** Someone who works for the company, by user id or by sales agent id. */
export async function findTeamMember(companyId: string, id: unknown): Promise<{ id: string; name: string } | null> {
  if (!isValidObjectId(id as string)) return null;
  const agent = await prisma.salesAgent.findFirst({
    where: { companyId, OR: [{ id: id as string }, { userId: id as string }] },
    select: { id: true, userId: true, user: { select: { name: true, email: true } } },
  });
  if (agent) return { id: agent.userId || agent.id, name: agent.user?.name || agent.user?.email || "Agent" };
  const user = await prisma.user.findFirst({
    where: { id: id as string, OR: [{ staffProfile: { is: { companyId } } }, { companyId, role: { in: ["ADMIN", "STAFF", "AGENT"] } }, { Company: { some: { id: companyId } } }] } as any,
    select: { id: true, name: true, email: true },
  });
  return user ? { id: user.id, name: user.name || user.email || "Team member" } : null;
}

/** The active agent named as the contact on a listing. */
export async function findListingAgent(companyId: string, listing: { email?: string | null; contactName?: string | null; sellerId?: string | null } | null) {
  if (!listing) return null;
  const same = (a?: string | null, b?: string | null) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());
  const agents = await prisma.salesAgent.findMany({
    where: { companyId, isActive: true, userId: { not: null } },
    select: { userId: true, user: { select: { name: true, email: true } } },
    take: 200,
  });
  const agent =
    agents.find((a) => same(a.user?.email, listing.email)) ||
    agents.find((a) => a.userId === listing.sellerId) ||
    agents.find((a) => same(a.user?.name, listing.contactName));
  return agent?.userId ? { id: agent.userId, name: agent.user?.name || agent.user?.email || "Agent" } : null;
}

type Context = { authContext?: AuthorizationContext; user?: { id?: string } };

/** Staff set up with the OWN_RECORDS scope work with the leads assigned to them and no others. */
export const seesOwnLeadsOnly = (access?: AuthorizationContext | null) =>
  Boolean(access && !holdsEverything(access) && access.accessScope === "OWN_RECORDS");

export function visibleLeads(context: Context, model: LeadModel): Record<string, string> {
  if (!seesOwnLeadsOnly(context.authContext)) return {};
  return { [model === "inquiry" ? "assignedToAgentId" : "agentId"]: context.authContext!.userId! };
}

export function leadEvent(type: LeadEvent, text: string, extra: { by?: string | null; channel?: string; status?: string } = {}) {
  return { id: randomBytes(6).toString("hex"), type, text: text.slice(0, 4000), at: new Date().toISOString(), ...extra };
}

/** Runs after the response. A gateway that is down must not lose the lead. */
export function afterwards(work: Promise<unknown>) {
  void work.catch((error) => console.warn("[LEAD_FOLLOW_UP]", error?.message || error));
}

/** Tells the owner and admins, plus the agent when there is one. */
export function notifyTeam(input: { company: LeadCompany; model: LeadModel; id: string; key: string; title: string; message: string; agentId?: string | null; onlyAgent?: boolean }) {
  const agents = input.agentId ? [input.agentId] : [];
  if (input.onlyAgent && !agents.length) return;
  const page = isPropertyBusiness(input.company) ? ADMIN_PAGE[input.model] : ADMIN_PAGE[input.model].replace("properties-", "");
  afterwards(NotificationService.publishEvent({
    eventType: "CUSTOMER_MESSAGE",
    severity: "INFO",
    scope: "STORE",
    companyId: input.company.id,
    title: input.title,
    message: input.message.slice(0, 300),
    actionUrl: `/admin/${input.company.slug || input.company.id}/${page}`,
    resourceType: "message",
    resourceId: input.id,
    recipientPolicy: { type: input.onlyAgent ? "SPECIFIC_USERS" : "COMPANY_ADMINS", userIds: agents },
    channels: ["IN_APP", "EMAIL"],
    idempotencyKey: `${input.model}:${input.id}:${input.key}`,
  } as any));
}

/** Messages the customer on the first channel that works and records what really happened. */
export async function tellCustomer(input: { company: LeadCompany; model: LeadModel; id: string; key: string; name: string; email?: string | null; phone?: string | null; subject: string; text: string }) {
  const result = await deliverToCustomer({
    companyId: input.company.id,
    phone: input.phone,
    // Ghuba fills in this address for customers who leave only a phone number. Nobody reads it.
    email: input.email?.toLowerCase().endsWith("@ghuba.shop") ? null : input.email,
    name: input.name,
    subject: input.subject,
    text: `${input.text}\n\n${input.company.name}`,
    idempotencyKey: `${input.model}:${input.id}:${input.key}`,
  });
  const entry = leadEvent("CUSTOMER_UPDATE", input.text, { channel: result.channel, status: result.status });
  await (prisma[input.model] as any).update({ where: { id: input.id }, data: { activity: { push: entry } } });
  return result;
}

/** What the customer may read of a lead's history: the messages both ways, never the staff's notes. */
export const conversationOf = (activity: unknown) =>
  (Array.isArray(activity) ? activity : [])
    .filter((e: any) => ["REPLY", "CUSTOMER_MESSAGE", "REQUEST", "DOCUMENT"].includes(e?.type))
    .map((e: any) => ({ id: e.id, text: e.text, at: e.at, from: ["CUSTOMER_MESSAGE", "DOCUMENT"].includes(e.type) ? "ME" : "BUSINESS", request: e.type === "REQUEST" }));

export const formatViewingTime = (when: Date) =>
  when.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

/** Keeps the listing in step with its offers: held while one is accepted, closed when a deal closes. */
export async function followOffer(company: LeadCompany, offer: { id: string; propertyId: string }, status: string): Promise<PropertyStage | null> {
  if (!isPropertyBusiness(company)) return null;
  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: offer.propertyId, companyId: company.id },
    select: { id: true, status: true, listingMarketStatus: true, listingTransactionType: true, type: true },
  });
  if (!listing) return null;
  const stage = getPropertyStage(listing);
  let next: PropertyStage | null = null;
  if (status === "Closed") next = isRental(listing) ? "RENTED" : "SOLD";
  else if (status === "Accepted" && stage === "AVAILABLE") next = "UNDER_OFFER";
  else if (["Rejected", "Pending"].includes(status) && stage === "UNDER_OFFER") {
    const held = await prisma.offerContract.count({ where: { companyId: company.id, propertyId: listing.id, status: "Accepted", id: { not: offer.id } } });
    if (!held) next = "AVAILABLE";
  }
  if (!next || next === stage) return null;
  // A building with several units stays listed while one is free: its units decide (lib/properties/units.ts).
  const units = await prisma.hostelRoom.count({ where: { block: { companyId: company.id, propertyId: listing.id } } });
  if (units > 1) return null;
  await prisma.marketplaceListings.update({ where: { id: listing.id }, data: propertyStatusFields(next) });
  await refreshPropertyPages(company);
  return next;
}

/** The website shows a change at once instead of when its cache runs out. */
export async function refreshPropertyPages(company: { id: string; slug?: string | null }) {
  try {
    const [{ revalidateCompanyCache }, { cacheDel }, { revalidatePath }] = await Promise.all([import("@/lib/company-fetcher"), import("@/lib/cache"), import("next/cache")]);
    if (company.slug) {
      await revalidateCompanyCache(company.slug);
      revalidatePath(`/site/${company.slug}`, "layout");
    }
    await Promise.all([cacheDel(`tenant:${company.id}:properties:*`), cacheDel(`admin:my-market-place:${company.id}:*`), cacheDel(`tenant:${company.id}:real-estate-dashboard:*`)]);
  } catch (error: any) {
    console.warn("[PROPERTY_CACHE]", error?.message || error);
  }
}

/** Contact details for a customer picked by staff: an account, or the older customer record. */
export async function findCustomerContact(companyId: string, clientId?: string | null) {
  if (!isValidObjectId(clientId as string)) return { email: null, phone: null };
  const person = { email: true, phone: true } as const;
  const user =
    (await prisma.user.findUnique({ where: { id: clientId! }, select: person })) ||
    (await prisma.client.findFirst({ where: { id: clientId!, companyId }, select: { user: { select: person } } }))?.user;
  return { email: user?.email || null, phone: user?.phone || null };
}
