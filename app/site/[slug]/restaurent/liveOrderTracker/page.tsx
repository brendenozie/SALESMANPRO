import React from "react";
import OrderTrackingView from "@/components/site/OrderTrackingView";
import { loadStore } from "@/lib/loadStore";

interface LiveOrderTrackerPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: LiveOrderTrackerPageProps) {
  const { slug } = await params;
  const { raw } = await loadStore(slug);
  return {
    title: `Live Order Tracker | ${raw?.name || "Restaurant"}`,
    description: `Live kitchen and rider progress for your order at ${raw?.name || "our restaurant"}.`,
  };
}

export default async function LiveOrderTrackerPage({ params }: LiveOrderTrackerPageProps) {
  const { slug } = await params;
  const { raw } = await loadStore(slug);

  return (
    <div className="min-h-screen px-4 pb-24 pt-32 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <OrderTrackingView storeSlug={slug} storeName={raw?.name} subtitle="See how your order is coming along." />
    </div>
  );
}
