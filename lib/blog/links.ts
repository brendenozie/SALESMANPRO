/**
 * lib/blog/links.ts
 *
 * Addresses for a store's public blog. On a store's own host a path is relative to the root.
 * On localhost and the platform host the same page lives under /site/[slug].
 */
import { resolveCanonicalHost } from "@/lib/seo/canonical-builder";
import { classifyTenantHost } from "@/lib/tenant/tenant-router";

/** Absolute address of the store's website, for email, feeds and social posts. */
export function resolveStoreBaseUrl(store: { slug?: string | null; domain?: string | null }): string {
  return `https://${resolveCanonicalHost("TENANT_STORE", { slug: store.slug || "", domain: store.domain })}`;
}

/** Prefix for links rendered on `host`. */
export function blogLinkPrefix(host: string | null | undefined, slug: string): string {
  const { isTenantSubdomain, isCustomDomain } = classifyTenantHost(host || "");
  return isTenantSubdomain || isCustomDomain ? "" : `/site/${slug}`;
}
