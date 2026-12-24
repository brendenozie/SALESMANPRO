import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import ReviewsClient, { ReviewItem } from "./ReviewsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function ReviewsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    notFound();
  }
  await requireAdminPage(company, "reviews");

  const rawReviews = await prisma.testimonial
    .findMany({
      where: { companyId: company.id },
      orderBy: [{ order: "asc" }, { id: "desc" }],
      take: 200,
      select: {
        id: true,
        quote: true,
        authorName: true,
        authorTitle: true,
        status: true,
        rating: true,
      },
    })
    .catch(() => []);

  const initialReviews: ReviewItem[] = rawReviews.map((r) => ({
    id: r.id,
    quote: r.quote,
    authorName: r.authorName || "Anonymous Client",
    authorTitle: r.authorTitle || "",
    status: r.status,
    rating: r.rating || 5,
  }));

  return (
    <ReviewsClient
      initialReviews={initialReviews}
      companyId={company.id}
      companyName={company.name || ""}
    />
  );
}
