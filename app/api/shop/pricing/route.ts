import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
// app/api/pricing/route.ts

import { NextResponse } from "next/server";
import { z } from "zod";
import { getCorsHeaders } from "@/lib/cors";

import { calculateOrderPricing, PricingError } from "@/lib/pricing";
import { toApiSelectedOptionsArray } from "@/lib/products/variant-engine";

const optionSchema = z.object({
  category: z.string().min(1),
  name: z.string().min(1),
  extraPrice: z.number().nonnegative().optional(),
  variantId: z.string().optional(),
  sku: z.string().optional(),
}).passthrough();

const itemSchema = z.object({
  marketplaceListingId: z.string().min(1),

  quantity: z.number().int().positive(),

  date: z.string().nullable().optional(),

  timeSlot: z.string().nullable().optional(),

  selectedOptions: z.union([z.array(optionSchema), z.record(z.string(), z.any())]).optional(),

  serviceNotes: z.string().nullable().optional(),

  durationHours: z.number().positive().nullable().optional(),
});

const pricingSchema = z.object({
  companyId: z.string().min(1),

  items: z.array(itemSchema).min(1),

  promoCode: z.string().nullable().optional(),

  shippingMethod: z.string().nullable().optional(),

  serviceMode: z.string().max(20).nullable().optional(),

  deliveryZone: z.string().max(80).nullable().optional(),

  shippingAddress: z.record(z.string(), z.unknown()).nullable().optional(),

  mode: z
    .enum([
      "PRODUCT",
      "SERVICE",
      "RENTAL",
      "BOOKING",
      "PROPERTY",
      "VEHICLE",
      "DIGITAL",
    ])
    .optional(),
});

  export async function OPTIONS(request?: Request) {
    return new NextResponse(null, {
      status: 204,
      headers: getCorsHeaders(request, {}, "POST, OPTIONS", "Content-Type, Authorization"),
    });
  }

  export async function POST(request: Request) {
    const _clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    try {
      const body = await request.json();

      const parsed = pricingSchema.safeParse(body);

      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid pricing request.",
            details: parsed.error.flatten(),
          },
          {
            status: 400,
            headers: getCorsHeaders(request),
          },
        );
      }

      const normalizedPayload = {
        ...parsed.data,
        items: parsed.data.items.map((item) => ({
          ...item,
          selectedOptions: Array.isArray(item.selectedOptions)
            ? item.selectedOptions
            : toApiSelectedOptionsArray({ selectedOptions: item.selectedOptions }),
        })),
      };

      const pricing = await calculateOrderPricing(normalizedPayload);

      return NextResponse.json(
        {
          success: true,
          data: pricing,
        },
        {
          status: 200,
          headers: {
            ...getCorsHeaders(request),
            "Cache-Control": "no-store",
          },
        },
      );
    } catch (error) {
      console.error("[PRICING_API_ERROR]", error);

      if (error instanceof PricingError) {
        return NextResponse.json(
          {
            success: false,
            error: error.message,
            code: error.code,
          },
          {
            status: error.status,
            headers: getCorsHeaders(request),
          },
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: "Unable to calculate pricing.",
        },
        {
          status: 500,
          headers: getCorsHeaders(request),
        },
      );
    }
  }
