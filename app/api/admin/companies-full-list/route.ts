import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

async function handleGet() {
  try {
    const companies = await prisma.company.findMany({
      take: 200,
      include: {
        _count: {
          select: {
            User: true,
            Product: true,
            subscriptionCompanies: true,
          },
        },
        subscriptionCompanies: {
          take: 1,
          orderBy: { createdAt: "desc" },
          select: { status: true, renewalDate: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: companies });
  } catch (error: any) {
    console.error("[GET /api/admin/companies-full-list] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch companies" },
      { status: 500 },
    );
  }
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"],
});
