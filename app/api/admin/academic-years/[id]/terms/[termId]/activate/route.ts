import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { NextResponse } from "next/server";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PATCH = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      const termId = context.params?.termId;
      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });
      if (!termId || !isValidObjectId(termId)) {
        return NextResponse.json({ error: "Valid termId required" }, { status: 400 });
      }

      const raw_body = await req.json().catch(() => ({}));
      const parsed_body = portalPayloadSchema.safeParse(raw_body);
      if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
      const body = parsed_body.data as any;
      const academicYearId = body.academicYearId || context.params?.id;

      const existing = await prisma.term.findFirst({
        where: { id: termId, companyId },
        select: { id: true, academicYearId: true },
      });
      if (!existing) {
        return NextResponse.json({ error: "Term not found" }, { status: 404 });
      }

      const targetYearId = academicYearId || existing.academicYearId;

      const [, activated] = await prisma.$transaction([
        prisma.term.updateMany({
          where: {
            academicYearId: targetYearId,
            companyId,
            isActive: true,
          },
          data: { isActive: false },
        }),
        prisma.term.update({
          where: { id: existing.id },
          data: { isActive: true },
        }),
      ]);

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:terms:*`),
          cacheDel(`admin:terms:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return NextResponse.json({ success: true, data: activated });
    } catch (error) {
      console.error("TERM_ACTIVATE_ERROR", error);
      return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
