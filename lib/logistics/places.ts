/**
 * lib/logistics/places.ts
 *
 * Address search for bookings. Each result carries a signed key with its name and position, and prices use only
 * positions read back from a key. A visitor therefore cannot send a nearby position with a far address.
 */
import crypto from "crypto";
import type { Coordinates } from "../logistics-pricing";

export interface Place {
  label: string;
  key: string;
}

function secret(): string {
  const value = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || process.env.JWT_SECRET;
  if (!value) throw new Error("NEXTAUTH_SECRET is required to sign places.");
  return value;
}
const sign = (payload: string) => crypto.createHmac("sha256", secret()).update(`place:${payload}`).digest("base64url").slice(0, 24);

export function placeKey(label: string, at: Coordinates): string {
  const payload = Buffer.from(JSON.stringify([label, Number(at.lat.toFixed(6)), Number(at.lng.toFixed(6))])).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readPlace(key: unknown): { label: string; coords: Coordinates } | null {
  if (typeof key !== "string" || key.length > 2000) return null;
  const [payload, signature] = key.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const [label, lat, lng] = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof label === "string" && Number.isFinite(lat) && Number.isFinite(lng) ? { label, coords: { lat, lng } } : null;
  } catch {
    return null;
  }
}

const cache = new Map<string, { at: number; places: Place[] }>();
const KEEP_MS = 24 * 3600_000;

/** Null when the search service did not answer, which is different from finding nothing. */
export async function searchPlaces(query: string, countryCode?: string | null): Promise<Place[] | null> {
  const q = query.trim().replace(/\s+/g, " ").slice(0, 160);
  if (q.length < 3) return [];
  const country = /^[a-z]{2}$/i.test(countryCode || "") ? countryCode!.toLowerCase() : "";
  const id = `${country}:${q.toLowerCase()}`;
  const known = cache.get(id);
  if (known && Date.now() - known.at < KEEP_MS) return known.places;
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.search = new URLSearchParams({ q, format: "json", limit: "6", ...(country ? { countrycodes: country } : {}) }).toString();
    const res = await fetch(url, { headers: { "User-Agent": "SalesmanPro-Logistics/1.0", Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
    const places = rows
      .filter((r) => r.display_name && Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)))
      .map((r) => ({ label: r.display_name!, key: placeKey(r.display_name!, { lat: Number(r.lat), lng: Number(r.lon) }) }));
    if (cache.size > 2000) cache.clear();
    cache.set(id, { at: Date.now(), places });
    return places;
  } catch {
    return null;
  }
}
