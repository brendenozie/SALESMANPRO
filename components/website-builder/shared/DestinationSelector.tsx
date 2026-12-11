"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  MagnifyingGlassIcon,
  LinkIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XCircleIcon,
  ArrowTopRightOnSquareIcon,
  XMarkIcon,
  Squares2X2Icon,
  TagIcon,
  FolderIcon,
  DocumentTextIcon,
  GlobeAltIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/24/outline";
import { ContentDestination, DestinationValidationResult } from "@/types/website-builder";
import {
  getThemeDestinationProfile,
  resolveContentDestination,
  validateDestinationClient,
} from "@/lib/website-builder/destination-registry";

export interface DestinationCatalogItem {
  id: string;
  entityType: string;
  destinationType: ContentDestination["type"];
  title: string;
  subtitle?: string;
  description?: string;
  image?: string | null;
  price?: number | null;
  currency?: string | null;
  isAvailable?: boolean;
  isPublished?: boolean;
  approvalStatus?: string | null;
  slug?: string;
  resolvedPath?: string;
  resolvedUrl?: string;
}

export interface DestinationSelectorProps {
  /** Current structured destination */
  value?: ContentDestination | null;
  /** Legacy ctaLink fallback string */
  legacyUrl?: string | null;
  /** Callback when destination or resolved legacy URL changes */
  onChange: (
    destination: ContentDestination | null,
    resolvedLegacyUrl: string,
    selectedItem?: DestinationCatalogItem
  ) => void;
  /** Store ID for live tenant-isolated catalog & server validation */
  storeId?: string | null;
  /** Store slug for URL preview */
  storeSlug?: string | null;
  /** Active store category / variant / templateKey */
  category?: string | null;
  variant?: string | null;
  templateId?: string | null;
  /** Optional local items when creating a store before storeId exists */
  localCategories?: Array<{ id?: string; displayName?: string; name?: string }>;
  /** Allow multi-select for promo collections */
  allowMultiple?: boolean;
  /** Compact mode for narrow sidebars like WebsiteBuilderStudio */
  compact?: boolean;
  label?: string;
}

const DESTINATION_MODES: Array<{
  id: string;
  label: string;
  types: ContentDestination["type"][];
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "ENTITY",
    label: "Listing / Product / Service",
    types: ["LISTING", "PRODUCT", "SERVICE", "PROPERTY", "VEHICLE", "MENU_ITEM", "EVENT", "COURSE", "BOOKING", "PACKAGE", "BLOG", "PODCAST", "PROJECT", "DESTINATION"],
    icon: Squares2X2Icon,
  },
  { id: "CATEGORY", label: "Category", types: ["CATEGORY"], icon: TagIcon },
  { id: "COLLECTION", label: "Collection", types: ["COLLECTION"], icon: FolderIcon },
  { id: "STORE_PAGE", label: "Store Page", types: ["STORE_PAGE"], icon: DocumentTextIcon },
  { id: "CUSTOM_URL", label: "Custom URL", types: ["CUSTOM_URL"], icon: GlobeAltIcon },
];

export default function DestinationSelector({
  value,
  legacyUrl,
  onChange,
  storeId,
  storeSlug,
  category,
  variant,
  templateId,
  localCategories = [],
  allowMultiple = false,
  compact = false,
  label = "Click Destination",
}: DestinationSelectorProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<string>(() => {
    if (!value) return "ENTITY";
    if (value.type === "CATEGORY") return "CATEGORY";
    if (value.type === "COLLECTION") return "COLLECTION";
    if (value.type === "STORE_PAGE") return "STORE_PAGE";
    if (value.type === "CUSTOM_URL") return "CUSTOM_URL";
    return "ENTITY";
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [customUrlInput, setCustomUrlInput] = useState(value?.customUrl || legacyUrl || "");

  const [loading, setLoading] = useState(false);
  const [catalogItems, setCatalogItems] = useState<DestinationCatalogItem[]>([]);
  const [categories, setCategories] = useState<DestinationCatalogItem[]>([]);
  const [collections, setCollections] = useState<DestinationCatalogItem[]>([]);
  const [storePages, setStorePages] = useState<Array<{ id: string; slug: string; title: string; pageType: string; resolvedPath: string }>>([]);

  const [serverHealth, setServerHealth] = useState<DestinationValidationResult | null>(null);

  const profile = useMemo(
    () => getThemeDestinationProfile(category, variant, templateId),
    [category, variant, templateId]
  );

  const clientValidation = useMemo(
    () => validateDestinationClient(value, legacyUrl, templateId, category, variant),
    [value, legacyUrl, templateId, category, variant]
  );

  const resolvedPreview = useMemo(
    () =>
      resolveContentDestination({
        destination: value,
        legacyCtaLink: legacyUrl,
        category,
        variant,
        explicitTemplateId: templateId,
        tenantSlug: storeSlug,
      }),
    [value, legacyUrl, category, variant, templateId, storeSlug]
  );

  // Sync customUrl input when external value changes
  useEffect(() => {
    if (value?.type === "CUSTOM_URL" && value.customUrl !== undefined) {
      setCustomUrlInput(value.customUrl);
    } else if (!value && legacyUrl) {
      setCustomUrlInput(legacyUrl);
    }
  }, [value, legacyUrl]);

  // Server-side health check when storeId & structured destination exist
  useEffect(() => {
    let cancelled = false;
    if (!storeId || !value) {
      setServerHealth(null);
      return;
    }
    const validate = async () => {
      try {
        const res = await fetch(`/api/stores/${storeId}/destinations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            destination: value,
            templateKey: templateId || profile.templateId,
          }),
        });
        const json = await res.json();
        if (!cancelled && json?.success && json.data) {
          setServerHealth(json.data);
        }
      } catch {
        // Silent fallback to client validation
      }
    };
    validate();
    return () => {
      cancelled = true;
    };
  }, [storeId, value, templateId, profile.templateId]);

  const fetchCatalog = useCallback(async () => {
    if (!storeId) {
      // Fallback pages from theme profile during Store Creation
      setStorePages(
        [
          { id: "p-products", slug: "products", title: "All Listings / Catalog", pageType: "PRODUCT_LIST", resolvedPath: profile.listRoutes.PRODUCT_LIST },
          { id: "p-categories", slug: "categories", title: "Categories", pageType: "CATEGORY_LIST", resolvedPath: profile.listRoutes.CATEGORY_LIST },
          { id: "p-about", slug: "about", title: "About Us", pageType: "ABOUT", resolvedPath: profile.listRoutes.ABOUT },
          { id: "p-contact", slug: "contact", title: "Contact", pageType: "CONTACT", resolvedPath: profile.listRoutes.CONTACT },
        ]
      );
      setCategories(
        localCategories.map((c, idx) => ({
          id: c.id || `cat-${idx}`,
          entityType: "CATEGORY",
          destinationType: "CATEGORY",
          title: c.displayName || c.name || "Category",
          isAvailable: true,
        }))
      );
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (entityFilter !== "ALL") params.set("entityType", entityFilter);
      if (templateId) params.set("templateKey", templateId);
      const res = await fetch(`/api/stores/${storeId}/destinations?${params.toString()}`);
      const json = await res.json();
      if (json?.success && json.data) {
        setCatalogItems(json.data.items || []);
        setCategories(json.data.categories || []);
        setCollections(json.data.collections || []);
        setStorePages(json.data.storePages || []);
      }
    } catch (err) {
      console.error("Failed to fetch destination catalog:", err);
    } finally {
      setLoading(false);
    }
  }, [storeId, searchQuery, entityFilter, templateId, profile, localCategories]);

  useEffect(() => {
    if (isModalOpen) {
      fetchCatalog();
    }
  }, [isModalOpen, fetchCatalog]);

  const applyDestination = (dest: ContentDestination | null, selectedItem?: DestinationCatalogItem) => {
    const res = resolveContentDestination({
      destination: dest,
      category,
      variant,
      explicitTemplateId: templateId,
    });
    const stamped: ContentDestination | null = dest
      ? {
          ...dest,
          themeId: profile.templateId,
          resolvedPath: res.relativePath,
        }
      : null;
    onChange(stamped, dest ? res.relativePath : "", selectedItem);
  };

  const handleSelectEntity = (item: DestinationCatalogItem) => {
    if (allowMultiple && value?.entityIds) {
      const exists = value.entityIds.includes(item.id);
      const nextIds = exists
        ? value.entityIds.filter((id) => id !== item.id)
        : [...value.entityIds, item.id];
      applyDestination({
        type: item.destinationType,
        entityType: item.entityType,
        entityId: nextIds[0] || item.id,
        entityIds: nextIds,
        entityTitle: nextIds.length > 1 ? `${nextIds.length} items selected` : item.title,
        entityImage: item.image || undefined,
        entitySlug: item.slug,
      }, item);
      return;
    }

    applyDestination({
      type: item.destinationType,
      entityType: item.entityType,
      entityId: item.id,
      entityTitle: item.title,
      entityImage: item.image || undefined,
      entitySlug: item.slug,
    }, item);
    setIsModalOpen(false);
  };

  const handleSelectCategory = (cat: DestinationCatalogItem) => {
    applyDestination({
      type: "CATEGORY",
      entityType: "CATEGORY",
      categoryId: cat.id,
      categorySlug: cat.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      entityTitle: cat.title,
      entityImage: cat.image || undefined,
    });
    setIsModalOpen(false);
  };

  const handleSelectCollection = (col: DestinationCatalogItem) => {
    applyDestination({
      type: "COLLECTION",
      entityType: "COLLECTION",
      collectionId: col.id,
      entityId: col.id,
      entityTitle: col.title,
      entityImage: col.image || undefined,
    });
    setIsModalOpen(false);
  };

  const handleSelectPage = (page: { id: string; slug: string; title: string; pageType: string }) => {
    applyDestination({
      type: "STORE_PAGE",
      pageId: page.id,
      pageSlug: page.slug,
      pageType: page.pageType,
      entityTitle: page.title,
    });
    setIsModalOpen(false);
  };

  const handleApplyCustomUrl = () => {
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      applyDestination(null);
      return;
    }
    applyDestination({
      type: "CUSTOM_URL",
      customUrl: trimmed,
      entityTitle: trimmed,
      openInNewTab: /^https?:\/\//i.test(trimmed),
    });
    setIsModalOpen(false);
  };

  // Determine overall health display
  const effectiveValid = serverHealth ? serverHealth.valid : clientValidation.valid;
  const effectiveStatus = serverHealth ? serverHealth.status : clientValidation.status;
  const effectiveMessage = serverHealth ? serverHealth.message : clientValidation.label;
  const isError = !effectiveValid || ["LISTING_NOT_FOUND", "WRONG_TENANT", "INVALID_CUSTOM_URL", "MISSING_ENTITY_ID"].includes(effectiveStatus);
  const isWarning = effectiveValid && ["LEGACY_LINK_FALLBACK", "UNSUPPORTED_ENTITY_TYPE", "LISTING_UNPUBLISHED", "LISTING_UNAVAILABLE"].includes(effectiveStatus);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
          {label}
        </label>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
            isError
              ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800"
              : isWarning
                ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
          }`}
          title={effectiveMessage}
        >
          {isError ? (
            <XCircleIcon className="w-3 h-3" />
          ) : isWarning ? (
            <ExclamationTriangleIcon className="w-3 h-3" />
          ) : (
            <CheckCircleIcon className="w-3 h-3" />
          )}
          <span className="truncate max-w-[140px]">
            {isError ? "Needs Repair" : isWarning ? "Fallback" : "Valid"}
          </span>
        </span>
      </div>

      {/* Selected Destination Summary Card */}
      <div className="rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2.5 flex items-center justify-between gap-2 shadow-3xs">
        <div className="flex items-center gap-2.5 min-w-0">
          {value?.entityImage ? (
            <img
              src={value.entityImage}
              alt={value.entityTitle || "Destination"}
              className="w-9 h-9 rounded-lg object-cover border border-gray-200 dark:border-zinc-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <LinkIcon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
              {value?.entityTitle || (legacyUrl ? `Legacy: ${legacyUrl}` : `Theme Default (${profile.listRoutes.PRODUCT_LIST})`)}
            </div>
            <div className="text-[10px] text-gray-500 dark:text-zinc-400 font-mono truncate">
              {resolvedPreview.relativePath}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!compact && resolvedPreview.url && (
            <a
              href={resolvedPreview.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-zinc-800 transition"
              title="Preview resolved destination"
            >
              <ArrowTopRightOnSquareIcon className="w-4 h-4" />
            </a>
          )}
          {(value || legacyUrl) && (
            <button
              type="button"
              onClick={() => applyDestination(null)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition"
              title="Clear destination"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
              isError
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-indigo-600 hover:bg-indigo-700 text-white"
            }`}
          >
            {isError && <WrenchScrewdriverIcon className="w-3.5 h-3.5" />}
            {isError ? "Repair" : value ? "Change" : "Select"}
          </button>
        </div>
      </div>

      {/* Diagnostic Warning / Error Banner */}
      {(isError || (serverHealth?.warnings && serverHealth.warnings.length > 0)) && (
        <p className={`text-[10px] leading-snug ${isError ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
          {serverHealth?.message || clientValidation.warnings[0]}
          {serverHealth?.suggestedRepair ? ` — ${serverHealth.suggestedRepair}` : ""}
        </p>
      )}

      {/* Modal Picker */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-zinc-800">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  Select Content Destination
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                  Theme: <span className="font-mono font-semibold">{profile.templateId}</span> • Routes automatically resolve to your active theme&apos;s detail pages
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Tabs */}
            <div className="flex items-center gap-1.5 px-5 py-3 bg-gray-50 dark:bg-zinc-950/50 border-b border-gray-200 dark:border-zinc-800 overflow-x-auto">
              {DESTINATION_MODES.map((m) => {
                const Icon = m.icon;
                const active = activeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMode(m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                      active
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-white dark:bg-zinc-900 text-gray-600 dark:text-zinc-300 border border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto grow space-y-4">
              {activeMode === "ENTITY" && (
                <>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search products, services, properties, vehicles, events..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <select
                      value={entityFilter}
                      onChange={(e) => setEntityFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-gray-800 dark:text-zinc-200"
                    >
                      <option value="ALL">All Types</option>
                      <option value="MARKETPLACE_LISTING">Listings</option>
                      <option value="SERVICE">Services</option>
                      <option value="PROPERTY">Properties</option>
                      <option value="VEHICLE">Vehicles</option>
                      <option value="MENU_ITEM">Food & Menus</option>
                      <option value="EVENT">Events</option>
                      <option value="COURSE">Courses</option>
                      <option value="PACKAGE">Packages</option>
                      <option value="BLOG">Blog Articles</option>
                    </select>
                  </div>

                  {!storeId ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 text-xs text-gray-500 dark:text-zinc-400">
                      Save your store first to attach specific inventory listings, or choose a Store Page / Category / Custom URL now.
                    </div>
                  ) : loading ? (
                    <div className="py-12 text-center text-xs text-gray-500">Loading store inventory...</div>
                  ) : catalogItems.length === 0 ? (
                    <div className="py-12 text-center text-xs text-gray-500">
                      No matching items found in this store.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {catalogItems.map((item) => {
                        const isSelected =
                          value?.entityId === item.id ||
                          Boolean(value?.entityIds?.includes(item.id));
                        return (
                          <button
                            key={`${item.entityType}-${item.id}`}
                            type="button"
                            onClick={() => handleSelectEntity(item)}
                            className={`text-left p-3 rounded-xl border transition flex items-center gap-3 ${
                              isSelected
                                ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30"
                                : "border-gray-200 dark:border-zinc-800 hover:border-indigo-400 bg-white dark:bg-zinc-950/40"
                            }`}
                          >
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.title}
                                className="w-12 h-12 rounded-lg object-cover shrink-0 border border-gray-200 dark:border-zinc-700"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-gray-100 dark:bg-zinc-800 flex items-center justify-center text-gray-400 shrink-0 text-[10px] font-bold">
                                NO IMG
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                {item.title}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                  {item.entityType}
                                </span>
                                {item.price != null && (
                                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    {item.currency || "KES"} {Number(item.price).toLocaleString()}
                                  </span>
                                )}
                                {item.isAvailable === false && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
                                    Unavailable
                                  </span>
                                )}
                              </div>
                              {item.resolvedPath && (
                                <div className="text-[10px] text-gray-400 font-mono truncate mt-0.5">
                                  {item.resolvedPath}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {activeMode === "CATEGORY" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {categories.length === 0 ? (
                    <div className="col-span-2 py-10 text-center text-xs text-gray-500">
                      No categories configured for this store yet.
                    </div>
                  ) : (
                    categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleSelectCategory(cat)}
                        className="text-left p-3 rounded-xl border border-gray-200 dark:border-zinc-800 hover:border-indigo-500 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-bold text-gray-900 dark:text-white">{cat.title}</span>
                        <span className="text-[10px] font-mono text-gray-400 truncate max-w-[160px]">
                          {cat.resolvedPath || profile.listRoutes.PRODUCT_LIST}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {activeMode === "COLLECTION" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {collections.length === 0 ? (
                    <div className="col-span-2 py-10 text-center text-xs text-gray-500">
                      No collections found for this store.
                    </div>
                  ) : (
                    collections.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => handleSelectCollection(col)}
                        className="text-left p-3 rounded-xl border border-gray-200 dark:border-zinc-800 hover:border-indigo-500 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-bold text-gray-900 dark:text-white">{col.title}</span>
                        <span className="text-[10px] font-mono text-gray-400 truncate max-w-[160px]">
                          {col.resolvedPath}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {activeMode === "STORE_PAGE" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {storePages.map((page) => (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => handleSelectPage(page)}
                      className="text-left p-3 rounded-xl border border-gray-200 dark:border-zinc-800 hover:border-indigo-500 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-gray-900 dark:text-white">{page.title}</div>
                        <div className="text-[10px] text-gray-400">{page.pageType}</div>
                      </div>
                      <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                        {page.resolvedPath}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {activeMode === "CUSTOM_URL" && (
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300">
                    Enter Relative Store Path or External HTTPS URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customUrlInput}
                      onChange={(e) => setCustomUrlInput(e.target.value)}
                      placeholder="e.g., /products or https://example.com/promo"
                      className="flex-1 px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCustomUrl}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                    >
                      Apply URL
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
