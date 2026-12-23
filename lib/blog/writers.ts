/**
 * lib/blog/writers.ts
 *
 * Writer profiles. Article figures are counted from the articles themselves.
 */
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { LIVE_STATUSES } from "./contentService";

/** Roles the Writers page may give. Anything wider goes through Staff, with its own permission. */
export const WRITER_ROLES = ["WRITER", "CONTRIBUTOR"] as const;

const optional = (max: number) => z.string().trim().max(max).optional().nullable();

export const writerInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.union([z.literal(""), z.string().min(8, "Use a password of at least 8 characters").max(128)]).optional().nullable(),
  role: z.enum(WRITER_ROLES).optional(),
  phone: optional(40),
  bio: optional(2000),
  address: optional(300),
  profilePicture: optional(2048),
  status: z.enum(["Active", "Inactive", "On Leave"]).optional(),
});

/** Never return whole user or company records: they hold password hashes and integration keys. */
export const WRITER_SELECT = {
  id: true,
  userId: true,
  companyId: true,
  phone: true,
  bio: true,
  address: true,
  profilePicture: true,
  loginCode: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, name: true, email: true, role: true, image: true } },
  company: { select: { id: true, name: true } },
} as const;

export async function withArticleFigures<T extends { userId: string | null }>(companyId: string, writers: T[]) {
  const userIds = writers.map((w) => w.userId).filter((id): id is string => Boolean(id));
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const live = { companyId, isDeleted: false, status: { in: LIVE_STATUSES }, authorId: { in: userIds } };
  const [all, month] = userIds.length
    ? await Promise.all([
        prisma.blog.groupBy({ by: ["authorId"], where: live, _count: { _all: true }, _max: { publishedAt: true } }),
        prisma.blog.groupBy({
          by: ["authorId"],
          where: { ...live, publishedAt: { gte: monthStart } },
          _count: { _all: true },
        }),
      ])
    : [[], []];
  return writers.map((w) => {
    const total = all.find((r) => r.authorId === w.userId);
    return {
      ...w,
      totalArticles: total?._count._all || 0,
      articlesThisMonth: month.find((r) => r.authorId === w.userId)?._count._all || 0,
      lastArticleDate: total?._max.publishedAt?.toISOString() || null,
    };
  });
}

export async function listWriters(companyId: string) {
  const writers = await prisma.writer.findMany({
    where: { companyId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: WRITER_SELECT,
  });
  return withArticleFigures(companyId, writers);
}

/** Active writers as readers see them: name, photo and bio only. */
export async function listPublicWriters(companyId: string) {
  const writers = await prisma.writer.findMany({
    where: { companyId, status: "Active", user: { isNot: null } },
    orderBy: { createdAt: "asc" },
    take: 24,
    select: { id: true, bio: true, profilePicture: true, user: { select: { name: true, image: true } } },
  });
  return writers
    .filter((w) => w.user?.name)
    .map((w) => ({ id: w.id, name: w.user!.name as string, bio: w.bio, image: w.profilePicture || w.user!.image }));
}
