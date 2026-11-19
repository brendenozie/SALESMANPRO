/**
 * app/api/site/[slug]/me/finance/route.ts
 *
 * GET /api/site/[slug]/me/finance
 * Returns the authenticated client's real invoices, payments, legal matters/cases,
 * and scheduled appointments scoped strictly to the tenant (slug) and user.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getUserFinance } from "@/lib/db";
import { mapToFinanceTransactionDTO, FinanceListDTO } from "@/types/dto";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!userId) {
      return NextResponse.json({ error: "User ID not found in session" }, { status: 401 });
    }

    const { slug } = await params;
    const { searchParams } = new URL(request.url);

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, currency: true },
    });

    if (!company) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const filters = {
      status: searchParams.get("status") || undefined,
      limit: clampLimit(searchParams.get("limit"), 20, 100),
      cursor: searchParams.get("cursor") || undefined,
      sort: (searchParams.get("sort") || "desc") as "asc" | "desc",
    };

    const [clients, consumers, orders] = await Promise.all([
      prisma.client.findMany({
        where: { userId, companyId: company.id },
        select: { id: true },
      }),
      prisma.consumer.findMany({
        where: { userId, companyId: company.id },
        select: { id: true },
      }),
      getUserFinance(userId, slug, filters),
    ]);

    const clientIds = clients.map((c) => c.id);
    const consumerIds = consumers.map((c) => c.id);

    const invoiceOrFilter = [
      ...(clientIds.length > 0 ? [{ clientId: { in: clientIds } }] : []),
      ...(consumerIds.length > 0 ? [{ consumerId: { in: consumerIds } }] : []),
    ];

    const [invoices, cases, appointments] = await Promise.all([
      invoiceOrFilter.length > 0
        ? prisma.invoice.findMany({
          where: {
            companyId: company.id,
            OR: invoiceOrFilter,
          },
          include: { items: true },
          orderBy: { issueDate: "desc" },
          take: 50,
        })
        : Promise.resolve([] as any[]),
      clientIds.length > 0
        ? prisma.case.findMany({
          where: {
            companyId: company.id,
            clientId: { in: clientIds },
          },
          include: {
            assignedTo: {
              select: {
                id: true,
                specialty: true,
                user: { select: { name: true } },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 25,
        })
        : Promise.resolve([] as any[]),
      clientIds.length > 0
        ? prisma.financeAppointment.findMany({
          where: {
            companyId: company.id,
            clientId: { in: clientIds },
          },
          include: {
            expert: {
              select: {
                id: true,
                specialty: true,
                user: { select: { name: true } },
              },
            },
          },
          orderBy: { date: "asc" },
          take: 25,
        })
        : Promise.resolve([] as any[]),
    ]);

    const financeDTOs = orders.map(mapToFinanceTransactionDTO);

    const totalBilled = invoices.reduce((s: number, inv: any) => s + Number(inv.amount || 0), 0);
    const totalPaid = invoices.reduce((s: number, inv: any) => s + Number(inv.amountPaid || 0), 0);
    const outstandingBalance = invoices.reduce((s: number, inv: any) => s + Number(inv.amountDue || 0), 0);
    const activeCasesCount = cases.filter((c: any) => c.status !== "CLOSED").length;
    const upcomingAppointments = appointments.filter(
      (a: any) => new Date(a.date) >= new Date() && String(a.status) !== "CANCELLED"
    );

    const response: FinanceListDTO & {
      currency: string;
      companyName: string;
      summary: {
        totalBilled: number;
        totalPaid: number;
        outstandingBalance: number;
        activeCasesCount: number;
        upcomingAppointmentsCount: number;
      };
      invoices: typeof invoices;
      cases: typeof cases;
      appointments: typeof appointments;
    } = {
      items: financeDTOs,
      nextCursor: orders.length === filters.limit ? orders[orders.length - 1]?.id || null : null,
      total: financeDTOs.length,
      currency: company.currency || "KES",
      companyName: company.name,
      summary: {
        totalBilled: Math.round(totalBilled * 100) / 100,
        totalPaid: Math.round(totalPaid * 100) / 100,
        outstandingBalance: Math.round(outstandingBalance * 100) / 100,
        activeCasesCount,
        upcomingAppointmentsCount: upcomingAppointments.length,
      },
      invoices,
      cases,
      appointments,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching user finance data:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
