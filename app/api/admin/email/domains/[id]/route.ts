import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const domainId = params?.id;

      if (!domainId) {
        return formatResponse(false, null, "Domain ID is required", 400);
      }

      const existing = await prisma.emailDomain.findFirst({
        where: { id: domainId, companyId },
        select: { id: true, domain: true },
      });

      if (!existing) {
        return formatResponse(false, null, "Email domain not found", 404);
      }

      await prisma.emailDomain.delete({ where: { id: existing.id } });
      return formatResponse(true, { deleted: true, domain: existing.domain }, "Email domain removed safely", 200);
    } catch (err: any) {
      console.error("[EmailDomains API] DELETE error:", err);
      return formatResponse(false, null, "Failed to remove email domain", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailDomain" } }
);
