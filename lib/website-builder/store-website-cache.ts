/**
 * lib/website-builder/store-website-cache.ts
 *
 * Server-side unified cache invalidation across Next.js cache tags/paths,
 * Redis, and bounded in-memory LRU caches.
 */

export interface CacheInvalidationTarget {
  companyId: string;
  slug?: string | null;
  domain?: string | null;
  oldSlug?: string | null;
  oldDomain?: string | null;
  userId?: string | null;
}

/**
 * Invalidates EVERY cache layer (Next.js tags, Next.js paths, Redis, in-memory LRU)
 * for a tenant's store, storefront, Store Edit API, and Website Builder.
 */
export async function invalidateAllStoreAndWebsiteCaches(
  target: CacheInvalidationTarget
): Promise<void> {
  const [companyFetcher, { cacheDel }, nextCache] = await Promise.all([
    import("@/lib/company-fetcher").catch(() => null),
    import("@/lib/cache"),
    import("next/cache").catch(() => null),
  ]);
  const revalidateCompanyCache = companyFetcher?.revalidateCompanyCache;
  const revalidateStore = companyFetcher?.revalidateStore;

  const tasks: Promise<any>[] = [];

  if (revalidateCompanyCache) {
    if (target.slug) tasks.push(revalidateCompanyCache(target.slug));
    if (target.domain) tasks.push(revalidateCompanyCache(target.domain));
    if (target.companyId) tasks.push(revalidateCompanyCache(target.companyId));
    if (target.oldSlug && target.oldSlug !== target.slug) {
      tasks.push(revalidateCompanyCache(target.oldSlug));
    }
    if (target.oldDomain && target.oldDomain !== target.domain) {
      tasks.push(revalidateCompanyCache(target.oldDomain));
    }
  }

  if (target.companyId) {
    if (revalidateStore) tasks.push(revalidateStore(target.companyId));
    tasks.push(cacheDel(`tenant:${target.companyId}:store_details:*`).catch(() => {}));
    tasks.push(cacheDel(`company:${target.companyId}`).catch(() => {}));
  }

  if (target.userId) {
    tasks.push(cacheDel(`user:${target.userId}:companies*`).catch(() => {}));
  }
  tasks.push(cacheDel(`platform:all:companies*`).catch(() => {}));

  await Promise.allSettled(tasks);

  // Next.js route cache revalidation
  if (nextCache?.revalidatePath) {
    try {
      if (target.slug) {
        nextCache.revalidatePath(`/site/${target.slug}`);
        nextCache.revalidatePath(`/site/${target.slug}/[...pageSlug]`, "page");
        nextCache.revalidatePath(`/${target.slug}`);
        nextCache.revalidatePath(`/${target.slug}/[...pageSlug]`, "page");
        nextCache.revalidatePath(`/admin/${target.slug}/website-builder`);
      }
      if (target.companyId) {
        nextCache.revalidatePath(`/stores/${target.companyId}/edit`);
      }
    } catch {
      // Safe no-op outside Next.js request context (CLI/tests/workers)
    }
  }
}
