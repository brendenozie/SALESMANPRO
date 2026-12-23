import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyTenantEmailDomain } from "@/lib/email/domainDnsService";

export const POST = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const domainId = params?.id;

      if (!domainId) {
        return formatResponse(false, null, "Domain ID is required", 400);
      }

      const { domain, report } = await verifyTenantEmailDomain(domainId, companyId);
      return formatResponse(
        true,
        {
          id: domain.id,
          domain: domain.domain,
          status: domain.status,
          sendingEnabled: domain.sendingEnabled,
          ownershipVerified: domain.ownershipVerified,
          spfStatus: domain.spfStatus,
          dkimStatus: domain.dkimStatus,
          dmarcStatus: domain.dmarcStatus,
          mxStatus: domain.mxStatus,
          lastCheckedAt: domain.lastCheckedAt?.toISOString() || null,
          report,
        },
        report.overallStatus === "VERIFIED"
          ? `Domain ${domain.domain} is verified and ready for authenticated sending!`
          : `DNS checked for ${domain.domain}. Complete any remaining pending records.`,
        200
      );
    } catch (err: any) {
      console.error("[EmailDomainVerify API] POST error:", err);
      return formatResponse(false, null, err?.message || "Failed to verify domain DNS", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailDomain" } }
);
