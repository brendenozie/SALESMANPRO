/**
 * lib/media/engagement.ts
 *
 * Views, likes and saved items for videos, galleries and library items. Articles and podcasts keep
 * their own events and daily figures (lib/analytics). One row per person and item: `dedupeKey` holds it.
 */
import { createHash } from "crypto";
import prisma from "@/server/db/prismadb";
import type { MediaKind } from "./catalogue";

export type EngagedKind = Exclude<MediaKind, "BLOG" | "PODCAST">;
export const isEngagedKind = (kind: MediaKind | null): kind is EngagedKind =>
  kind === "VIDEO" || kind === "PHOTO_ALBUM" || kind === "CONTENT";

type Item = { id: string; kind: MediaKind; companyId: string };
type Mark = "MEDIA_LIKE" | "MEDIA_BOOKMARK";

const keyFor = (event: string, itemId: string, who: string) => `${event}:${itemId}:${who}`;

/** Counts one view per person, item and day, so a page refresh does not raise the figure. */
export async function recordMediaView(item: Item, viewer: { userId?: string | null; ip?: string }) {
  const who = viewer.userId || createHash("sha256").update(`${item.companyId}:${viewer.ip || ""}`).digest("hex").slice(0, 24);
  const dedupeKey = `${keyFor("MEDIA_VIEW", item.id, who)}:${new Date().toISOString().slice(0, 10)}`;
  if (await prisma.productInteractionEvent.findFirst({ where: { dedupeKey }, select: { id: true } })) return;
  await prisma.productInteractionEvent.create({
    data: {
      eventType: "MEDIA_VIEW",
      companyId: item.companyId,
      userId: viewer.userId || null,
      channel: "STORE",
      dedupeKey,
      metadata: { contentId: item.id, contentType: item.kind },
    },
  });
  if (item.kind === "VIDEO") await prisma.video.update({ where: { id: item.id }, data: { views: { increment: 1 } } });
}

/** Sets or clears a like or a saved item. */
export async function setMediaMark(item: Item, userId: string, mark: Mark, on: boolean) {
  const dedupeKey = keyFor(mark, item.id, userId);
  const existing = await prisma.productInteractionEvent.findMany({ where: { dedupeKey }, select: { id: true } });
  if (on && existing.length === 0) {
    await prisma.productInteractionEvent.create({
      data: {
        eventType: mark,
        companyId: item.companyId,
        userId,
        channel: "STORE",
        dedupeKey,
        metadata: { contentId: item.id, contentType: item.kind },
      },
    });
  }
  if (!on) for (const { id } of existing) await prisma.productInteractionEvent.delete({ where: { id } });
}

export async function getMediaMarks(itemId: string, userId?: string | null) {
  const [likes, mine] = await Promise.all([
    prisma.productInteractionEvent.count({ where: { dedupeKey: { startsWith: `MEDIA_LIKE:${itemId}:` } } }),
    userId
      ? prisma.productInteractionEvent.findMany({
          where: { dedupeKey: { in: [keyFor("MEDIA_LIKE", itemId, userId), keyFor("MEDIA_BOOKMARK", itemId, userId)] } },
          select: { eventType: true },
        })
      : [],
  ]);
  return {
    likes,
    liked: mine.some((e) => e.eventType === "MEDIA_LIKE"),
    bookmarked: mine.some((e) => e.eventType === "MEDIA_BOOKMARK"),
  };
}
