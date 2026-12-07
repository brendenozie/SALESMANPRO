"use client";

import React, { useState, useMemo } from "react";
import {
  StarIcon,
  PlusIcon,
  CheckCircleIcon,
  EyeSlashIcon,
  TrashIcon,
  XMarkIcon,
  ChatBubbleBottomCenterTextIcon,
} from "@heroicons/react/24/outline";

export interface ReviewItem {
  id: string;
  quote: string;
  authorName: string;
  authorTitle: string;
  status: "PENDING" | "APPROVED" | "HIDDEN" | string;
  rating: number;
}

interface Props {
  initialReviews: ReviewItem[];
  companyId: string;
  companyName?: string;
}

export default function ReviewsClient({ initialReviews, companyId, companyName }: Props) {
  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews || []);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    authorName: "",
    authorTitle: "",
    quote: "",
    rating: 5,
    status: "APPROVED",
  });

  const filteredReviews = useMemo(() => {
    if (statusFilter === "ALL") return reviews;
    return reviews.filter((r) => r.status === statusFilter);
  }, [reviews, statusFilter]);

  const counts = useMemo(() => {
    return {
      total: reviews.length,
      approved: reviews.filter((r) => r.status === "APPROVED").length,
      pending: reviews.filter((r) => r.status === "PENDING").length,
    };
  }, [reviews]);

  const handleStatusUpdate = async (id: string, status: "APPROVED" | "HIDDEN" | "PENDING") => {
    const prev = reviews;
    setReviews((cur) => cur.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      const res = await fetch(`/api/admin/reviews?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, companyId }),
      });
      if (!res.ok) throw new Error("Failed to update review status");
    } catch (err: any) {
      setReviews(prev);
      setError(err?.message || "Could not update review");
    }
  };

  const handleDelete = async (id: string) => {
    const prev = reviews;
    setReviews((cur) => cur.filter((r) => r.id !== id));
    try {
      const res = await fetch(
        `/api/admin/reviews?id=${encodeURIComponent(id)}&companyId=${encodeURIComponent(companyId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed to delete review");
    } catch (err: any) {
      setReviews(prev);
      setError(err?.message || "Could not delete review");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reviews?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, companyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to add review");
      }
      setReviews((cur) => [json.data, ...cur]);
      setForm({ authorName: "", authorTitle: "", quote: "", rating: 5, status: "APPROVED" });
      setIsModalOpen(false);
    } catch (err: any) {
      setError(err?.message || "Could not create review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Reviews &amp; <span className="text-indigo-600 dark:text-indigo-400">Testimonials</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {companyName ? `${companyName} · ` : ""}Moderate client feedback and publish approved testimonials to your storefront
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm transition self-start"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Add Testimonial</span>
          </button>
        </header>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {["ALL", "APPROVED", "PENDING", "HIDDEN"].map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === tab
                    ? "bg-indigo-600 text-white"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {counts.approved} published · {counts.pending} pending · {counts.total} total
          </p>
        </div>

        {filteredReviews.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
            <ChatBubbleBottomCenterTextIcon className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <p className="text-base font-bold text-slate-800 dark:text-slate-200">No testimonials found</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add client testimonials or approve incoming reviews to showcase social proof on your site.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredReviews.map((review) => (
              <div
                key={review.id}
                className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 text-amber-500">
                      {Array.from({ length: review.rating || 5 }).map((_, idx) => (
                        <StarIcon key={idx} className="w-4 h-4 fill-amber-400" />
                      ))}
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        review.status === "APPROVED"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                          : review.status === "HIDDEN"
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {review.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 italic leading-relaxed">
                    &ldquo;{review.quote}&rdquo;
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{review.authorName}</p>
                    {review.authorTitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{review.authorTitle}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {review.status !== "APPROVED" && (
                      <button
                        onClick={() => handleStatusUpdate(review.id, "APPROVED")}
                        className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100"
                        title="Approve & Publish"
                      >
                        <CheckCircleIcon className="w-4 h-4" />
                      </button>
                    )}
                    {review.status !== "HIDDEN" && (
                      <button
                        onClick={() => handleStatusUpdate(review.id, "HIDDEN")}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                        title="Hide"
                      >
                        <EyeSlashIcon className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(review.id)}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                      title="Delete"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Add Client Testimonial</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Client Name *</label>
                <input
                  type="text"
                  required
                  value={form.authorName}
                  onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Role / Company</label>
                <input
                  type="text"
                  value={form.authorTitle}
                  onChange={(e) => setForm({ ...form, authorTitle: e.target.value })}
                  placeholder="e.g. Founder & CEO"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Testimonial Quote *</label>
                <textarea
                  rows={3}
                  required
                  value={form.quote}
                  onChange={(e) => setForm({ ...form, quote: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Rating (1-5)</label>
                  <select
                    value={form.rating}
                    onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Stars</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="APPROVED">Approved (Publish)</option>
                    <option value="PENDING">Pending</option>
                    <option value="HIDDEN">Hidden</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save Testimonial"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
