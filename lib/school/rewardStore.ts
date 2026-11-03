/**
 * Reward Store: Star Jar & Sticker Album Management
 */

export interface StickerItem {
  id: string;
  name: string;
  emoji: string;
  starsRequired: number;
  description: string;
}

export const REWARD_STICKERS: StickerItem[] = [
  { id: "lion", name: "Golden Safari Lion", emoji: "🦁", starsRequired: 3, description: "Master of Word Matching!" },
  { id: "rocket", name: "Cosmic Rocket", emoji: "🚀", starsRequired: 6, description: "Soaring High in Reading!" },
  { id: "unicorn", name: "Rainbow Unicorn", emoji: "🦄", starsRequired: 9, description: "Magical Spelling Champion!" },
  { id: "crown", name: "Royal Star Crown", emoji: "👑", starsRequired: 12, description: "Playgroup Royalty!" },
  { id: "dino", name: "Happy Dinosaur", emoji: "🦖", starsRequired: 15, description: "Mega Memory Master!" },
  { id: "planet", name: "Sparkle Saturn", emoji: "🪐", starsRequired: 18, description: "Out of This World!" },
  { id: "dolphin", name: "Playful Dolphin", emoji: "🐬", starsRequired: 21, description: "Sing-Along Superstar!" },
  { id: "palette", name: "Rainbow Artist", emoji: "🎨", starsRequired: 24, description: "Master of Tracing & Art!" },
  { id: "trophy", name: "Champion Trophy", emoji: "🏆", starsRequired: 27, description: "Numeracy Genius!" },
  { id: "butterfly", name: "Magic Butterfly", emoji: "🦋", starsRequired: 30, description: "Kindness & Friendship Star!" },
  { id: "panda", name: "Bamboo Panda", emoji: "🐼", starsRequired: 33, description: "Super Curious Learner!" },
  { id: "castle", name: "Wonder Castle", emoji: "🏰", starsRequired: 36, description: "Grand Playgroup Explorer!" },
];

const STORAGE_KEY_PREFIX = "salesman_school_stars_";
const inMemoryStore: Record<string, number> = {};

export function getEarnedStars(schoolSlug: string): number {
  const slugKey = schoolSlug || "default";
  if (typeof window === "undefined") {
    return inMemoryStore[slugKey] ?? 6; // In-memory fallback for SSR/tests
  }
  try {
    const key = `${STORAGE_KEY_PREFIX}${slugKey}`;
    const stored = localStorage.getItem(key);
    return stored ? parseInt(stored, 10) || 0 : 6;
  } catch {
    return 6;
  }
}

export function addEarnedStars(schoolSlug: string, count = 1): number {
  const slugKey = schoolSlug || "default";
  const current = getEarnedStars(schoolSlug);
  const updated = current + count;

  if (typeof window === "undefined") {
    inMemoryStore[slugKey] = updated;
    return updated;
  }

  try {
    const key = `${STORAGE_KEY_PREFIX}${slugKey}`;
    localStorage.setItem(key, String(updated));

    // Dispatch window event so StarJar UI updates immediately
    window.dispatchEvent(new CustomEvent("stars-updated", { detail: { stars: updated, added: count } }));
    return updated;
  } catch {
    return updated;
  }
}

export function getUnlockedStickers(stars: number): StickerItem[] {
  return REWARD_STICKERS.filter((s) => stars >= s.starsRequired);
}

export async function syncEarnedStarsFromBackend(schoolSlug: string): Promise<number> {
  const slugKey = schoolSlug || "default";
  if (typeof window === "undefined") return inMemoryStore[slugKey] ?? 6;
  try {
    const res = await fetch(`/api/admin/activity-attempts?companySlug=${encodeURIComponent(slugKey)}`);
    if (res.ok) {
      const json = await res.json();
      const stars = json?.data?.summary?.totalStars ?? 6;
      const key = `${STORAGE_KEY_PREFIX}${slugKey}`;
      localStorage.setItem(key, String(stars));
      window.dispatchEvent(new CustomEvent("stars-updated", { detail: { stars, added: 0 } }));
      return stars;
    }
  } catch {}
  return getEarnedStars(slugKey);
}
