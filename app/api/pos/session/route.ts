import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getCurrentPOSSession, endPOSSession } from "@/lib/pos/posSessionService";
import { formatResponse } from "@/lib/formatResponse";
import { getAuthSession } from "@/lib/auth";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const posSessionOpenSchema = z
  .object({
    companyId: objectIdSchema,
    terminalId: z.string().trim().default("T01"),
    openingBalance: z.coerce.number().finite().nonnegative().default(0),
    closeOverdueSession: z.boolean().optional(),
    countedCash: z.coerce.number().finite().nonnegative().optional(),
    closingBalance: z.coerce.number().finite().nonnegative().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .passthrough();
import prisma from "@/server/db/prismadb";
import { PosSessionStatus } from "@prisma/client";
import type { POSOperatorInfo, POSSessionInfo } from "@/types/pos";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const authSession = await getAuthSession();
    if (!authSession?.user?.id) {
      return formatResponse(false, null, "Unauthorized: Please sign in", 401);
    }

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const terminalId = searchParams.get("terminalId") || "T01";

    if (!companyId) {
      return formatResponse(false, null, "Missing companyId query parameter", 400);
    }

    const scope = await resolveStaffCompany(authSession.user, companyId, ["pos.access", "pos.create_sale", "services.view", "services.manage"]);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(false, null, scope.error || "Access denied: Not authorized for this store POS", scope.status || 403);
    }

    const session = await getCurrentPOSSession(scope.companyId, terminalId);
    return formatResponse(true, session, "Active session retrieved", 200);
  } catch (error: any) {
    console.error("[POS_SESSION_GET_ERROR]", error);
    return formatResponse(false, null, "Failed to get POS session", 500);
  }
}

export async function POST(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const session = await getAuthSession();
    if (!session?.user?.id) {
      return formatResponse(false, null, "Unauthorized: Please sign in", 401);
    }
    const parsedBody = await parseJsonBody(req, posSessionOpenSchema);
    if (!parsedBody.success) return parsedBody.response;
    const {
      companyId,
      terminalId = "T01",
      openingBalance = 0,
      closeOverdueSession,
      countedCash,
      closingBalance,
      notes,
    } = parsedBody.data as any;

    if (!companyId) {
      return formatResponse(false, null, "Missing companyId", 400);
    }

    const scope = await resolveStaffCompany(session.user, companyId, ["pos.access", "pos.open_shift"]);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(false, null, scope.error || "Access denied: Not authorized for this store POS", scope.status || 403);
    }
    const authorizedCompanyId = scope.companyId;

    // 1. Verify user has access to this store/company
    const company = await prisma.company.findUnique({
      where: { id: authorizedCompanyId },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    if (!company) {
      return formatResponse(false, null, "Store / Company not found", 404);
    }

    const effectiveUserId = session.user.id;
    const isOwner = company.userId === effectiveUserId;
    const staff = await prisma.staffProfile.findFirst({
      where: { companyId: authorizedCompanyId, userId: effectiveUserId, employmentStatus: "ACTIVE" },
    });

    const userRole = String((session.user as any)?.role || "").toUpperCase();
    const isSuperAdmin = userRole === "SUPER_ADMIN";
    const isCompanyAdmin = userRole === "ADMIN" && authorizedCompanyId === company.id;
    const isPosEligibleStaff = !!staff && staff.isPosActive !== false;
    const isAuthorized = isOwner || isSuperAdmin || isCompanyAdmin || isPosEligibleStaff;

    if (!isAuthorized) {
      return formatResponse(false, null, "Access denied: Not authorized for this store POS", 403);
    }

    const activeUserName = session?.user?.name || company.user?.name || (isOwner ? "Store Owner" : "Staff Member");
    const activeUserEmail = session?.user?.email || company.user?.email || "";

    const operatorInfo: POSOperatorInfo = {
      id: effectiveUserId,
      name: activeUserName,
      email: activeUserEmail,
      role: staff?.posRole || (isOwner ? "OWNER" : "ADMIN"),
      jobTitle: staff?.jobTitle || (isOwner ? "Store Owner" : "Administrator"),
      staffProfileId: staff?.id,
      permissions: staff?.posPermissions && staff.posPermissions.length > 0
        ? staff.posPermissions
        : [
          "POS_ACCESS",
          "POS_OPEN_SESSION",
          "POS_CLOSE_SESSION",
          "POS_CREATE_ORDER",
          "POS_DISCOUNT",
          "POS_SPLIT_BILL",
          "POS_TRANSFER_TABLE",
        ],
    };

    // 2. Look for an existing OPEN POS session on this terminal
    let activeSession = await prisma.posSession.findFirst({
      where: {
        companyId,
        terminalId,
        status: PosSessionStatus.OPEN,
      },
      include: {
        operator: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
      orderBy: { openedAt: "desc" },
    });

    if (activeSession) {
      const now = new Date();
      const openedDate = new Date(activeSession.openedAt);
      const isDifferentDay = openedDate.toDateString() !== now.toDateString();
      const hoursOpen = (now.getTime() - openedDate.getTime()) / (1000 * 60 * 60);
      const isOverdue = isDifferentDay || hoursOpen >= 16;

      if (isOverdue && !closeOverdueSession) {
        const cashOrders = await prisma.customerOrder.aggregate({
          where: {
            posSessionId: activeSession.id,
            paymentOption: "cash",
            status: { notIn: ["CANCELLED", "FAILED"] },
          },
          _sum: { totalFinalPrice: true },
        });
        const cashSales = cashOrders._sum.totalFinalPrice || 0;
        const expectedCash = (activeSession.openingBalance || 0) + cashSales;

        return formatResponse(
          true,
          {
            isOverdue: true,
            operator: operatorInfo,
            overdueSession: {
              id: activeSession.id,
              terminalId: activeSession.terminalId,
              status: activeSession.status,
              shiftStatus: activeSession.shiftStatus || "OPEN",
              openedAt: activeSession.openedAt,
              openedAtFormatted: openedDate.toLocaleDateString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }),
              hoursOpen: Math.round(hoursOpen),
              openingBalance: activeSession.openingBalance || 0,
              cashSales,
              expectedCash,
              totalSales: activeSession.totalSales || 0,
              totalTransactions: activeSession.totalTransactions || 0,
              operatorName: activeSession.operator?.name || "Previous Operator",
            },
          },
          "An overdue shift from a previous date was detected on this terminal.",
          200
        );
      }

      if (isOverdue && closeOverdueSession) {
        await endPOSSession(
          activeSession.id,
          companyId,
          countedCash != null ? Number(countedCash) : (closingBalance != null ? Number(closingBalance) : undefined),
          closingBalance != null ? Number(closingBalance) : undefined,
          notes || `Closed overdue shift from ${openedDate.toLocaleDateString()} by ${activeUserName}`
        );

        activeSession = null;
      }
    }

    if (!activeSession) {
      activeSession = await prisma.posSession.create({
        data: {
          companyId,
          operatorId: effectiveUserId,
          staffProfileId: staff?.id || undefined,
          terminalId,
          status: PosSessionStatus.OPEN,
          shiftStatus: "OPEN",
          openingBalance: Number(openingBalance) || 0,
          openedAt: new Date(),
        },
        include: {
          operator: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
      });
    }

    const sessionInfo: POSSessionInfo = {
      id: activeSession.id,
      terminalId: activeSession.terminalId,
      status: activeSession.status,
      shiftStatus: activeSession.shiftStatus || "OPEN",
      openedAt: activeSession.openedAt,
      openingBalance: activeSession.openingBalance,
      totalSales: activeSession.totalSales,
      totalTransactions: activeSession.totalTransactions,
    };

    return formatResponse(
      true,
      { operator: operatorInfo, posSession: sessionInfo, session: activeSession },
      "POS Session started successfully",
      200
    );
  } catch (error: any) {
    console.error("[POS_SESSION_POST_ERROR]", error);
    return formatResponse(false, null, "Failed to start POS session", 500);
  }
}

