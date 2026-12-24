"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { BookmarkIcon, HandThumbUpIcon, LockClosedIcon, PlayIcon, ShareIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { goToSignIn } from "@/components/site/healthcare/signIn";
import MediaPlayer from "@/components/media/MediaPlayer";
import { MediaCard, formatDuration, formatPrice, kindOf, useMediaHref, usePrimaryColor, type MediaCardData } from "@/components/site/layouts/MediaLayout/shared";
import { waitForPayment } from "../../waitForPayment";

interface Item {
  id: string;
  contentType: MediaCardData["contentType"];
  title: string;
  description: string;
  image: string;
  duration: number | null;
  price: number;
  currency: string;
  isPremium: boolean;
  photoCount: number;
  /** There is a video or a recording to play. */
  plays: boolean;
}
interface Access {
  hasAccess: boolean;
  requiresLogin?: boolean;
  paymentStatus?: string | null;
  reason?: string;
  photos?: Array<{ id: string; url: string; title: string }>;
  subscriptionPlan?: string;
}

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga)(\?|$)/i;

export default function MediaItemView({ item, likes, companyId, slug, related }: { item: Item; likes: number; companyId: string; slug: string; related: MediaCardData[] }) {
  const { status: signIn } = useSession();
  const href = useMediaHref();
  const primary = usePrimaryColor();
  const query = `contentType=${item.contentType}&contentId=${item.id}`;

  const [access, setAccess] = useState<Access | null>(null);
  const [stream, setStream] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState("");
  const [buying, setBuying] = useState(false);
  const [phone, setPhone] = useState("");
  const [payment, setPayment] = useState<{ busy: boolean; message: string; error: string }>({ busy: false, message: "", error: "" });
  const [marks, setMarks] = useState({ likes, liked: false, bookmarked: false });
  const [photo, setPhoto] = useState<number | null>(null);
  const mounted = useRef(true);
  const playerRef = useRef<HTMLDivElement>(null);

  const loadAccess = useCallback(async (): Promise<Access | null> => {
    const res = await fetch(`/api/content/access?${query}`).catch(() => null);
    if (!res) throw new Error("You seem to be offline. Check your connection and try again.");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "We could not check your access. Please try again.");
    if (mounted.current) setAccess(data);
    return data;
  }, [query]);

  useEffect(() => {
    mounted.current = true;
    if (signIn !== "loading") loadAccess().catch((err) => setNotice(err.message));
    return () => {
      mounted.current = false;
    };
  }, [loadAccess, signIn]);

  useEffect(() => {
    if (signIn !== "authenticated") return;
    fetch(`/api/site/${slug}/me/content?marks=${item.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setMarks({ likes: data.likes, liked: data.liked, bookmarked: data.bookmarked }))
      .catch(() => undefined);
  }, [signIn, slug, item.id]);

  const signInHere = () => goToSignIn("signin", window.location.pathname);

  const play = async () => {
    setNotice("");
    setStarting(true);
    try {
      const res = await fetch(`/api/content/stream?${query}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.streamUrl) throw new Error(data.error || "This could not be opened. Please try again.");
      setStream(data.streamUrl);
      setTimeout(() => playerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    } catch (err: any) {
      setNotice(err.message || "This could not be opened. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  const mark = async (action: "like" | "bookmark") => {
    if (signIn !== "authenticated") return signInHere();
    const on = action === "like" ? marks.liked : marks.bookmarked;
    const res = await fetch(`/api/site/${slug}/me/content`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: `${on ? "un" : ""}${action}`, contentType: item.contentType, contentId: item.id }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) setMarks({ likes: data.likes, liked: data.liked, bookmarked: data.bookmarked });
    else setNotice("That was not saved. Please try again.");
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: item.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("Link copied.");
      }
    } catch {
      // The person closed the share sheet.
    }
  };

  const openPurchase = () => {
    if (signIn !== "authenticated") return signInHere();
    setPayment({ busy: false, message: "", error: "" });
    setBuying(true);
  };

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayment({ busy: true, message: "", error: "" });
    try {
      const res = await fetch("/api/content/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType: item.contentType, contentId: item.id, companyId, phoneNumber: phone.trim(), paymentMethod: "MPESA" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "The payment could not be started.");
      if (!data.hasAccess) {
        setPayment({ busy: true, message: "Check your phone and enter your M-Pesa PIN. This page will open the item once the payment arrives.", error: "" });
        const outcome = await waitForPayment(async () => {
          const state = await loadAccess();
          return state?.hasAccess ? "PAID" : state?.paymentStatus === "FAILED" ? "FAILED" : "WAITING";
        }, () => mounted.current);
        if (outcome === "FAILED") throw new Error("The payment was cancelled or did not go through. You have not been charged.");
        if (outcome === "WAITING") {
          setPayment({ busy: false, message: "We have not heard from M-Pesa yet. If you have paid, the item opens as soon as they confirm. There is no need to pay again.", error: "" });
          return;
        }
      }
      await loadAccess();
      setBuying(false);
      setNotice("Payment received. Enjoy.");
      if (item.plays) await play();
    } catch (err: any) {
      if (mounted.current) setPayment({ busy: false, message: "", error: err.message || "The payment could not be started." });
    }
  };

  const kind = kindOf(item.contentType);
  const open = Boolean(access?.hasAccess);
  const photos = access?.photos || [];
  const button = "inline-flex items-center gap-2 rounded-lg px-5 py-3 font-semibold disabled:opacity-60";
  const plain = "border border-slate-300 text-slate-700 hover:border-slate-500 dark:border-slate-700 dark:text-slate-300";

  return (
    <main className="min-h-screen bg-white pb-16 pt-28 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div ref={playerRef}>
          {stream ? (
            <MediaPlayer src={stream} poster={item.image} title={item.title} audio={AUDIO.test(stream)} />
          ) : (
            (item.image || item.plays) && (
              <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {item.image && <img src={item.image} alt="" className="h-full w-full object-cover" />}
                {item.plays && (
                  <button
                    type="button"
                    onClick={open ? play : openPurchase}
                    disabled={!access || starting}
                    aria-label={open ? `Play ${item.title}` : `Buy ${item.title}`}
                    className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30"
                  >
                    <span className="rounded-full bg-black/70 p-5 text-white">{access && !open ? <LockClosedIcon className="h-9 w-9" /> : <PlayIcon className="h-9 w-9" />}</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>

        <p className="mt-6 text-sm font-medium text-slate-500 dark:text-slate-400">
          {kind.label}
          {item.duration ? ` · ${formatDuration(item.duration)}` : ""}
          {item.photoCount ? ` · ${item.photoCount} photos` : ""}
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{item.title}</h1>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {!access && !notice && <span className="text-slate-500 dark:text-slate-400">Checking access...</span>}
          {access && open && item.plays && !stream && (
            <button type="button" onClick={play} disabled={starting} className={`${button} text-white hover:brightness-110`} style={{ backgroundColor: primary }}>
              <PlayIcon className="h-5 w-5" aria-hidden="true" />
              {starting ? "Opening..." : "Play"}
            </button>
          )}
          {access && !open && !access.reason && (
            <>
              <button type="button" onClick={openPurchase} className={`${button} text-white hover:brightness-110`} style={{ backgroundColor: primary }}>
                <LockClosedIcon className="h-5 w-5" aria-hidden="true" />
                {item.isPremium ? `Buy for ${formatPrice(item.currency, item.price)}` : "Sign in to open"}
              </button>
              {item.isPremium && (
                <a href={href("/media/subscriptions")} className={`${button} ${plain}`}>
                  Or become a member
                </a>
              )}
            </>
          )}
          <button type="button" onClick={() => mark("like")} aria-pressed={marks.liked} className={`${button} ${plain} ${marks.liked ? "!border-indigo-500 !text-indigo-600 dark:!text-indigo-400" : ""}`}>
            <HandThumbUpIcon className="h-5 w-5" aria-hidden="true" />
            {marks.liked ? "Liked" : "Like"}
            {marks.likes > 0 && <span>{marks.likes}</span>}
          </button>
          <button type="button" onClick={() => mark("bookmark")} aria-pressed={marks.bookmarked} className={`${button} ${plain} ${marks.bookmarked ? "!border-indigo-500 !text-indigo-600 dark:!text-indigo-400" : ""}`}>
            <BookmarkIcon className="h-5 w-5" aria-hidden="true" />
            {marks.bookmarked ? "Saved" : "Save"}
          </button>
          <button type="button" onClick={share} className={`${button} ${plain}`}>
            <ShareIcon className="h-5 w-5" aria-hidden="true" />
            Share
          </button>
        </div>
        {(notice || access?.reason) && (
          <p role="status" className="mt-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-800 dark:bg-slate-900 dark:text-slate-200">
            {notice || access?.reason}
          </p>
        )}
        {access?.subscriptionPlan && <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Included in your {access.subscriptionPlan} membership.</p>}

        {item.description && <p className="mt-8 whitespace-pre-line text-lg leading-relaxed text-slate-700 dark:text-slate-300">{item.description}</p>}

        {photos.length > 0 && (
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {photos.map((p, i) => (
              <li key={p.id}>
                <button type="button" onClick={() => setPhoto(i)} aria-label={`Open photo ${i + 1}: ${p.title}`} className="block aspect-square w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.title} loading="lazy" className="h-full w-full object-cover transition-transform hover:scale-105" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="mb-5 text-xl font-bold">More to see</h2>
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {related.map((r) => (
                <li key={r.id}>
                  <MediaCard item={r} href={href(r.path)} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {photo !== null && photos[photo] && (
        <Dialog label={photos[photo].title} onClose={() => setPhoto(null)} onStep={(n) => setPhoto((photo + n + photos.length) % photos.length)} wide>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photos[photo].url} alt={photos[photo].title} className="mx-auto max-h-[75vh] object-contain" />
          <div className="mt-3 flex items-center justify-between text-sm">
            <button type="button" className={`${button} ${plain} !py-2`} onClick={() => setPhoto((photo - 1 + photos.length) % photos.length)}>Previous</button>
            <span>{photo + 1} of {photos.length}</span>
            <button type="button" className={`${button} ${plain} !py-2`} onClick={() => setPhoto((photo + 1) % photos.length)}>Next</button>
          </div>
        </Dialog>
      )}

      {buying && (
        <Dialog label={`Buy ${item.title}`} onClose={() => setBuying(false)}>
          <h2 className="pr-8 text-xl font-bold">{item.title}</h2>
          <p className="mt-1 text-slate-600 dark:text-slate-400">{formatPrice(item.currency, item.price)}, paid once. It stays in your library.</p>
          <form onSubmit={pay} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">
              M-Pesa phone number
              <input
                type="tel"
                required
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0712 345 678"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </label>
            {payment.message && <p role="status" className="text-sm text-slate-700 dark:text-slate-300">{payment.message}</p>}
            {payment.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{payment.error}</p>}
            <button type="submit" disabled={payment.busy} className={`${button} w-full justify-center text-white`} style={{ backgroundColor: primary }}>
              {payment.busy ? "Waiting for M-Pesa..." : `Pay ${formatPrice(item.currency, item.price)}`}
            </button>
          </form>
        </Dialog>
      )}
    </main>
  );
}

function Dialog({ label, onClose, onStep, wide, children }: { label: string; onClose: () => void; onStep?: (n: number) => void; wide?: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const keys = useRef({ onClose, onStep });
  keys.current = { onClose, onStep };
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") keys.current.onClose();
      if (e.key === "ArrowRight") keys.current.onStep?.(1);
      if (e.key === "ArrowLeft") keys.current.onStep?.(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`relative max-h-[95vh] w-full overflow-y-auto rounded-xl bg-white p-6 text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-white ${wide ? "max-w-4xl" : "max-w-md"}`}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 rounded-full bg-white/80 p-1 text-slate-600 hover:text-slate-900 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-white">
          <XMarkIcon className="h-6 w-6" />
        </button>
        {children}
      </div>
    </div>
  );
}
