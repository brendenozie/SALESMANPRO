/**
 * lib/automotive/requests.ts
 *
 * Requests a visitor makes to a dealership beyond a question or a test drive: a trade-in valuation and financing.
 * Each is kept in its own queue and as an `Inquiry`, so it is assigned, answered and followed up like any other.
 */
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { afterwards, findListingAgent, leadEvent, notifyTeam, tellCustomer, type LeadCompany } from "@/lib/properties/leads";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { cacheDel } from "@/lib/cache";

const person = {
  name: z.string().trim().min(1, "Enter your name").max(150),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  phone: z.string().trim().min(7, "Enter your phone number").max(40),
  vehicleId: z.string().max(60).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  /** Hidden on the page. Only a bot fills it in. */
  website: z.string().max(500).optional().nullable(),
};
const thisYear = new Date().getFullYear();

export const vehicleRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("TRADE_IN"), ...person,
    make: z.string().trim().min(1, "Enter the make of your vehicle").max(80),
    model: z.string().trim().min(1, "Enter the model of your vehicle").max(80),
    year: z.coerce.number().int().min(1950, "Check the year").max(thisYear + 1, "Check the year").optional().nullable(),
    registrationNo: z.string().trim().max(40).optional().nullable(),
    mileageKm: z.coerce.number().int().min(0).max(5_000_000).optional().nullable(),
    condition: z.enum(["Excellent", "Good", "Fair", "Poor"]).optional().nullable(),
  }),
  z.object({
    type: z.literal("FINANCING"), ...person,
    amount: z.coerce.number().positive("Enter the amount you would like to borrow").max(1e12),
    deposit: z.coerce.number().min(0).max(1e12).default(0),
    months: z.coerce.number().int().min(3).max(120).default(36),
  }),
]);
export type VehicleRequest = z.infer<typeof vehicleRequestSchema>;

const REPEAT_WINDOW_MS = 10 * 60 * 1000;

export async function createVehicleRequest(company: LeadCompany, input: VehicleRequest, listing: Awaited<ReturnType<typeof import("@/lib/properties/leads").resolveLeadListing>>["listing"], userId?: string | null) {
  const money = (n: number) => `${company.currency || "KES"} ${n.toLocaleString("en-US")}`;
  const own = input.type === "TRADE_IN" ? [input.year, input.make, input.model].filter(Boolean).join(" ") : "";
  const summary = input.type === "TRADE_IN"
    ? `Trade-in: ${own}${input.registrationNo ? ` (${input.registrationNo})` : ""}${input.mileageKm ? `, ${input.mileageKm.toLocaleString("en-US")} km` : ""}${input.condition ? `, ${input.condition.toLowerCase()} condition` : ""}.`
    : `Financing: ${money(input.amount)} over ${input.months} months, deposit ${money(input.deposit)}.`;
  const message = input.notes ? `${summary}\n${input.notes}` : summary;

  const repeat = await prisma.inquiry.findFirst({
    where: { companyId: company.id, clientEmail: input.email, message, receivedAt: { gte: new Date(Date.now() - REPEAT_WINDOW_MS) } },
    select: { id: true },
  });
  if (repeat) return { id: repeat.id, repeated: true };

  const agent = await findListingAgent(company.id, listing);
  const inquiry = await prisma.$transaction(async (tx) => {
    const lead = await tx.inquiry.create({
      data: {
        companyId: company.id, kind: input.type, clientName: input.name, clientEmail: input.email, clientPhone: input.phone, message, status: "New",
        ...(userId ? { consumerId: userId } : {}),
        ...(listing ? { propertyId: listing.id, propertyName: listing.name } : {}),
        ...(agent ? { assignedToAgentId: agent.id, assignedToAgentName: agent.name } : {}),
      },
    });
    const link = { companyId: company.id, inquiryId: lead.id, listingId: listing?.id || null, notes: input.notes || null };
    if (input.type === "TRADE_IN") {
      await tx.tradeInAppraisal.create({
        data: {
          ...link, clientName: input.name, clientPhone: input.phone, clientEmail: input.email, vehicleMake: input.make, vehicleModel: input.model,
          vehicleYear: input.year ?? null, registrationNo: input.registrationNo || null, mileageKm: input.mileageKm ?? null, condition: input.condition || null, status: "PENDING",
        },
      });
    } else {
      await tx.financingApplication.create({
        data: {
          ...link, applicantName: input.name, applicantPhone: input.phone, applicantEmail: input.email,
          requestedAmount: input.amount, depositAmount: input.deposit, tenureMonths: input.months, status: "SUBMITTED",
        },
      });
    }
    return lead;
  });
  await cacheDel(`tenant:${company.id}:inquiries:*`).catch(() => {});

  const what = input.type === "TRADE_IN" ? "trade-in request" : "financing request";
  notifyTeam({ company, model: "inquiry", id: inquiry.id, key: "new", agentId: agent?.id, title: `New ${what} from ${input.name}`, message });
  afterwards(tellCustomer({
    company, model: "inquiry", id: inquiry.id, key: "received", name: input.name, email: input.email, phone: input.phone,
    subject: `We received your ${what}`,
    text: input.type === "TRADE_IN"
      ? `Thank you. We have received your request to value your ${own}${listing ? ` towards ${listing.name}` : ""}. We will contact you with an estimate or to arrange an inspection.`
      : `Thank you. We have received your financing request for ${money(input.amount)}${listing ? ` towards ${listing.name}` : ""}. This is not a credit approval. We will contact you about the next steps.`,
  }));
  return { id: inquiry.id, repeated: false };
}

/** Tells the customer what became of a trade-in or financing request, and keeps it on their enquiry. */
export async function tellRequestOutcome(company: LeadCompany, request: { inquiryId?: string | null; name: string; email?: string | null; phone?: string | null }, input: { key: string; subject: string; text: string; staffNote: string; by?: string | null }) {
  if (!isValidObjectId(request.inquiryId as string)) return;
  const lead = await prisma.inquiry.findFirst({ where: { id: request.inquiryId!, companyId: company.id }, select: { id: true, clientEmail: true, clientPhone: true } });
  if (!lead) return;
  await prisma.inquiry.update({ where: { id: lead.id }, data: { status: "Responded", activity: { push: leadEvent("STATUS", input.staffNote, { by: input.by }) } } });
  await cacheDel(`tenant:${company.id}:inquiries:*`).catch(() => {});
  afterwards(tellCustomer({ company, model: "inquiry", id: lead.id, key: input.key, name: request.name, email: request.email || lead.clientEmail, phone: request.phone || lead.clientPhone, subject: input.subject, text: input.text }));
}

/** The customer account a deal belongs to: the signed-in visitor, or one kept for the email they gave. */
export async function resolveBuyer(input: { userId?: string | null; name: string; email: string }) {
  if (input.userId && isValidObjectId(input.userId)) return input.userId;
  const known = await prisma.user.findFirst({ where: { email: input.email }, select: { id: true } });
  if (known) return known.id;
  return (await prisma.user.create({ data: { email: input.email, name: input.name, role: "CONSUMER" }, select: { id: true } })).id;
}

/** Who answers for a deal: the agent on the listing, otherwise the owner until a manager assigns someone. */
export async function resolveDealAgent(company: LeadCompany, listing: Parameters<typeof findListingAgent>[1]) {
  const agent = await findListingAgent(company.id, listing);
  if (agent) return { agent, listed: agent.id };
  const owner = company.userId ? await prisma.user.findUnique({ where: { id: company.userId }, select: { id: true, name: true } }) : null;
  const person = owner || (await prisma.user.findFirst({ where: { companyId: company.id, role: "ADMIN" }, select: { id: true, name: true } }));
  return person ? { agent: { id: person.id, name: person.name || company.name }, listed: null } : null;
}
