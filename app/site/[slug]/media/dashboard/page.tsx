"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";
import { goToSignIn } from "@/components/site/healthcare/signIn";
import { formatDate, formatPrice, useMediaHref, usePrimaryColor } from "@/components/site/layouts/MediaLayout/shared";

const TABS = [
  { id: "library", label: "Library" },
  { id: "saved", label: "Saved" },
  { id: "history", label: "Watched" },
  { id: "purchases", label: "Payments" },
] as const;
type Tab = (typeof TABS)[number]["id"];
/** Names used in older links. */
const OLD_TABS: Record<string, Tab> = { bookmarks: "saved", settings: "library" };

const PAYMENT_LABEL: Record<string, string> = { COMPLETED: "Paid", PENDING: "Waiting for payment", FAILED: "Not paid", REFUNDED: "Refunded" };

export default function MediaLibraryPage() {
  const { slug } = useParams() as { slug: string };
  const router = useRouter();
  const wanted = useSearchParams()?.get("tab") || "library";
  const tab = (TABS.some((t) => t.id === wanted) ? wanted : OLD_TABS[wanted] || "library") as Tab;
  const { data: session, status } = useSession();
  const href = useMediaHref(slug);
  const primary = usePrimaryColor();
  const [content, setContent] = useState<any>(null);
  const [payments, setPayments] = useState<any>(null);
  const [membership, setMembership] = useState<any>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const get = async (path: string) => {
        const res = await fetch(`/api/site/${encodeURIComponent(slug)}/${path}`);
        if (!res.ok) throw new Error(path);
        return res.json();
      };
      const [c, p, m] = await Promise.all([get("me/content"), get("me/purchases"), get("media/subscriptions")]);
      setContent(c);
      setPayments(p);
      setMembership(m.activeSubscription);
    } catch {
      setFailed(true);
    }
  }, [slug]);

  useEffect(() => {
    if (status === "authenticated") load();
  }, [status, load]);

  if (status !== "authenticated") {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-white px-4 pt-20 text-center text-slate-900 dark:bg-slate-950 dark:text-white">
        {status === "loading" ? (
          <p role="status">Loading...</p>
        ) : (
          <div>
            <h1 className="text-2xl font-bold">Sign in to see your library</h1>
            <p className="mt-2 text-slate-600 dark:text-slate-400">What you buy and save is kept with your account.</p>
            <button type="button" onClick={() => goToSignIn("signin", window.location.pathname + window.location.search)} className="mt-6 rounded-lg px-6 py-3 font-semibold text-white" style={{ backgroundColor: primary }}>
              Sign in
            </button>
          </div>
        )}
      </main>
    );
  }

  // Older entries carry the /site/[slug] prefix, which only the platform's own address uses.
  const itemHref = (url: string) => href(url.replace(/^\/site\/[^/]+/, ""));
  const lists: Record<Exclude<Tab, "purchases">, { items: any[]; empty: string }> = {
    library: { items: content?.subscribed || [], empty: "What you buy appears here." },
    saved: { items: content?.bookmarked || [], empty: "Press Save on anything to find it here later." },
    history: { items: content?.history || [], empty: "What you watch while signed in appears here." },
  };

  return (
    <main className="min-h-screen bg-white pb-16 pt-28 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">My library</h1>
            <p className="mt-1 text-slate-600 dark:text-slate-400">{session.user?.name || session.user?.email}</p>
          </div>
          <button type="button" onClick={() => signOut({ redirect: true, callbackUrl: window.location.origin + href("/") })} className="self-start text-sm font-semibold underline">
            Sign out
          </button>
        </div>

        {membership && (
          <p className="mt-6 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            {membership.active ? (
              <>
                <strong>{membership.planName}</strong> membership until {formatDate(membership.expiresAt)}.{" "}
              </>
            ) : (
              <>You have no membership. </>
            )}
            <a href={href("/media/subscriptions")} className="font-semibold underline">{membership.active ? "Renew" : "See memberships"}</a>
          </p>
        )}

        <div role="tablist" aria-label="Library" className="mt-6 flex gap-6 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => router.replace(`?tab=${t.id}`, { scroll: false })}
              className={`shrink-0 border-b-2 py-3 text-sm font-semibold ${tab === t.id ? "border-slate-900 dark:border-white" : "border-transparent text-slate-500 dark:text-slate-400"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="mt-6">
          {failed ? (
            <p role="alert">
              We could not load your library. <button type="button" onClick={load} className="font-semibold underline">Try again</button>
            </p>
          ) : !content ? (
            <p role="status" className="text-slate-500 dark:text-slate-400">Loading...</p>
          ) : tab === "purchases" ? (
            payments.purchases.length === 0 ? (
              <p className="text-slate-600 dark:text-slate-400">You have not paid for anything yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {payments.purchases.map((p: any) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-4">
                    <div>
                      <p className="font-medium">{p.contentType === "MEDIA_SUBSCRIPTION" ? "Membership" : content.subscribed.find((s: any) => s.id === p.contentId)?.title || "Item"}</p>
                      <p className="break-all text-sm text-slate-500 dark:text-slate-400">{formatDate(p.date)} · {p.reference}</p>
                    </div>
                    <p className="text-right">
                      <span className="block font-semibold">{p.amount > 0 ? formatPrice(p.currency, p.amount) : "Free"}</span>
                      <span className="text-sm text-slate-500 dark:text-slate-400">{PAYMENT_LABEL[p.status] || p.status}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )
          ) : lists[tab].items.length === 0 ? (
            <p className="text-slate-600 dark:text-slate-400">
              {lists[tab].empty} <a href={href("/media/products")} className="font-semibold underline">Browse</a>
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {lists[tab].items.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <a href={itemHref(item.url)} className="block overflow-hidden rounded-xl border border-slate-200 bg-white hover:shadow-lg dark:border-slate-800 dark:bg-slate-900">
                    <div className="aspect-video bg-slate-100 dark:bg-slate-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {item.coverImage && <img src={item.coverImage} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.category}</p>
                      <p className="mt-1 line-clamp-2 font-semibold">{item.title}</p>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {tab === "library" && (
          <div className="mt-12">
            <CustomerDownloadsPanel slug={slug} />
          </div>
        )}
      </div>
    </main>
  );
}
