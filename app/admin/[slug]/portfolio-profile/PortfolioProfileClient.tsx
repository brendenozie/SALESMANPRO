"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast, Toaster } from "react-hot-toast";
import MediaLibraryPickerModal, { PickedMediaAsset } from "@/components/admin/MediaLibraryPickerModal";
import {
  ArrowLeftIcon,
  FolderOpenIcon,
  GlobeAltIcon,
  PlusIcon,
  TrashIcon,
  TrophyIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

interface LeaderItem {
  name: string;
  role?: string;
  quote?: string;
  image?: string;
}

interface AwardItem {
  name: string;
  issuer?: string;
  year?: string;
  iconUrl?: string;
}

interface Props {
  companyId: string;
  slug: string;
  initialProfile: {
    founderName: string;
    founderQuote: string;
    founderImage: string;
    coFounders: LeaderItem[];
    awards: AwardItem[];
    seo: {
      title: string;
      description: string;
      keywords: string[];
    };
  };
}

export default function PortfolioProfileClient({ companyId, slug, initialProfile }: Props) {
  const [founderName, setFounderName] = useState(initialProfile.founderName);
  const [founderQuote, setFounderQuote] = useState(initialProfile.founderQuote);
  const [founderImage, setFounderImage] = useState(initialProfile.founderImage);
  const [coFounders, setCoFounders] = useState<LeaderItem[]>(initialProfile.coFounders);
  const [awards, setAwards] = useState<AwardItem[]>(initialProfile.awards);
  const [seoTitle, setSeoTitle] = useState(initialProfile.seo.title);
  const [seoDescription, setSeoDescription] = useState(initialProfile.seo.description);
  const [seoKeywords, setSeoKeywords] = useState(initialProfile.seo.keywords.join(", "));
  const [saving, setSaving] = useState(false);

  const [pickerTarget, setPickerTarget] = useState<
    | { kind: "founder" }
    | { kind: "cofounder"; index: number }
    | { kind: "award"; index: number }
    | null
  >(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/company-portfolio/profile?companyId=${companyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          founderName: founderName.trim() || null,
          founderQuote: founderQuote.trim() || null,
          founderImage: founderImage.trim() || null,
          coFounders: coFounders.filter((c) => c.name.trim().length > 0),
          awards: awards.filter((a) => a.name.trim().length > 0),
          seo: {
            title: seoTitle.trim() || null,
            description: seoDescription.trim() || null,
            keywords: seoKeywords
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save portfolio profile");
      }
      toast.success("Leadership, awards & SEO saved");
    } catch (err: any) {
      toast.error(err.message || "Could not save changes");
    } finally {
      setSaving(false);
    }
  };

  const handlePicked = (assets: PickedMediaAsset[]) => {
    const url = assets[0]?.url;
    if (!url || !pickerTarget) return;
    if (pickerTarget.kind === "founder") {
      setFounderImage(url);
    } else if (pickerTarget.kind === "cofounder") {
      setCoFounders((prev) =>
        prev.map((c, idx) => (idx === pickerTarget.index ? { ...c, image: url } : c))
      );
    } else if (pickerTarget.kind === "award") {
      setAwards((prev) =>
        prev.map((a, idx) => (idx === pickerTarget.index ? { ...a, iconUrl: url } : a))
      );
    }
    setPickerTarget(null);
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";
  const labelCls =
    "mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8 lg:px-8">
      <Toaster position="top-right" />
      <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <Link
              href={`/admin/${slug}`}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              Back to Company Portfolio
            </Link>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Leadership, awards &amp; SEO
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Manage executive leadership profiles, company awards, and search metadata synced to your public site.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>

        {/* Leadership */}
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <UserGroupIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-lg font-bold">Executive leadership</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Primary Founder / CEO Name</label>
              <input
                type="text"
                value={founderName}
                onChange={(e) => setFounderName(e.target.value)}
                className={inputCls}
                placeholder="e.g. Jane Doe"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className={labelCls}>Founder Portrait URL</label>
                <button
                  type="button"
                  onClick={() => setPickerTarget({ kind: "founder" })}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <FolderOpenIcon className="h-3.5 w-3.5" />
                  Media Library
                </button>
              </div>
              <input
                type="text"
                value={founderImage}
                onChange={(e) => setFounderImage(e.target.value)}
                className={inputCls}
                placeholder="https://..."
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Leadership Statement / Quote</label>
            <textarea
              rows={2}
              value={founderQuote}
              onChange={(e) => setFounderQuote(e.target.value)}
              className={inputCls}
              placeholder="Company mission or executive message..."
            />
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Team &amp; Co-Founders</h3>
              <button
                type="button"
                onClick={() =>
                  setCoFounders((prev) => [...prev, { name: "", role: "", quote: "", image: "" }])
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                Add leader
              </button>
            </div>

            {coFounders.map((leader, idx) => (
              <div
                key={idx}
                className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-2"
              >
                <input
                  type="text"
                  placeholder="Full name *"
                  value={leader.name}
                  onChange={(e) =>
                    setCoFounders((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c))
                    )
                  }
                  className={inputCls}
                />
                <input
                  type="text"
                  placeholder="Role / Title"
                  value={leader.role || ""}
                  onChange={(e) =>
                    setCoFounders((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, role: e.target.value } : c))
                    )
                  }
                  className={inputCls}
                />
                <input
                  type="text"
                  placeholder="Bio or quote"
                  value={leader.quote || ""}
                  onChange={(e) =>
                    setCoFounders((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, quote: e.target.value } : c))
                    )
                  }
                  className={inputCls}
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Photo URL"
                    value={leader.image || ""}
                    onChange={(e) =>
                      setCoFounders((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, image: e.target.value } : c))
                      )
                    }
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={() => setPickerTarget({ kind: "cofounder", index: idx })}
                    className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    title="Pick from Media Library"
                  >
                    <FolderOpenIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoFounders((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="Remove"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Awards */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrophyIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-lg font-bold">Awards &amp; certifications</h2>
            </div>
            <button
              type="button"
              onClick={() =>
                setAwards((prev) => [...prev, { name: "", issuer: "", year: "", iconUrl: "" }])
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Add award
            </button>
          </div>

          {awards.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No awards or certifications added yet.
            </p>
          ) : (
            <div className="space-y-3">
              {awards.map((award, idx) => (
                <div
                  key={idx}
                  className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-4"
                >
                  <input
                    type="text"
                    placeholder="Award or certification *"
                    value={award.name}
                    onChange={(e) =>
                      setAwards((prev) =>
                        prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a))
                      )
                    }
                    className={inputCls}
                  />
                  <input
                    type="text"
                    placeholder="Issuing organization"
                    value={award.issuer || ""}
                    onChange={(e) =>
                      setAwards((prev) =>
                        prev.map((a, i) => (i === idx ? { ...a, issuer: e.target.value } : a))
                      )
                    }
                    className={inputCls}
                  />
                  <input
                    type="text"
                    placeholder="Year (e.g. 2026)"
                    value={award.year || ""}
                    onChange={(e) =>
                      setAwards((prev) =>
                        prev.map((a, i) => (i === idx ? { ...a, year: e.target.value } : a))
                      )
                    }
                    className={inputCls}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Badge image URL"
                      value={award.iconUrl || ""}
                      onChange={(e) =>
                        setAwards((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, iconUrl: e.target.value } : a))
                        )
                      }
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() => setPickerTarget({ kind: "award", index: idx })}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      title="Pick from Media Library"
                    >
                      <FolderOpenIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAwards((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      title="Remove"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SEO */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <GlobeAltIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-lg font-bold">Portfolio SEO metadata</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Meta Title</label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className={inputCls}
                placeholder="Company Name — Official Portfolio & Projects"
              />
            </div>
            <div>
              <label className={labelCls}>Keywords (comma-separated)</label>
              <input
                type="text"
                value={seoKeywords}
                onChange={(e) => setSeoKeywords(e.target.value)}
                className={inputCls}
                placeholder="engineering, consulting, infrastructure"
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Meta Description</label>
            <textarea
              rows={2}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className={inputCls}
              placeholder="Concise summary shown in search engine results..."
            />
          </div>
        </section>
      </form>

      <MediaLibraryPickerModal
        isOpen={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        companyId={companyId}
        allowedTypes={["IMAGE"]}
        multiple={false}
        onSelect={handlePicked}
      />
    </main>
  );
}
