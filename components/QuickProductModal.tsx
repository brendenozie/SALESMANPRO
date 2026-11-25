"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  XMarkIcon,
  BoltIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  PlusIcon,
  TagIcon,
  CurrencyDollarIcon,
  Square3Stack3DIcon,
  PhotoIcon,
  CameraIcon,
  SparklesIcon,
  QrCodeIcon,
  BuildingStorefrontIcon,
} from "@heroicons/react/24/outline";
import MediaUploadGateway, { UploadedMediaItem } from "@/components/media/MediaUploadGateway";
import POSCameraBarcodeScannerModal from "@/components/pos/POSCameraBarcodeScannerModal";
import ManageSuppliersModal from "@/components/suppliers/ManageSuppliersModal";
import DynamicCategoryAttributesForm from "@/components/ghuba/seller/DynamicCategoryAttributesForm";
import { resolveCategoryAttributes } from "@/lib/marketplace/categoryAttributeRegistry";
import { IStoreCategory } from "@/types/typings";

interface QuickProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  categories: IStoreCategory[];
  initialSku?: string;
  onProductCreated?: (product: any) => void;
  onOpenDetailedForm?: (prefilledData: any) => void;
  onPrintLabel?: (product: any) => void;
}

export default function QuickProductModal({
  isOpen,
  onClose,
  companyId,
  categories,
  initialSku,
  onProductCreated,
  onOpenDetailedForm,
  onPrintLabel,
}: QuickProductModalProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState(categories[0]?.displayName || "General");
  const [productCategoryId, setProductCategoryId] = useState(categories[0]?.categoryId || "");
  const [subCategory, setSubCategory] = useState("");
  const [subCategoryName, setSubCategoryName] = useState("");
  const [brand, setBrand] = useState("");
  const [sellingPrice, setSellingPrice] = useState<string>("");
  const [costPrice, setCostPrice] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("1");
  const [sku, setSku] = useState("");
  const [publishToMarketplace, setPublishToMarketplace] = useState(false);
  const [images, setImages] = useState<UploadedMediaItem[]>([]);
  const [showMediaUpload, setShowMediaUpload] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [attributes, setAttributes] = useState<Record<string, any>>({});

  // Optional Supplier state
  const [supplierId, setSupplierId] = useState<string>("");
  const [supplierName, setSupplierName] = useState<string>("");
  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  const [showManageSuppliersModal, setShowManageSuppliersModal] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successToast, setSuccessToast] = useState("");
  const [lastCreatedProduct, setLastCreatedProduct] = useState<any | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const fetchSuppliers = async () => {
    if (!companyId) return;
    try {
      const res = await fetch(`/api/admin/suppliers?companyId=${encodeURIComponent(companyId)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setSuppliersList(data.data);
      }
    } catch {}
  };

  // Derive available subcategories and brands from currently selected category
  const activeCategory =
    categories.find((c) => c.displayName === category || c.categoryId === productCategoryId) ||
    categories[0];
  const availableSubcategories =
    activeCategory?.subcategories || activeCategory?.category?.subcategories || [];
  const availableBrands =
    activeCategory?.allBrands || activeCategory?.category?.allBrands || [];

  useEffect(() => {
    if (isOpen) {
      if (initialSku) {
        setSku(initialSku);
      }
      setTimeout(() => nameInputRef.current?.focus(), 150);
      setErrorMessage("");
      setLastCreatedProduct(null);
      fetchSuppliers();
    }
  }, [isOpen, initialSku, companyId]);

  const handleCategorySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedName = e.target.value;
    setCategory(selectedName);
    const match = categories.find((c) => c.displayName === selectedName);
    setProductCategoryId(match?.categoryId || "");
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

  const handleSave = async (addAnother = false) => {
    if (!name.trim()) {
      setErrorMessage("Product name is required.");
      nameInputRef.current?.focus();
      return;
    }

    const parsedSellingPrice = parseFloat(sellingPrice) || 0;
    if (parsedSellingPrice < 0) {
      setErrorMessage("Selling price cannot be negative.");
      return;
    }

    const parsedCostPrice = parseFloat(costPrice) || 0;
    const parsedQuantity = parseInt(quantity, 10) || 1;

    setIsSaving(true);
    setErrorMessage("");

    try {
      const payload = {
        name: name.trim(),
        category,
        productCategoryId: productCategoryId || undefined,
        subCategory: subCategory || undefined,
        subCategoryName: subCategoryName.trim() || undefined,
        brand: brand.trim() || undefined,
        supplierId: supplierId || undefined,
        supplierName: supplierName || undefined,
        sellingPrice: parsedSellingPrice,
        costPrice: parsedCostPrice,
        finalPrice: parsedSellingPrice,
        quantity: parsedQuantity,
        model: attributes.model || sku.trim() || undefined,
        publishToMarketplace,
        images: images.map((img) => img.url),
        companyId,
        ...attributes,
        ...(Object.keys(attributes).length > 0 ? { categoryAttributes: attributes } : {}),
      };

      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `quick_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const postUrl = companyId
        ? `/api/admin/post-product?companyId=${encodeURIComponent(companyId)}`
        : "/api/admin/post-product";

      const res = await fetch(postUrl, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to save product");
      }

      onProductCreated?.(data.data);
      setSuccessToast(`Saved "${name}"!`);
      setTimeout(() => setSuccessToast(""), 3000);

      if (addAnother) {
        // Reset fields but keep category & tax setting for rapid sequential entry
        setName("");
        setSubCategory("");
        setSubCategoryName("");
        setBrand("");
        setSupplierId("");
        setSupplierName("");
        setSellingPrice("");
        setCostPrice("");
        setQuantity("1");
        setSku("");
        setImages([]);
        setAttributes({});
        titleInputFocus();
      } else {
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to save product. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const titleInputFocus = () => {
    setTimeout(() => nameInputRef.current?.focus(), 100);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleSave(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onKeyDown={handleKeyDown}
    >
      <div className="bg-white dark:bg-gray-900 w-full max-w-xl rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-800 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gradient-to-r from-indigo-50/50 to-white dark:from-gray-900 dark:to-gray-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-200 dark:shadow-none">
              <BoltIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900 dark:text-white">Quick Add Product</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Add directly to inventory in seconds
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold rounded-xl">
              {errorMessage}
            </div>
          )}

          {successToast && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 text-xs font-semibold rounded-xl flex items-center gap-2">
              <CheckCircleIcon className="w-4 h-4" /> {successToast}
            </div>
          )}

          {/* Product Name */}
          <div>
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
              Product Name <span className="text-red-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ergonomic Office Chair, 128GB Flash Drive"
              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-gray-900 transition-all"
            />
          </div>

          {/* Category & SKU Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={handleCategorySelect}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 transition-all"
              >
                {categories.map((cat) => (
                  <option key={cat.categoryId || cat.displayName || ""} value={cat.displayName || ""}>
                    {cat.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                  SKU / Barcode <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const generated = `SKU-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
                    setSku(generated);
                  }}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 flex items-center gap-1"
                  title="Generate a unique random SKU for this item"
                >
                  <SparklesIcon className="w-3.5 h-3.5" />
                  Auto-Gen SKU
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g. SKU-1049 or scan code..."
                  className="w-full pl-3.5 pr-10 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 transition-all font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowCameraScanner(true)}
                  className="absolute right-2 p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                  title="Scan barcode with camera"
                >
                  <CameraIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Subcategory & Brand Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                Subcategory <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              {availableSubcategories.length > 0 ? (
                <select
                  value={subCategory}
                  onChange={handleSubCategorySelect}
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 transition-all"
                >
                  <option value="">Select subcategory...</option>
                  {availableSubcategories.map((sub: any) => (
                    <option key={sub.id || sub.slug || sub.name} value={sub.id || sub.name}>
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
                  placeholder="e.g. Sneakers, Audio, Accessories"
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 transition-all"
                />
              )}
            </div>

            {!resolveCategoryAttributes(category, subCategoryName).some((a) => a.key === "make" || a.key === "brand") && (
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                Brand <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                list="quick-product-brands-list"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Apple, Nike, Samsung"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 transition-all"
              />
              {availableBrands.length > 0 && (
                <datalist id="quick-product-brands-list">
                  {availableBrands.map((b: string) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              )}
            </div>
            )}
          </div>

          {/* Optional Supplier / Vendor */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                <BuildingStorefrontIcon className="w-3.5 h-3.5 text-indigo-500" />
                Supplier / Vendor <span className="text-gray-400 font-normal lowercase">(optional)</span>
              </label>
              <button
                type="button"
                onClick={() => setShowManageSuppliersModal(true)}
                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 flex items-center gap-1"
                title="Add or manage suppliers"
              >
                <PlusIcon className="w-3 h-3" /> Manage Suppliers
              </button>
            </div>
            <select
              value={supplierId}
              onChange={(e) => {
                const selectedId = e.target.value;
                setSupplierId(selectedId);
                const found = suppliersList.find((s) => s.id === selectedId);
                setSupplierName(found ? found.name : "");
              }}
              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 transition-all"
            >
              <option value="">No Supplier / General Sourcing</option>
              {suppliersList.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} {sup.contactName || sup.contactPerson ? `(${sup.contactName || sup.contactPerson})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Pricing & Stock Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                Selling Price
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-3.5 pr-8 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-indigo-600 dark:text-indigo-400 focus:ring-2 focus:ring-indigo-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                Cost Price <span className="text-gray-400 font-normal">(internal)</span>
              </label>
              <input
                type="number"
                step="any"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                Stock Quantity
              </label>
              <input
                type="number"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="1"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>
          </div>

          {publishToMarketplace && (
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
          )}

          {/* Optional Media Dropdown */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowMediaUpload(!showMediaUpload)}
              className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <PhotoIcon className="w-4 h-4" />
              {showMediaUpload ? "Hide Media Upload" : "+ Add Images / Photos (optional)"}
            </button>

            {showMediaUpload && (
              <div className="mt-3">
                <MediaUploadGateway
                  companyId={companyId}
                  mediaType="image"
                  maxFiles={5}
                  onMediaChanged={setImages}
                />
              </div>
            )}
          </div>

          {/* Direct Marketplace Publishing Checkbox */}
          <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <input
                id="quick-publish"
                type="checkbox"
                checked={publishToMarketplace}
                onChange={(e) => setPublishToMarketplace(e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 border-gray-300"
              />
              <label htmlFor="quick-publish" className="text-xs font-bold text-gray-800 dark:text-gray-200 cursor-pointer">
                Publish to Ghuba Marketplace immediately
              </label>
            </div>
            <span className="text-[10px] text-gray-400">Public visibility</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-gray-50 dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDetailedForm?.({
                name,
                category,
                productCategoryId,
                subCategory,
                subCategoryName,
                brand,
                sellingPrice: parseFloat(sellingPrice) || 0,
                costPrice: parseFloat(costPrice) || 0,
                quantity: parseInt(quantity, 10) || 1,
                model: sku,
              });
            }}
            className="text-xs font-semibold text-gray-500 hover:text-indigo-600 transition-colors"
          >
            Switch to Detailed Form →
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(true)}
              className="flex-1 sm:flex-initial px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-bold hover:bg-gray-100 dark:hover:bg-gray-700 transition-all flex items-center justify-center gap-1.5"
            >
              <PlusIcon className="w-4 h-4" /> Save & Add Another
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(false)}
              className="flex-1 sm:flex-initial px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-200 dark:shadow-none transition-all flex items-center justify-center gap-1.5"
            >
              {isSaving ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" /> Saving...
                </>
              ) : (
                "Save Product"
              )}
            </button>
          </div>
        </div>
      </div>

      {/* CAMERA SCANNER MODAL */}
      <POSCameraBarcodeScannerModal
        isOpen={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        onScan={(scanned) => {
          setSku(scanned);
          setShowCameraScanner(false);
        }}
      />

      {/* MANAGE SUPPLIERS MODAL */}
      <ManageSuppliersModal
        isOpen={showManageSuppliersModal}
        onClose={() => setShowManageSuppliersModal(false)}
        companyId={companyId}
        onSuppliersChanged={fetchSuppliers}
      />
    </div>
  );
}
