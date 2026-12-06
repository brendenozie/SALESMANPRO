"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircleIcon,
  DocumentIcon,
  FilmIcon,
  MagnifyingGlassIcon,
  PhotoIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export interface PickedMediaAsset {
  id: string;
  url: string;
  originalName?: string | null;
  type: "IMAGE" | "VIDEO" | "BOOK" | "DOCUMENT" | string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  allowedTypes?: Array<"IMAGE" | "VIDEO" | "DOCUMENT" | "BOOK">;
  multiple?: boolean;
  onSelect: (assets: PickedMediaAsset[]) => void;
}

export default function MediaLibraryPickerModal({
  isOpen,
  onClose,
  companyId,
  allowedTypes = ["IMAGE", "VIDEO", "DOCUMENT", "BOOK"],
  multiple = true,
  onSelect,
}: Props) {
  const [assets, setAssets] = useState<PickedMediaAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(new Set());
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          companyId,
          limit: "48",
          status: "READY",
        });
        if (typeFilter !== "ALL") params.set("type", typeFilter);
        if (search.trim()) params.set("search", search.trim());

        const res = await fetch(`/api/admin/media?${params.toString()}`);
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || json.message || "Failed to load media library");
        }
        const list: PickedMediaAsset[] = Array.isArray(json.items)
          ? json.items
          : Array.isArray(json.data)
            ? json.data
            : [];
        if (!cancelled) {
          setAssets(list.filter((a) => allowedTypes.includes(a.type as any)));
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || "Could not load media library");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, companyId, typeFilter, search]);

  if (!isOpen) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (!multiple) next.clear();
        next.add(id);
      }
      return next;
    });
  };

  const handleConfirm = () => {
    const picked = assets.filter((a) => selectedIds.has(a.id));
    if (picked.length > 0) {
      onSelect(picked);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Select from Media Library
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Attach previously uploaded assets without re-uploading.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close picker"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by file name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="ALL">All types</option>
            {allowedTypes.includes("IMAGE") && <option value="IMAGE">Images</option>}
            {allowedTypes.includes("VIDEO") && <option value="VIDEO">Videos</option>}
            {(allowedTypes.includes("DOCUMENT") || allowedTypes.includes("BOOK")) && (
              <option value="DOCUMENT">Documents</option>
            )}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading media library...
            </div>
          ) : assets.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching assets found in your Media Library.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {assets.map((asset) => {
                const isSelected = selectedIds.has(asset.id);
                const isImg = asset.type === "IMAGE";
                const isVid = asset.type === "VIDEO";
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => toggleSelect(asset.id)}
                    className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                      isSelected
                        ? "border-indigo-600 ring-2 ring-indigo-600/30 dark:border-indigo-400"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600"
                    }`}
                  >
                    <div className="flex h-28 w-full items-center justify-center bg-slate-100 dark:bg-slate-800">
                      {isImg ? (
                        <img
                          src={asset.url}
                          alt={asset.originalName || "Media"}
                          className="h-full w-full object-cover"
                        />
                      ) : isVid ? (
                        <FilmIcon className="h-8 w-8 text-slate-400" />
                      ) : (
                        <DocumentIcon className="h-8 w-8 text-slate-400" />
                      )}
                    </div>
                    <div className="truncate bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      {asset.originalName || asset.type}
                    </div>
                    {isSelected && (
                      <CheckCircleIcon className="absolute right-2 top-2 h-5 w-5 rounded-full bg-white text-indigo-600 shadow dark:bg-slate-900 dark:text-indigo-400" />
                    )}
                    {!isSelected && isImg && (
                      <PhotoIcon className="absolute left-2 top-2 h-4 w-4 text-white/80 drop-shadow" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleConfirm}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              Attach selected
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
