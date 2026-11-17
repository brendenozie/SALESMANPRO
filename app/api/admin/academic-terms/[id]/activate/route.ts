import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

    export const PATCH = withApiHandler(
      async (req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return NextResponse.json({ error: "Invalid term ID" }, { status: 400 });
          }
          const companyId = context.companyId!;
          const { academicYearId } = await req.json();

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
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
