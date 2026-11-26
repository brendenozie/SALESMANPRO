import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

async function handleGet(request: Request, context: any) {
  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;
  const { searchParams } = new URL(request.url);

  const isExport = searchParams.get("export") === "csv";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
  const limit = isExport ? 1000 : Math.min(100, parseInt(searchParams.get("limit") || "10"));
  const search = searchParams.get("search");
  const statusFilter = searchParams.get("status");
  const eventId = searchParams.get("eventId");

  const sortBy = searchParams.get("sortBy") || "registeredAt";
  const sortOrder = (searchParams.get("sortOrder") || "desc") as "asc" | "desc";

  const orderBy: any = {};
  if (sortBy === "user.name") orderBy.user = { name: sortOrder };
  else if (sortBy === "event.title") orderBy.event = { title: sortOrder };
  else orderBy[sortBy] = sortOrder;

  const where: any = {
    companyId,
    ...(eventId && { eventId }),
    ...(statusFilter === "checkedIn" && { status: "ATTENDED" }),
    ...(statusFilter === "notCheckedIn" && { status: "REGISTERED" }),
    ...(search && {
      OR: [
        { user: { name: { contains: search, mode: "insensitive" } } },
        { user: { email: { contains: search, mode: "insensitive" } } },
      ],
    }),
  };

  try {
    const cacheKey = buildTenantCacheKey(companyId, "company-attendees", { limit, page, search, sortBy, sortOrder });

    if (!isExport) {
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }
    }

    const [attendees, totalItems] = await Promise.all([
      prisma.eventRegistration.findMany({
        where,
        orderBy,
        skip: isExport ? 0 : (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          status: true,
          registeredAt: true,
          user: { select: { name: true, email: true } },
          event: { select: { title: true } },
        },
      }),
      prisma.eventRegistration.count({ where }),
    ]);

    const formatted = attendees.map((reg) => ({
      id: reg.id,
      name: reg.user?.name || "N/A",
      email: reg.user?.email || "N/A",
      event: reg.event?.title || "N/A",
      checkedIn: reg.status === "ATTENDED",
      registeredAt: reg.registeredAt,
      status: reg.status,
    }));

    if (isExport) {
      const headers = "ID,Name,Email,Event,Status,RegisteredAt\n";
      const rows = formatted
        .map((a) => `"${a.id}","${a.name}","${a.email}","${a.event}","${a.status}","${a.registeredAt.toISOString()}"`)
        .join("\n");

      return new NextResponse(headers + rows, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="attendees-${companyId}.csv"`,
        },
      });
    }

    const payload = {
      attendees: formatted,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
      currentPage: page,
    };

    try {
      await cacheSet(cacheKey, payload, 60);
    } catch (e) { }

    return formatResponse(true, payload, "Attendees fetched successfully", 200);
  } catch (error) {
    console.error("[GET /api/admin/company-attendees] Error:", error);
    return formatResponse(false, null, "Failed to fetch attendees", 500);
  }
}

export const GET = withApiHandler(handleGet);
