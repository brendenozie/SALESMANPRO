import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordSuppression } from "@/lib/email/suppressionAndQuota";

const addSuppressionSchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
  reason: z.enum(["HARD_BOUNCE", "COMPLAINT", "UNSUBSCRIBE", "MANUAL_BLOCK"]).default("MANUAL_BLOCK"),
  notes: z.string().trim().max(300).optional(),
});

export const GET = withApiHandler(
  async (req: NextRequest) => {
    try {
      const url = new URL(req.url);
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();
      const where: any = {};
      if (search) {
        where.email = { contains: search, mode: "insensitive" };
      }

      const [suppressions, total] = await Promise.all([
        prisma.emailSuppression.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.emailSuppression.count({ where }),
      ]);

      return formatResponse(true, { suppressions, total }, "Suppression list fetched", 200);
    } catch (err: any) {
      console.error("[SuperAdmin Suppressions API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch suppression list", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const POST = withApiHandler(
  async (req: NextRequest) => {
    try {
      const parsed = await parseJsonBody(req, addSuppressionSchema);
      if (!parsed.success) return parsed.response;

      const created = await recordSuppression({
        email: parsed.data.email,
        reason: parsed.data.reason,
        source: "SUPER_ADMIN",
        notes: parsed.data.notes,
      });

      return formatResponse(true, created, "Email added to global suppression list", 201);
    } catch (err: any) {
      console.error("[SuperAdmin Suppressions API] POST error:", err);
      return formatResponse(false, null, "Failed to add suppression entry", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const DELETE = withApiHandler(
  async (req: NextRequest) => {
    try {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (!id) {
        return formatResponse(false, null, "Suppression ID is required", 400);
      }
      await prisma.emailSuppression.delete({ where: { id } });
      return formatResponse(true, { deleted: true }, "Suppression entry removed", 200);
    } catch (err: any) {
      console.error("[SuperAdmin Suppressions API] DELETE error:", err);
      return formatResponse(false, null, "Failed to remove suppression entry", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
