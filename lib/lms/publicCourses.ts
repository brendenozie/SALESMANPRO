/** lib/lms/publicCourses.ts: courses as the academy's website shows them. Drafts never leave this file. */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { ON_SALE, visibleModules } from "./access";
import { cleanCourseInfo } from "./courseInfo";
import { courseReviews } from "./reviews";

const CARD = {
  id: true, title: true, description: true, imageUrl: true, price: true, duration: true, rating: true, publicInfo: true, createdAt: true, companyId: true,
  modules: { orderBy: { order: "asc" }, select: { id: true, title: true, description: true, isPublished: true, lessons: { orderBy: { order: "asc" }, select: { id: true, title: true, description: true, duration: true, isFreePreview: true, isPublished: true, videoUrl: true } } } },
  CourseEducatorAssignment: { select: { educator: { select: { bio: true, user: { select: { name: true, image: true } } } } } },
  _count: { select: { enrollments: { where: { status: { in: ["ENROLLED", "IN_PROGRESS", "COMPLETED"] } } } } },
} satisfies Prisma.CourseSelect;

function card(course: Prisma.CourseGetPayload<{ select: typeof CARD }>, reviewCount: number) {
  const modules = visibleModules(course.modules);
  const lessons = modules.flatMap((m) => m.lessons);
  const minutes = lessons.reduce((sum, l) => sum + Number(l.duration || 0), 0);
  const info = cleanCourseInfo(course.publicInfo);
  return {
    id: course.id, title: course.title, description: course.description || "", imageUrl: course.imageUrl || "", price: Math.max(0, Number(course.price || 0)),
    duration: course.duration || (minutes >= 60 ? `${Math.round((minutes / 60) * 10) / 10} hours` : minutes > 0 ? `${minutes} minutes` : ""),
    level: info.level, categoryId: info.categoryId, lessonsCount: lessons.length, modulesCount: modules.length, learners: course._count.enrollments,
    // Only what learners wrote. A number typed in the admin is not a review.
    rating: reviewCount > 0 ? Number(course.rating || 0) : 0, reviewCount,
    instructors: course.CourseEducatorAssignment.map((a) => ({ name: a.educator.user?.name || "", bio: a.educator.bio || "", image: a.educator.user?.image || "" })).filter((i) => i.name),
    createdAt: course.createdAt?.toISOString() || "",
  };
}
export type PublicCourse = ReturnType<typeof card>;

const countReviews = async (companyId: string) => {
  const counts = new Map<string, number>();
  for (const r of await courseReviews(companyId)) counts.set(r.courseId, (counts.get(r.courseId) || 0) + 1);
  return counts;
};

/** Every course on sale and shown on the website, newest first. One that is on sale but not shown opens by its link only. */
export async function publicCourses(companyId: string, take = 200): Promise<PublicCourse[]> {
  const [courses, reviews] = await Promise.all([
    prisma.course.findMany({ where: { companyId, status: { in: [...ON_SALE] }, isPublicStorefront: true }, orderBy: { createdAt: "desc" }, take, select: CARD }),
    countReviews(companyId),
  ]);
  return courses.map((c) => card(c, reviews.get(c.id) || 0));
}

export async function publicCourse(companyId: string, courseId: string) {
  const course = await prisma.course.findFirst({ where: { id: courseId, companyId, status: { in: [...ON_SALE] } }, select: { ...CARD, _count: CARD._count } });
  if (!course) return null;
  const [reviews, others] = await Promise.all([courseReviews(companyId, courseId), publicCourses(companyId, 24)]);
  const base = card(course, reviews.length);
  const info = cleanCourseInfo(course.publicInfo);
  return {
    ...base,
    companyId: course.companyId,
    audience: info.audience, outcomes: info.outcomes, requirements: info.requirements, faqs: info.faqs,
    modules: visibleModules(course.modules).map((m) => ({ id: m.id, title: m.title, description: m.description || "", lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, minutes: Number(l.duration || 0), preview: l.isFreePreview, video: Boolean(l.videoUrl) })) })),
    reviews: reviews.slice(0, 12).map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, reviewerName: r.reviewerName, createdAt: r.createdAt.toISOString() })),
    // Same category first, then the newest.
    related: others.filter((o) => o.id !== course.id).sort((a, b) => Number(b.categoryId === base.categoryId && !!base.categoryId) - Number(a.categoryId === base.categoryId && !!base.categoryId)).slice(0, 3),
  };
}
export type PublicCourseDetail = NonNullable<Awaited<ReturnType<typeof publicCourse>>>;

export type CourseSort = "newest" | "priceAsc" | "priceDesc" | "rating" | "popular";
export interface CourseFilter { search?: string; category?: string; level?: string; price?: string; sort?: string; ids?: string }

/** Search and filters of the catalogue page. */
export function filterCourses(courses: PublicCourse[], f: CourseFilter): PublicCourse[] {
  const words = (f.search || "").toLowerCase().split(/\s+/).filter(Boolean);
  const ids = (f.ids || "").split(",").map((i) => i.trim()).filter(Boolean);
  const found = courses.filter((c) => {
    const text = `${c.title} ${c.description} ${c.level} ${c.instructors.map((i) => i.name).join(" ")}`.toLowerCase();
    return words.every((w) => text.includes(w)) && (!f.category || c.categoryId === f.category) && (!f.level || c.level === f.level) &&
      (f.price === "free" ? c.price === 0 : f.price === "paid" ? c.price > 0 : true) && (ids.length === 0 || ids.includes(c.id));
  });
  const by: Record<string, (a: PublicCourse, b: PublicCourse) => number> = {
    priceAsc: (a, b) => a.price - b.price, priceDesc: (a, b) => b.price - a.price, rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount, popular: (a, b) => b.learners - a.learners,
  };
  return by[f.sort || ""] ? [...found].sort(by[f.sort || ""]) : found;
}
