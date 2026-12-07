import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { UserStatus, ROLES } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createUserSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required"),
  role: z.string().optional(),
  status: z.string().optional(),
  companyId: z.string().optional(),
});

// GET /api/admin/users
async function handleGET(request: Request, context: any) {
  try {
    const { searchParams } = new URL(request.url);
    const role = String(context.user?.role || "").toUpperCase();

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = clampLimit(searchParams.get("perPage"), 15, 100);
    const skip = (page - 1) * perPage;

    const searchTerm = searchParams.get("search")?.trim() || "";
    const filterStatus = searchParams.get("status") as UserStatus | null;
    const filterRole = searchParams.get("role") as ROLES | null;
    const requestedCompanyId = searchParams.get("companyId");

    const effectiveCompanyId =
      role === "SUPER_ADMIN" ? requestedCompanyId || context.companyId : context.companyId;

    if (!effectiveCompanyId && role !== "SUPER_ADMIN") {
      return formatResponse(false, null, "Company scope is required", 400);
    }

    const where: any = {};
    if (effectiveCompanyId) {
      where.companyId = effectiveCompanyId;
    }

    if (searchTerm) {
      where.OR = [
        { name: { contains: searchTerm, mode: "insensitive" } },
        { email: { contains: searchTerm, mode: "insensitive" } },
      ];
    }

    if (filterStatus) where.status = filterStatus;
    if (filterRole) where.role = filterRole;

    const cacheKey = buildTenantCacheKey(effectiveCompanyId || "global", "users", {
      page,
      perPage,
      searchTerm,
      filterStatus,
      filterRole,
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const [totalItems, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        skip,
        take: perPage,
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          emailVerified: true,
          lastLogin: true,
          createdAt: true,
          companyId: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const totalPages = Math.ceil(totalItems / perPage) || 1;
    const payload = { users, totalItems, totalPages, currentPage: page, perPage };

    try {
      await cacheSet(cacheKey, payload, 60);
    } catch {}

    return formatResponse(true, payload, "Users fetched successfully", 200);
  } catch (error: any) {
    console.error("Error fetching users:", error);
    return formatResponse(false, null, "Failed to fetch users", 500);
  }
}

// POST /api/admin/users
async function handlePOST(request: Request, context: any) {
  try {
    const parsedBody = await parseJsonBody(request, createUserSchema);
    if (!parsedBody.success) return parsedBody.response;

    const role = String(context.user?.role || "").toUpperCase();
    const { companyId: bodyCompanyId, name, email, role: requestedRole, status } = parsedBody.data;
    const companyId =
      role === "SUPER_ADMIN"
        ? bodyCompanyId || context.companyId
        : context.companyId;

    if (!companyId) {
      return formatResponse(false, null, "Missing companyId", 400);
    }

    const normalizedEmail = email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return formatResponse(false, null, "A user with this email already exists", 409);
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        role: (requestedRole as ROLES) || ROLES.USER,
        status: (status as UserStatus) || UserStatus.ACTIVE,
        company: { connect: { id: companyId } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        companyId: true,
        createdAt: true,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:users:*`);
      await cacheDel(`admin:users:${companyId}:*`);
    } catch {}

    return formatResponse(true, newUser, "User created successfully", 201);
  } catch (error: any) {
    console.error("Error creating user:", error);
    return formatResponse(false, null, "Failed to create user", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN", "MANAGER"],
});

export const POST = withApiHandler(handlePOST, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});
