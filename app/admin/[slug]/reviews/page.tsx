import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import ReviewsClient, { ReviewItem } from "./ReviewsClient";
import CourseReviewsPanel from "@/components/admin/courses/CourseReviewsPanel";
import { isCourseBusiness } from "@/lib/lms/courseBusiness";
import { courseReviews } from "@/lib/lms/reviews";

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

  const academy = isCourseBusiness(company);
  const [fromLearners, courses] = academy
    ? await Promise.all([courseReviews(company.id), prisma.course.findMany({ where: { companyId: company.id }, select: { id: true, title: true } })])
    : [[], []];
  const titles = new Map(courses.map((c) => [c.id, c.title]));

  return (
    <>
    {academy && <CourseReviewsPanel companyId={company.id} initial={fromLearners.slice(0, 200).map((r) => ({ id: r.id, course: titles.get(r.courseId) || "Deleted course", rating: r.rating, comment: r.comment, reviewerName: r.reviewerName, createdAt: r.createdAt.toISOString() }))} />}
    <ReviewsClient
      initialReviews={initialReviews}
      companyId={company.id}
      companyName={company.name || ""}
    />
    </>
  );
}
