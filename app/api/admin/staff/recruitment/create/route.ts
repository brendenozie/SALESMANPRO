import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const createCandidateSchema = z.object({
  name: z.string().trim().min(1, "Candidate name is required"),
  email: z.string().email("Valid email is required"),
  position: z.string().trim().min(1, "Position is required"),
  source: z.string().optional(),
  score: z.coerce.number().int().min(0).max(100).optional(),
  notes: z.string().optional(),
});

export const POST = withApiHandler(
  async (request: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

      const parsed = await parseJsonBody(request, createCandidateSchema);
      if (!parsed.success) return parsed.response;

      const { name, email, position, source, score, notes } = parsed.data;

      const candidate = await prisma.candidate.create({
        data: {
          companyId,
          name,
          email,
          position,
          source: source || "Direct Referral",
          score: score ?? 0,
          notes,
          stage: "Applied",
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:recruitment:*`),
          cacheDel(`admin:recruitment:*`),
        ]);
      } catch (e) {}
      return NextResponse.json({ success: true, data: candidate }, { status: 201 });
    } catch (error) {
      console.error("Candidate creation error:", error);
      return NextResponse.json({ error: "Failed to create candidate" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.create", "staff.edit"] },
);
