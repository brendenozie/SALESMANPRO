"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  EyeIcon,
  CheckCircleIcon,
  TrashIcon,
  EnvelopeIcon,
  FunnelIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface Inquiry {
  id: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string | null;
  propertyName?: string | null;
  message: string;
  status: "New" | "Read" | "Responded" | "Archived";
  receivedAt: string;
}

interface AdminInquiriesClientProps {
  slug: string;
  companyId: string;
}

export default function AdminInquiriesClient({ companyId }: AdminInquiriesClientProps) {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<"All" | Inquiry["status"]>("All");
  const [currentInquiry, setCurrentInquiry] = useState<Inquiry | null>(null);

  const fetchInquiries = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/inquiries?companyId=${encodeURIComponent(companyId)}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to load inquiries");
      }
      const list = Array.isArray(json?.data?.results)
        ? json.data.results
        : Array.isArray(json?.data)
          ? json.data
          : [];
      setInquiries(list);
    } catch (err: any) {
      toast.error(err?.message || "Could not load inquiries");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchInquiries();
  }, [fetchInquiries]);

  const handleUpdateStatus = async (id: string, status: Inquiry["status"]) => {
    try {
      const res = await fetch(`/api/admin/inquiries/${id}?companyId=${encodeURIComponent(companyId)}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to update inquiry");
      }
      setInquiries((prev) => prev.map((inq) => (inq.id === id ? { ...inq, status } : inq)));
      toast.success(`Inquiry marked as ${status}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update inquiry");
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    if (!window.confirm("Delete this inquiry permanently?")) return;
    try {
      const res = await fetch(`/api/admin/inquiries/${id}?companyId=${encodeURIComponent(companyId)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to delete inquiry");
      }
      setInquiries((prev) => prev.filter((inq) => inq.id !== id));
      toast.success("Inquiry deleted");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete inquiry");
    }
  };

  const filteredInquiries = inquiries.filter(
    (inq) => filterStatus === "All" || inq.status === filterStatus,
  );

  const statusBadge = (status: Inquiry["status"]) => {
    switch (status) {
      case "New":
        return "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300";
      case "Read":
        return "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300";
      case "Responded":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
      case "Archived":
        return "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-6 sm:p-8 transition-colors">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Travel Inquiries &amp; Custom Requests
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
              Review traveler questions, custom itinerary requests, and booking inquiries.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <FunnelIcon className="w-4 h-4 text-slate-400" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200"
            >
              <option value="All">All Statuses</option>
              <option value="New">New</option>
              <option value="Read">Read</option>
              <option value="Responded">Responded</option>
              <option value="Archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              Loading inquiries...
            </div>
          ) : filteredInquiries.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
              No inquiries found for this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs uppercase text-slate-500 dark:text-zinc-400 bg-slate-50/70 dark:bg-zinc-800/40">
                    <th className="py-3 px-4 font-semibold">Traveler</th>
                    <th className="py-3 px-4 font-semibold">Subject / Package</th>
                    <th className="py-3 px-4 font-semibold">Message</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {filteredInquiries.map((inq) => (
                    <tr key={inq.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{inq.clientName}</p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">{inq.clientEmail}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-zinc-300">
                        {inq.propertyName || "General Inquiry"}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-zinc-300 max-w-xs truncate">
                        {inq.message}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${statusBadge(inq.status)}`}>
                          {inq.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-zinc-400">
                        {inq.receivedAt ? new Date(inq.receivedAt).toLocaleDateString() : "N/A"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCurrentInquiry(inq)}
                            title="View"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 dark:text-zinc-400 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                          >
                            <EyeIcon className="w-4 h-4" />
                          </button>
                          {inq.status !== "Responded" && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(inq.id, "Responded")}
                              title="Mark Responded"
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            >
                              <CheckCircleIcon className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteInquiry(inq.id)}
                            title="Delete"
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {currentInquiry && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Inquiry Details</h2>
              <button
                type="button"
                onClick={() => setCurrentInquiry(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <p>
                <span className="font-semibold text-slate-500 dark:text-zinc-400">From:</span>{" "}
                <span className="text-slate-900 dark:text-white">{currentInquiry.clientName}</span> (
                {currentInquiry.clientEmail})
              </p>
              {currentInquiry.clientPhone && (
                <p>
                  <span className="font-semibold text-slate-500 dark:text-zinc-400">Phone:</span>{" "}
                  {currentInquiry.clientPhone}
                </p>
              )}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/70 dark:border-zinc-700 text-slate-700 dark:text-zinc-200">
                {currentInquiry.message}
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <a
                href={`mailto:${currentInquiry.clientEmail}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
              >
                <EnvelopeIcon className="w-4 h-4" />
                Reply via Email
              </a>
              <button
                type="button"
                onClick={() => setCurrentInquiry(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
