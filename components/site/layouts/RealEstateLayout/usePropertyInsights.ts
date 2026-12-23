"use client";

import useSWR from "swr";
import { useStoreContext } from "@/contexts/StoreContext";
import type { PropertyInsights } from "@/lib/properties/publicSearch";

/** Real listing counts, average prices and featured properties for the landing page. Undefined until loaded. */
export function usePropertyInsights(): (PropertyInsights & { currency: string; featured: any[] }) | undefined {
  const slug = useStoreContext()?.storeFormData?.slug;
  const { data } = useSWR(slug ? `/api/site/${encodeURIComponent(slug)}/property-insights` : null, (url: string) =>
    fetch(url).then((res) => (res.ok ? res.json() : null)), { revalidateOnFocus: false, dedupingInterval: 60_000 });
  return data?.data || undefined;
}
