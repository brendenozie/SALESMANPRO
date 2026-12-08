"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  XMarkIcon,
  RocketLaunchIcon,
  PhotoIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { toast } from "react-hot-toast";

export interface PromoteListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  slug: string;
  listing: {
    id?: string;
    name?: string;
    description?: string | null;
    images?: any[];
    finalPrice?: number | null;
    sellingPrice?: number | null;
  } | null;
}

export default function PromoteListingModal({
  isOpen,
  onClose,
  companyId,
  slug,
  listing,
}: PromoteListingModalProps) {
  const [target, setTarget] = useState<"HERO" | "PROMO">("HERO");
  const [headline, setHeadline] = useState("");
  const [subline, setSubline] = useState("");
  const [ctaText, setCtaText] = useState("Shop Now");
  const [badgeText, setBadgeText] = useState("Featured");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (isOpen && listing) {
      setTarget("HERO");
      setHeadline(listing.name || "");
      setSubline(listing.description || `Explore ${listing.name || "this item"}`);
      setCtaText("Shop Now");
      setBadgeText("Featured");
      setDone(false);
    }
  }, [isOpen, listing]);

  if (!isOpen || !listing) return null;

  const firstImg = Array.isArray(listing.images) && listing.images.length > 0
    ? typeof listing.images[0] === "string"
      ? listing.images[0]
      : listing.images[0]?.url
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing.id) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/stores/${companyId}/hero-promos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          listingId: listing.id,
          headline,
          title: headline,
          subline,
          description: subline,
          ctaText,
          badgeText,
          imageUrl: firstImg || undefined,
          bannerUrl: firstImg || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to promote listing");
      }
      setDone(true);
      toast.success(
        target === "HERO"
          ? "Added to Homepage Hero Slides!"
          : "Added to Store Promotions!"
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to promote listing");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <RocketLaunchIcon className="w-5 h-5 text-rose-600" />
            <h3 className="text-base font-black text-gray-900 dark:text-white">
              Promote Listing to Storefront
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {done ? (
          <div className="p-6 text-center space-y-4">
            <CheckCircleIcon className="w-12 h-12 text-emerald-500 mx-auto" />
            <h4 className="text-base font-bold text-gray-900 dark:text-white">
              {target === "HERO" ? "Hero Slide Published!" : "Promo Banner Published!"}
            </h4>
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              Visitors clicking this {target === "HERO" ? "hero slide" : "promo banner"} will be routed directly to{" "}
              <span className="font-semibold text-gray-800 dark:text-zinc-200">{listing.name}</span> using your active theme&apos;s detail page.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href={`/admin/${slug}/promotions`}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Manage Heroes & Promos
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {/* Listing Preview */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-zinc-950/60 border border-gray-200 dark:border-zinc-800">
              {firstImg ? (
                <img
                  src={firstImg}
                  alt={listing.name}
                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-gray-200 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                  <PhotoIcon className="w-5 h-5 text-gray-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-gray-900 dark:text-white truncate">
                  {listing.name}
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Destination auto-linked to this listing
                </div>
              </div>
            </div>

            {/* Target Type */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTarget("HERO")}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  target === "HERO"
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300 border-gray-200 dark:border-zinc-700"
                }`}
              >
                Hero Slide
              </button>
              <button
                type="button"
                onClick={() => setTarget("PROMO")}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  target === "PROMO"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300 border-gray-200 dark:border-zinc-700"
                }`}
              >
                Promo Banner
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
                {target === "HERO" ? "Hero Headline" : "Promotion Title"}
              </label>
              <input
                type="text"
                required
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
                {target === "HERO" ? "Subline / Description" : "Description"}
              </label>
              <textarea
                rows={2}
                value={subline}
                onChange={(e) => setSubline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-gray-900 dark:text-white resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
                  Button Label
                </label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
                  Badge Text
                </label>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-gray-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {submitting ? "Publishing..." : `Publish ${target === "HERO" ? "Hero Slide" : "Promo"}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
