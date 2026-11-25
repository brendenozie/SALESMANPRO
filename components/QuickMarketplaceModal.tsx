"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  XMarkIcon,
  ShoppingBagIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  PlusIcon,
  LinkIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import MediaUploadGateway, { UploadedMediaItem } from "@/components/media/MediaUploadGateway";
import DynamicCategoryAttributesForm, {
  ListingCompletenessBar,
} from "@/components/ghuba/seller/DynamicCategoryAttributesForm";
import { resolveCategoryAttributes } from "@/lib/marketplace/categoryAttributeRegistry";
import { IStoreCategory } from "@/types/typings";

interface QuickMarketplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  categories: IStoreCategory[];
  onListingCreated?: (listing: any) => void;
  onOpenDetailedForm?: (prefilledData: any) => void;
}

function formatKes(value: string | number): string {
  const num = typeof value === "number" ? value : parseFloat(value);
  if (!Number.isFinite(num)) return "KES 0";
  return `KES ${num.toLocaleString("en-KE")}`;
}

export default function QuickMarketplaceModal({
  isOpen,
  onClose,
  companyId,
  categories,
  onListingCreated,
  onOpenDetailedForm,
}: QuickMarketplaceModalProps) {
  const [name, setName] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [category, setCategory] = useState(categories[0]?.displayName || "General");
  const [productCategoryId, setProductCategoryId] = useState(categories[0]?.categoryId || "");
  const [subCategory, setSubCategory] = useState("");
  const [subCategoryName, setSubCategoryName] = useState("");
  const [brand, setBrand] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<UploadedMediaItem[]>([]);

  // Attached inventory product linking state
  const [attachedProduct, setAttachedProduct] = useState<any | null>(null);
  const [searchProductQuery, setSearchProductQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showProductSearch, setShowProductSearch] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successToast, setSuccessToast] = useState("");
  const [attributes, setAttributes] = useState<Record<string, any>>({});

  const titleInputRef = useRef<HTMLInputElement>(null);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeCategory =
    categories.find(
      (c) => c.displayName === category || (productCategoryId && c.categoryId === productCategoryId)
    ) || categories[0];
  const availableSubcategories =
    activeCategory?.subcategories || activeCategory?.category?.subcategories || [];
  const availableBrands =
    activeCategory?.allBrands || activeCategory?.category?.allBrands || [];

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage("");
    document.body.style.overflow = "hidden";
    const focusTimer = setTimeout(() => titleInputRef.current?.focus(), 120);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  const runProductSearch = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(
        `/api/admin/marketplace/link?action=SEARCH_CANDIDATES&q=${encodeURIComponent(query)}`
      );
      const data = await res.json();
      if (data.success) {
        setSearchResults(data.data || []);
      }
    } catch (err) {
      console.warn("Product search error:", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchInputChange = (query: string) => {
    setSearchProductQuery(query);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      runProductSearch(query);
    }, 250);
  };

  const handleSelectProduct = (product: any) => {
    setAttachedProduct(product);
    setShowProductSearch(false);
    if (!name.trim()) setName(product.name || "");
    if (!sellingPrice && product.sellingPrice !== undefined && product.sellingPrice !== null) {
      setSellingPrice(String(product.sellingPrice));
    }
    if (product.category) {
      setCategory(product.category);
      const match = categories.find((c) => c.displayName === product.category);
      if (match?.categoryId) setProductCategoryId(match.categoryId);
    }
    if (product.subCategory) setSubCategory(product.subCategory);
    if (product.subCategoryName) setSubCategoryName(product.subCategoryName);
    if (product.brand) setBrand(product.brand);
  };

  const handleCategorySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const sel = e.target.value;
    setCategory(sel);
    const m = categories.find((c) => c.displayName === sel);
    setProductCategoryId(m?.categoryId || "");
    setSubCategory("");
    setSubCategoryName("");
    setBrand("");
  };

  const handleSubCategorySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setSubCategory(val);
    const matchSub = availableSubcategories.find(
      (s: any) => (s.id || s.slug || s.name) === val || s.name === val
    );
    setSubCategoryName(matchSub?.name || val);
  };

  const resetForm = () => {
    setName("");
    setSellingPrice("");
    setSubCategory("");
    setSubCategoryName("");
    setBrand("");
    setDescription("");
    setImages([]);
    setAttachedProduct(null);
    setSearchProductQuery("");
    setSearchResults([]);
    setAttributes({});
  };

  const handleSave = async (status: "ACTIVE" | "DRAFT" = "ACTIVE", addAnother = false) => {
    if (!name.trim()) {
      setErrorMessage("Listing title is required.");
      titleInputRef.current?.focus();
      return;
    }

    const parsedPrice = parseFloat(sellingPrice) || 0;
    if (parsedPrice <= 0) {
      setErrorMessage("Please enter a valid customer selling price above KES 0.");
      return;
    }

    setIsSaving(true);
    setErrorMessage("");

    try {
      const payload = {
        name: name.trim(),
        sellingPrice: parsedPrice,
        finalPrice: parsedPrice,
        category,
        productCategoryId: productCategoryId || undefined,
        subCategory: subCategory || undefined,
        subCategoryName: subCategoryName.trim() || undefined,
        brand: brand.trim() || undefined,
        description: description.trim() || undefined,
        productId: attachedProduct?.id || undefined,
        images: images.map((img) => img.url),
        companyId,
        status,
        showOnGhuba: status === "ACTIVE",
        ...attributes,
        ...(Object.keys(attributes).length > 0 ? { categoryAttributes: attributes } : {}),
      };

      const res = await fetch("/api/admin/post-market-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to save marketplace listing");
      }

      onListingCreated?.(data.data);
      setSuccessToast(
        status === "DRAFT"
          ? `Saved "${name.trim()}" as draft.`
          : `Published "${name.trim()}" to Ghuba.`
      );
      setTimeout(() => setSuccessToast(""), 3000);

      if (addAnother) {
        resetForm();
        titleInputRef.current?.focus();
      } else {
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to save listing. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-marketplace-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#FAF9F6] dark:bg-[#0D121C] text-slate-950 dark:text-slate-50 border border-slate-300/90 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-white dark:bg-[#111622] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center flex-shrink-0">
              <ShoppingBagIcon className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="min-w-0">
              <h2
                id="quick-marketplace-modal-title"
                className="text-base sm:text-lg font-black tracking-tight text-slate-950 dark:text-white truncate"
              >
                Quick Marketplace Listing
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Publish a product card directly to Ghuba
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          {successToast && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
              <CheckCircleIcon className="w-4 h-4 flex-shrink-0" />
              <span>{successToast}</span>
            </div>
          )}

          {/* Inventory Product Linker */}
          <div className="p-4 rounded-xl bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800">
            {attachedProduct ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-900/60 text-[#EA580C] flex items-center justify-center flex-shrink-0">
                    <LinkIcon className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-950 dark:text-white">
                      Linked to Inventory Stock
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {attachedProduct.name} · SKU {attachedProduct.model || "N/A"} · Qty{" "}
                      {attachedProduct.quantity ?? 0}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedProduct(null)}
                  className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Unlink
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setShowProductSearch((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA580C] hover:text-[#C2410C] transition-colors cursor-pointer"
                >
                  <LinkIcon className="w-4 h-4 stroke-[2.2]" />
                  <span>
                    {showProductSearch
                      ? "Hide Inventory Lookup"
                      : "Link to an existing inventory product (optional)"}
                  </span>
                </button>

                {showProductSearch && (
                  <div className="mt-3 space-y-2.5">
                    <div className="relative">
                      <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchProductQuery}
                        onChange={(e) => handleSearchInputChange(e.target.value)}
                        placeholder="Search by item name, SKU, or barcode..."
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>

                    {isSearching && (
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Searching catalog...
                      </p>
                    )}

                    {searchResults.length > 0 && (
                      <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-[#FAF9F6] dark:bg-[#090D16]">
                        {searchResults.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSelectProduct(p)}
                            className="w-full px-3 py-2.5 hover:bg-orange-50/70 dark:hover:bg-slate-800/80 text-left flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer"
                          >
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {p.name}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                              {formatKes(p.sellingPrice || 0)} · {p.quantity ?? 0} in stock
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Core Listing Details */}
          <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                Listing Title <span className="text-[#EA580C]">*</span>
              </label>
              <input
                ref={titleInputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Modern Executive Mesh Chair, Nike Air Max 90"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Customer Price (KES) <span className="text-[#EA580C]">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-sm font-mono font-bold text-slate-950 dark:text-white tabular-nums focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Marketplace Category
                </label>
                <select
                  value={category}
                  onChange={handleCategorySelect}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                >
                  {categories.map((cat) => (
                    <option
                      key={cat.categoryId || cat.displayName || ""}
                      value={cat.displayName || ""}
                    >
                      {cat.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Subcategory{" "}
                  <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                {availableSubcategories.length > 0 ? (
                  <select
                    value={subCategory}
                    onChange={handleSubCategorySelect}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="">Select subcategory...</option>
                    {availableSubcategories.map((sub: any) => (
                      <option
                        key={sub.id || sub.slug || sub.name}
                        value={sub.id || sub.name}
                      >
                        {sub.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={subCategoryName}
                    onChange={(e) => {
                      setSubCategoryName(e.target.value);
                      setSubCategory(e.target.value);
                    }}
                    placeholder="e.g. Smart Watches, Laptops"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                  />
                )}
              </div>

              {!resolveCategoryAttributes(category, subCategoryName).some((a) => a.key === "make" || a.key === "brand") && (
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Brand <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  list="quick-market-brands-list"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Apple, Sony, Nike"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                />
                {availableBrands.length > 0 && (
                  <datalist id="quick-market-brands-list">
                    {availableBrands.map((b: string) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                )}
              </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                Short Description{" "}
                <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key specs, condition, delivery notes, or bundle details..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C] resize-none"
              />
            </div>
          </div>

          <DynamicCategoryAttributesForm
            category={category}
            subCategoryName={subCategoryName}
            values={{ ...attributes, brand: brand || attributes.brand || "" }}
            onChange={(key, val) => {
              setAttributes((prev) => ({ ...prev, [key]: val }));
              if (key === "make" || key === "brand") setBrand(String(val));
            }}
            mode="quick"
          />

          <ListingCompletenessBar
            name={name}
            category={category}
            subCategoryName={subCategoryName}
            description={description}
            price={sellingPrice}
            quantity={1}
            images={images}
            attributes={attributes}
          />

          {/* Product Photos */}
          <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111622] border border-slate-200/90 dark:border-slate-800">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
              Customer Product Photos
            </label>
            <MediaUploadGateway
              companyId={companyId}
              mediaType="image"
              maxFiles={4}
              onMediaChanged={setImages}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white dark:bg-[#111622] border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDetailedForm?.({
                name,
                sellingPrice: parseFloat(sellingPrice) || 0,
                category,
                productCategoryId,
                subCategory,
                subCategoryName,
                brand,
                description,
                productId: attachedProduct?.id,
              });
            }}
            className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-[#EA580C] dark:hover:text-[#EA580C] transition-colors text-left cursor-pointer"
          >
            Open Full Marketplace Form
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave("DRAFT", false)}
              className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-slate-950 dark:hover:border-slate-500 disabled:opacity-60 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
            >
              Save Draft
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave("ACTIVE", true)}
              className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-slate-950 dark:hover:border-slate-500 disabled:opacity-60 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Publish &amp; Add Another</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave("ACTIVE", false)}
              className="px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>Publishing...</span>
                </>
              ) : (
                <span>Publish Listing</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}