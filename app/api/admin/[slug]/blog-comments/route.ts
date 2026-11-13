/**
 * app/api/admin/[slug]/blog-comments/route.ts
 * Blog comment moderation endpoint (APPROVED | HIDDEN | SPAM | DELETED).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug } = await params;

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    if (!hasEditorialPermission(user?.role, "MODERATE_COMMENTS")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const blogId = searchParams.get("blogId");

    const where: any = {
      blog: { companyId: authRes.companyId },
      ...(status && status !== "ALL" ? { status } : {}),
      ...(blogId ? { blogId } : {}),
    };

    const comments = await prisma.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        blog: { select: { id: true, title: true, slug: true } },
        user: { select: { id: true, name: true, email: true, image: true } },
      },
    });

    return NextResponse.json({ success: true, comments });
  } catch (error: any) {
    console.error("[ADMIN_BLOG_COMMENTS_GET]", error);
    return NextResponse.json({ error: "Failed to load comments" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug } = await params;

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    if (!hasEditorialPermission(user?.role, "MODERATE_COMMENTS")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { commentId, status } = await request.json();
    const allowed = new Set(["PENDING", "APPROVED", "HIDDEN", "SPAM", "DELETED"]);
    if (!commentId || !allowed.has(status)) {
      return NextResponse.json({ error: "Valid commentId and status are required" }, { status: 400 });
    }

    const existing = await prisma.comment.findFirst({
      where: { id: commentId, blog: { companyId: authRes.companyId } },
    });
    if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    const updated = await prisma.comment.update({
      where: { id: commentId },
      data: { status },
    });

    return NextResponse.json({ success: true, comment: updated });
  } catch (error: any) {
    console.error("[ADMIN_BLOG_COMMENTS_PATCH]", error);
    return NextResponse.json({ error: "Failed to moderate comment" }, { status: 500 });
  }
}

