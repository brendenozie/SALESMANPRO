"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast, { Toaster } from "react-hot-toast";
import {
  MagnifyingGlassIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  CheckCircleIcon,
  TagIcon,
  CurrencyDollarIcon,
  GlobeAltIcon,
  BeakerIcon,
  ExclamationTriangleIcon,
  SparklesIcon,
  XMarkIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import { IStoreCategory } from "@/types/typings";

interface MenuOption {
  category: string;
  name: string;
  extraPrice: number;
}

export interface MenuProductItem {
  id: string;
  name: string;
  description: string;
  images: any[];
  productCategoryId: string;
  categoryName: string;
  costPrice: number;
  sellingPrice: number;
  finalPrice: number;
  discount: number;
  isAvailable: boolean;
  /** Null: made to order. A number: that many portions are left. */
  portions: number | null;
  isOnOffer: boolean;
  isFeatured: boolean;
  ingredients: string;
  option: MenuOption[];
  marketplaceListingId: string | null;
  isPublishedToMarketplace: boolean;
  recipeCount: number;
  hasOutOfStockIngredient: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

interface MenuClientProps {
  productsData: MenuProductItem[];
  categoriesData: IStoreCategory[];
  companyId: string;
  slug: string;
  currency?: string;
}

const SafeImage: React.FC<{ src: string; alt: string; className?: string }> = ({
  src,
  alt,
  className,
}) => {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-semibold ${className || ""}`}
      >
        No Image
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
      loading="lazy"
    />
  );
};

export default function MenuClient({
  productsData,
  categoriesData,
  companyId,
  slug,
  currency = "KES",
}: MenuClientProps) {
  const router = useRouter();
  const [products, setProducts] = useState<MenuProductItem[]>(productsData || []);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategoryFilter, setActiveCategoryFilter] = useState("All");
  const [availabilityFilter, setAvailabilityFilter] = useState<"ALL" | "AVAILABLE" | "UNAVAILABLE" | "PUBLISHED">("ALL");
  const [sortBy, setSortBy] = useState("name-asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuProductItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formCostPrice, setFormCostPrice] = useState("0");
  const [formSellingPrice, setFormSellingPrice] = useState("0");
  const [formDiscount, setFormDiscount] = useState("0");
  const [formImageUrl, setFormImageUrl] = useState("");
  const [formIsAvailable, setFormIsAvailable] = useState(true);
  const [formPortions, setFormPortions] = useState("");
  const [formIsOnOffer, setFormIsOnOffer] = useState(false);
  const [formPublishToMarketplace, setFormPublishToMarketplace] = useState(false);
  const [formOptions, setFormOptions] = useState<MenuOption[]>([]);

  const itemsPerPage = 12;

  const categoryOptions = useMemo(() => {
    return (categoriesData || []).map((c: any) => ({
      id: c.categoryId || c.id,
      name: c.displayName || c.category?.name || c.name || "Category",
    }));
  }, [categoriesData]);

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
      );
    }
    if (activeCategoryFilter !== "All") {
      list = list.filter((p) => p.productCategoryId === activeCategoryFilter);
    }
    if (availabilityFilter === "AVAILABLE") {
      list = list.filter((p) => p.isAvailable);
    } else if (availabilityFilter === "UNAVAILABLE") {
      list = list.filter((p) => !p.isAvailable);
    } else if (availabilityFilter === "PUBLISHED") {
      list = list.filter((p) => p.isPublishedToMarketplace);
    }

    list.sort((a, b) => {
      if (sortBy === "name-asc") return a.name.localeCompare(b.name);
      if (sortBy === "name-desc") return b.name.localeCompare(a.name);
      if (sortBy === "price-asc") return a.finalPrice - b.finalPrice;
      if (sortBy === "price-desc") return b.finalPrice - a.finalPrice;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
    return list;
  }, [products, searchTerm, activeCategoryFilter, availabilityFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage));
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const openCreateModal = () => {
    setEditingItem(null);
    setFormName("");
    setFormDescription("");
    setFormCategoryId(categoryOptions[0]?.id || "");
    setFormCostPrice("0");
    setFormSellingPrice("0");
    setFormDiscount("0");
    setFormImageUrl("");
    setFormIsAvailable(true);
    setFormPortions("");
    setFormIsOnOffer(false);
    setFormPublishToMarketplace(true);
    setFormOptions([]);
    setIsModalOpen(true);
  };

  const openEditModal = (item: MenuProductItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormDescription(item.description || "");
    setFormCategoryId(item.productCategoryId || categoryOptions[0]?.id || "");
    setFormCostPrice(String(item.costPrice || 0));
    setFormSellingPrice(String(item.sellingPrice || 0));
    setFormDiscount(String(item.discount || 0));
    const firstImg =
      item.images?.[0]?.url ?? (typeof item.images?.[0] === "string" ? item.images[0] : "");
    setFormImageUrl(firstImg || "");
    setFormIsAvailable(item.isAvailable);
    setFormPortions(item.portions === null ? "" : String(item.portions));
    setFormIsOnOffer(item.isOnOffer);
    setFormPublishToMarketplace(item.isPublishedToMarketplace);
    setFormOptions(Array.isArray(item.option) ? item.option : []);
    setIsModalOpen(true);
  };

  const addOptionRow = () => {
    setFormOptions((prev) => [...prev, { category: "Add-on", name: "", extraPrice: 0 }]);
  };

  const updateOptionRow = (idx: number, field: keyof MenuOption, value: string | number) => {
    setFormOptions((prev) =>
      prev.map((opt, i) => (i === idx ? { ...opt, [field]: value } : opt))
    );
  };

  const removeOptionRow = (idx: number) => {
    setFormOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return toast.error("Dish name is required");
    if (!formCategoryId) return toast.error("Please select a category");

    setIsActionLoading(true);
    const cleanOptions = formOptions
      .filter((o) => o.category.trim() && o.name.trim())
      .map((o) => ({
        category: o.category.trim(),
        name: o.name.trim(),
        extraPrice: Number(o.extraPrice) || 0,
      }));

    const payload = {
      name: formName.trim(),
      description: formDescription.trim(),
      productCategoryId: formCategoryId,
      costPrice: Number(formCostPrice) || 0,
      sellingPrice: Number(formSellingPrice) || 0,
      discount: Number(formDiscount) || 0,
      images: formImageUrl.trim() ? [formImageUrl.trim()] : [],
      isAvailable: formIsAvailable,
      trackStock: formPortions.trim() !== "",
      ...(formPortions.trim() !== "" ? { quantity: Math.max(0, Math.floor(Number(formPortions) || 0)) } : {}),
      isOnOffer: formIsOnOffer,
      option: cleanOptions,
      publishToMarketplace: formPublishToMarketplace,
    };

    try {
      const url = editingItem
        ? `/api/admin/products/${editingItem.id}?companyId=${encodeURIComponent(companyId)}`
        : `/api/admin/products?companyId=${encodeURIComponent(companyId)}`;
      const res = await fetch(url, {
        method: editingItem ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save dish");
      }
      if (json.data?.publishError) toast.error(json.message);
      else toast.success(editingItem ? "Dish updated" : "Dish created");
      setIsModalOpen(false);
      router.refresh();
      // Optimistically update local state
      const saved = json.data;
      const catName =
        categoryOptions.find((c) => c.id === formCategoryId)?.name || "Uncategorized";
      const mapped: MenuProductItem = {
        id: saved.id,
        name: saved.name,
        description: saved.description || "",
        images: Array.isArray(saved.images) ? saved.images : payload.images,
        productCategoryId: saved.productCategoryId || formCategoryId,
        categoryName: catName,
        costPrice: Number(saved.costPrice) || 0,
        sellingPrice: Number(saved.sellingPrice) || 0,
        finalPrice: Number(saved.finalPrice ?? saved.sellingPrice) || 0,
        discount: Number(saved.discount) || 0,
        isAvailable: Boolean(saved.isAvailable),
        portions: saved.trackStock === false ? null : Number(saved.quantity ?? 0),
        isOnOffer: Boolean(saved.isOnOffer),
        isFeatured: Boolean(saved.isFeatured),
        ingredients: saved.ingredients || "",
        option: Array.isArray(saved.option) ? saved.option : cleanOptions,
        marketplaceListingId: editingItem?.marketplaceListingId || null,
        isPublishedToMarketplace:
          (formPublishToMarketplace && !saved.publishError) || Boolean(editingItem?.isPublishedToMarketplace),
        recipeCount: editingItem?.recipeCount || 0,
        hasOutOfStockIngredient: editingItem?.hasOutOfStockIngredient || false,
        createdAt: saved.createdAt || new Date().toISOString(),
        updatedAt: saved.updatedAt || new Date().toISOString(),
      };
      setProducts((prev) =>
        editingItem ? prev.map((p) => (p.id === mapped.id ? mapped : p)) : [mapped, ...prev]
      );
    } catch (err: any) {
      toast.error(err.message || "Save failed");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleToggleField = async (
    item: MenuProductItem,
    field: "isAvailable" | "isOnOffer"
  ) => {
    setIsActionLoading(true);
    try {
      const nextVal = !item[field];
      const res = await fetch(
        `/api/admin/products/${item.id}?companyId=${encodeURIComponent(companyId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [field]: nextVal }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Update failed");
      setProducts((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, [field]: nextVal } : p))
      );
      toast.success(
        field === "isAvailable"
          ? nextVal
            ? "Marked available"
            : "Marked unavailable"
          : nextVal
            ? "Offer enabled"
            : "Offer removed"
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to update");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handlePublishToMarketplace = async (item: MenuProductItem) => {
    setIsActionLoading(true);
    try {
      const res = await fetch(
        `/api/admin/products/${item.id}?companyId=${encodeURIComponent(companyId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publishToMarketplace: true }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Publish failed");
      setProducts((prev) =>
        prev.map((p) =>
          p.id === item.id ? { ...p, isPublishedToMarketplace: true } : p
        )
      );
      toast.success(`"${item.name}" is now on your website`);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || "Publish failed");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteDish = async (item: MenuProductItem) => {
    if (!window.confirm(`Delete "${item.name}" from your catalog and menu?`)) return;
    setIsActionLoading(true);
    try {
      const res = await fetch(
        `/api/admin/products/${item.id}?companyId=${encodeURIComponent(companyId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Delete failed");
      setProducts((prev) => prev.filter((p) => p.id !== item.id));
      toast.success("Dish deleted");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete");
    } finally {
      setIsActionLoading(false);
    }
  };

  const totalDishes = products.length;
  const availableDishes = products.filter((p) => p.isAvailable).length;
  const publishedDishes = products.filter((p) => p.isPublishedToMarketplace).length;
  const dishesWithRecipes = products.filter((p) => p.recipeCount > 0).length;

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 transition-colors">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black flex items-center gap-2.5">
              <Squares2X2Icon className="w-8 h-8 text-rose-500" />
              Restaurant Menu &amp; Dish Catalog
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Manage dishes, variants &amp; add-ons, availability, and Marketplace publication from a single product catalog
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href={`/admin/${slug}/recipes`}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <BeakerIcon className="w-4 h-4 text-emerald-500" />
              Recipes &amp; Ingredients
            </Link>
            <button
              onClick={openCreateModal}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
            >
              <PlusIcon className="w-4 h-4" />
              Add Menu Dish
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-400">Total Menu Items</p>
            <p className="text-3xl font-black mt-1">{totalDishes}</p>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-400">Available to Order</p>
            <p className="text-3xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
              {availableDishes}
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-400">On the website</p>
            <p className="text-3xl font-black mt-1 text-indigo-600 dark:text-indigo-400">
              {publishedDishes}
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-400">Linked to Recipes</p>
            <p className="text-3xl font-black mt-1 text-amber-600 dark:text-amber-400">
              {dishesWithRecipes}
            </p>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row gap-3 items-center justify-between">
          <div className="relative w-full lg:max-w-md">
            <MagnifyingGlassIcon className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search dishes, categories, or descriptions..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 w-full lg:w-auto">
            <select
              value={availabilityFilter}
              onChange={(e) => {
                setAvailabilityFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">Available Only</option>
              <option value="UNAVAILABLE">Unavailable Only</option>
              <option value="PUBLISHED">Marketplace Published</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="name-asc">Name (A-Z)</option>
              <option value="name-desc">Name (Z-A)</option>
              <option value="price-asc">Price (Low to High)</option>
              <option value="price-desc">Price (High to Low)</option>
              <option value="date-desc">Newest First</option>
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setActiveCategoryFilter("All");
              setCurrentPage(1);
            }}
            className={`px-4 py-2 rounded-full text-xs font-bold transition ${
              activeCategoryFilter === "All"
                ? "bg-rose-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            All Categories
          </button>
          {categoryOptions.map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                setActiveCategoryFilter(cat.id);
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                activeCategoryFilter === cat.id
                  ? "bg-rose-600 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              <TagIcon className="w-3.5 h-3.5" />
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {paginatedProducts.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <p className="text-base font-bold text-slate-500 dark:text-slate-400">
              No menu items match your filters.
            </p>
            <button
              onClick={openCreateModal}
              className="mt-4 px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              + Add Your First Dish
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {paginatedProducts.map((product) => {
              const imgUrl =
                product.images?.[0]?.url ??
                (typeof product.images?.[0] === "string" ? product.images[0] : "");
              return (
                <div
                  key={product.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="relative h-44 w-full bg-slate-100 dark:bg-slate-800">
                    <SafeImage
                      src={imgUrl}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      {!product.isAvailable && (
                        <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                          Unavailable
                        </span>
                      )}
                      {product.hasOutOfStockIngredient && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center gap-1">
                          <ExclamationTriangleIcon className="w-3 h-3" /> Missing Ingredient
                        </span>
                      )}
                    </div>
                    {product.isOnOffer && (
                      <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-amber-400 text-slate-900 text-[10px] font-bold">
                        On Offer
                      </span>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-black text-base leading-snug">{product.name}</h3>
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          {currency} {product.finalPrice.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {product.categoryName}
                      </p>
                      {product.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                          {product.description}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {product.option.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                            {product.option.length} Modifier{product.option.length > 1 ? "s" : ""}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                          {product.recipeCount > 0
                            ? `${product.recipeCount} Recipe Ing.`
                            : "No Recipe"}
                        </span>
                        {product.isPublishedToMarketplace && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                            On the website
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                      <button
                        disabled={isActionLoading}
                        onClick={() => handleToggleField(product, "isAvailable")}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold ${
                          product.isAvailable
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {product.isAvailable ? "Available" : "Enable"}
                      </button>
                      {!product.isPublishedToMarketplace && (
                        <button
                          disabled={isActionLoading}
                          onClick={() => handlePublishToMarketplace(product)}
                          className="py-1.5 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center gap-1"
                          title="Show on the website and Ghuba"
                        >
                          <GlobeAltIcon className="w-3.5 h-3.5" /> Publish
                        </button>
                      )}
                      <button
                        disabled={isActionLoading}
                        onClick={() => openEditModal(product)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                        title="Edit Dish"
                      >
                        <PencilIcon className="w-4 h-4" />
                      </button>
                      <button
                        disabled={isActionLoading}
                        onClick={() => handleDeleteDish(product)}
                        className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                        title="Delete Dish"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-3 pt-4">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs font-bold text-slate-500">
              Page {currentPage} of {totalPages}
            </span>
            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Create / Edit Dish Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-xl font-black">
                {editingItem ? `Edit Dish: ${editingItem.name}` : "Create New Menu Dish"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDish} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-500">Dish Name *</label>
                  <input
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Chicken Burger"
                    className="w-full mt-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500">Menu Category *</label>
                  <select
                    required
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="">Select category...</option>
                    {categoryOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500">Description</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Short description for customers..."
                  className="w-full mt-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500">
                    Selling Price ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={formSellingPrice}
                    onChange={(e) => setFormSellingPrice(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500">
                    Est. Cost ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formCostPrice}
                    onChange={(e) => setFormCostPrice(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500">Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formDiscount}
                    onChange={(e) => setFormDiscount(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500">Image URL</label>
                <input
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full mt-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              {/* Variants & Modifiers */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black">Variants &amp; Add-on Modifiers</p>
                    <p className="text-[11px] text-slate-500">
                      e.g. Portion: Large (+100), Add-on: Extra Cheese (+50)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addOptionRow}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold"
                  >
                    + Add Option
                  </button>
                </div>
                {formOptions.map((opt, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      placeholder="Group (e.g. Add-on)"
                      value={opt.category}
                      onChange={(e) => updateOptionRow(idx, "category", e.target.value)}
                      className="col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      placeholder="Option (e.g. Extra Cheese)"
                      value={opt.name}
                      onChange={(e) => updateOptionRow(idx, "name", e.target.value)}
                      className="col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="+Price"
                      value={opt.extraPrice}
                      onChange={(e) =>
                        updateOptionRow(idx, "extraPrice", Number(e.target.value) || 0)
                      }
                      className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeOptionRow(idx)}
                      className="col-span-1 text-rose-500 flex justify-center"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Flags */}
              <label className="block text-sm font-semibold">
                Portions left (leave empty if you cook it to order)
                <input type="number" min={0} value={formPortions} onChange={(e) => setFormPortions(e.target.value)} placeholder="Made to order" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                {formPortions.trim() !== "" && <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">It shows as sold out when these run out.</span>}
              </label>
              <div className="flex flex-wrap gap-5 pt-1 text-xs font-bold">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsAvailable}
                    onChange={(e) => setFormIsAvailable(e.target.checked)}
                    className="rounded text-rose-600"
                  />
                  Available for Ordering
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsOnOffer}
                    onChange={(e) => setFormIsOnOffer(e.target.checked)}
                    className="rounded text-rose-600"
                  />
                  Mark as On Offer
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formPublishToMarketplace}
                    onChange={(e) => setFormPublishToMarketplace(e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  Show on my website and Ghuba
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {isActionLoading ? "Saving..." : editingItem ? "Save Changes" : "Create Dish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
