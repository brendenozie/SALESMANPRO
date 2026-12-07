/**
 * lib/stores/ai-section-normalizer.ts
 *
 * Strict Zod validation, key normalization, and deterministic non-AI fallback
 * generation for store onboarding & editing AI section assistance.
 *
 * Ensures:
 * - Only explicitly allowlisted fields are returned (rejects unsupported properties).
 * - Key mismatches (seoTitle vs title, headline vs title) are canonically aligned.
 * - Output lengths are bounded.
 * - Deterministic non-AI fallbacks produce realistic, category-aware content.
 */

import { z } from "zod";
import { getCategoryDefaultData } from "@/lib/defaultStoreData";
import {
  buildCategoryPolicyTemplates,
  buildDeterministicSeoDefaults,
  stripMarkdownBold,
} from "@/lib/stores/category-onboarding-registry";

export type SupportedAiSection =
  | "basic"
  | "seo"
  | "pricing"
  | "marketing"
  | "faqs"
  | "policies";

export const SUPPORTED_AI_SECTIONS = new Set<string>([
  "basic",
  "seo",
  "pricing",
  "marketing",
  "faqs",
  "policies",
]);

const basicSchema = z.object({
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().max(2500).optional(),
});

const seoSchema = z.object({
  title: z.string().trim().max(120).optional(),
  seoTitle: z.string().trim().max(120).optional(),
  description: z.string().trim().max(320).optional(),
  seoDescription: z.string().trim().max(320).optional(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
});

const pricingTierSchema = z.object({
  name: z.string().trim().min(1).max(80),
  price: z.coerce.number().min(0).max(100_000_000),
  description: z.string().trim().max(500).optional().default(""),
  features: z.array(z.string().trim().min(1).max(160)).max(12).optional().default([]),
  duration: z.string().trim().max(40).optional().default("monthly"),
});

const pricingSchema = z.object({
  pricingTiers: z.array(pricingTierSchema).min(1).max(6),
});

const heroSlideSchema = z.object({
  headline: z.string().trim().max(140).optional(),
  title: z.string().trim().max(140).optional(),
  subline: z.string().trim().max(260).optional(),
  subtitle: z.string().trim().max(260).optional(),
  description: z.string().trim().max(300).optional(),
  ctaText: z.string().trim().max(50).optional(),
  imageUrl: z.string().trim().max(500).optional(),
});

const promotionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().default(""),
});

const marketingSchema = z.object({
  heroSlides: z.array(heroSlideSchema).max(5).optional(),
  promotions: z.array(promotionSchema).max(5).optional(),
});

const faqSchema = z.object({
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(3).max(240),
        answer: z.string().trim().min(3).max(1200),
      })
    )
    .min(1)
    .max(10),
});

const policiesSchema = z.object({
  policies: z
    .array(
      z.object({
        type: z.enum(["TERMS", "PRIVACY", "RETURNS", "SHIPPING", "REFUND", "CANCELLATION"]),
        title: z.string().trim().min(2).max(120),
        content: z.string().trim().min(10).max(4000),
      })
    )
    .min(1)
    .max(6),
});

export interface SectionContextInput {
  name?: string;
  category?: string;
  variant?: string;
  currentDescription?: string;
  contactEmail?: string;
}

/**
 * Validates and normalizes an AI JSON payload for a specific store section.
 * Strips all unsupported properties. Returns null if the payload is invalid/empty.
 */
export function normalizeAiSectionOutput(
  section: string,
  raw: unknown
): Record<string, any> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  if (section === "basic") {
    const parsed = basicSchema.safeParse(raw);
    if (!parsed.success) return null;
    const tagline = stripMarkdownBold(parsed.data.tagline || "");
    const description = stripMarkdownBold(parsed.data.description || "");
    if (!tagline && !description) return null;
    return {
      ...(tagline ? { tagline } : {}),
      ...(description ? { description } : {}),
    };
  }

  if (section === "seo") {
    const parsed = seoSchema.safeParse(raw);
    if (!parsed.success) return null;
    const title = stripMarkdownBold(parsed.data.title || parsed.data.seoTitle || "");
    const description = stripMarkdownBold(
      parsed.data.description || parsed.data.seoDescription || ""
    );
    const keywords = parsed.data.keywords || [];
    if (!title && !description && keywords.length === 0) return null;
    return {
      title,
      seoTitle: title,
      description,
      seoDescription: description,
      keywords,
    };
  }

  if (section === "pricing") {
    const parsed = pricingSchema.safeParse(raw);
    if (!parsed.success) return null;
    return { pricingTiers: parsed.data.pricingTiers };
  }

  if (section === "marketing") {
    const parsed = marketingSchema.safeParse(raw);
    if (!parsed.success) return null;
    const heroSlides = (parsed.data.heroSlides || [])
      .map((s) => {
        const headline = stripMarkdownBold(s.headline || s.title || "");
        const subline = stripMarkdownBold(s.subline || s.subtitle || s.description || "");
        return {
          headline,
          title: headline,
          subline,
          subtitle: subline,
          ctaText: s.ctaText || "Explore Now",
          imageUrl: s.imageUrl && !/placehold\.co/i.test(s.imageUrl) ? s.imageUrl : "",
        };
      })
      .filter((s) => s.headline.length > 0);

    const promotions = (parsed.data.promotions || []).map((p) => ({
      title: stripMarkdownBold(p.title),
      description: stripMarkdownBold(p.description),
    }));

    if (heroSlides.length === 0 && promotions.length === 0) return null;
    return { heroSlides, promotions };
  }

  if (section === "faqs") {
    const parsed = faqSchema.safeParse(raw);
    if (!parsed.success) return null;
    return { faqs: parsed.data.faqs };
  }

  if (section === "policies") {
    const parsed = policiesSchema.safeParse(raw);
    if (!parsed.success) return null;
    return { policies: parsed.data.policies };
  }

  return null;
}

/**
 * Deterministic, non-AI fallback generator for every supported store section.
 * Produces clean, category-aware, markdown-free content without fabricated URLs.
 */
export function buildDeterministicSectionFallback(
  section: string,
  ctx: SectionContextInput
): Record<string, any> {
  const category = (ctx.category || "Retail").trim();
  const storeName = (ctx.name || "").trim();
  const sample = getCategoryDefaultData(category, ctx.variant);

  if (section === "basic") {
    const sampleTagline = stripMarkdownBold(sample?.tagline || "");
    const sampleDesc = stripMarkdownBold(sample?.description || "");
    return {
      tagline:
        sampleTagline ||
        (storeName
          ? `Quality ${category} offerings from ${storeName}`
          : `Reliable ${category} solutions tailored to your customers`),
      description:
        sampleDesc ||
        (storeName
          ? `${storeName} provides curated ${category.toLowerCase()} offerings with transparent pricing, dependable service, and convenient online ordering.`
          : `Curated ${category.toLowerCase()} offerings with dependable service and convenient online ordering.`),
    };
  }

  if (section === "seo") {
    const seo = buildDeterministicSeoDefaults({
      name: storeName || sample?.name,
      category,
      tagline: sample?.tagline,
      description: ctx.currentDescription || sample?.description,
    });
    return {
      title: seo.title,
      seoTitle: seo.title,
      description: seo.description,
      seoDescription: seo.description,
      keywords: seo.keywords,
    };
  }

  if (section === "pricing") {
    const tiers =
      Array.isArray(sample?.pricingTiers) && sample.pricingTiers.length > 0
        ? sample.pricingTiers
        : [
            {
              name: "Standard",
              price: 1500,
              description: `Essential ${category.toLowerCase()} package`,
              features: ["Core service access", "Customer support"],
              duration: "monthly",
            },
            {
              name: "Professional",
              price: 3500,
              description: `Complete ${category.toLowerCase()} package for growing needs`,
              features: ["Full catalog access", "Priority support", "Flexible scheduling"],
              duration: "monthly",
            },
          ];
    return { pricingTiers: tiers };
  }

  if (section === "marketing") {
    const rawSlides = Array.isArray(sample?.heroSlides) ? sample.heroSlides : [];
    const normalizedSlides = rawSlides
      .slice(0, 2)
      .map((s: any) => {
        const headline = stripMarkdownBold(s.headline || s.title || `Discover ${storeName || category}`);
        const subline = stripMarkdownBold(
          s.subline || s.subtitle || `Explore quality ${category.toLowerCase()} offerings tailored for you.`
        );
        return {
          headline,
          title: headline,
          subline,
          subtitle: subline,
          ctaText: s.ctaText || "Explore Now",
          imageUrl: s.imageUrl && !/placehold\.co/i.test(s.imageUrl) ? s.imageUrl : "",
        };
      });

    const heroSlides =
      normalizedSlides.length > 0
        ? normalizedSlides
        : [
            {
              headline: storeName ? `Welcome to ${storeName}` : `Discover ${category}`,
              title: storeName ? `Welcome to ${storeName}` : `Discover ${category}`,
              subline: `Browse our curated ${category.toLowerCase()} selection with convenient online ordering.`,
              subtitle: `Browse our curated ${category.toLowerCase()} selection with convenient online ordering.`,
              ctaText: "Explore Now",
              imageUrl: "",
            },
          ];

    const promotions =
      Array.isArray(sample?.promotions) && sample.promotions.length > 0
        ? sample.promotions.slice(0, 2).map((p: any) => ({
            title: stripMarkdownBold(p.title || "Featured Offer"),
            description: stripMarkdownBold(p.description || ""),
          }))
        : [
            {
              title: "Launch Offer",
              description: `Explore introductory offers from ${storeName || "our store"} today.`,
            },
          ];

    return { heroSlides, promotions };
  }

  if (section === "faqs") {
    const faqs =
      Array.isArray(sample?.faqs) && sample.faqs.length > 0
        ? sample.faqs.slice(0, 4).map((f: any) => ({
            question: f.question,
            answer: f.answer,
          }))
        : [
            {
              question: "How do I place an order or booking?",
              answer: "Browse our available offerings online, select your preferred option, and complete checkout in a few steps.",
            },
            {
              question: "How can I reach customer support?",
              answer: "You can reach us directly through the contact details and messaging channels listed on our store page.",
            },
          ];
    return { faqs };
  }

  if (section === "policies") {
    return {
      policies: buildCategoryPolicyTemplates({
        name: storeName,
        category,
        variant: ctx.variant,
        contactEmail: ctx.contactEmail,
      }),
    };
  }

  return {};
}
