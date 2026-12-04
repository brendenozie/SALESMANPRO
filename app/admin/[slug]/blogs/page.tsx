import React from "react";
import BlogsClient from "./BlogsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";

export type BlogItem = {
  id: string;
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

  const companyId = company.id;

  const andClauses: any[] = [];
  if (categoryParam) {
    andClauses.push({ OR: [{ category: categoryParam }, { categories: { has: categoryParam } }] });
  }
  if (searchParam.trim()) {
    const q = searchParam.trim();
    andClauses.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { excerpt: { contains: q, mode: "insensitive" } },
        { authorName: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  if (healthParam === "missing-image") {
    andClauses.push({ status: { not: "ARCHIVED" } });
    andClauses.push({ OR: [{ coverImage: null }, { coverImage: "" }] });
  } else if (healthParam === "missing-seo") {
    andClauses.push({ status: { not: "ARCHIVED" } });
    andClauses.push({
      OR: [
        { seo: { is: null } },
        { seo: { is: { description: null } } },
        { seo: { is: { description: "" } } },
      ],
    });
  } else if (healthParam === "overdue-scheduled") {
    andClauses.push({ status: "SCHEDULED" });
    andClauses.push({ scheduledAt: { lte: new Date() } });
  } else if (healthParam === "pending-review") {
    andClauses.push({ status: { in: ["SUBMITTED", "UNDER_REVIEW", "REVISION_REQUESTED"] } });
  }

  const whereClause: any = {
    companyId,
    isDeleted: isTrash,
    ...(statusParam && statusParam !== "ALL" && !isTrash ? { status: statusParam } : {}),
    ...(andClauses.length ? { AND: andClauses } : {}),
  };

  const orderByClause: any =
    sortParam === "newest"
      ? { createdAt: "desc" }
      : sortParam === "views"
        ? { views: "desc" }
        : sortParam === "likes"
          ? { likes: "desc" }
          : { updatedAt: "desc" };

  const [rawBlogs, totalItems, rawCategories, rawBlogCategories] = await Promise.all([
    prisma.blog.findMany({
      where: whereClause,
      orderBy: orderByClause,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        seo: true,
        author: { select: { name: true, image: true } },
      },
    }),
    prisma.blog.count({ where: whereClause }),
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
    companyId: b.companyId,
    title: b.title,
    slug: b.slug,
    excerpt: b.excerpt ?? null,
    coverImage: b.coverImage ?? null,
    categories: b.categories ?? [],
    category: b.category ?? null,
    subCategory: b.subCategory ?? null,
    tags: b.tags ?? [],
    author: b.author
      ? { name: b.author.name || b.authorName || "Staff", profileImage: b.author.image || undefined }
      : b.authorName
        ? { name: b.authorName }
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
    />
  );
}
