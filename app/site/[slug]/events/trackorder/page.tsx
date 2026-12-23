import { Suspense } from "react";
import type { Metadata } from "next";
import TicketOrderClient from "./TicketOrderClient";

/** The address opens someone's tickets, so it must not be indexed or passed on to other sites. */
export const metadata: Metadata = { title: "Your tickets", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function TrackOrderPage() {
  return (
    <main className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pt-28 pb-16 px-4">
      <div className="max-w-3xl mx-auto">
        <Suspense fallback={null}>
          <TicketOrderClient />
        </Suspense>
      </div>
    </main>
  );
}
