"use client";

import React, { useState } from "react";
import useSWR from "swr";
import { ArrowDownTrayIcon, DocumentArrowDownIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export interface CustomerDownloadsPanelProps {
  slug: string;
  /** For businesses that do not usually sell files: show nothing until the customer has one. */
  hideWhenEmpty?: boolean;
  className?: string;
}

export default function CustomerDownloadsPanel({ slug, hideWhenEmpty = false, className = "" }: CustomerDownloadsPanelProps) {
  const { data, isLoading, mutate } = useSWR(
    slug ? `/api/site/${slug}/downloads` : null,
    fetcher
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const entitlements: any[] = data?.data || [];

  const handleDownload = async (entitlementId: string) => {
    setDownloadingId(entitlementId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/site/${slug}/downloads/${entitlementId}`);
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.data?.downloadUrl) {
        setErrorMsg(json?.error || "Unable to generate secure download link.");
        return;
      }
      window.open(json.data.downloadUrl, "_blank", "noopener,noreferrer");
      mutate();
    } catch {
      setErrorMsg("Network error while requesting secure download link.");
    } finally {
      setDownloadingId(null);
    }
  };

  if (hideWhenEmpty && entitlements.length === 0) return null;

  return (
    <div className={`space-y-6 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">My Digital Downloads</h2>
          <p className="text-sm text-slate-500">
            Secure, expiring download links for your verified digital purchases.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
          <ShieldCheckIcon className="w-4 h-4" />
          Protected Delivery
        </span>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {isLoading && (
        <div className="p-8 bg-white rounded-2xl border border-slate-100 text-slate-500">
          Loading your digital library...
        </div>
      )}

      {!isLoading && entitlements.length === 0 && (
        <div className="p-8 bg-white rounded-2xl border border-slate-100 text-center space-y-2">
          <DocumentArrowDownIcon className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-slate-700 font-semibold">No digital downloads yet</p>
          <p className="text-sm text-slate-500">
            Purchased e-books, PDFs, templates, and course materials will appear here immediately after payment verification.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {entitlements.map((item) => {
          const isActive = item.status === "ACTIVE" && item.remainingDownloads > 0;
          return (
            <div
              key={item.id}
              className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{item.asset?.title || "Digital Product"}</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    v{item.asset?.version || "1.0"}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {item.asset?.fileName} • {item.remainingDownloads} of {item.maxDownloads} downloads remaining
                  {item.expiresAt ? ` • Expires ${new Date(item.expiresAt).toLocaleDateString()}` : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={!isActive || downloadingId === item.id}
                onClick={() => handleDownload(item.id)}
                className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition ${
                  isActive
                    ? "bg-slate-900 text-white hover:bg-slate-700"
                    : "bg-slate-100 text-slate-400 cursor-not-allowed"
                }`}
              >
                <ArrowDownTrayIcon className="w-4 h-4" />
                {downloadingId === item.id
                  ? "Generating Link..."
                  : isActive
                    ? "Download Now"
                    : item.status}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
