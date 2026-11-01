/**
 * app/ghuba/feed/page.tsx
 *
 * Standalone direct route for Ghuba marketplace full-screen video feed.
 */

import { Metadata, Viewport } from "next";
import { getAuthSession } from "@/lib/auth";
import { getGhubaFeed } from "@/lib/ghuba-feed-service";
import { GhubaFeedContainer } from "@/components/ghuba/feed/GhubaFeedContainer";

export const revalidate = 60;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#000000",
};

export const metadata: Metadata = {
  title: "Ghuba Reels — Immersive Commerce Discovery Feed",
  description:
    "Discover real products, verified services, cars, and properties across Kenya with vertical video reels and instant checkout on Ghuba.",
  openGraph: {
    title: "Ghuba Reels — Immersive Commerce Discovery Feed",
    description:
      "Vertical video reels and instant shopping on Ghuba Marketplace.",
    type: "website",
  },
};

export default async function GhubaDirectFeedPage({
  searchParams,
}: {
  searchParams?: Promise<{ item?: string; category?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const requestedItemId = resolvedParams?.item || null;
  const requestedCategory = resolvedParams?.category || null;

  const session = await getAuthSession();
  const userId = (session?.user as any)?.id || null;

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
      backUrl="/site/ghuba"
    />
  );
}
