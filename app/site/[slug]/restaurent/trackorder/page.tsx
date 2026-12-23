import React from "react";
import OrderTrackingView from "@/components/site/OrderTrackingView";
import { loadStore } from "@/lib/loadStore";

interface TrackOrderPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TrackOrderPageProps) {
  const { slug } = await params;
  const { raw } = await loadStore(slug);
  return {
    title: `Track Your Order | ${raw?.name || "Restaurant"}`,
    description: `Real-time kitchen preparation and delivery tracking for orders from ${raw?.name || "our restaurant"}.`,
  };
}

export default async function RestaurantTrackOrderPage({ params }: TrackOrderPageProps) {
  const { slug } = await params;
  const { raw } = await loadStore(slug);

  return (
    <div className="min-h-screen px-4 pb-24 pt-32 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <OrderTrackingView storeSlug={slug} storeName={raw?.name} subtitle="See how your order is coming along." />
    </div>
  );
}
