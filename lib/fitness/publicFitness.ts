/**
 * lib/fitness/publicFitness.ts
 *
 * What visitors see of a gym, the same for every theme. Public columns only: never a trainer's email, phone, pay or
 * account, never who is booked, and never the lessons of a programme somebody has not bought.
 */
import prisma from "@/server/db/prismadb";
import { addDays } from "./rules";

export async function findGym(slug: string) {
  return prisma.company.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, domain: true, currency: true } });
}

const trainerSelect = { id: true, specialty: true, bio: true, photoUrl: true, profilePicture: true, certifications: true, user: { select: { name: true, image: true } } } as const;
const presentTrainer = (t: any) => ({
  id: t.id as string, name: (t.user?.name || "Trainer") as string, specialty: (t.specialty || null) as string | null, bio: (t.bio || null) as string | null,
  photo: (t.photoUrl || t.profilePicture || t.user?.image || null) as string | null, certifications: (t.certifications || []) as string[],
});
export type PublicTrainer = ReturnType<typeof presentTrainer>;

export async function listTrainers(companyId: string, take = 60): Promise<PublicTrainer[]> {
  const trainers = await prisma.educator.findMany({ where: { companyId, status: "ACTIVE" }, select: trainerSelect, orderBy: { createdAt: "asc" }, take });
  return trainers.map(presentTrainer);
}

const presentPlan = (p: any, currency: string) => ({
  id: p.id as string, name: p.name as string, description: (p.description || null) as string | null, price: Number(p.price || 0), currency, interval: p.interval as string, durationDays: p.durationDays as number,
  hasGymAccess: Boolean(p.hasGymAccess), hasClassAccess: Boolean(p.hasClassAccess), hasDigitalAccess: Boolean(p.hasDigitalAccess), features: (p.features || []) as string[],
  credits: p.planType === "CREDIT_PACK" ? ((p.totalCredits ?? 10) as number) : null, branches: (p.allowedLocationIds || []) as string[],
});
export type PublicPlan = ReturnType<typeof presentPlan>;

export async function listPlans(companyId: string, currency = "KES"): Promise<PublicPlan[]> {
  const plans = await prisma.membershipPlan.findMany({ where: { companyId, isActive: true }, orderBy: { price: "asc" }, take: 60 });
  return plans.map((p) => presentPlan(p, currency));
}

const presentClass = (c: any, currency: string) => ({
  id: c.id as string, title: c.title as string, description: (c.description || null) as string | null, startTime: new Date(c.startTime).toISOString(), endTime: new Date(c.endTime).toISOString(),
  price: Number(c.price || 0), currency, spotsLeft: Math.max(0, c.maxCapacity - c.bookedCount), capacity: c.maxCapacity as number, isFull: c.bookedCount >= c.maxCapacity,
  trainer: c.educator ? { id: c.educator.id as string, name: (c.educator.user?.name || "Trainer") as string } : null, location: c.location ? { id: c.location.id as string, name: c.location.name as string } : null,
});
export type PublicClass = ReturnType<typeof presentClass>;

export async function listClasses(companyId: string, currency = "KES", options: { days?: number; take?: number } = {}): Promise<PublicClass[]> {
  const now = new Date();
  const classes = await prisma.fitnessClassSchedule.findMany({
    where: { companyId, isCancelled: false, startTime: { gt: now, lte: addDays(now, options.days || 60) } },
    select: { id: true, title: true, description: true, startTime: true, endTime: true, price: true, maxCapacity: true, bookedCount: true, educator: { select: { id: true, user: { select: { name: true } } } }, location: { select: { id: true, name: true } } },
    orderBy: { startTime: "asc" }, take: options.take || 200,
  });
  return classes.map((c) => presentClass(c, currency));
}

const branchSelect = { id: true, name: true, slug: true, description: true, imageUrl: true, address: true, addressLine1: true, city: true, phone: true, openHours: true, latitude: true, longitude: true, status: true } as const;
export async function listBranches(companyId: string) {
  const [own, linked] = await Promise.all([
    prisma.location.findMany({ where: { companyId, visible: true, status: { not: "CLOSED" as any } }, select: branchSelect, orderBy: { sortOrder: "asc" }, take: 60 }),
    prisma.companyLocation.findMany({ where: { companyId }, select: { location: { select: { ...branchSelect, visible: true } } }, take: 60 }),
  ]);
  const all = new Map<string, any>();
  // A linked place without an address is a city from the shared tree, not a branch.
  for (const l of [...own, ...linked.map((c) => c.location).filter((l): l is NonNullable<typeof l> => Boolean(l?.visible && l.status !== "CLOSED" && (l.address || l.addressLine1 || l.openHours)))]) all.set(l.id, l);
  return [...all.values()].map((l) => ({
    id: l.id as string, name: l.name as string, description: (l.description || null) as string | null, image: (l.imageUrl || null) as string | null, address: ([l.address || l.addressLine1, l.city].filter(Boolean).join(", ") || null) as string | null,
    phone: (l.phone || null) as string | null, openHours: (l.openHours || null) as string | null,
  }));
}
export type PublicBranch = Awaited<ReturnType<typeof listBranches>>[number];

const programSelect = {
  id: true, title: true, description: true, imageUrl: true, price: true, duration: true,
  CourseEducatorAssignment: { select: { educator: { select: { id: true, user: { select: { name: true } } } } }, take: 1 },
  modules: { select: { lessons: { select: { duration: true } } } },
} as const;
/** Drafts and withdrawn programmes stay in the admin. */
export const OPEN_PROGRAM = { status: { in: ["PUBLISHED" as const, "ACTIVE" as const] } };

export async function listPrograms(companyId: string, currency = "KES", take = 60) {
  const courses: any[] = await prisma.course.findMany({ where: { companyId, ...OPEN_PROGRAM }, select: programSelect, orderBy: { createdAt: "desc" }, take });
  return courses.map((c) => {
    const lessons = c.modules.flatMap((m: any) => m.lessons);
    return {
      id: c.id as string, title: c.title as string, description: (c.description || null) as string | null, image: (c.imageUrl || null) as string | null, price: Number(c.price || 0), currency, modules: c.modules.length as number,
      lessons: lessons.length as number, minutes: lessons.reduce((t: number, l: any) => t + (l.duration || 0), 0) as number, trainer: (c.CourseEducatorAssignment[0]?.educator?.user?.name || null) as string | null,
    };
  });
}
export type PublicProgram = Awaited<ReturnType<typeof listPrograms>>[number];

/** Everything the home page shows, in one request. */
export async function getGymHome(company: { id: string; currency: string | null }) {
  const currency = company.currency || "KES";
  const [plans, classes, trainers, branches, programs, videos] = await Promise.all([
    listPlans(company.id, currency), listClasses(company.id, currency, { days: 14, take: 12 }), listTrainers(company.id, 12), listBranches(company.id), listPrograms(company.id, currency, 9),
    prisma.content.findMany({ where: { companyId: company.id, contentType: "VIDEO", published: true, isPremium: false }, select: { id: true, title: true, description: true, thumbnailUrl: true, contentUrl: true, category: true }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  return { currency, plans, classes, trainers, branches, programs, videos: videos.filter((v) => v.contentUrl).map(({ contentUrl, ...v }) => ({ ...v, videoUrl: contentUrl as string })) };
}
export type GymHome = Awaited<ReturnType<typeof getGymHome>>;

/** Both the page and its data are cached for a while. Call after changing what visitors see. */
export async function refreshGymSite(companyId: string) {
  try {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { slug: true } });
    if (!company?.slug) return;
    const [{ revalidateCompanyCache }, { revalidatePath }] = await Promise.all([import("@/lib/company-fetcher"), import("next/cache")]);
    await revalidateCompanyCache(company.slug);
    revalidatePath(`/site/${company.slug}`, "layout");
  } catch (error: any) {
    console.warn("[GYM_SITE_CACHE]", error?.message || error);
  }
}

const PROGRAM_DETAIL = {
  id: true, title: true, description: true, imageUrl: true, price: true, status: true,
  CourseEducatorAssignment: { select: { educator: { select: trainerSelect } }, take: 3 },
  modules: {
    orderBy: { order: "asc" as const },
    select: { id: true, title: true, description: true, order: true, lessons: { orderBy: { order: "asc" as const }, select: { id: true, title: true, description: true, duration: true, isFreePreview: true, materials: { select: { id: true, title: true } } } } },
  },
} as const;

/** One programme for its page. Titles only: videos, texts and files come from `getProgramLessons`, to people who may open them. */
export interface PublicLesson { id: string; title: string; description: string | null; minutes: number; preview: boolean; files: string[] }
export interface PublicProgramDetail {
  id: string; title: string; description: string | null; image: string | null; price: number; currency: string; trainers: PublicTrainer[];
  modules: Array<{ id: string; title: string; description: string | null; lessons: PublicLesson[] }>;
}
export function presentProgram(course: any, currency: string): PublicProgramDetail {
  return {
    id: course.id as string, title: course.title as string, description: (course.description || null) as string | null, image: (course.imageUrl || null) as string | null, price: Number(course.price || 0), currency,
    trainers: (course.CourseEducatorAssignment || []).map((a: any) => a.educator).filter(Boolean).map(presentTrainer) as PublicTrainer[],
    modules: (course.modules || []).map((m: any) => ({
      id: m.id as string, title: m.title as string, description: (m.description || null) as string | null,
      lessons: (m.lessons || []).map((l: any) => ({ id: l.id as string, title: l.title as string, description: (l.description || null) as string | null, minutes: Number(l.duration || 0), preview: Boolean(l.isFreePreview), files: (l.materials || []).map((f: any) => f.title as string) })),
    })),
  };
}
export { PROGRAM_DETAIL };

/** What is inside the lessons. Without access, only those marked as a free preview. */
export async function getProgramLessons(companyId: string, courseId: string, hasAccess: boolean) {
  const course: any = await prisma.course.findFirst({
    where: { id: courseId, companyId, ...OPEN_PROGRAM },
    select: { modules: { select: { lessons: { where: hasAccess ? {} : { isFreePreview: true }, select: { id: true, content: true, videoUrl: true, materials: { select: { id: true, title: true, fileUrl: true } } } } } } },
  });
  if (!course) return null;
  return course.modules.flatMap((m: any) => m.lessons).map((l: any) => ({ id: l.id as string, text: (l.content || null) as string | null, video: (l.videoUrl || null) as string | null, files: (l.materials || []).filter((f: any) => f.fileUrl).map((f: any) => ({ id: f.id as string, title: f.title as string, url: f.fileUrl as string })) }));
}
