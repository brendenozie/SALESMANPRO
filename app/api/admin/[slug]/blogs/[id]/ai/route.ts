/**
 * app/api/admin/[slug]/blogs/[id]/ai/route.ts
 * AI Editorial Assistant endpoint respecting credits, plan limits, and editorial permissions.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { runEditorialAIAssist, EditorialAITask } from "@/lib/blog/aiEditorialService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const aiAssistSchema = z.object({
  task: z.string().trim().min(1, "task is required"),
  title: z.string().optional(),
  content: z.string().optional(),
  topic: z.string().optional(),
  targetLanguage: z.string().optional(),
  tone: z.string().optional(),
  modelId: z.string().optional(),
});

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;
      const id = resolvedParams?.id;

      const authRes = await authorizeBlogAdmin(user, slug, "USE_AI_ASSIST");
      if (!authRes.ok) return NextResponse.json({ error: authRes.error }, { status: authRes.status });

      const parsed = await parseJsonBody(request, aiAssistSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const body = parsed.data;
      const blog =
        id && id !== "new" && isValidObjectId(id)
          ? await prisma.blog.findFirst({
            where: { id, companyId: authRes.companyId, isDeleted: false },
            select: { id: true, title: true, content: true },
          })
          : null;

      const result = await runEditorialAIAssist({
        companyId: authRes.companyId,
        userId: user.id,
        task: body.task as EditorialAITask,
        title: body.title || blog?.title,
        content: body.content || blog?.content,
        topic: body.topic,
        targetLanguage: body.targetLanguage,
        tone: body.tone,
        modelId: body.modelId,
      });

      return NextResponse.json({ success: true, ...result });
    } catch (error) {
      console.error("[ADMIN_BLOG_AI_ERROR]", error);
      return NextResponse.json({ error: "AI editorial request failed" }, { status: 400 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
