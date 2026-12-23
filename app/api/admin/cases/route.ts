import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const caseSelect = {
  id: true,
  title: true,
  description: true,
  caseType: true,
  status: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  clientId: true,
  assignedToUserId: true,
  client: {
    select: {
      id: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
  assignedTo: {
    select: {
      id: true,
      specialty: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
};

const getCases = async (req: Request) => {
  const auth = await authorizeFinanceTenant(req);
  if (!auth.authorized) return auth.response;
  const companyId = auth.companyId;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 20)));
  const skip = (page - 1) * limit;
  const status = searchParams.get("status");

  const where: any = {
    companyId,
    ...(status && status !== "ALL" && { status }),
  };

  const cacheKey = `admin:cases:${companyId}:page:${page}:limit:${limit}:status:${status || "all"}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return NextResponse.json(cached, { status: 200 });
  } catch (e) {}

  const [cases, total] = await Promise.all([
    prisma.case.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: caseSelect,
    }),
    prisma.case.count({ where }),
  ]);

  const payload = {
    data: cases,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {}

  return NextResponse.json(payload, { status: 200 });
};

const createCase = async (req: Request, context: any) => {
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const auth = await authorizeFinanceTenant(req, body?.companyId || null);
  if (!auth.authorized) return auth.response;
  const companyId = context.companyId || auth.companyId;

  const { title, description, clientId, assignedToUserId, caseType, status, notes } = body;

  if (!title || !clientId || !caseType || !assignedToUserId) {
    return NextResponse.json(
      { message: "Missing required fields: title, clientId, assignedToUserId, caseType" },
      { status: 400 }
    );
  }

  if (!isValidObjectId(clientId) || !isValidObjectId(assignedToUserId)) {
    return NextResponse.json({ message: "Invalid clientId or assignedToUserId" }, { status: 400 });
  }

  const [client, expert] = await Promise.all([
    prisma.client.findFirst({ where: { id: clientId, companyId }, select: { id: true } }),
    prisma.expert.findFirst({ where: { id: assignedToUserId, companyId }, select: { id: true } }),
  ]);

  if (!client || !expert) {
    return NextResponse.json(
      { message: "Client or assigned expert not found in this organization" },
      { status: 404 }
    );
  }

  const newCase = await prisma.case.create({
    data: {
      title: String(title).trim(),
      description,
      clientId,
      assignedToUserId,
      caseType,
      status: status ?? "PENDING",
      notes,
      companyId,
    },
    select: caseSelect,
  });

  try {
    await prisma.auditLog.create({
      data: {
        action: "CASE_CREATED",
        userId: auth.userId,
        details: JSON.stringify({
          companyId,
          caseId: newCase.id,
          title: newCase.title,
          caseType: newCase.caseType,
        }),
      },
    });
  } catch (e) {}

  try {
    await cacheDel(`admin:cases:${companyId}:*`);
  } catch (e) {}

  return NextResponse.json(newCase, { status: 201 });
};

export const GET = withApiHandler(getCases, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { clientId: "client", assignedToUserId: ["expert", "user"], caseId: "case" },
});

export const POST = withApiHandler(createCase, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { clientId: "client", assignedToUserId: ["expert", "user"], caseId: "case" },
});
