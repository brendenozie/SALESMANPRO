import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json(
          { success: false, error: "Authorized companyId is required" },
          { status: 400 },
        );
      }

      const points = await prisma.accessPoint.findMany({
        where: { companyId },
        include: {
          devices: {
            include: { accessDevice: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });

      return NextResponse.json({ success: true, data: points });
    } catch (err: any) {
      console.error("[AccessPoints GET Error]:", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch access points" },
        { status: 500 },
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.store", "settings.company", "staff.edit"] },
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const parsed_body = await parseJsonBody(req, requestPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const companyId = context.companyId;
      const { name, code, pointType, locationName, antiPassback } = body;

      if (!companyId || !name || !code || !pointType) {
        return NextResponse.json(
          { success: false, error: "Missing required fields (name, code, pointType)" },
          { status: 400 },
        );
      }

      const point = await prisma.accessPoint.create({
        data: {
          companyId,
          name,
          code,
          pointType,
          locationName: locationName || null,
          antiPassback: Boolean(antiPassback),
        },
      });

      return NextResponse.json({ success: true, data: point }, { status: 201 });
    } catch (err: any) {
      console.error("[AccessPoints POST Error]:", err);
      return NextResponse.json(
        { success: false, error: "Failed to create access point" },
        { status: 500 },
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.store", "settings.company", "staff.edit"] },
);
