/**
 * lib/seo/title-builder.ts
 *
 * Deterministic Title Generator across Platform, Marketplace, and Stores.
 * Formats clean, click-worthy, search-intent-aligned titles under 60-65 chars.
 */

import { SEOContext } from "./seo-types";

export function cleanText(input?: string | null): string {
  if (!input) return "";
  return input
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncateTitle(title: string, maxLength: number = 65): string {
  if (title.length <= maxLength) return title;
  const sliced = title.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > 35) {
    return `${sliced.slice(0, lastSpace)}…`;
  }
  return `${sliced}…`;
}

const PLACEHOLDER_SEO_TITLES = new Set([
  "page title",
  "seo title",
  "seo myduka title",
  "meta title",
  "untitled",
  "home",
]);

/**
 * Rejects placeholder or cross-tenant polluted SEO titles (e.g. from shared cloned SEO rows).
 */
export function isUsableCustomSeoTitle(
  rawTitle?: string | null,
  siteType?: SEOContext["siteType"],
  storeName?: string | null
): boolean {
  const title = cleanText(rawTitle);
  if (!title) return false;
  const lower = title.toLowerCase();
  if (PLACEHOLDER_SEO_TITLES.has(lower)) return false;

  const storeLower = cleanText(storeName).toLowerCase();
  if (siteType === "TENANT_STORE") {
    if (lower.includes("ghuba online marketplace") && !storeLower.includes("ghuba")) {
      return false;
    }
    if (lower.includes("aurum precious metals") && !storeLower.includes("aurum")) {
      return false;
    }
    if (
      lower === "company portfolio | showcasing our success and expertise" &&
      !storeLower.includes("portfolio")
    ) {
      return false;
    }
  }
  return true;
}

export function buildPageTitle(ctx: SEOContext): string {
  // 1. Explicit merchant custom SEO title override (guarded against placeholders & cross-tenant pollution)
  if (isUsableCustomSeoTitle(ctx.customSEO?.title, ctx.siteType, ctx.tenant?.name)) {
    return cleanText(ctx.customSEO!.title);
  }

  const { siteType, pageType, tenant, entity } = ctx;
  const storeName = cleanText(tenant?.name) || "Store";
  const entityName = cleanText(entity?.name || (entity as any)?.title);

  // --------------------------------------------------------------------------
  // Surface 1: SALESMANPRO PLATFORM
  // --------------------------------------------------------------------------
  if (siteType === "SALESMANPRO") {
    switch (pageType) {
      case "HOME":
        return "SalesmanPro — Omnichannel Commerce, POS & Multi-Store Platform";
      case "PRICING":
        return "Pricing & Plans — Transparent Commerce Software | SalesmanPro";
      case "ABOUT":
        return "About Us — Empowering Modern Commerce | SalesmanPro";
      case "CAREERS":
        return "Careers at SalesmanPro — Build the Future of Commerce";
      case "CONTACT":
        return "Contact Sales & Support | SalesmanPro";
      case "BLOG":
        return entityName
          ? `${entityName} — The Dispatch | SalesmanPro Blog`
          : "The Dispatch — Commerce Insights & Product Updates | SalesmanPro";
      case "TERMS":
        return "Terms of Service | SalesmanPro";
      case "PRIVACY":
        return "Privacy Policy | SalesmanPro";
      default:
        return entityName ? `${entityName}` : "SalesmanPro — Commerce Engine";
    }
  }

  // --------------------------------------------------------------------------
  // Surface 2: GHUBA MARKETPLACE
  // --------------------------------------------------------------------------
  if (siteType === "GHUBA") {
    switch (pageType) {
      case "HOME":
        return "Ghuba — Super App Marketplace | Buy, Sell & Discover Verified Deals";
      case "CATEGORY":
        return entityName
          ? `${entityName} — Buy Online on Ghuba Marketplace`
          : "Shop by Category — Ghuba Marketplace";
      case "VEHICLE": {
        const make = cleanText((entity as any)?.make);
        const model = cleanText((entity as any)?.model);
        const autoTitle = make && model ? `${make} ${model}` : entityName || "Vehicle";
        return truncateTitle(`${autoTitle} — Verified Deals on Ghuba Autos`);
      }
      case "PROPERTY":
        return truncateTitle(`${entityName || "Property"} — Real Estate Listings on Ghuba`);
      case "PRODUCT":
      case "LISTING": {
        const price = (entity as any)?.finalPrice ?? (entity as any)?.sellingPrice;
        const formattedPrice = typeof price === "number" && price > 0 ? ` (KES ${Number(price).toLocaleString()})` : "";
        return truncateTitle(
          entityName
            ? `${entityName}${formattedPrice} — Buy on Ghuba Marketplace`
            : "Product Details — Ghuba Marketplace"
        );
      }
      case "SELLER":
        return entityName
          ? `${entityName} Storefront — Verified Seller on Ghuba`
          : "Verified Seller Profile — Ghuba Marketplace";
      default:
        return entityName ? `${entityName} | Ghuba` : "Ghuba Marketplace";
    }
  }

  // --------------------------------------------------------------------------
  // Surface 3: TENANT STORE
  // --------------------------------------------------------------------------
  switch (pageType) {
    case "HOME": {
      const tagline = cleanText(tenant?.tagline);
      const isPlaceholderTagline =
        !tagline ||
        /\b(tagline|jambo tron|placeholder|lorem ipsum|sample|testother)\b/i.test(tagline) ||
        tagline.includes("**");
      if (!isPlaceholderTagline && tagline.length < 35) {
        return truncateTitle(`${storeName} — ${tagline}`);
      }
      return truncateTitle(`${storeName} — Official Storefront`);
    }
    case "PRODUCT":
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : `Product | ${storeName}`);
    case "CATEGORY":
      return truncateTitle(
        entityName ? `${entityName} Collection | ${storeName}` : `Categories | ${storeName}`
      );
    case "SERVICE":
      return truncateTitle(
        entityName ? `${entityName} — Services | ${storeName}` : `Services | ${storeName}`
      );
    case "BOOK":
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : `Book | ${storeName}`);
    case "VEHICLE":
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : `Vehicle | ${storeName}`);
    case "PROPERTY":
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : `Listing | ${storeName}`);
    case "BLOG":
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : `Blog | ${storeName}`);
    case "ABOUT":
      return `About Us | ${storeName}`;
    case "CONTACT":
      return `Contact Us | ${storeName}`;
    case "TERMS":
      return `Terms & Conditions | ${storeName}`;
    case "PRIVACY":
      return `Privacy Policy | ${storeName}`;
    case "CUSTOM":
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : storeName);
    default:
      return truncateTitle(entityName ? `${entityName} | ${storeName}` : storeName);
  }
}
