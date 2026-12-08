"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  RocketLaunchIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  PhotoIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XCircleIcon,
  ArrowTopRightOnSquareIcon,
  SparklesIcon,
  XMarkIcon,
  ArrowUpIcon,
  ArrowDownIcon,
} from "@heroicons/react/24/outline";
import { toast, Toaster } from "react-hot-toast";
import DestinationSelector from "@/components/website-builder/shared/DestinationSelector";
import { ContentDestination, DestinationValidationResult } from "@/types/website-builder";

export type Promotion = {
  id: string;
  title: string;
  type: "Flash Sale" | "BOGO" | "Seasonal" | "Discount";
  discountValue: string;
  startDate: string;
  endDate: string;
  status: "active" | "scheduled" | "expired";
  targetProductCount: number;
};

interface ManagedItem {
  id: string;
  headline?: string;
  title?: string;
  subline?: string;
  description?: string;
  ctaText?: string;
  ctaLink?: string;
  imageUrl?: string;
  bannerUrl?: string;
  badgeText?: string;
  price?: string;
  destination?: ContentDestination | null;
  health?: DestinationValidationResult;
}

interface Props {
  initialPromotions: Promotion[];
  companyId?: string;
  slug?: string;
  category?: string | null;
  variant?: string | null;
}

export default function PromotionsClient({
  companyId,
  slug,
  category,
  variant,
}: Props) {
  const [activeTab, setActiveTab] = useState<"HERO" | "PROMO">("HERO");
  const [loading, setLoading] = useState(true);
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [heroSlides, setHeroSlides] = useState<ManagedItem[]>([]);
  const [promotions, setPromotions] = useState<ManagedItem[]>([]);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingKind, setEditingKind] = useState<"HERO" | "PROMO">("HERO");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const [ctaTextInput, setCtaTextInput] = useState("Shop Now");
  const [ctaLinkInput, setCtaLinkInput] = useState("");
  const [imageInput, setImageInput] = useState("");
  const [badgeInput, setBadgeInput] = useState("Featured");
  const [destInput, setDestInput] = useState<ContentDestination | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/stores/${companyId}/hero-promos`);
      const json = await res.json();
      if (json?.success && json.data) {
        setHeroSlides(json.data.heroSlides || []);
        setPromotions(json.data.promotions || []);
        setTemplateKey(json.data.templateKey || null);
      }
    } catch (err) {
      console.error("Failed to load hero/promos:", err);
      toast.error("Could not load hero slides and promotions");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = (kind: "HERO" | "PROMO") => {
    setEditingKind(kind);
    setEditingId(null);
    setTitleInput("");
    setDescInput("");
    setCtaTextInput(kind === "HERO" ? "Shop Now" : "Claim Offer");
    setCtaLinkInput("");
    setImageInput("");
    setBadgeInput("Featured");
    setDestInput(null);
    setModalOpen(true);
  };

  const openEditModal = (kind: "HERO" | "PROMO", item: ManagedItem) => {
    setEditingKind(kind);
    setEditingId(item.id);
    setTitleInput(kind === "HERO" ? item.headline || "" : item.title || "");
    setDescInput(kind === "HERO" ? item.subline || "" : item.description || "");
    setCtaTextInput(item.ctaText || "Shop Now");
    setCtaLinkInput(item.ctaLink || "");
    setImageInput(kind === "HERO" ? item.imageUrl || "" : item.bannerUrl || "");
    setBadgeInput(item.badgeText || "");
    setDestInput(item.destination || null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    setSaving(true);
    try {
      if (editingId) {
        const patch =
          editingKind === "HERO"
            ? {
                headline: titleInput,
                subline: descInput,
                ctaText: ctaTextInput,
                ctaLink: ctaLinkInput,
                imageUrl: imageInput,
                badgeText: badgeInput,
                destination: destInput,
              }
            : {
                title: titleInput,
                description: descInput,
                ctaText: ctaTextInput,
                ctaLink: ctaLinkInput,
                bannerUrl: imageInput,
                badgeText: badgeInput,
                destination: destInput,
              };
        const res = await fetch(`/api/stores/${companyId}/hero-promos`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: editingKind, itemId: editingId, patch }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) throw new Error(json?.message || "Update failed");
        toast.success("Updated and synced to storefront!");
      } else {
        const res = await fetch(`/api/stores/${companyId}/hero-promos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target: editingKind,
            headline: titleInput,
            title: titleInput,
            subline: descInput,
            description: descInput,
            ctaText: ctaTextInput,
            ctaLink: ctaLinkInput,
            imageUrl: imageInput,
            bannerUrl: imageInput,
            badgeText: badgeInput,
            destination: destInput,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) throw new Error(json?.message || "Create failed");
        toast.success("Created and synced to storefront!");
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (kind: "HERO" | "PROMO", itemId: string) => {
    if (!companyId) return;
    if (!confirm(`Delete this ${kind === "HERO" ? "Hero Slide" : "Promotion"}?`)) return;
    try {
      const res = await fetch(
        `/api/stores/${companyId}/hero-promos?kind=${kind}&itemId=${itemId}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.message || "Delete failed");
      toast.success("Deleted");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete");
    }
  };

  const handleMove = async (kind: "HERO" | "PROMO", index: number, direction: -1 | 1) => {
    if (!companyId) return;
    const list = kind === "HERO" ? [...heroSlides] : [...promotions];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(targetIdx, 0, moved);
    if (kind === "HERO") setHeroSlides(list);
    else setPromotions(list);
    try {
      const res = await fetch(`/api/stores/${companyId}/hero-promos`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, orderedIds: list.map((x) => x.id) }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.message || "Reorder failed");
      toast.success("Order updated and synced!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to reorder");
      await loadData();
    }
  };

  const getSlotBadge = (kind: "HERO" | "PROMO", idx: number) => {
    if (kind === "HERO") {
      return idx === 0
        ? { label: "Slide 1 · Primary Hero", cls: "bg-indigo-600 text-white" }
        : { label: `Slide ${idx + 1}`, cls: "bg-slate-700 text-white" };
    }
    if (idx === 0) return { label: "Slot 1 · Main Spotlight", cls: "bg-rose-600 text-white" };
    if (idx === 1) return { label: "Slot 2 · Secondary Banner + Grid #2", cls: "bg-indigo-600 text-white" };
    if (idx === 2) return { label: "Slot 3 · Grid #3", cls: "bg-emerald-600 text-white" };
    return { label: `Slot ${idx + 1} · Hidden (>3)`, cls: "bg-amber-600 text-white" };
  };

  const items = activeTab === "HERO" ? heroSlides : promotions;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#03050a] p-4 lg:p-8 transition-colors duration-300">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3 tracking-tight">
              <span className="p-2.5 bg-rose-500/10 rounded-2xl border border-rose-500/20">
                <RocketLaunchIcon className="h-7 w-7 text-rose-600 dark:text-rose-400" />
              </span>
              Hero & Promo <span className="text-rose-600 dark:text-rose-400">Manager</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Manage homepage hero banners, promotional sections, and theme-aware listing destinations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {slug && (
              <>
                <Link
                  href={`/admin/${slug}/mymarketplace`}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-slate-50"
                >
                  Promote from Listings
                </Link>
                <Link
                  href={`/admin/${slug}/website-builder`}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-slate-50"
                >
                  Open Website Builder
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => openCreateModal(activeTab)}
              className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-md text-xs"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add {activeTab === "HERO" ? "Hero Slide" : "Promotion"}</span>
            </button>
          </div>
        </header>

        {/* Tabs */}
        <div className="flex gap-3 mb-8">
          <button
            type="button"
            onClick={() => setActiveTab("HERO")}
            className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider border transition ${
              activeTab === "HERO"
                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent shadow"
                : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-500"
            }`}
          >
            Hero Slides ({heroSlides.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("PROMO")}
            className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider border transition ${
              activeTab === "PROMO"
                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent shadow"
                : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-500"
            }`}
          >
            Promo Sections ({promotions.length})
          </button>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="py-20 text-center text-sm text-slate-500">Loading store banners & promotions...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {items.map((item, idx) => {
              const title = activeTab === "HERO" ? item.headline : item.title;
              const desc = activeTab === "HERO" ? item.subline : item.description;
              const img = activeTab === "HERO" ? item.imageUrl : item.bannerUrl;
              const health = item.health;
              const isError = health && !health.valid;
              const isWarn = health && health.valid && health.warnings?.length > 0;
              const slotBadge = getSlotBadge(activeTab, idx);

              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-44 bg-slate-100 dark:bg-zinc-950">
                      {img ? (
                        <img src={img} alt={title || "Banner"} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <PhotoIcon className="w-10 h-10" />
                        </div>
                      )}
                      <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shadow ${slotBadge.cls}`}>
                        {slotBadge.label}
                      </span>
                      {item.badgeText && (
                        <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-bold uppercase tracking-wider">
                          {item.badgeText}
                        </span>
                      )}
                      {health && (
                        <span
                          className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            isError
                              ? "bg-red-600 text-white"
                              : isWarn
                                ? "bg-amber-500 text-white"
                                : "bg-emerald-600 text-white"
                          }`}
                          title={health.message}
                        >
                          {isError ? (
                            <XCircleIcon className="w-3.5 h-3.5" />
                          ) : isWarn ? (
                            <ExclamationTriangleIcon className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircleIcon className="w-3.5 h-3.5" />
                          )}
                          {isError ? "Needs Repair" : isWarn ? "Fallback" : "Valid"}
                        </span>
                      )}
                    </div>

                    <div className="p-4 space-y-2">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {title || "Untitled"}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2">
                        {desc || "No description"}
                      </p>

                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Destination
                        </div>
                        <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                          {item.destination?.entityTitle || item.ctaLink || "Default Store Catalog"}
                        </div>
                        {health?.resolvedPath && (
                          <div className="text-[10px] font-mono text-slate-400 truncate">
                            {health.resolvedPath}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-50 dark:bg-zinc-950/60 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(activeTab, item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-slate-100"
                      >
                        <PencilSquareIcon className="w-3.5 h-3.5" />
                        {isError ? "Repair / Edit" : "Edit"}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(activeTab, idx, -1)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-500 hover:text-slate-800 disabled:opacity-30"
                        title="Move Up"
                      >
                        <ArrowUpIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => handleMove(activeTab, idx, 1)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-500 hover:text-slate-800 disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDownIcon className="w-3.5 h-3.5" />
                      </button>
                      {health?.resolvedUrl && (
                        <a
                          href={health.resolvedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600"
                          title="Preview destination"
                        >
                          <ArrowTopRightOnSquareIcon className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(activeTab, item.id)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                      title="Delete"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Add New Card */}
            <button
              type="button"
              onClick={() => openCreateModal(activeTab)}
              className="border-2 border-dashed border-slate-300 dark:border-zinc-800 rounded-2xl flex flex-col items-center justify-center p-10 hover:border-rose-500 transition-colors min-h-[260px]"
            >
              <SparklesIcon className="w-8 h-8 text-slate-400 mb-2" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                + Add {activeTab === "HERO" ? "Hero Slide" : "Promotion"}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {editingId ? "Edit" : "Create"} {editingKind === "HERO" ? "Hero Slide" : "Promotion"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 mb-1">
                  {editingKind === "HERO" ? "Headline" : "Promotion Title"}
                </label>
                <input
                  type="text"
                  required
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 mb-1">
                  {editingKind === "HERO" ? "Subline" : "Description"}
                </label>
                <textarea
                  rows={2}
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 mb-1">
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={ctaTextInput}
                    onChange={(e) => setCtaTextInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 mb-1">
                    Badge Text
                  </label>
                  <input
                    type="text"
                    value={badgeInput}
                    onChange={(e) => setBadgeInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 mb-1">
                  Image URL
                </label>
                <input
                  type="text"
                  value={imageInput}
                  onChange={(e) => setImageInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <DestinationSelector
                label="Destination (Theme-Aware)"
                value={destInput}
                legacyUrl={ctaLinkInput}
                storeId={companyId}
                storeSlug={slug}
                category={category}
                variant={variant}
                templateId={templateKey}
                allowMultiple={editingKind === "PROMO"}
                onChange={(dest, resolvedPath) => {
                  setDestInput(dest);
                  setCtaLinkInput(resolvedPath);
                }}
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save & Sync"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
