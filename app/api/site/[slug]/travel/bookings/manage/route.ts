import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { messageFromCustomer, TRAVEL_WHERE } from "@/lib/travel/bookings";
import { bookingIdFrom, cancelByCustomer, failed, findStore, limited, refuse, returnUrl } from "@/lib/travel/customerAccess";
import { onlineMethods, startTravelPayment } from "@/lib/travel/payments";
import { BOOKING_FOR_CUSTOMER, presentBooking } from "@/lib/travel/publicTravel";

type Params = { params: Promise<{ slug: string }> };
const load = (id: string) => prisma.booking.findUniqueOrThrow({ where: { id }, include: BOOKING_FOR_CUSTOMER });

// GET ?token= opens one booking from its signed link.
export async function GET(request: Request, { params }: Params) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const store = await findStore((await params).slug);
    const id = store && bookingIdFrom(store.id, new URL(request.url).searchParams.get("token"));
    if (!store || !id) return refuse("This link has expired or is not complete. Find your booking with its reference.", 404);
    const booking = await prisma.booking.findFirst({ where: { id, companyId: store.id }, include: BOOKING_FOR_CUSTOMER });
    return booking ? NextResponse.json({ success: true, data: presentBooking(store.id, booking), methods: await onlineMethods(store.id) }) : refuse("Booking not found", 404);
  } catch (error) {
    return failed(error, "[TRAVEL_MANAGE]");
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("FIND"), reference: z.string().trim().min(4).max(60), contact: z.string().trim().min(5).max(254) }),
  z.object({ action: z.literal("PAY"), token: z.string().max(500), method: z.enum(["PAYSTACK", "MPESA"]), option: z.enum(["DEPOSIT", "BALANCE"]).default("BALANCE"), phone: z.string().max(40).optional().nullable() }),
  z.object({ action: z.literal("CANCEL"), token: z.string().max(500), reason: z.string().max(500).optional().nullable() }),
  z.object({ action: z.literal("MESSAGE"), token: z.string().max(500), message: z.string().trim().min(2, "Write a message").max(3000) }),
]);

// POST finds a booking by reference and contact, or acts on one opened with its link.
export async function POST(request: Request, { params }: Params) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Please check the form");
    const body = parsed.data;
    const store = await findStore((await params).slug);
    if (!store) return refuse("Store not found", 404);

    if (body.action === "FIND") {
      const booking = await prisma.booking.findFirst({
        where: { companyId: store.id, bookingRef: body.reference.toUpperCase(), ...TRAVEL_WHERE },
        include: BOOKING_FOR_CUSTOMER,
      });
      const phone = (value: unknown) => (normalizePhoneNumber(String(value || "")) || "").replace(/\D/g, "").slice(-9);
      const isTheirs = booking && (body.contact.includes("@")
        ? booking.contactEmail?.toLowerCase() === body.contact.toLowerCase()
        : phone(body.contact).length === 9 && phone(booking.contactPhone) === phone(body.contact));
      // The same answer either way, so nobody can test which references exist.
      return isTheirs ? NextResponse.json({ success: true, data: presentBooking(store.id, booking) }) : refuse("We could not find a booking with those details", 404);
    }

    const id = bookingIdFrom(store.id, body.token);
    if (!id) return refuse("This link has expired. Find your booking with its reference.", 404);
    let payment: Awaited<ReturnType<typeof startTravelPayment>> | null = null;
    if (body.action === "PAY") {
      payment = await startTravelPayment({
        companyId: store.id, bookingId: id, method: body.method, option: body.option, phone: body.phone,
        returnUrl: returnUrl(request, store, `/travel/checkout?token=${encodeURIComponent(body.token)}`),
      });
    } else if (body.action === "CANCEL") {
      await cancelByCustomer(store.id, id, body.reason, { id: "customer", name: "Customer" });
    } else {
      await messageFromCustomer(store.id, id, body.message, "");
    }
    return NextResponse.json({ success: true, data: presentBooking(store.id, await load(id)), payment });
  } catch (error) {
    return failed(error, "[TRAVEL_MANAGE]");
  }
}
