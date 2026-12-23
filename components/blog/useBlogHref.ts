"use client";

import { useCallback, useEffect, useState } from "react";
import { blogLinkPrefix } from "@/lib/blog/links";
import { useStoreContext } from "@/contexts/StoreContext";

/**
 * Builds a link inside the store's website. Paths are relative to the store's own host.
 * On localhost and the platform host (admin previews) they need the /site/[slug] prefix,
 * which is added after mount so server and browser markup agree.
 */
export function useBlogHref(storeSlug?: string) {
  const store = useStoreContext();
  const slug = storeSlug || store.storeFormData?.slug || "";
  const [prefix, setPrefix] = useState("");
  useEffect(() => {
    if (slug) setPrefix(blogLinkPrefix(window.location.host, slug));
  }, [slug]);
  return useCallback((path: string) => (path.startsWith("/") ? `${prefix}${path}` || "/" : path), [prefix]);
}
