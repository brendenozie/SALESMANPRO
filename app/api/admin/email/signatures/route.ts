import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const signatureSchema = z.object({
  name: z.string().trim().min(1, "Signature name is required").max(100),
  htmlContent: z.string().trim().min(1, "Signature content is required").max(8000),
  isDefault: z.boolean().default(false),
});

function sanitizeSignatureHtml(html: string): string {
  return html
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
}

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const signatures = await prisma.emailSignature.findMany({
        where: { companyId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      });
      return formatResponse(true, { signatures }, "Email signatures fetched", 200);
    } catch (err: any) {
      console.error("[EmailSignatures API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch signatures", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, signatureSchema);
      if (!parsed.success) return parsed.response;

      if (parsed.data.isDefault) {
        await prisma.emailSignature.updateMany({
          where: { companyId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await prisma.emailSignature.create({
        data: {
          companyId,
          userId: context.user?.id || null,
          name: parsed.data.name,
          htmlContent: sanitizeSignatureHtml(parsed.data.htmlContent),
          isDefault: parsed.data.isDefault,
        },
      });

      return formatResponse(true, created, "Email signature created", 201);
    } catch (err: any) {
      console.error("[EmailSignatures API] POST error:", err);
      return formatResponse(false, null, "Failed to create signature", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
