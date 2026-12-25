import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { balanceOf, checkPropertyPayment, findBill, onlineMethods, startPropertyPayment, type PropertyBill } from "@/lib/properties/payments";
import { PropertyError } from "@/lib/properties/units";

/**
 * Paying a rent invoice or a short stay. Nothing here marks a bill paid: `lib/properties/payments.ts` does, once the
 * gateway has confirmed the payment that was started for that very bill.
 */
type Context = { params: Promise<{ slug: string }> | { slug: string } };
const kind = z.enum(["RENT_INVOICE", "BOOKING"]);
const id = z.string().refine(isValidObjectId, "Unknown bill");
const startSchema = z.object({
  kind, targetId: id, provider: z.enum(["MPESA", "PAYSTACK"]),
  phoneNumber: z.string().max(30).optional(), email: z.string().max(200).optional(), callbackUrl: z.string().max(1000).optional(),
});
const checkSchema = z.object({ kind, targetId: id, reference: z.string().min(4).max(200) });

const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });
function failed(error: unknown, tag: string) {
  if (error instanceof PropertyError) return refuse(error.message, error.status);
  console.error(tag, error);
  return refuse("Something went wrong. Please try again", 500);
}
const tooMany = (req: Request) =>
  rateLimit((req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim(), TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs) ? null : refuse("Too many requests", 429);

async function load(context: Context) {
  const { slug } = await context.params;
  const company = await prisma.company.findFirst({ where: isValidObjectId(slug) ? { id: slug } : { slug }, select: { id: true, slug: true, currency: true } });
  if (!company) throw new PropertyError("Company not found", 404);
  const session = await getServerSession(authOptions);
  return { company, userId: (session?.user as any)?.id as string | undefined };
}

/** What the payer sees. Contact details stay out of it: a stay opens with its link alone. */
function view(billKind: PropertyBill, r: any, currency: string) {
  const rent = billKind === "RENT_INVOICE";
  const amountDue = balanceOf(billKind, r);
  return {
    kind: billKind, id: r.id,
    reference: rent ? r.invoiceNumber : r.bookingRef || r.id.slice(-8).toUpperCase(),
    title: rent ? `Rent Invoice ${r.invoiceNumber}` : r.title,
    description: rent ? `Unit ${r.room?.roomNumber || ""} (${r.room?.block?.name || ""})` : [r.startDate, r.endDate].filter(Boolean).map((d: Date) => d.toISOString().slice(0, 10)).join(" to "),
    amountDue, totalAmount: rent ? r.totalAmount : r.totalPrice, amountPaid: r.amountPaid || 0, currency: (rent ? null : r.currency) || currency,
    paymentStatus: amountDue <= 0 ? "PAID" : rent ? r.status : r.paymentStatus, status: r.status, startDate: r.startDate, endDate: r.endDate, dueDate: r.dueDate,
  };
}

export async function GET(req: Request, context: Context) {
  const limited = tooMany(req);
  if (limited) return limited;
  try {
    const { company, userId } = await load(context);
    const query = new URL(req.url).searchParams;
    const billKind: PropertyBill = query.get("feeId") ? "RENT_INVOICE" : "BOOKING";
    const target = query.get("feeId") || query.get("bookingId");
    if (!isValidObjectId(target)) return refuse("bookingId or feeId is required");
    const [bill, methods] = await Promise.all([findBill(company.id, billKind, target!, userId), onlineMethods(company.id)]);
    return NextResponse.json({ success: true, data: { ...view(billKind, bill, company.currency || "KES"), methods } });
  } catch (error) {
    return failed(error, "[PROPERTY_CHECKOUT_GET]");
  }
}

export async function POST(req: Request, context: Context) {
  const limited = tooMany(req);
  if (limited) return limited;
  try {
    const parsed = startSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return refuse("Choose what to pay and how");
    const { company, userId } = await load(context);
    const { provider, targetId, phoneNumber, email, callbackUrl } = parsed.data;
    // Only this site's own address may be returned to.
    const origin = req.headers.get("origin") || new URL(req.url).origin;
    const returnUrl = callbackUrl && callbackUrl.startsWith(`${origin}/`) ? callbackUrl : `${origin}/`;
    const data = await startPropertyPayment({ companyId: company.id, kind: parsed.data.kind, id: targetId, userId, method: provider, phone: phoneNumber, email, returnUrl });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return failed(error, "[PROPERTY_CHECKOUT_POST]");
  }
}

/** The payer asks what became of a payment. The answer comes from the gateway, never from the browser. */
export async function PATCH(req: Request, context: Context) {
  const limited = tooMany(req);
  if (limited) return limited;
  try {
    const parsed = checkSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return refuse("The payment link is incomplete");
    const { company, userId } = await load(context);
    const billKind = parsed.data.kind;
    await findBill(company.id, billKind, parsed.data.targetId, userId);
    const { record, status, reason } = await checkPropertyPayment(company.id, billKind, parsed.data.targetId, parsed.data.reference);
    if (status === "FAILED") return refuse(`The payment did not go through${reason ? `: ${reason}` : ""}`, 402);
    if (status !== "PAID") return refuse("We are still waiting for the payment to be confirmed", 402);
    return NextResponse.json({ success: true, data: view(billKind, record, company.currency || "KES"), message: "We have received your payment" });
  } catch (error) {
    return failed(error, "[PROPERTY_CHECKOUT_VERIFY]");
  }
}
