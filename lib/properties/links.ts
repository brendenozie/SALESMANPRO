import { normalizeCategory } from "@/lib/features/featureRegistry";
import { resolveCanonicalHost } from "@/lib/seo/canonical-builder";

type Site = { id: string; slug?: string | null; category?: string | null; variant?: string | null };

/** The folder of a property business's pages: the two website themes keep their own. */
export const propertyBase = (company: Pick<Site, "category" | "variant">) =>
  normalizeCategory(company.category || "", company.variant || null) === "realestate" ? "realestate" : "propertymanagement";

/**
 * A page of the business's website, for a message. The website's own links only work on the store's own address
 * (custom domain or subdomain), so never send customers to /site/<slug> on the platform's address.
 */
export function propertyPageUrl(company: Site & { domain?: string | null }, path: string) {
  const page = `${propertyBase(company)}/${path.replace(/^\/+/, "")}`;
  const platform = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  // Local development has no store addresses.
  if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(platform)) return `${platform}/site/${encodeURIComponent(company.slug || company.id)}/${page}`;
  return `https://${resolveCanonicalHost("TENANT_STORE", { slug: company.slug || company.id, domain: company.domain })}/${page}`;
}
