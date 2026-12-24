import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { extractListingId } from "@/lib/ghuba-slug";
import { blogLinkPrefix } from "@/lib/blog/links";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getTenantProductDetail } from "@/lib/tenant-product-service";
import { getMediaItem, listPublicMedia, mediaPath, type MediaKind } from "@/lib/media/catalogue";
import { getMediaMarks } from "@/lib/media/engagement";
import MediaItemView from "./MediaEntertainmentView";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string; id: string }> };
const KINDS: MediaKind[] = ["VIDEO", "CONTENT", "PHOTO_ALBUM", "BLOG", "PODCAST"];

/** An id names one item of one kind, so all kinds can be asked at once. */
async function load({ params }: PageProps) {
  const { slug, id } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { slug, id, company: null, item: null };
  const found = await Promise.all(KINDS.map((kind) => getMediaItem(kind, extractListingId(id), company.id)));
  const item = found.find((i) => i?.isPublic && !i.rightsReason) || null;
  return { slug, id, company, item };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { company, item } = await load(props);
  if (!company || !item) return { title: company?.name || "Not found" };
  return {
    title: `${item.title} | ${company.name}`,
    description: item.description.slice(0, 200) || undefined,
    openGraph: { title: item.title, description: item.description.slice(0, 200) || undefined, images: item.image ? [item.image] : undefined },
  };
}

export default async function MediaDetailPage(props: PageProps) {
  const { slug, id, company, item } = await load(props);
  if (!company) notFound();
  const host = (await headers()).get("x-requested-host") || (await headers()).get("host");
  const prefix = blogLinkPrefix(host, slug);

  if (!item) {
    // Goods the store sells keep their own page, with stock and the cart.
    const product = await getTenantProductDetail(slug, extractListingId(id));
    if (product) redirect(`${prefix}/ecommerce/products/${id}`);
    notFound();
  }
  // Articles and episodes have their own reader and player.
  if (item.kind === "BLOG" || item.kind === "PODCAST") redirect(`${prefix}${mediaPath(item.kind, item.id)}`);

  const [others, marks] = await Promise.all([listPublicMedia(company, { type: item.kind, limit: 9 }), getMediaMarks(item.id)]);
  return (
    <MediaItemView
      // Nothing here says where the file is: the browser asks for it after the access check.
      item={{
        id: item.id,
        contentType: item.kind,
        title: item.title,
        description: item.description,
        image: item.image,
        duration: item.duration,
        price: item.price,
        currency: item.currency,
        isPremium: item.isPremium,
        photoCount: item.photoCount,
        plays: Boolean(item.mediaUrl),
      }}
      likes={marks.likes}
      companyId={company.id}
      slug={company.slug}
      related={JSON.parse(JSON.stringify(others.filter((o) => o.id !== item.id).slice(0, 3)))}
    />
  );
}
