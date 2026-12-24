import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/agents/route.ts
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import { AgentProfile } from "@/app/admin/[slug]/agents/AgentsClient";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { enforceSalesAgentLimit } from "@/lib/subscriptions/enforce-limits";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { VEHICLE_SALES_TITLE } from "@/lib/rbac/roleTemplates";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define the ROLE enum
enum ROLE {
  ADMIN = "ADMIN",
  SALES_AGENT = "AGENT",
}

// --- GET: Fetch all agents ---
async function getAgents(_req: Request, context: any) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

  const cacheKey = buildTenantCacheKey(companyId, "sales-agents", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  try {
    const [salesAgents, closedOffersByAgent, listings] = await Promise.all([
      prisma.salesAgent.findMany({
        where: { companyId },
        take: 200,
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, bio: true, profilePicture: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.offerContract.groupBy({
        by: ["agentId"],
        where: { companyId, status: "Closed" },
        _count: { _all: true },
      }),
      prisma.marketplaceListings.findMany({
        where: { companyId },
        select: { contactName: true, email: true },
      }),
    ]);

    const closedCountMap = new Map<string, number>();
    for (const row of closedOffersByAgent) {
      if (row.agentId) closedCountMap.set(row.agentId, row._count._all);
    }

    const agents: AgentProfile[] = salesAgents.map((sa) => {
      const agentEmail = sa.user?.email?.toLowerCase();
      const agentName = sa.user?.name?.toLowerCase();
      const totalListings = listings.filter(
        (l) =>
          (agentEmail && l.email?.toLowerCase() === agentEmail) ||
          (agentName && l.contactName?.toLowerCase() === agentName)
      ).length;

      return {
        id: sa.id,
        name: sa.user?.name || "",
        email: sa.user?.email || "",
        phone: sa.user?.phone || "",
        bio: sa.user?.bio || "",
        profileImageUrl: sa.user?.profilePicture || "",
        isActive: sa.isActive,
        specialties: sa.specialties,
        regions: sa.regions,
        totalListings,
        closedDeals: sa.userId ? closedCountMap.get(sa.userId) || 0 : 0,
        joinedAt: sa.createdAt?.toISOString() || new Date().toISOString(),
      };
    });

    try {
      await cacheSet(cacheKey, agents, 60);
    } catch (e) {}

    return formatResponse(true, agents, "Agents fetched successfully", 200);
  } catch (error) {
    console.error("Error fetching agents:", error);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

// --- POST: Create a new agent ---
async function createAgent(req: Request, context: any) {
  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId;
    const {
      name,
      email,
      password,
      phone,
      bio,
      profileImageUrl,
      isActive = true,
      specialties = [],
      regions = [],
    } = body;

    if (!name || !email || !phone || !bio || !companyId)
      return formatResponse(
        false,
        null,
        "Missing required fields: name, email, phone, bio, companyId",
        400
      );

    // --- Subscription Plan Enforcement: Sales Agent Limit ---
    const agentCheck = await enforceSalesAgentLimit(companyId);
    if (!agentCheck.allowed) {
      return formatResponse(false, { upgradeRequired: agentCheck.upgradeRequired, currentCount: agentCheck.currentCount, limit: agentCheck.limit }, agentCheck.message, 403);
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser)
      return formatResponse(false, null, "User with this email already exists.", 409);

    const dealership = isVehicleBusiness(await prisma.company.findUnique({ where: { id: companyId }, select: { category: true, variant: true } }));
    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: ROLE.SALES_AGENT,
        phone,
        bio,
        profilePicture: profileImageUrl,
        emailVerified: false,
        staffProfile: {
          create: {
            companyId, jobTitle: dealership ? VEHICLE_SALES_TITLE : "Sales Agent", department: "Sales",
            // At a dealership they work the leads assigned to them. Widen this in Staff.
            ...(dealership ? { accessScope: "OWN_RECORDS" } : {}),
          },
        },
      },
    });

    const loginCode = Math.random().toString(36).substring(2, 8).toUpperCase();

    const newSalesAgent = await prisma.salesAgent.create({
      data: {
        userId: newUser.id,
        loginCode,
        phoneNumber: phone,
        companyId,
        isActive,
        specialties,
        regions,
      },
      include: { user: true, },
    });

    const agentProfile: AgentProfile = {
      id: newSalesAgent.id,
      name: newUser.name || "",
      email: newUser.email,
      phone: newUser.phone || "",
      bio: newUser.bio || "",
      profileImageUrl: newUser.profilePicture || "",
      isActive: newSalesAgent.isActive,
      specialties: newSalesAgent.specialties,
      regions: newSalesAgent.regions,
      totalListings: 0,
      closedDeals: 0,
      joinedAt: newSalesAgent.createdAt?.toISOString() || new Date().toISOString(),
    };

    try {
      await cacheDel(`tenant:${companyId}:sales-agents:*`);
      await cacheDel(`admin:sales-agents:*`);
    } catch (e) {}
    return formatResponse(true, agentProfile, "Agent created successfully", 201);
  } catch (error) {
    console.error("Error creating agent:", error);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

// ✅ Export handlers wrapped with withApiHandler
export const GET = withApiHandler(getAgents, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.view", "customers.view", "property.view", "services.view", "products.view"] });
export const POST = withApiHandler(createAgent, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.create"] });
