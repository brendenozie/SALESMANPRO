import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { findLeadCompany } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { dealMoney } from "@/lib/automotive/deals";

type Entry = { type?: string; text?: string; at?: string };
/** What the dealership told the customer. Staff notes, names and assignments stay with the dealership. */
const messages = (activity: unknown) =>
  (Array.isArray(activity) ? (activity as Entry[]) : []).filter((e) => e.type === "REPLY" || e.type === "CUSTOMER_UPDATE").map((e) => ({ text: e.text, at: e.at })).slice(-20).reverse();

/** GET /api/site/[slug]/me/automotive: the signed-in customer's own dealings with one dealership. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id as string | undefined;
    if (!userId) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    const company = await findLeadCompany((await params).slug);
    if (!company || !isVehicleBusiness(company)) return NextResponse.json({ error: "Dealership not found" }, { status: 404 });

    // Requests made before signing in are matched by email, but only once the customer has proved it is theirs.
    const account = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
    const email = account?.emailVerified && account.email ? { equals: account.email, mode: "insensitive" as const } : null;
    const consumer = await prisma.consumer.findFirst({ where: { companyId: company.id, userId }, select: { id: true } });
    const companyId = company.id;

    const [inquiries, showings, deals, quotations, serviceBookings] = await Promise.all([
      prisma.inquiry.findMany({ where: { companyId, OR: [{ consumerId: userId }, ...(email ? [{ clientEmail: email }] : [])] }, orderBy: { receivedAt: "desc" }, take: 50 }),
      prisma.showing.findMany({ where: { companyId, OR: [{ clientId: userId }, ...(email ? [{ clientEmail: email }] : [])] }, orderBy: { dateTime: "desc" }, take: 50 }),
      prisma.offerContract.findMany({ where: { companyId, OR: [{ clientId: userId }, ...(email ? [{ clientEmail: email }] : [])] }, orderBy: { offerDate: "desc" }, take: 50 }),
      prisma.quotation.findMany({
        where: { companyId, OR: [...(consumer ? [{ consumerId: consumer.id }] : []), ...(email ? [{ customerEmail: email }] : [{ id: "000000000000000000000000" }])] },
        orderBy: { issueDate: "desc" }, take: 25,
        select: { id: true, quotationNumber: true, totalAmount: true, currency: true, status: true, issueDate: true, expiryDate: true },
      }),
      prisma.serviceBooking.findMany({
        where: { companyId, OR: [...(consumer ? [{ consumerId: consumer.id }] : []), ...(email ? [{ customerEmail: email }] : [{ id: "000000000000000000000000" }])] },
        orderBy: { bookingDate: "desc" }, take: 25,
        select: { id: true, bookingReference: true, bookingDate: true, startTime: true, status: true, notes: true, totalAmount: true },
      }),
    ]);
    const leadIds = inquiries.map((i) => i.id);
    const [tradeIns, financing] = await Promise.all([
      prisma.tradeInAppraisal.findMany({ where: { companyId, inquiryId: { in: leadIds } }, select: { inquiryId: true, vehicleMake: true, vehicleModel: true, vehicleYear: true, appraisedValue: true, status: true } }),
      prisma.financingApplication.findMany({ where: { companyId, inquiryId: { in: leadIds } }, select: { inquiryId: true, requestedAmount: true, tenureMonths: true, lenderName: true, status: true } }),
    ]);

    return NextResponse.json({
      currency: company.currency || "KES",
      inquiries: inquiries.map((i) => ({
        id: i.id, kind: i.kind || "ENQUIRY", vehicleId: i.propertyId, vehicleName: i.propertyName, message: i.message, receivedAt: i.receivedAt,
        // "Read" and "Archived" are how the dealership files things.
        status: i.status === "Responded" ? "ANSWERED" : i.status === "Archived" ? "CLOSED" : "RECEIVED",
        tradeIn: tradeIns.find((t) => t.inquiryId === i.id) || null,
        financing: financing.find((f) => f.inquiryId === i.id) || null,
        messages: messages(i.activity),
      })),
      showings: showings.map((s) => ({ id: s.id, vehicleId: s.propertyId, vehicleName: s.propertyName, dateTime: s.dateTime, status: s.status, agentName: s.status === "Scheduled" ? s.agentName : null, messages: messages(s.activity) })),
      deals: deals.map((d) => {
        const { paid, balance } = dealMoney(d);
        return {
          id: d.id, kind: d.kind || "OFFER", reference: d.reference, vehicleId: d.propertyId, vehicleName: d.propertyName, amount: d.offerAmount, tradeInValue: d.tradeInValue || 0, paid, balance,
          status: d.status, date: d.offerDate, messages: messages(d.activity),
          payments: (d.payments as any[]).map((p) => ({ kind: p.kind, amount: p.amount, method: p.method, at: p.at })),
        };
      }),
      quotations,
      serviceBookings,
    });
  } catch (error) {
    console.error("[ME_AUTOMOTIVE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
