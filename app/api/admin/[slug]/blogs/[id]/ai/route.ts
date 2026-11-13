/**
 * app/api/admin/[slug]/blogs/[id]/ai/route.ts
 * AI Editorial Assistant endpoint respecting credits, plan limits, and editorial permissions.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { runEditorialAIAssist, EditorialAITask } from "@/lib/blog/aiEditorialService";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug, id } = await params;

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    if (!hasEditorialPermission(user?.role, "USE_AI_ASSIST")) {
      return NextResponse.json({ error: "Forbidden: AI editorial assist not permitted for role" }, { status: 403 });
    }

    const body = await request.json();
    const blog =
      id !== "new"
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
  } catch (error: any) {
    console.error("[ADMIN_BLOG_AI_ERROR]", error);
    return NextResponse.json({ error: error?.message || "AI editorial request failed" }, { status: 400 });
  }
}

