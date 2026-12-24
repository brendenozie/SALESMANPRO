import React from "react";
import BlogsClient from "./BlogsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { resolveEditorialAccess } from "@/lib/blog/access";
import { listAdminBlogs } from "@/lib/blog/contentService";
import { EDITORIAL_ACTIONS } from "@/lib/blog/permissions";

export type BlogItem = {
  id: string;
  authorId?: string | null;
  assignedToId?: string | null;
  companyId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content?: string | null;
  coverImage: string | null;
  categories: string[];
  category: string | null;
  subCategory: string | null;
  tags: string[];
  author: { name: string; profileImage?: string } | null;
  status: string;
  articleType?: string | null;
  scheduledAt?: string | null;
  publishedAt: string | null;
  views: number;
  likes: number;
  wordCount?: number | null;
  readingTimeMinutes?: number | null;
  isPremium?: boolean | null;
  currency?: string | null;
  price?: number | null;
  createdAt: string;
  updatedAt: string;
  seo?: {
    id: string;
    title?: string;
    description?: string;
    keywords: string[];
  };
};

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function BlogsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const page =
    typeof resolvedSearchParams.page === "string"
      ? Math.max(1, parseInt(resolvedSearchParams.page, 10) || 1)
      : 1;
  const statusParam = typeof resolvedSearchParams.status === "string" ? resolvedSearchParams.status : "ALL";
  const healthParam = typeof resolvedSearchParams.health === "string" ? resolvedSearchParams.health : "";
  const categoryParam = typeof resolvedSearchParams.category === "string" ? resolvedSearchParams.category : "";
  const searchParam = typeof resolvedSearchParams.search === "string" ? resolvedSearchParams.search : "";
  const sortParam = typeof resolvedSearchParams.sort === "string" ? resolvedSearchParams.sort : "updated";
  const isTrash = statusParam === "TRASH";
  const limit = 12;

  const session = await getAuthSession();
  const identifier = slug || (session?.user as any)?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-gray-500">Company not found</div>;
  }
  await requireAdminPage(company, "blogs");

  const companyId = company.id;

  const access = await resolveEditorialAccess(session?.user, companyId);
  if (access.role === "NONE") {
    return <div className="p-8 text-center text-gray-500 dark:text-gray-400">You do not have access to articles.</div>;
  }

  const [{ blogs: rawBlogs, total: totalItems }, rawCategories, rawBlogCategories] = await Promise.all([
    listAdminBlogs(companyId, access.visibleArticles, {
      status: statusParam,
      trashed: isTrash,
      category: categoryParam,
      search: searchParam,
      health: healthParam,
      sort: sortParam,
      authorId: resolvedSearchParams.mine === "true" ? access.userId : null,
      page,
      limit,
    }),
    prisma.storeCategory.findMany({
      where: { companyId },
      orderBy: { sortOrder: "asc" },
      include: { category: { select: { id: true, name: true, image: true, tags: true, status: true } } },
    }),
    prisma.blogCategory
      .findMany({
        where: { companyId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      })
      .catch(() => []),
  ]);

  const dedicatedBlogCategories = (rawBlogCategories as any[]).map((bc) => ({
    id: bc.id,
    displayName: bc.name,
    name: bc.name,
    slug: bc.slug,
    description: bc.description || "",
    image: bc.image || "",
    isVisible: bc.isVisible ?? true,
    subcategories: [],
    allBrands: [],
  }));

  const storeFallbackCategories = rawCategories.map((sc) => {
    const resolvedName = sc.displayName || sc.category?.name || "General";
    return {
      id: sc.id,
      categoryId: sc.categoryId || sc.category?.id || undefined,
      displayName: resolvedName,
      name: resolvedName,
      icon: sc.icon || "",
      image: sc.image || sc.category?.image || "",
      tags: sc.category?.tags || [],
      status: sc.category?.status || "ACTIVE",
      subcategories: Array.isArray(sc.subcategories) ? sc.subcategories : [],
      allBrands: Array.isArray(sc.allBrands) ? sc.allBrands : [],
      category: sc.category
        ? {
          id: sc.category.id,
          name: sc.category.name,
          image: sc.category.image,
        }
        : undefined,
    };
  });

  // Merge dedicated BlogCategories first, followed by any non-duplicate store categories
  const seenCatNames = new Set(dedicatedBlogCategories.map((c) => c.name.toLowerCase()));
  const categoriesData = [
    ...dedicatedBlogCategories,
    ...storeFallbackCategories.filter((c) => !seenCatNames.has(c.displayName.toLowerCase())),
  ];

  const blogsData: BlogItem[] = rawBlogs.map((b: any) => ({
    id: b.id,
    authorId: b.authorId ?? null,
    assignedToId: b.assignedToId ?? null,
    companyId: b.companyId,
    title: b.title,
    slug: b.slug,
    excerpt: b.excerpt ?? null,
    coverImage: b.coverImage ?? null,
    categories: b.categories ?? [],
    category: b.category ?? null,
    subCategory: b.subCategory ?? null,
    tags: b.tags ?? [],
    author:
      b.authorName || b.author
        ? { name: b.authorName || b.author?.name || "Staff", profileImage: b.author?.image || undefined }
        : null,
    status: b.status,
    articleType: b.articleType ?? "STANDARD",
    scheduledAt: b.scheduledAt ? b.scheduledAt.toISOString() : null,
    publishedAt: b.publishedAt ? b.publishedAt.toISOString() : null,
    views: b.views ?? 0,
    likes: b.likes ?? 0,
    wordCount: b.wordCount ?? 0,
    readingTimeMinutes: b.readingTimeMinutes ?? 1,
    isPremium: b.isPremium ?? false,
    currency: b.currency ?? "KES",
    price: b.price ?? 0,
    createdAt: b.createdAt.toISOString(),
    updatedAt: (b.updatedAt || b.createdAt).toISOString(),
    seo: b.seo
      ? {
        id: b.seo.id,
        title: b.seo.title ?? undefined,
        description: b.seo.description ?? undefined,
        keywords: b.seo.keywords ?? [],
      }
      : undefined,
  }));

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  const teamRows = access.can("EDIT_ANY")
    ? await prisma.staffProfile.findMany({
        where: { companyId, employmentStatus: "ACTIVE" },
        select: { userId: true, jobTitle: true, user: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
        take: 200,
      })
    : [];
  const team = teamRows
    .filter((t) => t.userId)
    .map((t) => ({ id: t.userId as string, name: t.user?.name || "Unnamed", jobTitle: t.jobTitle || "" }));

  return (
    <BlogsClient
      companyId={companyId}
      companySlug={company.slug || slug}
      categoriesData={categoriesData}
      blogs={blogsData}
      totalItems={totalItems}
      totalPages={totalPages}
      currentPage={page}
      perPage={limit}
      can={EDITORIAL_ACTIONS.filter(access.can)}
      team={team}
      userId={access.userId}
    />
  );
}
