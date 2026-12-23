import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    export const PATCH = withApiHandler(
      async (req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const parsedBody = await parseJsonBody(req, portalPayloadSchema);
          if (!parsedBody.success) return parsedBody.response;
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return NextResponse.json({ error: "Invalid term ID" }, { status: 400 });
          }
          const companyId = context.companyId!;
          const { academicYearId } = parsedBody.data as any;

          const existing = await prisma.term.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (!existing) {
            return NextResponse.json({ error: "Term not found" }, { status: 404 });
          }

          await prisma.$transaction([
            prisma.term.updateMany({
              where: {
                academicYearId,
                companyId,
                isActive: true,
              },
              data: { isActive: false },
            }),
            prisma.term.update({
              where: { id },
              data: { isActive: true },
            }),
          ]);

      return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "term", academicYearId: "academicYear" } }
);
