import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const restoreUserSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required"),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsedBody = await parseJsonBody(req, restoreUserSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { email } = parsedBody.data;

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !user.deletedAt) {
      return NextResponse.json(
        { message: "Account not eligible for restoration" },
        { status: 400 }
      );
    }

    const actorRole = (context.user?.role || "").toUpperCase();
    const actorCompanyId = context.companyId || context.user?.companyId;
    if (actorRole !== "SUPER_ADMIN") {
      if (!user.companyId || !actorCompanyId || user.companyId !== actorCompanyId) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Cannot restore user from another store" },
          { status: 403 }
        );
      }
    }

    // ⏱ 30-day grace period
    const daysSinceDelete =
      (Date.now() - user.deletedAt.getTime()) / (1000 * 60 * 60 * 24);

    if (daysSinceDelete > 30) {
      return NextResponse.json(
        { message: "Account permanently deleted" },
        { status: 410 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        isActive: true,
        deletedAt: null,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Account restored successfully",
    });
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
