import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
import { resolvePackagePricingAndAvailability } from "@/lib/packages/packagePricing";

const quoteSchema = z.object({
  storePackageId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).default(1),
  tierId: z.string().nullable().optional(),
  selectedAddons: z
    .array(z.object({ addonId: z.string(), quantity: z.coerce.number().int().min(1).default(1) }))
    .optional(),
  selectedOptions: z.record(z.any()).nullable().optional(),
  bookingDate: z.string().nullable().optional(),
  timeSlot: z.string().nullable().optional(),
  participants: z.coerce.number().int().min(1).nullable().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const parsed = await parseJsonBody(request, quoteSchema);
    if (!parsed.success) return parsed.response;

    const quote = await resolvePackagePricingAndAvailability({
      ...parsed.data,
      quantity: parsed.data.quantity ?? 1,
      companyId: company.id,
    });

    return NextResponse.json({ success: true, data: quote });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Package pricing validation failed" },
      { status: 400 },
    );
  }
}
