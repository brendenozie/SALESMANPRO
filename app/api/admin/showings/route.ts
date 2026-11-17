import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

    async function resolvePublicCompanyId(idOrSlug: string): Promise<string | null> {
      if (isValidObjectId(idOrSlug)) {
        const comp = await prisma.company.findUnique({ where: { id: idOrSlug }, select: { id: true } });
        return comp?.id || null;
      }
      const comp = await prisma.company.findFirst({
        where: { slug: idOrSlug },
        select: { id: true },
      });
      return comp?.id || null;
    }

      async function getShowings(_req: Request, context: HandlerContext) {
        const companyId = context.companyId;
        if (!companyId) {
          return formatResponse(false, null, "Tenant context is required", 403);
        }

        const cacheKey = buildTenantCacheKey(companyId, "showings", {});
        try {
          const cached = await cacheGet(cacheKey);
          if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
        } catch (e) { }

        const showings = await prisma.showing.findMany({
          where: { companyId },
          include: {
            agent: true,
            consumer: true,
          },
          orderBy: { dateTime: "asc" },
          take: 200,
        });

        try {
          await cacheSet(cacheKey, showings, 60);
        } catch (e) { }

      return formatResponse(true, showings, "Showings fetched successfully", 200);
    }

    async function createShowing(req: Request) {
      try {
        const body = await req.json();
        const {
          companyId: rawCompanyId,
          propertyId,
          propertyName,
          clientId,
          clientName,
          agentId,
          agentName,
          dateTime,
          status,
          notes,
          consumerId,
        } = body;

          if (!rawCompanyId || !propertyId || !propertyName || !clientName || !dateTime) {
            return formatResponse(false, null, "Missing required fields", 400);
          }

          const companyId = await resolvePublicCompanyId(rawCompanyId);
          if (!companyId) {
            return formatResponse(false, null, "Company not found", 404);
          }

          if (isNaN(new Date(dateTime).getTime())) {
            return formatResponse(false, null, "Invalid dateTime format. Must be a valid date string.", 400);
          }

          const validStatuses = ["Scheduled", "Completed", "Canceled", "Requested", "Confirmed", "Rescheduled", "No_Show"];
          if (status && !validStatuses.includes(status)) {
            return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
          }

          const requestedTime = new Date(dateTime);
          const windowStart = new Date(requestedTime.getTime() - 30 * 60 * 1000);
          const windowEnd = new Date(requestedTime.getTime() + 30 * 60 * 1000);

            if (agentId && isValidObjectId(agentId)) {
              const existingAgentShowing = await prisma.showing.findFirst({
                where: {
                  companyId,
                  agentId,
                  status: { in: ["Scheduled", "Confirmed"] },
                  dateTime: { gte: windowStart, lte: windowEnd },
                },
              });
              if (existingAgentShowing) {
                return formatResponse(
                  false,
                  null,
                  "Agent is already scheduled for another showing within this 30-minute time window.",
                  409
                );
              }
            }

            const newShowing = await prisma.showing.create({
              data: {
                company: { connect: { id: companyId } },
                propertyId,
                propertyName,
                ...(consumerId || clientId ? { clientId: consumerId || clientId } : {}),
                clientName,
                ...(agentId && isValidObjectId(agentId) ? { agentId } : {}),
                agentName,
                dateTime: new Date(dateTime),
                status: status || "Scheduled",
                notes,
              },
            });

            try {
              await cacheDel(`tenant:${companyId}:showings:*`);
              await cacheDel(`admin:showings:*`);
            } catch (e) { }

            return formatResponse(true, newShowing, "Showing created successfully", 201);
          } catch (error: any) {
            console.error("Error creating showing:", error);
            if (error.code === "P2025") {
              return formatResponse(false, null, "Referenced property, client, or agent not found", 404);
            }
            return formatResponse(false, null, "Failed to create showing", 500);
          }
        }

        export const GET = withApiHandler(getShowings, {
          requireAuth: true,
          requireTenant: true,
          requireRateLimit: true,
        });
        export const POST = withApiHandler(createShowing, { requireAuth: false, requireRateLimit: true });
