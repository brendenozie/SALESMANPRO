import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { normalizeSettings } from "@/lib/logistics/settings";
import { onlineMethods } from "@/lib/logistics/shipmentPayment";

const number = z.coerce.number().min(0).max(100_000_000);
const settingsSchema = z.object({
  services: z.array(z.object({ id: z.string(), enabled: z.boolean(), name: z.string().trim().min(1, "Every service needs a name").max(80), description: z.string().max(400), timing: z.string().max(80), multiplier: z.coerce.number().min(0.1, "A service multiplier must be at least 0.1").max(20) })).max(20),
  rates: z.record(number),
  zones: z.array(z.object({ id: z.string().max(40).optional(), name: z.string().trim().min(1, "Every zone needs a name").max(80), areas: z.array(z.string().max(80)).max(200), fee: number.nullable(), timing: z.string().max(80) })).max(100),
  maxDistanceKm: z.coerce.number().min(0).max(20_000),
  autoConfirm: z.boolean(),
  acceptPayOnDelivery: z.boolean(),
  acceptOnlinePayment: z.boolean(),
});

const load = async (companyId: string) => {
  const [row, company, online] = await Promise.all([
    prisma.storeDeliveryConfig.findUnique({ where: { companyId }, select: { logisticsSettings: true } }),
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }),
    onlineMethods(companyId),
  ]);
  return { settings: normalizeSettings(row?.logisticsSettings), saved: Boolean(row?.logisticsSettings), currency: company?.currency || "KES", online };
};

export const GET = withApiHandler(
  async (_req, context) => NextResponse.json({ success: true, data: await load(context.companyId!) }),
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"] },
);

/** Saves the services, rates and zones customers are charged by. Bookings already made keep their price. */
export const PUT = withApiHandler(
  async (req, context) => {
    const parsed = await parseJsonBody(req, settingsSchema);
    if (!parsed.success) return parsed.response;
    const settings = normalizeSettings(parsed.data);
    if (!settings.services.some((s) => s.enabled)) return NextResponse.json({ success: false, message: "Offer at least one service" }, { status: 400 });
    if (!settings.acceptPayOnDelivery && !settings.acceptOnlinePayment) return NextResponse.json({ success: false, message: "Choose at least one way for customers to pay" }, { status: 400 });
    if (!settings.acceptPayOnDelivery && (await onlineMethods(context.companyId!)).length === 0) {
      return NextResponse.json({ success: false, message: "Set up online payments first, or accept payment on delivery. Otherwise nobody can pay." }, { status: 400 });
    }
    const companyId = context.companyId!;
    // onDemandDeliveryEnabled belongs to the rider marketplace and keeps its own default.
    await prisma.storeDeliveryConfig.upsert({ where: { companyId }, create: { companyId, logisticsSettings: settings as any }, update: { logisticsSettings: settings as any } });
    return NextResponse.json({ success: true, message: "Services and rates saved", data: await load(companyId) });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"] },
);
