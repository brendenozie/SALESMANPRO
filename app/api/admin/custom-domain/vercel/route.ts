import { cacheDel, cacheGet } from "@/lib/cache";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { enforceCustomDomain } from "@/lib/subscriptions/enforce-limits";
import { z } from "zod";

const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const VERCEL_PROJECT_ID = process.env.VERCEL_PROJECT_ID;
const VERCEL_TEAM_ID = process.env.VERCEL_TEAM_ID;

const domainSchema = z.object({
  domain: z
    .string()
    .min(3)
    .regex(
      /^(?!:\/\/)([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/,
      "Invalid domain format"
    ),
});

  export const GET = withApiHandler(
    async (_req: NextRequest, context) => {
      const userId = context.user!.id;
      const companyId = context.companyId!;

      try {
        const cacheKey = `admin:vercel:${userId}:status`;

          try {
            const cached = await cacheGet(cacheKey);
            if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
          } catch (e) { }

          const company = await prisma.company.findUnique({
            where: { id: companyId },
            select: { domain: true, domainVerified: true },
          });

          if (!company?.domain) {
            return formatResponse(
              false,
              null,
              "No domain configured for this account",
              404
            );
          }

          try {
            const vercelResponse = await fetch(
              `https://api.vercel.com/v6/domains/${company.domain}/config${VERCEL_TEAM_ID ? `?teamId=${VERCEL_TEAM_ID}` : ""
              }`,
              {
                headers: {
                  Authorization: `Bearer ${VERCEL_TOKEN}`,
                },
              }
            );

            if (vercelResponse.status === 404) {
              return formatResponse(
                false,
                null,
                "Domain not found on infrastructure provider",
                404
              );
            }

            if (!vercelResponse.ok) {
              return formatResponse(
                false,
                null,
                "Failed to retrieve domain status",
                vercelResponse.status
              );
            }

            const data = await vercelResponse.json();

            const isActive = data.verified && !data.misconfigured;

            // Sync DB only if state changed
            if (isActive && !company.domainVerified) {
                await prisma.company.update({
                  where: { id: companyId },
                  data: { domainVerified: true },
                });
              }

      try {
                await cacheDel(`tenant:${userId}:vercel:*`);
                await cacheDel(`admin:vercel:*`);
              } catch (e) { }

              return formatResponse(
                true,
                {
                  domain: company.domain,
                  status: isActive ? "ACTIVE" : "PENDING",
                  verified: data.verified,
                  misconfigured: data.misconfigured,
                  dnsRecords: data.records ?? [],
                },
                "Status retrieved"
              );
            } catch (error) {
              console.error("Domain Status Poll Error:", error);
              return formatResponse(
                false,
                null,
                "Failed to poll domain status",
                500
              );
            }
          } catch (error) {
            console.error("Domain Retrieval Error:", error);
            return formatResponse(
              false,
              null,
              "Failed to retrieve domain information",
              500
            );
    }
  },
    { requireAuth: true, requireTenant: true, requireRateLimit: true }
  );

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        const userId = context.user!.id;
        const companyId = context.companyId!;

        const parsed = await parseJsonBody(req, domainSchema);
        if ("error" in parsed) {
          return parsed.error;
        }

        const cleanDomain = parsed.data.domain.trim().toLowerCase();

        try {
          // --- Subscription Plan Enforcement: Custom Domain Gate ---
          const domainCheck = await enforceCustomDomain(companyId);
          if (!domainCheck.allowed) {
            return formatResponse(false, { upgradeRequired: domainCheck.upgradeRequired }, domainCheck.message, 403);
          }

            // Prevent duplicate domain usage
            const existing = await prisma.company.findFirst({
              where: { domain: cleanDomain },
              select: { id: true },
            });

            if (existing) {
              return formatResponse(
                false,
                null,
                "Domain already in use by another account",
                409
              );
            }

            const vercelResponse = await fetch(
              `https://api.vercel.com/v9/projects/${VERCEL_PROJECT_ID}/domains${VERCEL_TEAM_ID ? `?teamId=${VERCEL_TEAM_ID}` : ""
              }`,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${VERCEL_TOKEN}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ name: cleanDomain }),
              }
            );

            const vercelData = await vercelResponse.json();

            if (!vercelResponse.ok) {
              return formatResponse(
                false,
                vercelData,
                vercelData.error?.message || "Vercel integration failed",
                vercelResponse.status
              );
            }

            await prisma.company.update({
              where: { id: companyId },
              data: {
                domain: cleanDomain,
                domainVerified: Boolean(vercelData.verified),
              },
            });

      try {
          await cacheDel(`tenant:${userId}:vercel:*`);
          await cacheDel(`admin:vercel:*`);
        } catch (e) { }
        return formatResponse(
          true,
          {
            domain: cleanDomain,
            verified: Boolean(vercelData.verified),
            requiredDnsConfig: vercelData.verification ?? [],
          },
          "Domain added. SSL provisioning initiated."
        );
      } catch (error) {
        console.error("Custom Domain Provision Error:", error);
        return formatResponse(
          false,
          null,
          "Internal server error during provisioning",
          500
        );
      }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
