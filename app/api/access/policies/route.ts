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

      const policies = await prisma.accessPolicy.findMany({
        where: { companyId },
        include: {
          grants: {
            include: {
              subject: { select: { id: true, displayName: true, subjectType: true } },
              accessPoint: { select: { id: true, name: true, pointType: true } },
            },
          },
        },
        take: 100,
      });

      return NextResponse.json({ success: true, data: policies });
    } catch (err: any) {
      console.error("[AccessPolicies GET Error]:", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch access policies" },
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
      const { name, description, scheduleJson, allowHolidays } = body;

      if (!companyId || !name || !scheduleJson) {
        return NextResponse.json(
          { success: false, error: "Missing required fields (name, scheduleJson)" },
          { status: 400 },
        );
      }

      const policy = await prisma.accessPolicy.create({
        data: {
          companyId,
          name,
          description: description || null,
          scheduleJson,
          allowHolidays: Boolean(allowHolidays),
        },
      });

      return NextResponse.json({ success: true, data: policy }, { status: 201 });
    } catch (err: any) {
      console.error("[AccessPolicies POST Error]:", err);
      return NextResponse.json(
        { success: false, error: "Failed to create access policy" },
        { status: 500 },
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.store", "settings.company", "staff.edit"] },
);
