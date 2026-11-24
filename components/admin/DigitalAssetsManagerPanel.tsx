"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  CloudArrowUpIcon,
  DocumentArrowDownIcon,
  ShieldCheckIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";

interface DigitalAssetsManagerPanelProps {
  companyId: string;
}

const ASSET_TYPES = [
  { value: "EBOOK", label: "E-Book" },
  { value: "PDF", label: "PDF Document / Guide" },
  { value: "TEMPLATE", label: "Digital Template" },
  { value: "SOFTWARE", label: "Software / Archive" },
  { value: "AUDIO", label: "Audio / Podcast / Talk" },
  { value: "VIDEO", label: "Video Resource" },
  { value: "COURSE_MATERIAL", label: "Course Material" },
  { value: "ARTWORK", label: "Downloadable Artwork" },
  { value: "OTHER", label: "Other Digital File" },
];

export default function DigitalAssetsManagerPanel({ companyId }: DigitalAssetsManagerPanelProps) {
  const [assets, setAssets] = useState<any[]>([]);
  const [listings, setListings] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [listingId, setListingId] = useState("");
  const [title, setTitle] = useState("");
  const [assetType, setAssetType] = useState("PDF");
  const [version, setVersion] = useState("1.0");
  const [maxDownloads, setMaxDownloads] = useState(5);
  const [file, setFile] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assetsRes, listingsRes] = await Promise.all([
        fetch(`/api/admin/digital-assets?companyId=${companyId}`),
        fetch(`/api/admin/products?companyId=${companyId}&limit=100`).catch(() => null),
      ]);
      if (assetsRes.ok) {
        const json = await assetsRes.json();
        setAssets(json.data || []);
      }
      if (listingsRes && listingsRes.ok) {
        const lJson = await listingsRes.json();
        const items = lJson.listings || lJson.products || lJson.data || [];
        if (Array.isArray(items)) {
          setListings(items.map((i: any) => ({ id: i.id, name: i.name || i.title || i.id })));
        }
      }
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !listingId) {
      setFeedback({ type: "err", text: "Please select a listing and choose a file to upload." });
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("companyId", companyId);
      fd.append("listingId", listingId);
      fd.append("title", title || file.name);
      fd.append("assetType", assetType);
      fd.append("version", version || "1.0");
      fd.append("maxDownloads", String(maxDownloads));
      fd.append("file", file);

      const res = await fetch("/api/admin/digital-assets", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "err", text: json.error || "Upload failed." });
        return;
      }
      setFeedback({ type: "ok", text: `Uploaded "${json.data.title}" to private S3 storage.` });
      setTitle("");
      setFile(null);
      loadData();
    } catch {
      setFeedback({ type: "err", text: "Network error during upload." });
    } finally {
      setUploading(false);
    }
  };

  const handleDeactivate = async (assetId: string) => {
    const res = await fetch(`/api/admin/digital-assets?companyId=${companyId}&id=${assetId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      loadData();
    }
  };

  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <DocumentArrowDownIcon className="w-6 h-6 text-indigo-600" />
            Protected Digital Product Assets (Private S3)
          </h2>
          <p className="text-sm text-slate-500">
            Attach downloadable e-books, PDFs, templates, audio, or course packs to any listing. Delivered exclusively via expiring signed URLs after verified payment.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 self-start">
          <ShieldCheckIcon className="w-4 h-4" />
          Signed Delivery
        </span>
      </div>

      {feedback && (
        <div
          className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium border ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6 p-4 rounded-xl bg-slate-50 border border-slate-100">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Target Listing</label>
          {listings.length > 0 ? (
            <select
              value={listingId}
              onChange={(e) => setListingId(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Select a product / listing...</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={listingId}
              onChange={(e) => setListingId(e.target.value)}
              placeholder="Listing ObjectId (24-hex)"
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Asset Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Executive Playbook (PDF)"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Asset Type</label>
          <select
            value={assetType}
            onChange={(e) => setAssetType(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {ASSET_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Version & Max Downloads</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0"
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <input
              type="number"
              min={1}
              max={100}
              value={maxDownloads}
              onChange={(e) => setMaxDownloads(Number(e.target.value) || 5)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Digital File (Max 100 MB)</label>
          <input
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            required
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={uploading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-sm px-4 py-2.5 transition"
          >
            <CloudArrowUpIcon className="w-4 h-4" />
            {uploading ? "Uploading..." : "Attach Private Asset"}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">Loading digital assets...</p>
      ) : assets.length === 0 ? (
        <p className="text-sm text-slate-500">No private digital assets attached yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Title</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">File</th>
                <th className="py-2 pr-4">Version</th>
                <th className="py-2 pr-4">Limit</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-4 font-semibold text-slate-900">{a.title}</td>
                  <td className="py-2.5 pr-4 text-xs font-mono text-slate-600">{a.assetType}</td>
                  <td className="py-2.5 pr-4 text-slate-600 truncate max-w-[200px]">{a.fileName}</td>
                  <td className="py-2.5 pr-4 text-slate-600">v{a.version}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{a.maxDownloads}x</td>
                  <td className="py-2.5 pr-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${a.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                      {a.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    {a.isActive && (
                      <button
                        type="button"
                        onClick={() => handleDeactivate(a.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800"
                      >
                        <TrashIcon className="w-4 h-4" /> Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
