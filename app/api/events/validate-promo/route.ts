import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { validateAndPricePromoCode } from "@/lib/digital-products/offers-service";
import { z } from "zod";

const validatePromoSchema = z.object({
  eventId: z.string().min(1, "eventId is required"),
  promoCode: z.string().min(1, "promoCode is required"),
  subtotal: z.number().nonnegative(),
  buyerEmail: z.string().optional().nullable(),
});

async function handlePost(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = validatePromoSchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(false, null, "Invalid promo validation payload", 400);
  }

  const { eventId, promoCode, subtotal, buyerEmail } = parsed.data;
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, companyId: true },
  });

  if (!event || !event.companyId) {
    return formatResponse(false, null, "Event not found", 404);
  }

  const result = await validateAndPricePromoCode({
    companyId: event.companyId,
    code: promoCode,
    subtotal,
    customerEmail: buyerEmail || undefined,
    targetType: "EVENT",
    targetId: eventId,
  });

  if (!result.valid) {
    return formatResponse(false, result, result.message || "Invalid promo code", 400);
  }

  return formatResponse(true, result, "Promo code applied", 200);
}

export const POST = withApiHandler(handlePost, {
  requireAuth: false,
  requireRateLimit: true,
});
