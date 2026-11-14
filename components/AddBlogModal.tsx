"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Modal from "./Modal";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  XMarkIcon,
  DocumentTextIcon,
  PhotoIcon,
  TagIcon,
  MagnifyingGlassIcon,
  SparklesIcon,
  LockClosedIcon,
  KeyIcon,
  EyeIcon,
  ComputerDesktopIcon,
  DevicePhoneMobileIcon,
} from "@heroicons/react/24/outline";
import dynamic from "next/dynamic";
import CategoryPicker from "./CategoryPicker";
import ImageUploader, { UnifiedMediaItem } from "./ImageUploader";
import MediaLibraryPickerModal, { PickedMediaAsset } from "./MediaLibraryPickerModal";
import { uploadSingleMedia } from "@/lib/media/unifiedUploadEngine";
import { sanitizeArticleHtml } from "@/lib/blog/sanitize";
import Stepper from "./Stepper";

// Load the new package dynamically, no SSR
const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });
import "react-quill-new/dist/quill.snow.css";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const modules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link", "blockquote", "code-block"],
    ["clean"],
  ],
};

const STEP_LABELS: Record<number, string> = {
  1: "Categorization",
  2: "Content Details",
  3: "Media Assets",
  4: "SEO & Meta",
  5: "Review & Publish",
};

export async function uploadFiles(
  files: File[],
  type: "image" | "video" | "book",
  onProgress?: (progress: number, file: File) => void,
  companyId?: string
): Promise<{ url: string; key: string; contentType: string }[]> {
  if (!files?.length) return [];

  const uploads = files.map(async (file) => {
    try {
      const result = await uploadSingleMedia(file, {
        companyId,
        category: type,
        processVariants: type === "image",
        onProgress: (p) => {
          if (onProgress) {
            onProgress(p.percentage, file);
          }
        },
      });

      return {
        url: result.cdnUrl || result.url,
        key: result.key,
        contentType: result.contentType,
      };
    } catch (err) {
      console.error("❌ Upload error:", err);
      throw err;
    }
  });

  return Promise.all(uploads);
}

interface AddEditBlogModalProps {
  show: boolean;
  onClose: () => void;
  categoriesData: any[];
  initialData?: any;
  companyId?: string;
  companySlug?: string;
  onSuccess?: () => void;
}

export default function AddEditBlogModal({
  show,
  onClose,
  initialData = {},
  categoriesData = [],
  companyId,
  companySlug,
  onSuccess,
}: AddEditBlogModalProps) {
  const totalSteps = Object.keys(STEP_LABELS).length;
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Find the parent category first to avoid duplicate searches and crashes
  const initialCategory = categoriesData.find(
    (c) => c.displayName === initialData.category || c.id === initialData.category
  ) || null;

  // 2. Find the subcategory safely from the resolved parent category
  const initialSubCategory = initialCategory
    ? initialCategory.subcategories?.find(
      (sc: any) => sc.name === initialData.subCategory || sc.id === initialData.subCategory
    ) || null
    : null;

  // 3. Initialize your useState hook
  const [formData, setFormData] = useState<any>({
    id: initialData.id || "",
    title: initialData.title || "",
    slug: initialData.slug || "",
    excerpt: initialData.excerpt || "",
    content: initialData.content || "",
    isFeature: initialData.isFeature || false,
    isPremium: initialData.isPremium ?? initialData.requiresSubscription ?? false,
    price: initialData.price ?? 0,
    currency: initialData.currency || "KES",
    previewExcerpt: initialData.previewExcerpt || initialData.excerpt || "",
    requiresSubscription: initialData.requiresSubscription || initialData.isPremium || false,
    subscriptionTier: initialData.subscriptionTier || "premium",
    status: initialData.status || "DRAFT",
    categories: initialData.categories || [],
    tags: initialData.tags || [],
    coverImage: initialData.coverImage || "",
    seoTitle: initialData.seo?.title || "",
    seoDescription: initialData.seo?.description || "",
    metaKeywords: initialData.seo?.keywords || [],
    category: initialCategory,
    subCategory: initialSubCategory,
    brand: initialData.brand || null,
    companyId: companyId,
    author: initialData.author || initialData.authorName || "Admin",
    articleType: initialData.articleType || "ARTICLE",
    scheduledAt: initialData.scheduledAt ? new Date(initialData.scheduledAt).toISOString().slice(0, 16) : "",
    canonicalUrl: initialData.canonicalUrl || "",
  });

  const versionRef = useRef<number>(Number(initialData.version || 1));
  const [versionConflict, setVersionConflict] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [mediaPickerTarget, setMediaPickerTarget] = useState<"cover" | "inline" | null>(null);

  const draftKey = `salesmanpro_blog_draft_${companyId || "default"}_${initialData.id || "new"}`;
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);
  const [recoveredDraft, setRecoveredDraft] = useState<any | null>(null);

  useEffect(() => {
    if (!show || typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.title || parsed?.content) {
          setRecoveredDraft(parsed);
        }
      }
    } catch { }
  }, [show, draftKey]);

  useEffect(() => {
    if (!show || typeof window === "undefined") return;
    if (!formData.title && !formData.content) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            title: formData.title,
            slug: formData.slug,
            excerpt: formData.excerpt,
            content: formData.content,
            articleType: formData.articleType,
            savedAt: new Date().toISOString(),
          })
        );
        setAutosavedAt(new Date().toLocaleTimeString());
      } catch { }
    }, 1500);
    return () => clearTimeout(timer);
  }, [show, draftKey, formData.title, formData.slug, formData.excerpt, formData.content, formData.articleType]);

  // Server-side autosave with optimistic concurrency when editing an existing article
  useEffect(() => {
    if (!show || !formData.id || !companySlug) return;
    if (!formData.title && !formData.content) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/${companySlug}/blogs/${formData.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "autosave",
            title: formData.title,
            content: formData.content,
            excerpt: formData.excerpt,
            expectedVersion: versionRef.current,
          }),
        });
        if (res.status === 409) {
          setVersionConflict("Another editor modified this article. Saving will overwrite newer changes unless you reload.");
          return;
        }
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.blog?.version) {
            versionRef.current = data.blog.version;
          }
          setVersionConflict(null);
          setAutosavedAt(`${new Date().toLocaleTimeString()} (Cloud)`);
        }
      } catch {
        // Non-fatal: localStorage draft remains active
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, [show, formData.id, companySlug, formData.title, formData.content, formData.excerpt]);

  const [images, setImages] = useState<UnifiedMediaItem[]>(
    formData?.images?.map((img: any, idx: number) => ({
      index: idx,
      url: img.url,
      source: "server",
    })) || [formData.coverImage ? { index: 0, url: formData.coverImage, source: "server" } : []]
  );

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev: any) => ({
      ...prev,
      [name]:
        type === "checkbox"
          ? (e.target as HTMLInputElement).checked
          : name === "tags" || name === "categories"
            ? value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
            : value,
    }));
  };

  const handleQuillChange = (value: string) => {
    setFormData((prev: any) => ({ ...prev, content: value }));
  };

  const isStepValid = useMemo(() => {
    if (step === 1) return formData.category && formData.subCategory;
    if (step === 2) return formData.title && formData.content.length > 20;
    if (step === 3) return images.length > 0;
    if (step === 4) return formData.seoTitle && formData.seoDescription;
    return true;
  }, [step, formData, images]);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const newImageItems = images.filter((i) => i.source === "local" && i.file);

      const uploadImagePromises = newImageItems.map((item) =>
        uploadFiles([item.file!], "image").then((result) => ({
          id: item.id,
          url: result[0].url,
        }))
      );

      const [uploadedImages] = await Promise.all([Promise.all(uploadImagePromises)]);
      const imageUrlMap = new Map(uploadedImages.map((i) => [i.id, i.url]));

      const finalImageUrls = images
        .map((img) => (img.source === "server" ? img.url : imageUrlMap.get(img.id)!))
        .filter(Boolean);

      const payload = {
        id: formData.id,
        title: formData.title,
        slug: formData.slug,
        excerpt: formData.excerpt,
        content: formData.content,
        isFeature: formData.isFeature,
        isPremium: !!formData.isPremium || !!formData.requiresSubscription,
        price: parseFloat(formData.price) || 0,
        currency: formData.currency || "KES",
        previewExcerpt: formData.previewExcerpt || formData.excerpt,
        requiresSubscription: formData.requiresSubscription || formData.isPremium,
        subscriptionTier: formData.requiresSubscription || formData.isPremium ? (formData.subscriptionTier || "premium") : "free",
        status: formData.status,
        categories: formData.category?.displayName ? [formData.category.displayName] : [],
        tags: formData.tags,
        coverImage: finalImageUrls[0] || formData.coverImage || null,
        category: formData.category.displayName || null,
        subCategory: formData.subCategory.name || null,
        seo: {
          title: formData.seoTitle,
          description: formData.seoDescription,
          keywords: formData.metaKeywords,
        },
        companyId: formData.companyId,
        author: formData.author,
        articleType: formData.articleType,
        scheduledAt: formData.scheduledAt || undefined,
        canonicalUrl: formData.canonicalUrl || undefined,
      };

      const res = await fetch(`${apiBaseUrl}/admin/post-blog`, {
        method: formData.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.message || errData?.error || "Failed to save blog post");
      }
      if (typeof window !== "undefined") {
        localStorage.removeItem(draftKey);
      }
      onClose();
      onSuccess?.();
    } catch (error) {
      console.error("Submission failed", error);
      alert("Failed to submit blog post.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Shared stunning input styles
  const inputClass =
    "w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/60 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all duration-200 outline-none placeholder-gray-400 dark:placeholder-gray-500 shadow-sm";
  const labelClass = "block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5";

  return (
    <Modal isOpen={show} onClose={onClose} showCloseButton={false}>
      <div className="bg-white dark:bg-gray-800 w-full max-w-4xl mx-auto h-[90vh] sm:h-[85vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden ring-1 ring-gray-900/5 dark:ring-white/10 transition-colors duration-300">

        {/* Header */}
        <div className="flex justify-between items-center px-6 py-5 bg-gray-50/80 dark:bg-gray-900/50 backdrop-blur-md border-b border-gray-200 dark:border-gray-700/60 z-20">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-100 dark:bg-indigo-500/20 p-2 rounded-lg">
              <DocumentTextIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                {formData.id ? "Edit Publication" : "Create New Story"}
              </h2>
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-0.5">
                Step {step} of {totalSteps}: {STEP_LABELS[step]}
                {autosavedAt ? ` · Autosaved at ${autosavedAt}` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <EyeIcon className="h-4 w-4 text-indigo-500" />
              {showPreview ? "Back to Editor" : "Preview"}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:text-gray-300 dark:hover:bg-gray-700 transition-colors"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          </div>
        </div>

        {/* Stepper Area */}
        <div className="px-8 pt-6 pb-2 border-b border-gray-100 dark:border-gray-800 z-10 bg-white dark:bg-gray-800">
          <Stepper step={step} stepsForCategory={[1, 2, 3, 4, 5]} STEP_LABELS={STEP_LABELS} />
          {recoveredDraft && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
              <span>Unsaved local draft found ({recoveredDraft.title || "Untitled"}).</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormData((prev: any) => ({ ...prev, ...recoveredDraft }));
                    setRecoveredDraft(null);
                  }}
                  className="font-bold underline"
                >
                  Recover
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined") localStorage.removeItem(draftKey);
                    setRecoveredDraft(null);
                  }}
                  className="text-amber-600 dark:text-amber-400"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          {versionConflict && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-700/40 px-4 py-2 text-xs text-rose-800 dark:text-rose-200">
              <span>{versionConflict}</span>
              <button
                type="button"
                onClick={() => setVersionConflict(null)}
                className="font-semibold underline ml-3"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Content Body or Live Preview */}
        <div className="flex-grow overflow-y-auto p-6 sm:p-8 custom-scrollbar relative">
          {showPreview ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-gray-700">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Live Reader Preview ({previewViewport})
                </span>
                <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-900 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("desktop")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${previewViewport === "desktop"
                        ? "bg-white dark:bg-gray-800 text-indigo-600 shadow-sm"
                        : "text-gray-500"
                      }`}
                  >
                    <ComputerDesktopIcon className="h-4 w-4" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("mobile")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${previewViewport === "mobile"
                        ? "bg-white dark:bg-gray-800 text-indigo-600 shadow-sm"
                        : "text-gray-500"
                      }`}
                  >
                    <DevicePhoneMobileIcon className="h-4 w-4" /> Mobile
                  </button>
                </div>
              </div>
              <div
                className={`mx-auto rounded-2xl border border-gray-200 dark:border-gray-700 bg-slate-950 text-slate-200 p-6 sm:p-8 transition-all ${previewViewport === "mobile" ? "max-w-[375px]" : "max-w-3xl"
                  }`}
              >
                <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400 mb-2">
                  {formData.articleType || "ARTICLE"} · {formData.category?.displayName || "General"}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white mb-3">
                  {formData.title || "Untitled Article"}
                </h1>
                {formData.excerpt && (
                  <p className="text-sm text-slate-400 mb-5">{formData.excerpt}</p>
                )}
                {(images[0]?.url || formData.coverImage) && (
                  <img
                    src={images[0]?.url || formData.coverImage}
                    alt={formData.title || "Cover"}
                    className="w-full aspect-video object-cover rounded-xl mb-6 border border-slate-800"
                  />
                )}
                <div
                  className="prose prose-invert prose-slate max-w-none text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeArticleHtml(
                      formData.content || "<p>Start writing your article to preview it here...</p>"
                    ),
                  }}
                />
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="max-w-3xl mx-auto h-full"
              >
                {/* Step 1 */}
                {step === 1 && (
                  <div className="space-y-6">
                    <div className="mb-6">
                      <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                        Where does this belong?
                      </h3>
                      <p className="text-gray-500 dark:text-gray-400 text-sm">
                        Select the appropriate category and subcategory for proper organization.
                      </p>
                    </div>
                    <CategoryPicker
                      formData={formData}
                      categories={categoriesData}
                      filteredBrands={[]}
                      onCategoryChange={(cat) =>
                        setFormData((f: any) => ({ ...f, category: cat, subCategory: null, brand: null }))
                      }
                      onSubCategoryChange={(sub) =>
                        setFormData((f: any) => ({ ...f, subCategory: sub }))
                      }
                      onBrandChange={(b) => setFormData((f: any) => ({ ...f, brand: b }))}
                    />
                  </div>
                )}

                {/* Step 2 */}
                {step === 2 && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="md:col-span-2">
                        <label className={labelClass}>Post Title</label>
                        <input
                          name="title"
                          value={formData.title}
                          onChange={handleChange}
                          className={inputClass}
                          placeholder="e.g. The Future of African Tech..."
                          required
                        />
                      </div>

                      <div>
                        <label className={labelClass}>URL Slug</label>
                        <input
                          name="slug"
                          value={formData.slug}
                          onChange={handleChange}
                          className={inputClass}
                          placeholder="the-future-of-african-tech"
                          required
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Tags (Comma separated)</label>
                        <div className="relative">
                          <TagIcon className="h-5 w-5 absolute left-3 top-3.5 text-gray-400" />
                          <input
                            name="tags"
                            value={formData.tags.join(", ")}
                            onChange={handleChange}
                            className={`${inputClass} pl-10`}
                            placeholder="tech, innovation, future"
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>Content Type</label>
                        <select
                          name="articleType"
                          value={formData.articleType || "ARTICLE"}
                          onChange={handleChange}
                          className={inputClass}
                        >
                          <option value="ARTICLE">Blog Article</option>
                          <option value="NEWS">News</option>
                          <option value="ANNOUNCEMENT">Announcement</option>
                          <option value="TUTORIAL">Tutorial / Guide</option>
                          <option value="CASE_STUDY">Case Study</option>
                          <option value="PRESS_RELEASE">Press Release</option>
                        </select>
                      </div>

                      <div>
                        <label className={labelClass}>Author Display Name</label>
                        <input
                          name="author"
                          value={formData.author || ""}
                          onChange={handleChange}
                          className={inputClass}
                          placeholder="Author name"
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>Short Excerpt</label>
                      <textarea
                        name="excerpt"
                        value={formData.excerpt}
                        onChange={handleChange}
                        className={`${inputClass} resize-none`}
                        rows={3}
                        placeholder="A brief summary of the article..."
                      />
                    </div>

                    <div className="relative">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className={`${labelClass} mb-0`}>Full Content</label>
                        <button
                          type="button"
                          onClick={() => setMediaPickerTarget("inline")}
                          className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <PhotoIcon className="h-4 w-4" /> Insert Image from Media Library
                        </button>
                      </div>
                      <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700/60 shadow-sm bg-white dark:bg-gray-900 editor-wrapper">
                        {mounted ? (
                          <ReactQuill
                            value={formData.content}
                            onChange={handleQuillChange}
                            modules={modules}
                            theme="snow"
                            className="text-gray-900 dark:text-white"
                          />
                        ) : (
                          <div className="h-64 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
                            <span className="text-gray-400 animate-pulse">Loading Editor...</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Multi-Row Configuration Controls */}
                    <div className="flex flex-col gap-4 p-5 bg-indigo-50/50 dark:bg-indigo-500/5 border border-indigo-100 dark:border-indigo-500/20 rounded-xl space-y-2">
                      {/* General Post Feature and Status Row */}
                      <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between">
                        <label className="flex items-center gap-3 cursor-pointer group">
                          <div className="relative flex items-center justify-center">
                            <input
                              type="checkbox"
                              name="isFeature"
                              checked={formData.isFeature}
                              onChange={handleChange}
                              className="peer sr-only"
                            />
                            <div className="w-12 h-6 bg-gray-300 dark:bg-gray-600 rounded-full peer-checked:bg-indigo-600 transition-colors duration-300"></div>
                            <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform duration-300 peer-checked:translate-x-6"></div>
                          </div>
                          <span className="text-sm font-semibold text-gray-700 dark:text-gray-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            Feature this post
                          </span>
                        </label>

                        <div className="h-6 w-px bg-indigo-200 dark:bg-indigo-500/20 hidden sm:block"></div>

                        <label className="flex items-center gap-3">
                          <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Publish Status:</span>
                          <select
                            name="status"
                            value={formData.status}
                            onChange={handleChange}
                            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-indigo-500 outline-none text-gray-800 dark:text-gray-200"
                          >
                            <option value="DRAFT">Draft</option>
                            <option value="SCHEDULED">Scheduled</option>
                            <option value="PUBLISHED">Published</option>
                            <option value="ARCHIVED">Archived</option>
                          </select>
                        </label>
                      </div>

                      {formData.status === "SCHEDULED" && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                          <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                            Scheduled Publish Date & Time:
                          </label>
                          <input
                            type="datetime-local"
                            name="scheduledAt"
                            value={formData.scheduledAt || ""}
                            onChange={handleChange}
                            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs rounded-lg px-3 py-1.5 outline-none text-gray-800 dark:text-gray-200"
                          />
                        </div>
                      )}

                      <div className="h-px w-full bg-indigo-100 dark:bg-indigo-500/20"></div>

                      {/* Paywall Access Config Row */}
                      <div className="flex flex-col gap-4 pt-1">
                        <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between">
                          <label className="flex items-center gap-3 cursor-pointer group">
                            <div className="relative flex items-center justify-center">
                              <input
                                type="checkbox"
                                name="isPremium"
                                checked={!!formData.isPremium || !!formData.requiresSubscription}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setFormData((prev: any) => ({
                                    ...prev,
                                    isPremium: checked,
                                    requiresSubscription: checked,
                                  }));
                                }}
                                className="peer sr-only"
                              />
                              <div className="w-12 h-6 bg-gray-300 dark:bg-gray-600 rounded-full peer-checked:bg-amber-500 transition-colors duration-300"></div>
                              <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform duration-300 peer-checked:translate-x-6"></div>
                            </div>
                            <span className="text-sm font-semibold text-gray-700 dark:text-gray-300 group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors flex items-center gap-1.5">
                              <LockClosedIcon className="h-4 w-4 text-amber-500" />
                              Premium Paywall Gated
                            </span>
                          </label>

                          {(formData.isPremium || formData.requiresSubscription) && (
                            <motion.div
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              className="flex items-center gap-3 w-full sm:w-auto justify-end"
                            >
                              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1">
                                Unlock Price:
                              </span>
                              <select
                                name="currency"
                                value={formData.currency || "KES"}
                                onChange={handleChange}
                                className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-amber-500 outline-none text-gray-900 dark:text-white"
                              >
                                <option value="KES">KES</option>
                                <option value="USD">USD</option>
                                <option value="EUR">EUR</option>
                                <option value="GBP">GBP</option>
                              </select>
                              <input
                                type="number"
                                name="price"
                                min={0}
                                step="any"
                                value={formData.price ?? 0}
                                onChange={handleChange}
                                placeholder="0"
                                className="w-24 bg-white dark:bg-gray-800 border border-amber-300 dark:border-amber-500/30 text-xs font-bold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-amber-500 outline-none text-amber-900 dark:text-amber-300"
                              />
                            </motion.div>
                          )}
                        </div>

                        {(formData.isPremium || formData.requiresSubscription) && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            className="pt-2 border-t border-indigo-100/60 dark:border-indigo-500/10"
                          >
                            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
                              Paywall Preview Excerpt (Free Teaser Text shown before Paywall Card):
                            </label>
                            <textarea
                              name="previewExcerpt"
                              value={formData.previewExcerpt || ""}
                              onChange={handleChange}
                              rows={2}
                              placeholder="Hook your readers with a compelling excerpt before prompting them to unlock the full post..."
                              className="w-full bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900/40 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-gray-200 focus:ring-2 focus:ring-amber-500 outline-none resize-none shadow-sm"
                            />
                          </motion.div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 3 */}
                {step === 3 && (
                  <div className="space-y-6">
                    <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                          Visual Assets
                        </h3>
                        <p className="text-gray-500 dark:text-gray-400 text-sm">
                          Upload high-quality images or reuse existing store media. The first image will be used as the cover.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMediaPickerTarget("cover")}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/50 hover:bg-indigo-100 shrink-0"
                      >
                        <PhotoIcon className="h-4 w-4" /> Choose from Media Library
                      </button>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-900 p-6 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700">
                      <ImageUploader
                        images={images}
                        setImages={setImages}
                        videos={[]}
                        setVideos={() => { }}
                        books={[]}
                        setBooks={() => { }}
                        companyId={companyId}
                      />
                    </div>
                  </div>
                )}

                {/* Step 4 */}
                {step === 4 && (
                  <div className="space-y-6">
                    <div className="mb-6">
                      <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                        <MagnifyingGlassIcon className="h-6 w-6 text-indigo-500" />
                        Search Engine Optimization
                      </h3>
                      <p className="text-gray-500 dark:text-gray-400 text-sm">
                        Optimize how your post appears on Google and social media.
                      </p>
                    </div>

                    <div>
                      <label className={labelClass}>SEO Title</label>
                      <input
                        name="seoTitle"
                        value={formData.seoTitle}
                        onChange={handleChange}
                        className={inputClass}
                        placeholder="Best title for search engines (50-60 chars)"
                      />
                    </div>

                    <div>
                      <label className={labelClass}>SEO Description</label>
                      <textarea
                        name="seoDescription"
                        value={formData.seoDescription}
                        onChange={handleChange}
                        className={`${inputClass} resize-none`}
                        rows={3}
                        placeholder="Compelling meta description..."
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Meta Keywords (Comma separated)</label>
                      <input
                        name="metaKeywords"
                        value={formData.metaKeywords.join(", ")}
                        onChange={(e) =>
                          setFormData((prev: any) => ({
                            ...prev,
                            metaKeywords: e.target.value.split(",").map((s) => s.trim()),
                          }))
                        }
                        className={inputClass}
                        placeholder="startup, saas, growth"
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Canonical URL (Optional)</label>
                      <input
                        name="canonicalUrl"
                        value={formData.canonicalUrl || ""}
                        onChange={handleChange}
                        className={inputClass}
                        placeholder="https://example.com/original-article"
                      />
                    </div>
                  </div>
                )}

                {/* Step 5 */}
                {step === 5 && (
                  <div className="space-y-6">
                    <div className="text-center mb-8">
                      <div className="mx-auto w-16 h-16 bg-emerald-100 dark:bg-emerald-500/20 rounded-full flex items-center justify-center mb-4">
                        <SparklesIcon className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <h3 className="text-3xl font-extrabold text-gray-900 dark:text-white">
                        Ready to Publish?
                      </h3>
                      <p className="text-gray-500 dark:text-gray-400 mt-2">
                        Review the details below before making this live.
                      </p>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700/80 rounded-2xl p-6 shadow-sm">
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-6">
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Post Title</dt>
                          <dd className="mt-1 text-base font-semibold text-gray-900 dark:text-white">{formData.title || "—"}</dd>
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Status</dt>
                          <dd className="mt-1">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300 uppercase">
                              {formData.status}
                            </span>
                          </dd>
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Access Policy</dt>
                          <dd className="mt-1">
                            {formData.requiresSubscription ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 uppercase">
                                <LockClosedIcon className="h-3.5 w-3.5" /> Paywall ({formData.subscriptionTier})
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 uppercase">
                                Free Access
                              </span>
                            )}
                          </dd>
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Category</dt>
                          <dd className="mt-1 text-sm text-gray-900 dark:text-white">{formData.category?.displayName || "—"}</dd>
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Media</dt>
                          <dd className="mt-1 flex items-center gap-2 text-sm text-gray-900 dark:text-white">
                            <PhotoIcon className="h-5 w-5 text-gray-400" />
                            {images.length} Image(s) Attached
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="bg-gray-50/80 dark:bg-gray-900/50 backdrop-blur-md px-6 py-4 border-t border-gray-200 dark:border-gray-700/60 flex justify-between items-center rounded-b-2xl z-20">
          <button
            onClick={() => step > 1 && setStep(step - 1)}
            disabled={step === 1 || isSubmitting}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all duration-200 ${step === 1
                ? "opacity-0 pointer-events-none"
                : "text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
              }`}
          >
            <ArrowLeftIcon className="h-5 w-5" /> Back
          </button>

          {step < totalSteps ? (
            <button
              onClick={() => {
                if (!isStepValid) return alert("Please complete required fields first.");
                setStep(step + 1);
              }}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl font-semibold shadow-md shadow-indigo-500/30 hover:shadow-indigo-500/50 transition-all duration-200 hover:-translate-y-0.5"
            >
              Continue <ArrowRightIcon className="h-5 w-5" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={`flex items-center gap-2 px-8 py-2.5 rounded-xl font-bold text-white shadow-lg transition-all duration-300 ${isSubmitting
                  ? "bg-gray-400 cursor-not-allowed shadow-none"
                  : "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/30 hover:shadow-emerald-500/50 hover:-translate-y-0.5"
                }`}
            >
              {isSubmitting ? (
                <>Processing...</>
              ) : (
                <>
                  Publish Post <CheckCircleIcon className="h-6 w-6" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <MediaLibraryPickerModal
        isOpen={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        companyId={companyId}
        type="image"
        onSelect={(asset: PickedMediaAsset) => {
          const url = asset.cdnUrl || asset.url;
          if (mediaPickerTarget === "cover") {
            setImages((prev) => [
              ...prev.filter(Boolean),
              {
                id: asset.id || `media-${Date.now()}`,
                title: asset.filename || formData.title || "Media Asset",
                author: formData.author || "Media Library",
                fileName: asset.filename,
                coverPreviewUrl: url,
                url,
                source: "server",
              },
            ]);
          } else if (mediaPickerTarget === "inline") {
            const safeAlt = (asset.filename || "Image").replace(/"/g, "&quot;");
            setFormData((prev: any) => ({
              ...prev,
              content: `${prev.content || ""}<p><img src="${url}" alt="${safeAlt}" /></p>`,
            }));
          }
        }}
      />

      {/* Global dark mode override for React Quill (Injected just for this modal) */}
      <style dangerouslySetInnerHTML={{
        __html: `
        .editor-wrapper .ql-toolbar {
          border-top: none !important;
          border-left: none !important;
          border-right: none !important;
          border-color: inherit;
          background-color: transparent;
          border-bottom: 1px solid rgba(156, 163, 175, 0.2) !important;
        }
        .editor-wrapper .ql-container {
          border: none !important;
          min-height: 200px;
          font-family: inherit;
        }
        @media (prefers-color-scheme: dark) {
          .editor-wrapper .ql-toolbar .ql-stroke { stroke: #d1d5db; }
          .editor-wrapper .ql-toolbar .ql-fill { fill: #d1d5db; }
          .editor-wrapper .ql-toolbar .ql-picker { color: #d1d5db; }
          .editor-wrapper .ql-editor.ql-blank::before { color: #6b7280; }
        }
        html.dark .editor-wrapper .ql-toolbar .ql-stroke { stroke: #d1d5db; }
        html.dark .editor-wrapper .ql-toolbar .ql-fill { fill: #d1d5db; }
        html.dark .editor-wrapper .ql-toolbar .ql-picker { color: #d1d5db; }
        html.dark .editor-wrapper .ql-editor.ql-blank::before { color: #6b7280; }
      `}} />
    </Modal>
  );
}