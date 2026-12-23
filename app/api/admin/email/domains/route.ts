import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { createTenantEmailDomain } from "@/lib/email/domainDnsService";

const createDomainSchema = z.object({
  domain: z.string().trim().min(3, "Domain is required").max(253),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const domains = await prisma.emailDomain.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          companyId: true,
          domain: true,
          status: true,
          ownershipVerified: true,
          spfStatus: true,
          dkimStatus: true,
          dmarcStatus: true,
          mxStatus: true,
          dkimSelector: true,
          sendingEnabled: true,
          receivingEnabled: true,
          dnsReport: true,
          lastCheckedAt: true,
          verifiedAt: true,
          createdAt: true,
          _count: { select: { identities: true } },
        },
      });
      return formatResponse(true, { domains }, "Email domains fetched successfully", 200);
    } catch (err: any) {
      console.error("[EmailDomains API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email domains", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createDomainSchema);
      if (!parsed.success) return parsed.response;

      const created = await createTenantEmailDomain(companyId, parsed.data.domain);
      return formatResponse(
        true,
        {
          id: created.id,
          domain: created.domain,
          status: created.status,
          ownershipVerified: created.ownershipVerified,
          spfStatus: created.spfStatus,
          dkimStatus: created.dkimStatus,
          dmarcStatus: created.dmarcStatus,
          mxStatus: created.mxStatus,
          dnsReport: created.dnsReport,
          sendingEnabled: created.sendingEnabled,
        },
        "Domain added. Configure the DNS records below and click Recheck DNS.",
        201
      );
    } catch (err: any) {
      if (err?.code === "P2002") {
        return formatResponse(false, null, "This domain is already configured for your workspace", 409);
      }
      console.error("[EmailDomains API] POST error:", err);
      return formatResponse(false, null, err?.message || "Failed to add email domain", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
