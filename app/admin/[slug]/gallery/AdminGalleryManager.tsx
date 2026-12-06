"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { toast, Toaster } from "react-hot-toast";
import { compressImage, compressVideo } from "@/utils/compressMedia";
import GalleryReorderGrid from "./GalleryReorderGrid";
import MediaLibraryPickerModal, { PickedMediaAsset } from "@/components/admin/MediaLibraryPickerModal";
import {
  ArrowLeftIcon,
  FolderOpenIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";

const CloudUploadIcon = () => (
  <svg className="mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
  </svg>
);

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface UploadProgress {
  [fileName: string]: number;
}

interface LocalPreview {
  id: string;
  file: File;
  previewUrl: string;
  type: "IMAGE" | "VIDEO";
  caption: string;
  altText: string;
  featured: boolean;
}

export async function uploadFiles(
  files: File[],
  type: "image" | "video" | "book",
  onProgress?: (progress: number, file: File) => void
): Promise<{ url: string; key: string; contentType: string }[]> {
  if (!files?.length) return [];

  const uploads = files.map(async (file) => {
    const res = await fetch(
      `${apiBaseUrl}/media/upload-session?filename=${encodeURIComponent(file.name)}&type=${type}&contentType=${encodeURIComponent(file.type)}`
    );

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to get signed URL: ${text}`);
    }

    const { uploadUrl, publicUrl, key, contentType } = await res.json();

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", uploadUrl);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const progress = Math.round((event.loaded / event.total) * 100);
          onProgress(progress, file);
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200) resolve();
        else reject(new Error(`Upload failed for ${file.name}: ${xhr.status}`));
      };

      xhr.onerror = () => reject(new Error(`Network error during upload for ${file.name}`));
      xhr.send(file);
    });

    return { url: publicUrl, key, contentType };
  });

  return Promise.all(uploads);
}

export default function AdminGalleryManager({
  companyId,
  slug,
}: {
  companyId: string;
  slug?: string;
}) {
  const [galleries, setGalleries] = useState<any[]>([]);
  const [gallery, setGallery] = useState<any>(null);
  const [previews, setPreviews] = useState<LocalPreview[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({});
  const [loading, setLoading] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  // New / Edit Gallery Form States
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isEditingGallery, setIsEditingGallery] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newType, setNewType] = useState("products");
  const [newIsFeatured, setNewIsFeatured] = useState(false);
  const [isSavingGallery, setIsSavingGallery] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchGalleries = async (selectId?: string) => {
    try {
      const res = await fetch(`/api/admin/galleries?companyId=${companyId}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to load galleries");
      }
      const json = await res.json();
      const list = json.data || [];
      setGalleries(list);

      const targetId = selectId || gallery?.id;
      if (targetId) {
        const found = list.find((x: any) => x.id === targetId);
        setGallery(found || null);
      } else if (list.length > 0 && !gallery) {
        setGallery(list[0]);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to fetch galleries");
    }
  };

  useEffect(() => {
    fetchGalleries();
  }, [companyId]);

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [previews]);

  const openCreateForm = () => {
    setIsEditingGallery(false);
    setNewTitle("");
    setNewDescription("");
    setNewType("products");
    setNewIsFeatured(false);
    setShowCreateForm((prev) => !prev || isEditingGallery);
  };

  const openEditForm = () => {
    if (!gallery) return;
    setIsEditingGallery(true);
    setNewTitle(gallery.title || "");
    setNewDescription(gallery.description || "");
    setNewType(gallery.type || "products");
    setNewIsFeatured(Boolean(gallery.isFeatured));
    setShowCreateForm(true);
  };

  const handleSaveGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setIsSavingGallery(true);

    try {
      const endpoint = isEditingGallery && gallery
        ? `/api/admin/galleries/${gallery.id}?companyId=${companyId}`
        : `/api/admin/galleries?companyId=${companyId}`;
      const method = isEditingGallery && gallery ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDescription.trim() || null,
          type: newType,
          isFeatured: newIsFeatured,
          companyId,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to save gallery");
      }

      setShowCreateForm(false);
      setIsEditingGallery(false);
      setNewTitle("");
      setNewDescription("");
      setNewType("products");
      setNewIsFeatured(false);

      await fetchGalleries(json.data?.id || gallery?.id);
      toast.success(isEditingGallery ? "Gallery updated" : "Gallery created");
    } catch (err: any) {
      toast.error(err.message || "Could not save gallery");
    } finally {
      setIsSavingGallery(false);
    }
  };

  const handleDeleteGallery = async () => {
    if (!gallery) return;
    if (!confirm(`Delete gallery "${gallery.title}" and all its items? This cannot be undone.`)) return;

    try {
      const res = await fetch(`/api/admin/galleries/${gallery.id}?companyId=${companyId}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to delete gallery");
      }
      setGallery(null);
      await fetchGalleries();
      toast.success("Gallery deleted");
    } catch (err: any) {
      toast.error(err.message || "Could not delete gallery");
    }
  };

  const handleFileSelection = (selectedFiles: FileList | null) => {
    if (!selectedFiles) return;

    const newPreviews: LocalPreview[] = Array.from(selectedFiles).map((file) => ({
      id: Math.random().toString(36).substring(2, 9),
      file,
      previewUrl: URL.createObjectURL(file),
      type: file.type.startsWith("video/") ? "VIDEO" : "IMAGE",
      caption: "",
      altText: "",
      featured: false,
    }));

    setPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removePreview = (id: string, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setPreviews((prev) => prev.filter((p) => p.id !== id));
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelection(e.dataTransfer.files);
    }
  };

  const handleUpload = async () => {
    if (!gallery || !previews.length) return;
    setLoading(true);
    setUploadProgress({});

    try {
      const processed: File[] = [];

      for (const item of previews) {
        if (item.file.type.startsWith("image/")) {
          processed.push(await compressImage(item.file));
        } else if (item.file.type.startsWith("video/")) {
          processed.push(await compressVideo(item.file));
        } else {
          processed.push(item.file);
        }
      }

      const uploaded = await Promise.all(
        processed.map(async (file, idx) => {
          const isVideo = file.type.startsWith("video/") || previews[idx]?.type === "VIDEO";
          const res = await uploadFiles([file], isVideo ? "video" : "image", (progress, f) => {
            setUploadProgress((prev) => ({
              ...prev,
              [f.name]: progress,
            }));
          });
          return res[0];
        })
      );

      const response = await fetch(`/api/admin/galleries-items?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          galleryId: gallery.id,
          images: uploaded.map((u, index) => ({
            url: u.url,
            mediaType: u.contentType.startsWith("video") ? "VIDEO" : "IMAGE",
            caption: previews[index].caption || null,
            altText: previews[index].altText || null,
            featured: previews[index].featured,
          })),
        }),
      });

      const responseJson = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(responseJson.message || "Failed to save media items");
      }

      await fetchGalleries(gallery.id);
      setPreviews([]);
      setUploadProgress({});
      toast.success(`Uploaded ${uploaded.length} media item${uploaded.length === 1 ? "" : "s"}`);
    } catch (error: any) {
      toast.error(error.message || "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  const handleAttachFromLibrary = async (assets: PickedMediaAsset[]) => {
    if (!gallery || assets.length === 0) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/galleries-items?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          galleryId: gallery.id,
          images: assets.map((a) => ({
            url: a.url,
            mediaType: a.type === "VIDEO" ? "VIDEO" : "IMAGE",
            caption: a.originalName || null,
            altText: a.originalName || null,
            featured: false,
          })),
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(json.message || "Failed to attach media items");
      }
      await fetchGalleries(gallery.id);
      toast.success(`Attached ${assets.length} item${assets.length === 1 ? "" : "s"} from Media Library`);
    } catch (err: any) {
      toast.error(err.message || "Could not attach media items");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8 lg:px-8">
      <Toaster position="top-right" />
      <div className="mx-auto max-w-6xl space-y-6">
        {slug && (
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            Back to Company Portfolio
          </Link>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 dark:border-slate-800 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Media and gallery</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Organize galleries, upload images and videos, and manage featured portfolio visuals.
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 sm:self-auto"
            >
              <PlusIcon className="h-4 w-4" />
              {showCreateForm && !isEditingGallery ? "Close form" : "Create gallery"}
            </button>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleSaveGallery}
              className="grid grid-cols-1 items-end gap-4 border-b border-slate-100 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/50 md:grid-cols-4"
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Gallery title
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Featured Projects 2026"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Category
                </label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="products">Projects & Work</option>
                  <option value="office">Office & Team</option>
                  <option value="events">Company Events</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Optional gallery summary..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex flex-row items-center justify-between gap-2">
                <label className="flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newIsFeatured}
                    onChange={(e) => setNewIsFeatured(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 bg-white text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <span>Featured</span>
                </label>

                <button
                  type="submit"
                  disabled={isSavingGallery}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSavingGallery ? "Saving..." : isEditingGallery ? "Save changes" : "Create"}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col justify-between gap-4 bg-white p-5 dark:bg-slate-900 md:flex-row md:items-center">
            <div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Active gallery
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a gallery to upload, reorder, or edit its media assets.
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
              <select
                value={gallery?.id || ""}
                onChange={(e) => {
                  const g = galleries.find((x) => x.id === e.target.value);
                  setGallery(g || null);
                }}
                className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="" disabled>
                  Choose a gallery...
                </option>
                {galleries.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.type || "Standard"})
                  </option>
                ))}
              </select>

              {gallery && (
                <>
                  <button
                    type="button"
                    onClick={openEditForm}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title="Edit gallery details"
                  >
                    <PencilSquareIcon className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteGallery}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50"
                    title="Delete gallery"
                  >
                    <TrashIcon className="h-4 w-4" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {gallery ? (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-1">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Upload media
              </h2>

              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragActive
                    ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20"
                    : "border-slate-300 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-600"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={(e) => handleFileSelection(e.target.files)}
                  className="hidden"
                />
                <CloudUploadIcon />
                <p className="text-sm font-medium">Click or drag images and videos here</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Supports standard image and video formats
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsLibraryOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <FolderOpenIcon className="h-4 w-4" />
                Attach from Media Library
              </button>

              {previews.length > 0 && (
                <div className="max-h-[320px] space-y-3 overflow-y-auto pr-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Queued ({previews.length})</span>
                    <button
                      type="button"
                      onClick={() => setPreviews([])}
                      className="text-rose-500 hover:underline"
                    >
                      Clear all
                    </button>
                  </div>

                  {previews.map((item) => {
                    const progress = uploadProgress[item.file.name];
                    return (
                      <div
                        key={item.id}
                        className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50"
                      >
                        <div className="flex items-center gap-3 border-b border-slate-200 pb-2 dark:border-slate-700">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                            {item.type === "IMAGE" ? (
                              <img src={item.previewUrl} alt="Preview" className="h-full w-full object-cover" />
                            ) : (
                              <video src={item.previewUrl} className="h-full w-full object-cover" muted />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium">{item.file.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => removePreview(item.id, item.previewUrl)}
                            disabled={loading}
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-rose-500 disabled:opacity-30 dark:hover:bg-slate-800"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2 text-xs">
                          <input
                            type="text"
                            placeholder="Caption..."
                            value={item.caption}
                            onChange={(e) =>
                              setPreviews((prev) =>
                                prev.map((p) => (p.id === item.id ? { ...p, caption: e.target.value } : p))
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                          <input
                            type="text"
                            placeholder="Alt text for accessibility..."
                            value={item.altText}
                            onChange={(e) =>
                              setPreviews((prev) =>
                                prev.map((p) => (p.id === item.id ? { ...p, altText: e.target.value } : p))
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                          <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={item.featured}
                              onChange={(e) =>
                                setPreviews((prev) =>
                                  prev.map((p) => (p.id === item.id ? { ...p, featured: e.target.checked } : p))
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Feature this item</span>
                          </label>
                        </div>

                        {progress !== undefined && (
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className="h-full bg-indigo-600 transition-all duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={handleUpload}
                disabled={loading || previews.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 dark:disabled:bg-slate-800"
              >
                {loading
                  ? "Uploading..."
                  : `Upload ${previews.length} item${previews.length === 1 ? "" : "s"}`}
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold">{gallery.title}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {gallery.description || "Drag items to reorder how they appear in this gallery."}
                  </p>
                </div>
                {gallery.isFeatured && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                    Featured
                  </span>
                )}
              </div>

              <GalleryReorderGrid
                galleryId={gallery.id}
                companyId={companyId}
                items={gallery.items || []}
                onItemsChanged={() => fetchGalleries(gallery.id)}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {galleries.length === 0 ? "No galleries created yet" : "Select a gallery above"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Create a gallery to start organizing your company&apos;s portfolio photos and videos.
            </p>
          </div>
        )}
      </div>

      <MediaLibraryPickerModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        companyId={companyId}
        allowedTypes={["IMAGE", "VIDEO"]}
        multiple={true}
        onSelect={handleAttachFromLibrary}
      />
    </div>
  );
}
