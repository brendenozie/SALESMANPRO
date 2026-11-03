/**
 * app/site/[slug]/ghuba/feed/page.tsx
 *
 * Full-screen vertical commerce discovery feed for Ghuba marketplace.
 * Supports /site/ghuba/feed and custom subdomains.
 */

import { Metadata, Viewport } from "next";
import { getAuthSession } from "@/lib/auth";
import { getGhubaFeed } from "@/lib/ghuba-feed-service";
import { GhubaFeedContainer } from "@/components/ghuba/feed/GhubaFeedContainer";

export const revalidate = 60; // 1 minute ISR / caching

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#000000",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  return {
    title: "Ghuba Reels — Discover & Shop Video Feed",
    description:
      "Explore products, services, properties, and vehicles with immersive video discovery and instant checkout on Ghuba Marketplace.",
    openGraph: {
      title: "Ghuba Reels — Discover & Shop Video Feed",
      description:
        "Immersive full-screen vertical marketplace discovery experience on Ghuba.",
      type: "website",
    },
  };
}

export default async function GhubaFeedPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ item?: string; category?: string }>;
}) {
  const { slug } = await params;
  const resolvedParams = searchParams ? await searchParams : {};
  const requestedItemId = resolvedParams?.item || null;
  const requestedCategory = resolvedParams?.category || null;

  const session = await getAuthSession();
  const userId = (session?.user as any)?.id || null;

  // Pre-fetch initial batch on server for instant first-paint
  const initialFeed = await getGhubaFeed({
    limit: 10,
    userId,
    category: requestedCategory,
    targetItemId: requestedItemId,
  });

  return (
    <GhubaFeedContainer
      initialItems={initialFeed.items}
      initialCursor={initialFeed.nextCursor}
      backUrl={slug && slug !== "ghuba" ? `/site/${slug}` : "/site/ghuba"}
    />
  );
}
