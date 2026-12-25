import { DEFAULT_FALLBACK_IMAGE, resolveProductMedia, type ResolvedProductMedia } from "@/lib/product-media-resolver";

export const PROPERTY_PHOTO = "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1600&q=80";

const swap = (url?: string) => (url === DEFAULT_FALLBACK_IMAGE ? PROPERTY_PHOTO : url);

/** A listing's photos. Without any, show a building instead of the shop-product picture used elsewhere. */
export function propertyMedia(listing: any): ResolvedProductMedia {
  const media = resolveProductMedia(listing);
  return {
    ...media,
    primaryImageUrl: swap(media.primaryImageUrl)!,
    thumbnailUrl: swap(media.thumbnailUrl)!,
    posterUrl: swap(media.posterUrl)!,
    gallery: media.gallery.map((g) => ({ ...g, url: swap(g.url)!, thumbnailUrl: swap(g.thumbnailUrl), posterUrl: swap(g.posterUrl) }) as typeof g),
  };
}
