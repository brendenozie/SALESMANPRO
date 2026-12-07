/**
 * lib/stores/business-import-extractor.ts
 *
 * 100% deterministic, non-AI business profile extractor for "Import My Existing Business".
 * Extracts structured store onboarding fields from:
 * - Pasted Instagram / WhatsApp / Facebook bio text
 * - Public website HTML metadata (OpenGraph, meta description, title, contact links)
 *
 * Includes strict SSRF host validation so private/internal network URLs are never fetched.
 */

export interface ExtractedBusinessProfile {
  name?: string;
  tagline?: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  suggestedCategory?: string;
  socialLinks: Array<{ platform: string; url: string }>;
  source: "TEXT" | "URL";
}

const EMAIL_RX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_RX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}/g;

const SOCIAL_PATTERNS: Array<{ platform: string; rx: RegExp }> = [
  { platform: "Instagram", rx: /https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9._-]+/gi },
  { platform: "Facebook", rx: /https?:\/\/(?:www\.)?(?:facebook\.com|fb\.com)\/[a-zA-Z0-9._-]+/gi },
  { platform: "TikTok", rx: /https?:\/\/(?:www\.)?tiktok\.com\/@[a-zA-Z0-9._-]+/gi },
  { platform: "YouTube", rx: /https?:\/\/(?:www\.)?youtube\.com\/(?:@|c\/|channel\/)[a-zA-Z0-9._-]+/gi },
  { platform: "LinkedIn", rx: /https?:\/\/(?:www\.)?linkedin\.com\/(?:company|in)\/[a-zA-Z0-9._-]+/gi },
  { platform: "WhatsApp", rx: /https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[a-zA-Z0-9?=&_-]+/gi },
];

const CATEGORY_KEYWORD_HINTS: Array<{ category: string; rx: RegExp }> = [
  { category: "Automotive", rx: /\b(motors?|dealership|auto\s*spares?|car\s*sales|vehicles?|garage)\b/i },
  { category: "Restaurant", rx: /\b(restaurant|cafe|coffee|bakery|kitchen|bistro|catering|pizza|grill|menu)\b/i },
  { category: "Healthcare & Clinics", rx: /\b(clinic|dental|hospital|medical|pharmacy|doctor|physiotherapy|wellness)\b/i },
  { category: "School Management", rx: /\b(school|academy|college|institute|tuition|admissions|kindergarten)\b/i },
  { category: "Fitness & Wellness", rx: /\b(gym|fitness|pilates|yoga|crossfit|personal\s*trainer)\b/i },
  { category: "Fashion Boutique", rx: /\b(fashion|boutique|apparel|clothing|wear|dresses|tailor|shoes|sneakers)\b/i },
  { category: "Real Estate", rx: /\b(real\s*estate|apartments?|properties|rentals?|plots?|homes\s*for\s*sale)\b/i },
  { category: "Electronics", rx: /\b(electronics|phones?|laptops?|gadgets|accessories|computers?)\b/i },
  { category: "Booking & Appointments", rx: /\b(salon|barber|spa|nails?|massage|makeup|grooming|appointments?)\b/i },
  { category: "Nonprofit & Community", rx: /\b(foundation|charity|ngo|nonprofit|community|donate|volunteer)\b/i },
];

/**
 * Blocks SSRF targets (localhost, link-local, RFC1918 private networks, non-HTTP schemes).
 */
export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    // Block IPv4 private & link-local ranges
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
      if (a === 10 || a === 127 || a === 0) return false;
      if (a === 169 && b === 254) return false;
      if (a === 192 && b === 168) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function inferCategoryFromText(text: string): string | undefined {
  for (const hint of CATEGORY_KEYWORD_HINTS) {
    if (hint.rx.test(text)) return hint.category;
  }
  return undefined;
}

function extractPhoneCandidate(text: string): string | undefined {
  const matches = text.match(PHONE_RX) || [];
  for (const raw of matches) {
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 9 && digits.length <= 15) {
      return raw.trim();
    }
  }
  return undefined;
}

function extractSocialLinks(text: string): Array<{ platform: string; url: string }> {
  const seen = new Set<string>();
  const links: Array<{ platform: string; url: string }> = [];
  for (const { platform, rx } of SOCIAL_PATTERNS) {
    const matches = text.match(rx) || [];
    for (const url of matches) {
      const clean = url.replace(/[.,;!?)]+$/, "");
      if (!seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        links.push({ platform, url: clean });
      }
    }
  }
  return links;
}

/**
 * Extracts structured store fields from pasted bio / WhatsApp / social profile text.
 */
export function extractBusinessFromText(rawText: string): ExtractedBusinessProfile {
  const text = (rawText || "").trim();
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = text.match(EMAIL_RX);
  const phone = extractPhoneCandidate(text);
  const socialLinks = extractSocialLinks(text);
  const suggestedCategory = inferCategoryFromText(text);

  const firstLine = lines[0] || "";
  const name =
    firstLine.length >= 2 && firstLine.length <= 70 && !firstLine.includes("@") && !/^https?:\/\//i.test(firstLine)
      ? firstLine.replace(/^[•\-*📍✨]+\s*/, "").trim()
      : undefined;

  const remainingLines = name ? lines.slice(1) : lines;
  const description = remainingLines.join(" ").slice(0, 800).trim() || undefined;
  const tagline =
    remainingLines[0] && remainingLines[0].length <= 110
      ? remainingLines[0].replace(/^[•\-*✨]+\s*/, "").trim()
      : undefined;

  return {
    name,
    tagline,
    description,
    contactEmail: emailMatch?.[0],
    contactPhone: phone,
    suggestedCategory,
    socialLinks,
    source: "TEXT",
  };
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | undefined {
  const rx = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']+)["'][^>]*>|<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    "i"
  );
  const match = html.match(rx);
  const val = (match?.[1] || match?.[2] || "").trim();
  return val
    ? val
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
    : undefined;
}

/**
 * Extracts structured store fields from public website HTML (OpenGraph + meta + contacts).
 */
export function extractBusinessFromHtml(html: string, baseUrl?: string): ExtractedBusinessProfile {
  const ogSiteName = extractMetaContent(html, "property", "og:site_name");
  const ogTitle = extractMetaContent(html, "property", "og:title");
  const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const rawTitle = (ogSiteName || ogTitle || titleTagMatch?.[1] || "").trim();
  const cleanName = rawTitle.split(/\s*[|\-–—]\s*/)[0]?.trim() || undefined;

  const ogDesc = extractMetaContent(html, "property", "og:description");
  const metaDesc = extractMetaContent(html, "name", "description");
  const description = (ogDesc || metaDesc || "").slice(0, 800).trim() || undefined;

  let logoUrl = extractMetaContent(html, "property", "og:image");
  if (logoUrl && baseUrl && logoUrl.startsWith("/")) {
    try {
      logoUrl = new URL(logoUrl, baseUrl).toString();
    } catch {}
  }

  const emailMatch = html.match(EMAIL_RX);
  const telMatch = html.match(/href=["']tel:([^"']+)["']/i);
  const phone = telMatch?.[1]?.trim() || extractPhoneCandidate(description || "");
  const socialLinks = extractSocialLinks(html);
  const suggestedCategory = inferCategoryFromText(`${rawTitle} ${description || ""}`);

  return {
    name: cleanName && cleanName.length >= 2 ? cleanName.slice(0, 80) : undefined,
    tagline:
      ogTitle && cleanName && ogTitle !== cleanName
        ? ogTitle.slice(0, 110)
        : undefined,
    description,
    contactEmail: emailMatch?.[0],
    contactPhone: phone,
    logoUrl: logoUrl && /^https?:\/\//i.test(logoUrl) ? logoUrl : undefined,
    suggestedCategory,
    socialLinks,
    source: "URL",
  };
}
