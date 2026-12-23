import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const [resources, addons] = await Promise.all([
      (prisma as any).serviceResource.findMany({
        where: { companyId, isActive: true },
        take: 100,
        orderBy: { name: "asc" },
      }),
      (prisma as any).serviceAddon.findMany({
        where: { companyId, isActive: true },
        take: 100,
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({ success: true, data: { resources, addons } });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage", "pos.access"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { kind } = body;

    if (kind === "ADDON" && body.marketplaceListingId) {
      const owned = await prisma.marketplaceListings.findFirst({
        where: { id: String(body.marketplaceListingId), companyId },
        select: { id: true },
      });
      if (!owned) return NextResponse.json({ success: false, error: "Service not found" }, { status: 404 });
    }

    if (kind === "ADDON") {
      if (!body.name) {
        return NextResponse.json({ success: false, error: "Addon name is required" }, { status: 400 });
      }
      const addon = await (prisma as any).serviceAddon.create({
        data: {
          companyId,
          marketplaceListingId: body.marketplaceListingId || null,
          name: String(body.name).trim(),
          description: body.description || null,
          price: Math.max(0, Number(body.price) || 0),
          durationMinutes: Math.max(0, Number(body.durationMinutes ?? 15) || 0),
        },
      });
      return NextResponse.json({ success: true, data: addon }, { status: 201 });
    }

    if (!body.name) {
      return NextResponse.json({ success: false, error: "Resource name is required" }, { status: 400 });
    }
    const resource = await (prisma as any).serviceResource.create({
      data: {
        companyId,
        name: String(body.name).trim(),
        resourceType: String(body.resourceType || "STATION").toUpperCase(),
        capacity: Math.max(1, Math.round(Number(body.capacity) || 1)),
      },
    });

    return NextResponse.json({ success: true, data: resource }, { status: 201 });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"] }
);

