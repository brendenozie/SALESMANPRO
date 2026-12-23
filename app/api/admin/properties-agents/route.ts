import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import { AgentProfile } from "@/app/admin/[slug]/agents/AgentsClient";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { REAL_ESTATE_AGENT_TITLE } from "@/lib/rbac/roleTemplates";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    async function getHandler(req: Request, context: HandlerContext) {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const cacheKey = buildTenantCacheKey(companyId, "properties-agents", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const [salesAgents, closedOffersByAgent, listings] = await Promise.all([
        prisma.salesAgent.findMany({
          take: 200,
          where: { companyId },
          include: { user: { select: { id: true, name: true, email: true, phone: true, bio: true, profilePicture: true } } },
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
      } catch (e) { }


      return formatResponse(true, agents, "Agents fetched successfully", 200);
    }

        async function postHandler(req: Request, context: HandlerContext) {
          const companyId = context.companyId;
          if (!companyId) {
            return formatResponse(false, null, "Tenant context is required", 403);
          }

          const parsedBody = await parseJsonBody(req, portalPayloadSchema);
          if (!parsedBody.success) return parsedBody.response;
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
          } = parsedBody.data as any;

            if (!name || !email || !phone || !bio) {
              return formatResponse(
                false,
                null,
                "Missing required fields: name, email, phone, bio",
                400
              );
            }

            const existingUser = await prisma.user.findUnique({ where: { email } });
            if (existingUser) {
              return formatResponse(false, null, "User with this email already exists", 409);
            }

            const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

            const newUser = await prisma.user.create({
              data: {
                name,
                email,
                password: hashedPassword,
                role: "AGENT",
                phone,
                bio,
                profilePicture: profileImageUrl,
                emailVerified: false,
                companyId,
                staffProfile: {
                  create: {
                    companyId,
                    jobTitle: REAL_ESTATE_AGENT_TITLE,
                    department: "Sales",
                    // Agents work the leads assigned to them. Widen this in Staff.
                    accessScope: "OWN_RECORDS",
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
              include: { user: true },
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
              await cacheDel(`tenant:${companyId}:properties-agents:*`);
              await cacheDel(`admin:properties-agents:*`);
            } catch (e) { }

            return formatResponse(true, agentProfile, "Agent created successfully", 201);
          }

          const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
          export const GET = withApiHandler(getHandler, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
          export const POST = withApiHandler(postHandler, { ...handlerOptions, requiredPermissions: ["staff.create"] });
