"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircleIcon,
  XMarkIcon,
  DocumentTextIcon,
  PhotoIcon,
  TagIcon,
  MagnifyingGlassIcon,
  SparklesIcon,
  LockClosedIcon,
  EyeIcon,
  ComputerDesktopIcon,
  DevicePhoneMobileIcon,
  GlobeAltIcon,
  ClockIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  ClipboardDocumentIcon,
  PlusIcon,
  PaperAirplaneIcon,
  AdjustmentsHorizontalIcon,
  ChartBarIcon,
} from "@heroicons/react/24/outline";
import dynamic from "next/dynamic";
import ImageUploader, { UnifiedMediaItem } from "./ImageUploader";
import MediaLibraryPickerModal, { PickedMediaAsset } from "./MediaLibraryPickerModal";
import { uploadSingleMedia } from "@/lib/media/unifiedUploadEngine";
import { sanitizeArticleHtml } from "@/lib/blog/sanitize";

// Load ReactQuill dynamically without SSR
const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });
import "react-quill-new/dist/quill.snow.css";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ align: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    ["blockquote", "code-block"],
    ["link", "video"],
    ["clean"],
  ],
};

type WorkspaceArea = "content" | "publishing" | "optimization";

type SellyTaskId =
  | "OUTLINE"
  | "DRAFT"
  | "HEADLINES"
  | "SUMMARY"
  | "PROOFREAD"
  | "SEO_META"
  | "SOCIAL_CAPTIONS"
  | "ALT_TEXT"
  | "TRANSLATE";

const SELLY_TASKS: Array<{ id: SellyTaskId; label: string; desc: string }> = [
  { id: "OUTLINE", label: "Outline", desc: "Structured H2/H3 outline from title" },
  { id: "DRAFT", label: "Draft Article", desc: "Full HTML draft from your title" },
  { id: "HEADLINES", label: "Headlines", desc: "5 engaging title ideas" },
  { id: "SUMMARY", label: "Excerpt", desc: "Concise 2-sentence summary" },
  { id: "PROOFREAD", label: "Improve Clarity", desc: "Grammar, tone & readability edits" },
  { id: "SEO_META", label: "SEO Metadata", desc: "SEO title, description & keywords" },
  { id: "SOCIAL_CAPTIONS", label: "Social Posts", desc: "LinkedIn, X, FB, IG & WhatsApp copy" },
  { id: "ALT_TEXT", label: "Image Alt Text", desc: "Accessible cover image description" },
  { id: "TRANSLATE", label: "Translate", desc: "Translate article preserving HTML" },
];

function slugify(value: string): string {
  return (value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Formats a moment for a datetime-local field, which shows the viewer's own time. */
function toLocalInput(value: string | Date): string {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const SIGNED_OFF = ["PUBLISHED", "UPDATED", "APPROVED", "SCHEDULED", "ARCHIVED"];

function computeClientReadingStats(html: string): { words: number; minutes: number } {
  const plain = (html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain) return { words: 0, minutes: 1 };
  const words = plain.split(" ").filter(Boolean).length;
  return { words, minutes: Math.max(1, Math.ceil(words / 200)) };
}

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
      console.error("Upload error:", err);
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
  /** What this person may do (lib/blog/permissions.ts). Omit for full rights; the API still decides. */
  can?: string[];
  onSuccess?: (message?: string) => void;
}

export default function AddEditBlogModal({
  show,
  onClose,
  initialData = {},
  categoriesData = [],
  companyId,
  companySlug,
  can,
  onSuccess,
}: AddEditBlogModalProps) {
  const allowed = (action: string) => !can || can.includes(action);
  const [activeArea, setActiveArea] = useState<WorkspaceArea>("content");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(initialData?.slug));
  const [showCoverUploader, setShowCoverUploader] = useState(false);

  // Preview & Media Library
  const [showPreview, setShowPreview] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [mediaPickerTarget, setMediaPickerTarget] = useState<"cover" | "inline" | "og" | null>(null);
  const [inlineUploading, setInlineUploading] = useState(false);
  const inlineFileRef = useRef<HTMLInputElement | null>(null);

  // Structured Shoppable Embed Blocks (Store Products, Marketplace Listings & Services)
  const [embedTypeFilter, setEmbedTypeFilter] = useState<"ALL" | "PRODUCT" | "LISTING" | "SERVICE">("ALL");
  const [productSearch, setProductSearch] = useState("");
  const [productResults, setProductResults] = useState<any[]>([]);
  const [productSearching, setProductSearching] = useState(false);
  const [embedLoadedOnce, setEmbedLoadedOnce] = useState(false);

  // Selly AI Copilot state
  const [showSelly, setShowSelly] = useState(false);
  const [sellyBusy, setSellyBusy] = useState(false);
  const [sellyTone, setSellyTone] = useState("professional");
  const [sellyLanguage, setSellyLanguage] = useState("Swahili");
  const [sellyTask, setSellyTask] = useState<SellyTaskId | null>(null);
  const [sellyOutput, setSellyOutput] = useState<string>("");
  const [sellyError, setSellyError] = useState<string | null>(null);
  const [sellyUsed, setSellyUsed] = useState(Boolean(initialData?.aiAssisted));
  const [sellyModel, setSellyModel] = useState<string | null>(initialData?.aiModelUsed || null);

  // Chip inputs
  const [tagInput, setTagInput] = useState("");
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const [keywordInput, setKeywordInput] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  // Resolve initial categories cleanly (supports string[], legacy category string, or StoreCategory objects)
  const initialCategoriesList: string[] = useMemo(() => {
    const set = new Set<string>();
    if (Array.isArray(initialData?.categories)) {
      initialData.categories.forEach((c: any) => {
        if (typeof c === "string" && c.trim()) set.add(c.trim());
      });
    }
    if (typeof initialData?.category === "string" && initialData.category.trim()) {
      set.add(initialData.category.trim());
    }
    return Array.from(set);
  }, [initialData]);

  const initialAuthorString =
    typeof initialData?.author === "string"
      ? initialData.author
      : initialData?.author?.name || initialData?.authorName || "";

  const [formData, setFormData] = useState<any>({
    id: initialData?.id || "",
    title: initialData?.title || "",
    slug: initialData?.slug || "",
    excerpt: initialData?.excerpt || "",
    content: initialData?.content || "",
    isFeature: Boolean(initialData?.isFeature),
    isPremium: Boolean(initialData?.isPremium ?? initialData?.requiresSubscription ?? false),
    price: initialData?.price ?? 0,
    currency: initialData?.currency || "KES",
    previewExcerpt: initialData?.previewExcerpt || initialData?.excerpt || "",
    requiresSubscription: Boolean(initialData?.requiresSubscription || initialData?.isPremium),
    subscriptionTier: initialData?.subscriptionTier || "premium",
    status: initialData?.status || "DRAFT",
    visibility: initialData?.visibility || "PUBLIC",
    categories: initialCategoriesList,
    subCategory: typeof initialData?.subCategory === "string" ? initialData.subCategory : initialData?.subCategory?.name || "",
    tags: Array.isArray(initialData?.tags) ? initialData.tags : [],
    coverImage: initialData?.coverImage || "",
    coverAlt: initialData?.media?.coverAlt || "",
    seoTitle: initialData?.seo?.title || "",
    seoDescription: initialData?.seo?.description || "",
    metaKeywords: Array.isArray(initialData?.seo?.keywords) ? initialData.seo.keywords : [],
    ogImage: initialData?.seo?.ogImage || "",
    noIndex: Boolean(initialData?.seo?.noIndex),
    blocks: Array.isArray(initialData?.blocks) ? initialData.blocks : [],
    companyId: companyId,
    author: initialAuthorString || "Editorial Team",
    articleType: initialData?.articleType || "ARTICLE",
    scheduledAt: initialData?.scheduledAt
      ? toLocalInput(initialData.scheduledAt)
      : "",
    canonicalUrl: initialData?.canonicalUrl || "",
  });

  // Cleanly initialize images without the legacy `[[]]` bug
  const [images, setImages] = useState<UnifiedMediaItem[]>(() => {
    if (Array.isArray(initialData?.images) && initialData.images.length > 0) {
      return initialData.images
        .filter((img: any) => img && (img.url || img.coverPreviewUrl))
        .map((img: any, idx: number) => ({
          id: img.id || `server-img-${idx}`,
          title: img.title || initialData?.title || "Cover Image",
          author: initialAuthorString || "Author",
          url: img.url || img.coverPreviewUrl,
          coverPreviewUrl: img.url || img.coverPreviewUrl,
          source: "server" as const,
        }));
    }
    if (initialData?.coverImage) {
      return [
        {
          id: "server-cover-0",
          title: initialData?.title || "Cover Image",
          author: initialAuthorString || "Author",
          url: initialData.coverImage,
          coverPreviewUrl: initialData.coverImage,
          source: "server" as const,
        },
      ];
    }
    return [];
  });

  const [isDirty, setIsDirty] = useState(false);
  const versionRef = useRef<number>(Number(initialData?.version || 1));
  const [versionConflict, setVersionConflict] = useState<string | null>(null);
  const draftKey = `salesmanpro_blog_draft_${companyId || "default"}_${initialData?.id || "new"}`;
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);
  const [recoveredDraft, setRecoveredDraft] = useState<any | null>(null);

  const availableCategories: string[] = useMemo(() => {
    const names = new Set<string>();
    (categoriesData || []).forEach((c: any) => {
      const label = typeof c === "string" ? c : c?.displayName || c?.name;
      if (label && label.trim()) names.add(label.trim());
    });
    (formData.categories || []).forEach((c: string) => {
      if (c && c.trim()) names.add(c.trim());
    });
    return Array.from(names);
  }, [categoriesData, formData.categories]);

  const availableSubCategories: string[] = useMemo(() => {
    const selectedSet = new Set((formData.categories || []).map((c: string) => c.toLowerCase()));
    const subs = new Set<string>();
    (categoriesData || []).forEach((c: any) => {
      const label = typeof c === "string" ? c : c?.displayName || c?.name;
      const isSelected = label && selectedSet.has(label.trim().toLowerCase());
      if (isSelected && Array.isArray(c?.subcategories)) {
        c.subcategories.forEach((sc: any) => {
          const scName = typeof sc === "string" ? sc : sc?.name || sc?.displayName;
          if (scName && scName.trim()) subs.add(scName.trim());
        });
      }
    });
    if (formData.subCategory && typeof formData.subCategory === "string" && formData.subCategory.trim()) {
      subs.add(formData.subCategory.trim());
    }
    return Array.from(subs);
  }, [categoriesData, formData.categories, formData.subCategory]);

  const readingStats = useMemo(() => computeClientReadingStats(formData.content), [formData.content]);
  const activeCoverUrl = images[0]?.coverPreviewUrl || images[0]?.url || formData.coverImage || "";

  // Body scroll lock & beforeunload unsaved-changes guard
  useEffect(() => {
    if (!show) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [show, isDirty]);

  const requestClose = useCallback(() => {
    if (isDirty && !isSubmitting) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  }, [isDirty, isSubmitting, onClose]);

  // Escape key handler
  useEffect(() => {
    if (!show) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (mediaPickerTarget) {
          setMediaPickerTarget(null);
        } else if (showCloseConfirm) {
          setShowCloseConfirm(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [show, mediaPickerTarget, showCloseConfirm, requestClose]);

  // Check for unsaved localStorage draft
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
    } catch {}
  }, [show, draftKey]);

  // Full-state localStorage autosave (1.5s debounce)
  useEffect(() => {
    if (!show || !isDirty || typeof window === "undefined") return;
    if (!formData.title && !formData.content) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            ...formData,
            savedAt: new Date().toISOString(),
          })
        );
        setAutosavedAt(new Date().toLocaleTimeString());
      } catch {}
    }, 1500);
    return () => clearTimeout(timer);
  }, [show, isDirty, draftKey, formData]);

  // Server-side autosave with optimistic concurrency (6s debounce on existing articles)
  useEffect(() => {
    if (!show || !isDirty || !formData.id || !companySlug) return;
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
          setVersionConflict(
            "Another editor updated this article. Reload latest changes or save to overwrite."
          );
          return;
        }
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.blog?.version) {
            versionRef.current = data.blog.version;
          }
          setVersionConflict(null);
          setAutosavedAt(`${new Date().toLocaleTimeString()}${data?.heldAsCopy ? " (not live until you save)" : " (Cloud)"}`);
        }
      } catch {
        // Non-fatal: localStorage draft remains active
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, [show, isDirty, formData.id, companySlug, formData.title, formData.content, formData.excerpt]);

  const reloadLatestFromServer = async () => {
    if (!formData.id || !companySlug) return;
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${formData.id}`);
      const data = await res.json();
      if (res.ok && data?.blog) {
        versionRef.current = Number(data.blog.version || 1);
        setFormData((prev: any) => ({
          ...prev,
          title: data.blog.title || prev.title,
          content: data.blog.content || prev.content,
          excerpt: data.blog.excerpt || prev.excerpt,
          status: data.blog.status || prev.status,
        }));
        setVersionConflict(null);
        setSuccessBanner("Reloaded latest server version.");
        setTimeout(() => setSuccessBanner(null), 3500);
      }
    } catch {
      setErrorBanner("Could not reload latest version from server.");
    }
  };

  const updateField = (name: string, value: any) => {
    setIsDirty(true);
    setErrorBanner(null);
    setFormData((prev: any) => {
      const next = { ...prev, [name]: value };
      if (name === "title" && !slugManuallyEdited) {
        next.slug = slugify(value);
      }
      return next;
    });
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    if (name === "slug") setSlugManuallyEdited(true);
    updateField(name, type === "checkbox" ? (e.target as HTMLInputElement).checked : value);
  };

  const toggleCategory = (catName: string) => {
    const exists = (formData.categories || []).includes(catName);
    const next = exists
      ? formData.categories.filter((c: string) => c !== catName)
      : [...(formData.categories || []), catName];
    updateField("categories", next);
  };

  const addCustomCategory = () => {
    const trimmed = customCategoryInput.trim();
    if (!trimmed) return;
    if (!(formData.categories || []).includes(trimmed)) {
      updateField("categories", [...(formData.categories || []), trimmed]);
    }
    setCustomCategoryInput("");
  };

  const addTagChip = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const merged = Array.from(new Set([...(formData.tags || []), ...parts]));
    updateField("tags", merged);
    setTagInput("");
  };

  const addKeywordChip = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const merged = Array.from(new Set([...(formData.metaKeywords || []), ...parts]));
    updateField("metaKeywords", merged);
    setKeywordInput("");
  };

  const searchStoreProducts = useCallback(
    async (query: string, typeFilter: "ALL" | "PRODUCT" | "LISTING" | "SERVICE" = embedTypeFilter) => {
      if (!companySlug) return;
      setProductSearching(true);
      try {
        const qs = new URLSearchParams({ limit: "12", type: typeFilter });
        if (query.trim()) qs.set("search", query.trim());
        const res = await fetch(`/api/admin/${companySlug}/blog-embeddables?${qs.toString()}`);
        const data = await res.json();
        const list = Array.isArray(data?.items) ? data.items : [];
        setProductResults(list);
        setEmbedLoadedOnce(true);
      } catch {
        setProductResults([]);
      } finally {
        setProductSearching(false);
      }
    },
    [companySlug, embedTypeFilter]
  );

  // Auto-load this store's products, marketplace listings, and services when editor opens
  useEffect(() => {
    if (!show || !companySlug || embedLoadedOnce) return;
    searchStoreProducts("", "ALL");
  }, [show, companySlug, embedLoadedOnce, searchStoreProducts]);

  const addProductEmbedBlock = (item: any) => {
    const existingBlocks = Array.isArray(formData.blocks) ? formData.blocks : [];
    const itemType = item.itemType || "PRODUCT";
    if (
      existingBlocks.some(
        (b: any) => b?.type === "PRODUCT_EMBED" && b.productId === item.id && (b.itemType || "PRODUCT") === itemType
      )
    ) {
      return;
    }
    const block = {
      id: `${itemType.toLowerCase()}-${item.id}-${Date.now()}`,
      type: "PRODUCT_EMBED",
      itemType,
      productId: item.id,
      title: item.title || item.name || "Store Item",
      price: Number(item.price ?? item.sellingPrice ?? 0),
      currency: item.currency || formData.currency || "KES",
      image: item.image || null,
      subtitle: item.subtitle || null,
      href: item.href || `/products/${item.id}`,
      ctaLabel: item.ctaLabel || (itemType === "SERVICE" ? "Book Service" : itemType === "LISTING" ? "View Listing" : "View & Buy"),
    };
    updateField("blocks", [...existingBlocks, block]);
  };

  const handleDirectInlineImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!files.length) return;
    setInlineUploading(true);
    setErrorBanner(null);
    try {
      const uploaded = await uploadFiles(files, "image", undefined, companyId);
      const htmlFragments = uploaded
        .map((u, idx) => {
          const safeAlt = (files[idx]?.name?.replace(/\.[^.]+$/, "") || formData.title || "Article image").replace(/"/g, "&quot;");
          return `<p><img src="${u.url}" alt="${safeAlt}" /></p>`;
        })
        .join("");
      updateField("content", `${formData.content || ""}${htmlFragments}`);
    } catch (err: any) {
      setErrorBanner(err?.message || "Failed to upload inline image.");
    } finally {
      setInlineUploading(false);
    }
  };

  // Run Selly AI task (non-destructive: displays preview for explicit user approval)
  const runSellyTask = async (task: SellyTaskId) => {
    if (!companySlug) {
      setSellyError("Store context unavailable for AI assistant.");
      return;
    }
    if (!formData.title && !formData.content) {
      setSellyError("Enter a title or some content first so Selly has context.");
      return;
    }
    setSellyBusy(true);
    setSellyError(null);
    setSellyTask(task);
    try {
      const targetId = formData.id || "new";
      const res = await fetch(`/api/admin/${companySlug}/blogs/${targetId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task,
          title: formData.title,
          topic: formData.title || formData.excerpt,
          content: formData.content,
          tone: sellyTone,
          targetLanguage: sellyLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Selly AI request failed");
      }
      setSellyOutput(typeof data.output === "string" ? data.output : JSON.stringify(data.output, null, 2));
      setSellyUsed(true);
      if (data.modelUsed) setSellyModel(data.modelUsed);
    } catch (err: any) {
      setSellyError(err?.message || "Selly AI request failed.");
    } finally {
      setSellyBusy(false);
    }
  };

  const applySellyOutputToSeo = () => {
    try {
      const cleaned = sellyOutput.replace(/```json|```/gi, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed.metaTitle) updateField("seoTitle", String(parsed.metaTitle));
      if (parsed.metaDescription) updateField("seoDescription", String(parsed.metaDescription));
      if (Array.isArray(parsed.keywords)) updateField("metaKeywords", parsed.keywords.map(String));
      setSuccessBanner("Applied Selly SEO suggestions to Optimization fields.");
      setTimeout(() => setSuccessBanner(null), 3500);
    } catch {
      setSellyError("Could not parse structured SEO JSON. Copy manually from the output.");
    }
  };

  const handleSubmit = async (overrideStatus?: string) => {
    setErrorBanner(null);
    const targetStatus = overrideStatus || formData.status || "DRAFT";

    if (!formData.title?.trim()) {
      setActiveArea("content");
      setErrorBanner("Please enter a post title before saving.");
      return;
    }

    const plainTextLen = (formData.content || "").replace(/<[^>]+>/g, " ").trim().length;
    if (targetStatus !== "DRAFT" && plainTextLen < 20) {
      setActiveArea("content");
      setErrorBanner("Please write at least 20 characters of content before publishing or scheduling.");
      return;
    }

    if (targetStatus === "SCHEDULED" && !formData.scheduledAt) {
      setActiveArea("publishing");
      setErrorBanner("Please select a scheduled publication date and time.");
      return;
    }

    setIsSubmitting(true);
    try {
      const validImages = (images || []).filter((i) => i && (i.url || i.file));
      const newImageItems = validImages.filter((i) => i.source === "local" && i.file);

      const uploadedImages = await Promise.all(
        newImageItems.map((item) =>
          uploadFiles([item.file!], "image", undefined, companyId).then((result) => ({
            id: item.id,
            url: result[0].url,
          }))
        )
      );
      const imageUrlMap = new Map(uploadedImages.map((i) => [i.id, i.url]));

      const finalImageUrls = validImages
        .map((img) => (img.source === "server" ? img.url : imageUrlMap.get(img.id)!))
        .filter(Boolean);

      const resolvedCategories = Array.isArray(formData.categories) ? formData.categories.filter(Boolean) : [];
      const primaryCategory = resolvedCategories[0] || null;

      const payload = {
        id: formData.id || undefined,
        title: formData.title.trim(),
        slug: formData.slug?.trim() || slugify(formData.title),
        excerpt: formData.excerpt?.trim() || "",
        content: formData.content || "",
        isFeature: Boolean(formData.isFeature),
        isPremium: Boolean(formData.isPremium || formData.requiresSubscription),
        price: parseFloat(formData.price) || 0,
        currency: formData.currency || "KES",
        previewExcerpt: formData.previewExcerpt || formData.excerpt || "",
        requiresSubscription: Boolean(formData.requiresSubscription || formData.isPremium),
        subscriptionTier:
          formData.requiresSubscription || formData.isPremium
            ? formData.subscriptionTier || "premium"
            : "free",
        status: targetStatus,
        visibility: formData.visibility || "PUBLIC",
        categories: resolvedCategories,
        tags: Array.isArray(formData.tags) ? formData.tags : [],
        coverImage: finalImageUrls[0] || formData.coverImage || null,
        media: formData.coverAlt ? { coverAlt: formData.coverAlt } : undefined,
        category: primaryCategory,
        subCategory: formData.subCategory || null,
        seo: {
          title: formData.seoTitle?.trim() || formData.title.trim(),
          description: formData.seoDescription?.trim() || formData.excerpt?.trim() || "",
          keywords: Array.isArray(formData.metaKeywords) ? formData.metaKeywords.filter(Boolean) : [],
          ogImage: formData.ogImage?.trim() || null,
          noIndex: Boolean(formData.noIndex),
        },
        blocks: Array.isArray(formData.blocks) ? formData.blocks : [],
        companyId: formData.companyId || companyId,
        author: formData.author?.trim() || "Editorial Team",
        articleType: formData.articleType || "ARTICLE",
        scheduledAt:
          targetStatus === "SCHEDULED" && formData.scheduledAt
            ? new Date(formData.scheduledAt).toISOString()
            : undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        canonicalUrl: formData.canonicalUrl?.trim() || undefined,
        aiAssisted: sellyUsed,
        aiModelUsed: sellyModel || undefined,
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
      const saved = await res.json().catch(() => ({}));
      if (typeof window !== "undefined") {
        localStorage.removeItem(draftKey);
      }
      setIsDirty(false);
      onClose();
      onSuccess?.(saved?.message);
    } catch (error: any) {
      console.error("Submission failed", error);
      setErrorBanner(error?.message || "Failed to save blog post. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!show) return null;

  // Signed-off text can be revised by a contributor, but only as a proposal an editor applies.
  const proposesChange =
    Boolean(formData.id) &&
    SIGNED_OFF.includes(initialData?.status) &&
    !allowed(["PUBLISHED", "UPDATED"].includes(initialData?.status) ? "PUBLISH_ARTICLE" : "APPROVE_ARTICLE");

  const primaryCtaLabel = proposesChange
    ? "Send change for review"
    : formData.status === "SUBMITTED"
      ? "Submit for review"
      : formData.status === "PUBLISHED"
      ? formData.id
        ? initialData?.status === "PUBLISHED"
          ? "Update Published"
          : "Publish Now"
        : "Publish Now"
      : formData.status === "SCHEDULED"
        ? "Schedule Post"
        : formData.status === "ARCHIVED"
          ? "Archive Post"
          : "Save Draft";

  const seoTitleLen = (formData.seoTitle || formData.title || "").length;
  const seoDescLen = (formData.seoDescription || formData.excerpt || "").length;

  const inputClass =
    "w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/70 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition outline-none placeholder-gray-400";
  const labelClass = "block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400 mb-1.5";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blog-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="bg-white dark:bg-gray-900 w-full max-w-[1280px] h-full sm:h-[92vh] flex flex-col sm:rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800">
        {/* TOP WORKSPACE BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-gray-50/90 dark:bg-gray-950/80 border-b border-gray-200 dark:border-gray-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-indigo-100 dark:bg-indigo-500/20 p-2 rounded-xl shrink-0">
              <DocumentTextIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="blog-editor-title"
                  className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-white truncate"
                >
                  {formData.id ? "Edit Article" : "New Article"}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                  {formData.status}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                {readingStats.words} words · ~{readingStats.minutes} min read
                {autosavedAt ? ` · Saved ${autosavedAt}` : isDirty ? " · Unsaved changes" : ""}
              </p>
            </div>
          </div>

          {/* 3-AREA SEGMENTED SWITCHER */}
          <div className="flex items-center bg-gray-200/70 dark:bg-gray-800 p-1 rounded-xl order-3 lg:order-2 w-full lg:w-auto justify-center">
            {[
              { id: "content" as WorkspaceArea, label: "Content", icon: DocumentTextIcon },
              { id: "publishing" as WorkspaceArea, label: "Publishing", icon: AdjustmentsHorizontalIcon },
              { id: "optimization" as WorkspaceArea, label: "Optimization", icon: ChartBarIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = !showPreview && activeArea === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setShowPreview(false);
                    setActiveArea(tab.id);
                  }}
                  className={`flex-1 lg:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    active
                      ? "bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* RIGHT ACTIONS */}
          <div className="flex items-center gap-2 order-2 lg:order-3">
            <button
              type="button"
              onClick={() => setShowSelly((s) => !s)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                showSelly
                  ? "bg-violet-600 text-white border-violet-600 shadow-sm"
                  : "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800 hover:bg-violet-100"
              }`}
              title="Toggle Selly AI Editorial Copilot"
            >
              <SparklesIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Ask Selly</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                showPreview
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
              }`}
            >
              <EyeIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{showPreview ? "Editor" : "Preview"}</span>
            </button>

            {formData.status !== "DRAFT" && !proposesChange && !SIGNED_OFF.includes(initialData?.status) && (
              <button
                type="button"
                onClick={() => handleSubmit("DRAFT")}
                disabled={isSubmitting}
                className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
              >
                Save Draft
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm disabled:opacity-50 transition"
            >
              {isSubmitting ? (
                <>
                  <ArrowPathIcon className="h-4 w-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <CheckCircleIcon className="h-4 w-4" /> {primaryCtaLabel}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={requestClose}
              aria-label="Close editor"
              className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 dark:hover:text-gray-200 dark:hover:bg-gray-800 transition"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ALERTS & RECOVERY BANNERS */}
        {(errorBanner || successBanner || recoveredDraft || versionConflict || proposesChange) && (
          <div className="px-4 sm:px-6 pt-3 space-y-2 shrink-0 bg-white dark:bg-gray-900">
            {proposesChange && (
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 px-4 py-2.5 text-xs text-sky-800 dark:text-sky-200">
                This article is already signed off. Your changes go to an editor, and the current version stays as it is
                until they apply them.
              </div>
            )}
            {errorBanner && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                <span className="flex items-center gap-2 font-medium">
                  <ExclamationTriangleIcon className="h-4 w-4 shrink-0" /> {errorBanner}
                </span>
                <button type="button" onClick={() => setErrorBanner(null)} className="font-bold underline">
                  Dismiss
                </button>
              </div>
            )}
            {successBanner && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                <span className="font-medium">{successBanner}</span>
                <button type="button" onClick={() => setSuccessBanner(null)} className="font-bold underline">
                  Dismiss
                </button>
              </div>
            )}
            {recoveredDraft && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
                <span>Unsaved local draft found ({recoveredDraft.title || "Untitled"}).</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((prev: any) => ({ ...prev, ...recoveredDraft }));
                      setIsDirty(true);
                      setRecoveredDraft(null);
                    }}
                    className="font-bold underline"
                  >
                    Recover Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") localStorage.removeItem(draftKey);
                      setRecoveredDraft(null);
                    }}
                    className="opacity-75 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
            {versionConflict && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-2 text-xs text-rose-800 dark:text-rose-200">
                <span>{versionConflict}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={reloadLatestFromServer}
                    className="font-bold underline"
                  >
                    Reload Latest
                  </button>
                  <button
                    type="button"
                    onClick={() => setVersionConflict(null)}
                    className="opacity-75"
                  >
                    Ignore
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MAIN WORKSPACE BODY + OPTIONAL SELLY SIDEBAR */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 custom-scrollbar">
            {showPreview ? (
              /* LIVE STOREFRONT READER PREVIEW */
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-gray-800">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Live Reader Preview ({previewViewport})
                  </span>
                  <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPreviewViewport("desktop")}
                      className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold ${
                        previewViewport === "desktop"
                          ? "bg-white dark:bg-gray-900 text-indigo-600 shadow-sm"
                          : "text-gray-500"
                      }`}
                    >
                      <ComputerDesktopIcon className="h-4 w-4" /> Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewViewport("mobile")}
                      className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold ${
                        previewViewport === "mobile"
                          ? "bg-white dark:bg-gray-900 text-indigo-600 shadow-sm"
                          : "text-gray-500"
                      }`}
                    >
                      <DevicePhoneMobileIcon className="h-4 w-4" /> Mobile
                    </button>
                  </div>
                </div>
                <div
                  className={`mx-auto rounded-2xl border border-gray-200 dark:border-gray-800 bg-slate-950 text-slate-200 p-6 sm:p-10 transition-all ${
                    previewViewport === "mobile" ? "max-w-[390px]" : "max-w-3xl"
                  }`}
                >
                  <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400 mb-2">
                    {formData.articleType || "ARTICLE"} · {(formData.categories || [])[0] || "General"} · ~
                    {readingStats.minutes} min read
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-extrabold text-white mb-3 leading-tight">
                    {formData.title || "Untitled Article"}
                  </h1>
                  <div className="text-xs text-slate-400 mb-5">
                    By <span className="text-slate-200 font-semibold">{formData.author || "Editorial Team"}</span>
                  </div>
                  {formData.excerpt && (
                    <p className="text-sm sm:text-base text-slate-300 mb-6 leading-relaxed">{formData.excerpt}</p>
                  )}
                  {activeCoverUrl && (
                    <img
                      src={activeCoverUrl}
                      alt={formData.coverAlt || formData.title || "Cover"}
                      className="w-full aspect-video object-cover rounded-xl mb-8 border border-slate-800"
                    />
                  )}
                  <div
                    className="prose prose-invert prose-slate max-w-none text-sm sm:text-base leading-relaxed"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeArticleHtml(
                        formData.content || "<p>Start writing your article in the Content tab to preview it here...</p>"
                      ),
                    }}
                  />
                </div>
              </div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeArea}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="max-w-4xl mx-auto"
                >
                  {/* ===================== AREA 1: CONTENT ===================== */}
                  {activeArea === "content" && (
                    <div className="space-y-6">
                      {/* Title */}
                      <div>
                        <input
                          name="title"
                          value={formData.title}
                          onChange={handleChange}
                          placeholder="Article title..."
                          className="w-full bg-transparent text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white placeholder-gray-300 dark:placeholder-gray-600 border-b border-gray-200 dark:border-gray-800 pb-3 focus:border-indigo-500 outline-none transition"
                        />
                      </div>

                      {/* Excerpt */}
                      <div>
                        <label className={labelClass}>Summary / Excerpt</label>
                        <textarea
                          name="excerpt"
                          value={formData.excerpt}
                          onChange={handleChange}
                          rows={2}
                          placeholder="Write a concise 1–2 sentence hook shown on your blog listing cards..."
                          className={`${inputClass} resize-none`}
                        />
                      </div>

                      {/* Featured Cover Image */}
                      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 flex items-center gap-1.5">
                            <PhotoIcon className="h-4 w-4 text-indigo-500" /> Featured Cover Image
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setMediaPickerTarget("cover")}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100"
                            >
                              Media Library
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowCoverUploader((v) => !v)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-100"
                            >
                              {showCoverUploader ? "Hide Uploader" : "Upload New"}
                            </button>
                            {activeCoverUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setImages([]);
                                  updateField("coverImage", "");
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {activeCoverUrl && !showCoverUploader && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                            <img
                              src={activeCoverUrl}
                              alt={formData.coverAlt || formData.title || "Cover preview"}
                              className="w-full aspect-video object-cover rounded-xl border border-gray-200 dark:border-gray-700"
                            />
                            <div className="sm:col-span-2 space-y-2">
                              <label className={labelClass}>Cover Image Alt Text (Accessibility & SEO)</label>
                              <input
                                name="coverAlt"
                                value={formData.coverAlt || ""}
                                onChange={handleChange}
                                placeholder="Describe what is shown in this cover image..."
                                className={inputClass}
                              />
                            </div>
                          </div>
                        )}

                        {showCoverUploader && (
                          <div className="pt-2">
                            <ImageUploader
                              images={images}
                              setImages={(next) => {
                                setIsDirty(true);
                                setImages(next);
                              }}
                              videos={[]}
                              setVideos={() => {}}
                              books={[]}
                              setBooks={() => {}}
                              companyId={companyId}
                            />
                          </div>
                        )}
                      </div>

                      {/* Rich Text Editor */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className={`${labelClass} mb-0`}>Article Content</label>
                          <div className="flex items-center gap-3">
                            <input
                              ref={inlineFileRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleDirectInlineImageUpload}
                            />
                            <button
                              type="button"
                              disabled={inlineUploading}
                              onClick={() => inlineFileRef.current?.click()}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-indigo-600 disabled:opacity-50"
                            >
                              <PhotoIcon className="h-4 w-4" />
                              {inlineUploading ? "Uploading..." : "Upload Inline Image"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setMediaPickerTarget("inline")}
                              className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <PhotoIcon className="h-4 w-4" /> Insert from Media Library
                            </button>
                          </div>
                        </div>

                        <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700/80 shadow-sm bg-white dark:bg-gray-950 editor-wrapper">
                          {mounted ? (
                            <ReactQuill
                              value={formData.content}
                              onChange={(val) => updateField("content", val)}
                              modules={QUILL_MODULES}
                              theme="snow"
                              placeholder="Write your story here..."
                              className="text-gray-900 dark:text-white"
                            />
                          ) : (
                            <div className="h-80 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
                              <span className="text-gray-400 text-sm animate-pulse">Loading Editor...</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Structured Shoppable Cards (Products, Marketplace Listings & Services) */}
                      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                              Embedded Shoppable Cards ({(formData.blocks || []).filter((b: any) => b?.type === "PRODUCT_EMBED").length})
                            </div>
                            <p className="text-[11px] text-gray-500">
                              Attach this store&apos;s products, marketplace listings, or bookable services so readers can buy or book directly from the article.
                            </p>
                          </div>
                          <div className="flex items-center gap-1 bg-white dark:bg-gray-900 p-1 rounded-xl border border-gray-200 dark:border-gray-800">
                            {(
                              [
                                ["ALL", "All"],
                                ["PRODUCT", "Products"],
                                ["LISTING", "Listings"],
                                ["SERVICE", "Services"],
                              ] as const
                            ).map(([tVal, tLabel]) => (
                              <button
                                key={tVal}
                                type="button"
                                onClick={() => {
                                  setEmbedTypeFilter(tVal);
                                  searchStoreProducts(productSearch, tVal);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                  embedTypeFilter === tVal
                                    ? "bg-indigo-600 text-white"
                                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                                }`}
                              >
                                {tLabel}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={productSearch}
                            onChange={(e) => setProductSearch(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                searchStoreProducts(productSearch, embedTypeFilter);
                              }
                            }}
                            placeholder="Search this store's products, listings, or services..."
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() => searchStoreProducts(productSearch, embedTypeFilter)}
                            disabled={productSearching}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 shrink-0"
                          >
                            {productSearching ? "Loading..." : "Search"}
                          </button>
                        </div>

                        {productResults.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pt-1">
                            {productResults.map((item: any) => {
                              const alreadyAdded = (formData.blocks || []).some(
                                (b: any) =>
                                  b?.type === "PRODUCT_EMBED" &&
                                  b.productId === item.id &&
                                  (b.itemType || "PRODUCT") === (item.itemType || "PRODUCT")
                              );
                              return (
                                <div
                                  key={`${item.itemType || "PRODUCT"}-${item.id}`}
                                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {item.image && (
                                      <img
                                        src={item.image}
                                        alt={item.title}
                                        className="w-10 h-10 rounded-lg object-cover shrink-0 border border-gray-200 dark:border-gray-800"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shrink-0">
                                          {item.itemType || "PRODUCT"}
                                        </span>
                                        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                          {item.title}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-gray-500 truncate">
                                        {item.currency || "KES"} {Number(item.price ?? 0).toLocaleString()}
                                        {item.subtitle ? ` · ${item.subtitle}` : ""}
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={alreadyAdded}
                                    onClick={() => addProductEmbedBlock(item)}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 shrink-0"
                                  >
                                    {alreadyAdded ? "Embedded" : "+ Embed"}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          embedLoadedOnce &&
                          !productSearching && (
                            <p className="text-xs text-gray-500 text-center py-2">
                              No matching products, marketplace listings, or services found for this store.
                            </p>
                          )
                        )}

                        {(formData.blocks || []).filter((b: any) => b?.type === "PRODUCT_EMBED").length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-gray-200 dark:border-gray-800">
                            {(formData.blocks || [])
                              .filter((b: any) => b?.type === "PRODUCT_EMBED")
                              .map((blk: any) => (
                                <div
                                  key={blk.id || `${blk.itemType || "PRODUCT"}-${blk.productId}`}
                                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-900/50"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {blk.image && (
                                      <img
                                        src={blk.image}
                                        alt={blk.title}
                                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                                          {blk.itemType || "PRODUCT"}
                                        </span>
                                        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                          {blk.title}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                                        {blk.currency || "KES"} {Number(blk.price || 0).toLocaleString()}
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateField(
                                        "blocks",
                                        (formData.blocks || []).filter(
                                          (x: any) =>
                                            !(
                                              x.productId === blk.productId &&
                                              (x.itemType || "PRODUCT") === (blk.itemType || "PRODUCT")
                                            )
                                        )
                                      )
                                    }
                                    className="p-1 rounded-lg text-gray-400 hover:text-rose-600"
                                    aria-label="Remove embedded item"
                                  >
                                    <XMarkIcon className="h-4 w-4" />
                                  </button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ===================== AREA 2: PUBLISHING ===================== */}
                  {activeArea === "publishing" && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                          Publishing, Organization & Monetization
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          Control when this post goes live, who can read it, and how readers discover it.
                        </p>
                      </div>

                      {/* Status, Visibility & Schedule */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-950/40">
                        <div>
                          <label className={labelClass}>Publication Status</label>
                          <select
                            name="status"
                            value={formData.status}
                            onChange={handleChange}
                            disabled={proposesChange}
                            className={inputClass}
                          >
                            {[
                              ["DRAFT", "Draft (not public)", true],
                              ["SUBMITTED", "Submit for review", allowed("SUBMIT_REVIEW")],
                              ["APPROVED", "Approved (ready to publish)", allowed("APPROVE_ARTICLE")],
                              ["SCHEDULED", "Scheduled (publishes itself)", allowed("SCHEDULE_ARTICLE")],
                              ["PUBLISHED", "Published (on your website)", allowed("PUBLISH_ARTICLE")],
                              ["ARCHIVED", "Archived (hidden)", allowed("ARCHIVE_ARTICLE")],
                            ]
                              .filter(([value, , show]) => show || value === formData.status)
                              .map(([value, label]) => (
                                <option key={String(value)} value={String(value)}>
                                  {label}
                                </option>
                              ))}
                            {!["DRAFT", "SUBMITTED", "APPROVED", "SCHEDULED", "PUBLISHED", "ARCHIVED"].includes(formData.status) && (
                              <option value={formData.status}>
                                {String(formData.status).toLowerCase().replace(/_/g, " ")}
                              </option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className={labelClass}>Audience Visibility</label>
                          <select
                            name="visibility"
                            value={formData.visibility || "PUBLIC"}
                            onChange={handleChange}
                            className={inputClass}
                          >
                            <option value="PUBLIC">Public (Anyone)</option>
                            <option value="MEMBERS_ONLY">Members / Logged-in Customers</option>
                            <option value="PRIVATE">Private (only seen here in the admin)</option>
                          </select>
                        </div>

                        {formData.status === "SCHEDULED" && (
                          <div className="md:col-span-2">
                            <label className={labelClass}>
                              <ClockIcon className="h-3.5 w-3.5 inline mr-1" /> Publish at (your local time)
                            </label>
                            <input
                              type="datetime-local"
                              name="scheduledAt"
                              value={formData.scheduledAt || ""}
                              onChange={handleChange}
                              className={inputClass}
                            />
                          </div>
                        )}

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
                            placeholder="e.g. Jane Doe or Editorial Team"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      {/* Flexible Blog Categories (Decoupled from mandatory product subcategories) */}
                      <div className="p-5 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <label className={`${labelClass} mb-0`}>
                            Blog Categories (Optional — Select one or more)
                          </label>
                          <span className="text-[11px] text-gray-400">
                            {(formData.categories || []).length} selected
                          </span>
                        </div>

                        {availableCategories.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {availableCategories.map((cat) => {
                              const selected = (formData.categories || []).includes(cat);
                              return (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => toggleCategory(cat)}
                                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                                    selected
                                      ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                                      : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400"
                                  }`}
                                >
                                  {selected ? "✓ " : ""}
                                  {cat}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={customCategoryInput}
                            onChange={(e) => setCustomCategoryInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addCustomCategory();
                              }
                            }}
                            placeholder="Add a custom blog category (e.g. Company News, Guides, Tips)..."
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={addCustomCategory}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 shrink-0 flex items-center gap-1"
                          >
                            <PlusIcon className="h-4 w-4" /> Add
                          </button>
                        </div>

                        {/* Optional Subcategory Selection */}
                        <div className="pt-3 mt-2 border-t border-gray-100 dark:border-gray-800 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <label className={`${labelClass} mb-0`}>Subcategory (Optional)</label>
                            {formData.subCategory && (
                              <button
                                type="button"
                                onClick={() => updateField("subCategory", "")}
                                className="text-[11px] font-semibold text-rose-500 hover:underline"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          {availableSubCategories.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {availableSubCategories.map((sub) => {
                                const selected = formData.subCategory === sub;
                                return (
                                  <button
                                    key={sub}
                                    type="button"
                                    onClick={() => updateField("subCategory", selected ? "" : sub)}
                                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                                      selected
                                        ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                                        : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-sky-400"
                                    }`}
                                  >
                                    {selected ? "✓ " : ""}
                                    {sub}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <input
                            type="text"
                            name="subCategory"
                            value={formData.subCategory || ""}
                            onChange={handleChange}
                            placeholder={
                              availableSubCategories.length > 0
                                ? "Pick a subcategory above or type a custom subcategory..."
                                : "Type an optional subcategory (e.g. Product Updates, How-To)..."
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>

                      {/* Tag Chips */}
                      <div className="p-5 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
                        <label className={`${labelClass} mb-0`}>Tags</label>
                        <div className="flex flex-wrap gap-2">
                          {(formData.tags || []).map((tag: string) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200"
                            >
                              #{tag}
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(
                                    "tags",
                                    formData.tags.filter((t: string) => t !== tag)
                                  )
                                }
                                className="text-gray-400 hover:text-rose-500"
                                aria-label={`Remove tag ${tag}`}
                              >
                                <XMarkIcon className="h-3.5 w-3.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <TagIcon className="h-4 w-4 absolute left-3 top-3 text-gray-400" />
                            <input
                              type="text"
                              value={tagInput}
                              onChange={(e) => setTagInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === ",") {
                                  e.preventDefault();
                                  addTagChip(tagInput);
                                }
                              }}
                              onBlur={() => tagInput.trim() && addTagChip(tagInput)}
                              placeholder="Type a tag and press Enter..."
                              className={`${inputClass} pl-9`}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => addTagChip(tagInput)}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 shrink-0"
                          >
                            Add Tag
                          </button>
                        </div>
                      </div>

                      {/* Featured & Paywall */}
                      <div className="p-5 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-4">
                        <label className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            name="isFeature"
                            checked={Boolean(formData.isFeature)}
                            onChange={handleChange}
                            className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                            Feature this article at the top of the storefront blog
                          </span>
                        </label>

                        <div className="h-px bg-indigo-100 dark:bg-indigo-900/40" />

                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <label className="flex items-center gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(formData.isPremium || formData.requiresSubscription)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setIsDirty(true);
                                setFormData((prev: any) => ({
                                  ...prev,
                                  isPremium: checked,
                                  requiresSubscription: checked,
                                }));
                              }}
                              className="h-4 w-4 rounded border-gray-300 text-amber-500 focus:ring-amber-500"
                            />
                            <span className="text-sm font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                              <LockClosedIcon className="h-4 w-4 text-amber-500" />
                              Premium Paywall Gated
                            </span>
                          </label>

                          {(formData.isPremium || formData.requiresSubscription) && (
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">Price:</span>
                              <select
                                name="currency"
                                value={formData.currency || "KES"}
                                onChange={handleChange}
                                className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-xs rounded-lg px-2.5 py-1.5"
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
                                className="w-24 bg-white dark:bg-gray-900 border border-amber-300 dark:border-amber-700 text-xs font-bold rounded-lg px-2.5 py-1.5"
                              />
                            </div>
                          )}
                        </div>

                        {(formData.isPremium || formData.requiresSubscription) && (
                          <div>
                            <label className={labelClass}>Free Teaser Excerpt (Shown Before Paywall)</label>
                            <textarea
                              name="previewExcerpt"
                              value={formData.previewExcerpt || ""}
                              onChange={handleChange}
                              rows={2}
                              placeholder="Hook readers before prompting them to unlock the full post..."
                              className={`${inputClass} resize-none`}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ===================== AREA 3: OPTIMIZATION ===================== */}
                  {activeArea === "optimization" && (
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            <MagnifyingGlassIcon className="h-5 w-5 text-indigo-500" />
                            SEO & Discoverability
                          </h3>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            Customize search engine metadata, URL slug, and social sharing appearance.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSelly(true);
                            runSellyTask("SEO_META");
                          }}
                          disabled={sellyBusy}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50"
                        >
                          <SparklesIcon className="h-4 w-4" /> Generate SEO with Selly
                        </button>
                      </div>

                      {/* Live Google SERP Preview */}
                      <div className="p-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5">
                          <GlobeAltIcon className="h-4 w-4" /> Search Engine Preview
                        </div>
                        <div className="text-xs text-emerald-700 dark:text-emerald-400 truncate">
                          https://{companySlug || "your-store"}.salesmanpro.store/blog/listings/
                          {formData.slug || slugify(formData.title) || "your-article-slug"}
                        </div>
                        <div className="text-lg font-semibold text-blue-700 dark:text-blue-400 leading-snug">
                          {formData.seoTitle || formData.title || "Your SEO Title Appears Here"}
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                          {formData.seoDescription ||
                            formData.excerpt ||
                            "Add a compelling meta description (120–160 characters) to improve click-through rates from Google Search."}
                        </div>
                      </div>

                      {/* URL Slug */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className={`${labelClass} mb-0`}>URL Slug</label>
                          <button
                            type="button"
                            onClick={() => {
                              setSlugManuallyEdited(false);
                              updateField("slug", slugify(formData.title));
                            }}
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Auto-generate from title
                          </button>
                        </div>
                        <input
                          name="slug"
                          value={formData.slug}
                          onChange={handleChange}
                          placeholder="e.g. how-to-grow-your-store-in-2026"
                          className={inputClass}
                        />
                      </div>

                      {/* SEO Title & Meta Description with counters */}
                      <div className="grid grid-cols-1 gap-5">
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className={`${labelClass} mb-0`}>SEO Title</label>
                            <span
                              className={`text-[11px] font-semibold ${
                                seoTitleLen >= 40 && seoTitleLen <= 60
                                  ? "text-emerald-600"
                                  : seoTitleLen > 60
                                    ? "text-amber-600"
                                    : "text-gray-400"
                              }`}
                            >
                              {seoTitleLen} / 60 chars
                            </span>
                          </div>
                          <input
                            name="seoTitle"
                            value={formData.seoTitle}
                            onChange={handleChange}
                            placeholder={formData.title || "Optimal length: 50–60 characters"}
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className={`${labelClass} mb-0`}>Meta Description</label>
                            <span
                              className={`text-[11px] font-semibold ${
                                seoDescLen >= 110 && seoDescLen <= 160
                                  ? "text-emerald-600"
                                  : seoDescLen > 160
                                    ? "text-amber-600"
                                    : "text-gray-400"
                              }`}
                            >
                              {seoDescLen} / 160 chars
                            </span>
                          </div>
                          <textarea
                            name="seoDescription"
                            value={formData.seoDescription}
                            onChange={handleChange}
                            rows={3}
                            placeholder="Summarize the value of this article for search results (120–160 characters)..."
                            className={`${inputClass} resize-none`}
                          />
                        </div>
                      </div>

                      {/* Meta Keywords */}
                      <div className="space-y-2">
                        <label className={labelClass}>Focus Keywords</label>
                        <div className="flex flex-wrap gap-1.5">
                          {(formData.metaKeywords || []).map((kw: string) => (
                            <span
                              key={kw}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
                            >
                              {kw}
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(
                                    "metaKeywords",
                                    formData.metaKeywords.filter((k: string) => k !== kw)
                                  )
                                }
                              >
                                <XMarkIcon className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={keywordInput}
                            onChange={(e) => setKeywordInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === ",") {
                                e.preventDefault();
                                addKeywordChip(keywordInput);
                              }
                            }}
                            onBlur={() => keywordInput.trim() && addKeywordChip(keywordInput)}
                            placeholder="Add keyword and press Enter..."
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() => addKeywordChip(keywordInput)}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-gray-800 shrink-0"
                          >
                            Add
                          </button>
                        </div>
                      </div>

                      {/* Canonical URL */}
                      <div>
                        <label className={labelClass}>Canonical URL (Optional)</label>
                        <input
                          name="canonicalUrl"
                          value={formData.canonicalUrl || ""}
                          onChange={handleChange}
                          placeholder="https://example.com/original-article"
                          className={inputClass}
                        />
                      </div>

                      {/* OG Social Share Image Override & Robots noindex */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-950/40">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className={`${labelClass} mb-0`}>Social Share (OG) Image Override</label>
                            <button
                              type="button"
                              onClick={() => setMediaPickerTarget("og")}
                              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              Pick from Library
                            </button>
                          </div>
                          <input
                            name="ogImage"
                            value={formData.ogImage || ""}
                            onChange={handleChange}
                            placeholder="Defaults to Featured Cover Image (1200×630 recommended)"
                            className={inputClass}
                          />
                          {(formData.ogImage || activeCoverUrl) && (
                            <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                              <img
                                src={formData.ogImage || activeCoverUrl}
                                alt="Social share card preview"
                                className="w-full h-28 object-cover"
                              />
                              <div className="p-2.5">
                                <div className="text-[10px] uppercase text-gray-400">
                                  {companySlug || "your-store"}.salesmanpro.store
                                </div>
                                <div className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                  {formData.seoTitle || formData.title || "Article Title"}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col justify-between p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                          <div>
                            <div className="text-xs font-bold text-gray-900 dark:text-white mb-1">
                              Search Engine Indexing (Robots)
                            </div>
                            <p className="text-[11px] text-gray-500 leading-relaxed">
                              Enable <code className="font-mono">noindex</code> to hide this article from Google Search and exclude it from your XML sitemap (useful for private promos or internal updates).
                            </p>
                          </div>
                          <label className="mt-4 flex items-center gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              name="noIndex"
                              checked={Boolean(formData.noIndex)}
                              onChange={handleChange}
                              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                              Exclude from search engines (<code className="font-mono">noindex, nofollow</code>)
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Publishing Readiness Checklist */}
                      <div className="p-4 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-950/40">
                        <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
                          Publishing Readiness
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {[
                            { ok: Boolean(formData.title?.trim()), label: "Article title added" },
                            { ok: readingStats.words >= 50, label: `Body content (${readingStats.words} words)` },
                            { ok: Boolean(activeCoverUrl), label: "Featured cover image set" },
                            { ok: (formData.categories || []).length > 0, label: "Category assigned" },
                            { ok: Boolean(formData.seoDescription || formData.excerpt), label: "Meta description / excerpt ready" },
                            { ok: Boolean(formData.slug || slugify(formData.title)), label: "SEO-friendly URL slug ready" },
                          ].map((item) => (
                            <div key={item.label} className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  item.ok ? "bg-emerald-500" : "bg-amber-400"
                                }`}
                              />
                              <span className={item.ok ? "text-gray-700 dark:text-gray-300" : "text-gray-500"}>
                                {item.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </div>

          {/* OPTIONAL SELLY AI COPILOT SIDEBAR (HUMAN-IN-THE-LOOP) */}
          {showSelly && (
            <aside className="w-full sm:w-80 lg:w-96 border-l border-gray-200 dark:border-gray-800 bg-gray-50/90 dark:bg-gray-950/90 flex flex-col shrink-0 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
                <div className="flex items-center gap-2">
                  <SparklesIcon className="h-4 w-4 text-violet-500" />
                  <div>
                    <div className="text-xs font-extrabold text-gray-900 dark:text-white">
                      Selly Editorial Copilot
                    </div>
                    <div className="text-[10px] text-gray-500">
                      Suggestions only — nothing changes without your click
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSelly(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Tone & Language Controls */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">Tone</label>
                    <select
                      value={sellyTone}
                      onChange={(e) => setSellyTone(e.target.value)}
                      className="w-full text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5"
                    >
                      <option value="professional">Professional</option>
                      <option value="conversational">Conversational</option>
                      <option value="persuasive">Persuasive</option>
                      <option value="educational">Educational</option>
                      <option value="executive">Executive</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">Translate To</label>
                    <select
                      value={sellyLanguage}
                      onChange={(e) => setSellyLanguage(e.target.value)}
                      className="w-full text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5"
                    >
                      <option value="Swahili">Swahili</option>
                      <option value="English">English</option>
                      <option value="French">French</option>
                      <option value="Spanish">Spanish</option>
                      <option value="Arabic">Arabic</option>
                    </select>
                  </div>
                </div>

                {/* Task Grid */}
                <div className="grid grid-cols-2 gap-2">
                  {SELLY_TASKS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={sellyBusy}
                      onClick={() => runSellyTask(t.id)}
                      title={t.desc}
                      className={`text-left p-2.5 rounded-xl border text-xs font-semibold transition disabled:opacity-50 ${
                        sellyTask === t.id
                          ? "bg-violet-600 text-white border-violet-600"
                          : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-800 hover:border-violet-400"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {sellyBusy && (
                  <div className="flex items-center gap-2 text-xs text-violet-600 dark:text-violet-400 py-3">
                    <ArrowPathIcon className="h-4 w-4 animate-spin" /> Selly is drafting suggestions...
                  </div>
                )}

                {sellyError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                    {sellyError}
                  </div>
                )}

                {sellyOutput && !sellyBusy && (
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold uppercase text-gray-500">
                      Selly Suggestion ({sellyTask})
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs whitespace-pre-wrap max-h-64 overflow-y-auto text-gray-800 dark:text-gray-200">
                      {sellyOutput}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(sellyTask === "OUTLINE" || sellyTask === "DRAFT" || sellyTask === "PROOFREAD" || sellyTask === "TRANSLATE") && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              updateField("content", `${formData.content || ""}\n${sellyOutput}`);
                              setSuccessBanner("Appended Selly suggestion to article content.");
                              setTimeout(() => setSuccessBanner(null), 3000);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 text-white hover:bg-indigo-700"
                          >
                            Append to Content
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateField("content", sellyOutput);
                              setSuccessBanner("Replaced article content with Selly suggestion.");
                              setTimeout(() => setSuccessBanner(null), 3000);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 text-white hover:bg-amber-700"
                          >
                            Replace Content
                          </button>
                        </>
                      )}
                      {sellyTask === "SUMMARY" && (
                        <button
                          type="button"
                          onClick={() => {
                            updateField("excerpt", sellyOutput.trim());
                            setSuccessBanner("Applied Selly summary to Excerpt.");
                            setTimeout(() => setSuccessBanner(null), 3000);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 text-white"
                        >
                          Apply to Excerpt
                        </button>
                      )}
                      {sellyTask === "ALT_TEXT" && (
                        <button
                          type="button"
                          onClick={() => {
                            updateField("coverAlt", sellyOutput.replace(/^["']|["']$/g, "").trim());
                            setSuccessBanner("Applied Selly description to Cover Alt Text.");
                            setTimeout(() => setSuccessBanner(null), 3000);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 text-white"
                        >
                          Apply to Alt Text
                        </button>
                      )}
                      {sellyTask === "SEO_META" && (
                        <button
                          type="button"
                          onClick={applySellyOutputToSeo}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 text-white"
                        >
                          Apply to SEO Fields
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(sellyOutput);
                          setSuccessBanner("Copied to clipboard.");
                          setTimeout(() => setSuccessBanner(null), 2000);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-200"
                      >
                        <ClipboardDocumentIcon className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* UNSAVED CHANGES CONFIRMATION DIALOG */}
      {showCloseConfirm && (
        <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-700 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Leave without saving?
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
              You have unsaved changes. You can save them now, or discard them and close (a local recovery copy is kept automatically).
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCloseConfirm(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCloseConfirm(false);
                  // Saving a live article as a draft would take it off the website.
                  handleSubmit(SIGNED_OFF.includes(initialData?.status) ? initialData.status : "DRAFT");
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {proposesChange ? "Send for review & close" : SIGNED_OFF.includes(initialData?.status) ? "Save & close" : "Save draft & close"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCloseConfirm(false);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700"
              >
                Discard & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MEDIA LIBRARY PICKER MODAL */}
      <MediaLibraryPickerModal
        isOpen={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        companyId={companyId}
        type="image"
        onSelect={(asset: PickedMediaAsset) => {
          const url = asset.cdnUrl || asset.url;
          if (mediaPickerTarget === "cover") {
            setIsDirty(true);
            setImages([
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
            updateField("coverImage", url);
          } else if (mediaPickerTarget === "inline") {
            const safeAlt = (asset.filename || "Image").replace(/"/g, "&quot;");
            updateField("content", `${formData.content || ""}<p><img src="${url}" alt="${safeAlt}" /></p>`);
          } else if (mediaPickerTarget === "og") {
            updateField("ogImage", url);
          }
          setMediaPickerTarget(null);
        }}
      />

      {/* Global dark mode & height styles for ReactQuill */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .editor-wrapper .ql-toolbar {
          border-top: none !important;
          border-left: none !important;
          border-right: none !important;
          background-color: transparent;
          border-bottom: 1px solid rgba(156, 163, 175, 0.25) !important;
        }
        .editor-wrapper .ql-container {
          border: none !important;
          min-height: 360px;
          font-size: 0.95rem;
          line-height: 1.7;
          font-family: inherit;
        }
        .editor-wrapper .ql-editor {
          min-height: 360px;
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
      `,
        }}
      />
    </div>
  );
}
