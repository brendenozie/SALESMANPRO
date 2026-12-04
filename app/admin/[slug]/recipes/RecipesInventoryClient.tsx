"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import {
  BeakerIcon,
  CubeIcon,
  PlusIcon,
  TrashIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ClockIcon,
  PencilIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

const MASS_TO_G: Record<string, number> = { mg: 0.001, g: 1, kg: 1000 };
const VOL_TO_ML: Record<string, number> = { ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 240 };

function convertUnitQty(qty: number, fromUnit?: string | null, toUnit?: string | null): number {
  const amount = Number(qty) || 0;
  if (!fromUnit || !toUnit) return amount;
  const f = fromUnit.trim().toLowerCase();
  const t = toUnit.trim().toLowerCase();
  if (f === t) return amount;
  if (f in MASS_TO_G && t in MASS_TO_G) return (amount * MASS_TO_G[f]) / MASS_TO_G[t];
  if (f in VOL_TO_ML && t in VOL_TO_ML) return (amount * VOL_TO_ML[f]) / VOL_TO_ML[t];
  return amount;
}

interface Ingredient {
  id: string;
  name: string;
  category?: string | null;
  unit: string;
  currentStock: number;
  minStock: number;
  costPerUnit: number;
  supplierName?: string | null;
  storageLocation?: string | null;
  expiryDate?: string | null;
}

interface RecipeItem {
  id: string;
  marketplaceListingId?: string | null;
  productId?: string | null;
  ingredientId: string;
  quantityRequired: number;
  unit: string;
  ingredient: Ingredient;
}

interface StockLogItem {
  id: string;
  ingredientId: string;
  changeType: string;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  reason?: string | null;
  staffName?: string | null;
  createdAt: string;
  ingredient?: { id: string; name: string; unit: string };
}

interface MenuItemOption {
  id: string;
  name: string;
  finalPrice: number;
  productId?: string | null;
  marketplaceListingId?: string | null;
}

export default function RecipesInventoryClient({
  companyId,
  companyName,
  currency,
  menuItems,
}: {
  companyId: string;
  companyName: string;
  currency: string;
  menuItems: MenuItemOption[];
}) {
  const [tab, setTab] = useState<"ingredients" | "recipes" | "logs">("ingredients");
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Ingredient creation form
  const [ingName, setIngName] = useState("");
  const [ingCategory, setIngCategory] = useState("General");
  const [ingUnit, setIngUnit] = useState("g");
  const [ingStock, setIngStock] = useState(0);
  const [ingMinStock, setIngMinStock] = useState(0);
  const [ingCost, setIngCost] = useState(0);
  const [ingSupplier, setIngSupplier] = useState("");
  const [ingExpiry, setIngExpiry] = useState("");

  // Edit Ingredient Modal
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [editName, setEditName] = useState("");
  const [editUnit, setEditUnit] = useState("g");
  const [editMinStock, setEditMinStock] = useState(0);
  const [editCost, setEditCost] = useState(0);
  const [editSupplier, setEditSupplier] = useState("");
  const [editExpiry, setEditExpiry] = useState("");

  // Recipe linking form
  const [selectedDishId, setSelectedDishId] = useState(menuItems[0]?.id || "");
  const [selectedIngId, setSelectedIngId] = useState("");
  const [qtyRequired, setQtyRequired] = useState(1);
  const [recipeUnit, setRecipeUnit] = useState("g");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ingRes, recRes, logRes] = await Promise.all([
        fetch(`/api/pos/restaurant/ingredients?companyId=${encodeURIComponent(companyId)}`),
        fetch(`/api/pos/restaurant/recipes?companyId=${encodeURIComponent(companyId)}`),
        fetch(`/api/pos/restaurant/ingredients?companyId=${encodeURIComponent(companyId)}&logs=true`),
      ]);
      const [ingJson, recJson, logJson] = await Promise.all([
        ingRes.json(),
        recRes.json(),
        logRes.json(),
      ]);
      if (ingJson.success) {
        const list: Ingredient[] = ingJson.data || [];
        setIngredients(list);
        if (!selectedIngId && list[0]?.id) {
          setSelectedIngId(list[0].id);
          setRecipeUnit(list[0].unit || "g");
        }
      }
      if (recJson.success) setRecipes(recJson.data || []);
      if (logJson.success) setStockLogs(logJson.data || []);
    } catch {
      toast.error("Failed to load kitchen inventory");
    } finally {
      setLoading(false);
    }
  }, [companyId, selectedIngId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/pos/restaurant/ingredients?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          name: ingName,
          category: ingCategory,
          unit: ingUnit,
          currentStock: Number(ingStock),
          minStock: Number(ingMinStock),
          costPerUnit: Number(ingCost),
          supplierName: ingSupplier || undefined,
          expiryDate: ingExpiry || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to add ingredient");
      toast.success("Ingredient added");
      setIngName("");
      setIngStock(0);
      setIngMinStock(0);
      setIngCost(0);
      setIngSupplier("");
      setIngExpiry("");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const openEditIngredient = (ing: Ingredient) => {
    setEditingIng(ing);
    setEditName(ing.name);
    setEditUnit(ing.unit);
    setEditMinStock(ing.minStock);
    setEditCost(ing.costPerUnit);
    setEditSupplier(ing.supplierName || "");
    setEditExpiry(ing.expiryDate ? new Date(ing.expiryDate).toISOString().slice(0, 10) : "");
  };

  const handleSaveEditIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIng) return;
    try {
      const res = await fetch(`/api/pos/restaurant/ingredients?companyId=${encodeURIComponent(companyId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          ingredientId: editingIng.id,
          name: editName,
          unit: editUnit,
          minStock: Number(editMinStock),
          costPerUnit: Number(editCost),
          supplierName: editSupplier || null,
          expiryDate: editExpiry || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to update ingredient");
      toast.success("Ingredient updated");
      setEditingIng(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAdjustStock = async (
    ingredientId: string,
    delta: number,
    changeType: "RESTOCK" | "WASTAGE"
  ) => {
    try {
      const res = await fetch(`/api/pos/restaurant/ingredients?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, ingredientId, delta, changeType }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Adjustment failed");
      toast.success("Stock updated");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAddRecipeItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDishId || !selectedIngId) return;
    const dish = menuItems.find((m) => m.id === selectedDishId);
    try {
      const res = await fetch(`/api/pos/restaurant/recipes?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          productId: dish?.productId || null,
          marketplaceListingId: dish?.marketplaceListingId || null,
          ingredientId: selectedIngId,
          quantityRequired: Number(qtyRequired),
          unit: recipeUnit,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to save recipe");
      toast.success("Recipe ingredient linked");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRemoveRecipeItem = async (recipeItemId: string) => {
    try {
      const res = await fetch(
        `/api/pos/restaurant/recipes?companyId=${encodeURIComponent(companyId)}&recipeItemId=${encodeURIComponent(recipeItemId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Delete failed");
      toast.success("Removed from recipe");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const selectedDish = menuItems.find((m) => m.id === selectedDishId);
  const activeDishRecipes = useMemo(() => {
    if (!selectedDish) return [];
    return recipes.filter(
      (r) =>
        (selectedDish.productId && r.productId === selectedDish.productId) ||
        (selectedDish.marketplaceListingId && r.marketplaceListingId === selectedDish.marketplaceListingId)
    );
  }, [recipes, selectedDish]);

  const dishCost = activeDishRecipes.reduce((acc, r) => {
    const converted = convertUnitQty(r.quantityRequired, r.unit, r.ingredient?.unit);
    return acc + converted * (r.ingredient?.costPerUnit || 0);
  }, 0);

  const sellingPrice = selectedDish?.finalPrice || 0;
  const grossMarginPct =
    sellingPrice > 0 ? Math.round(((sellingPrice - dishCost) / sellingPrice) * 100) : 0;

  const totalValuation = ingredients.reduce(
    (sum, i) => sum + (i.currentStock || 0) * (i.costPerUnit || 0),
    0
  );
  const lowOrOutCount = ingredients.filter(
    (i) => i.currentStock <= 0 || (i.minStock > 0 && i.currentStock <= i.minStock)
  ).length;
  const expiringCount = ingredients.filter(
    (i) => i.expiryDate && new Date(i.expiryDate).getTime() <= Date.now() + 7 * 86400000
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 lg:p-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black flex items-center gap-3">
              <BeakerIcon className="w-8 h-8 text-emerald-500" />
              Recipes &amp; Ingredient Inventory
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {companyName} — Bill of Materials (BOM), unit-converted costing, expiry tracking &amp; stock logs
            </p>
          </div>
          <button
            onClick={loadAll}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-2 self-start"
          >
            <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold uppercase text-slate-400">Ingredients</p>
            <p className="text-2xl font-black mt-1">{ingredients.length}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold uppercase text-slate-400">Low / Out of Stock</p>
            <p className="text-2xl font-black mt-1 text-rose-600 dark:text-rose-400">{lowOrOutCount}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold uppercase text-slate-400">Expiring (7d)</p>
            <p className="text-2xl font-black mt-1 text-amber-600 dark:text-amber-400">{expiringCount}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold uppercase text-slate-400">Inventory Value</p>
            <p className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
              {currency} {totalValuation.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab("ingredients")}
            className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 ${
              tab === "ingredients"
                ? "bg-emerald-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <CubeIcon className="w-4 h-4" /> Ingredients ({ingredients.length})
          </button>
          <button
            onClick={() => setTab("recipes")}
            className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 ${
              tab === "recipes"
                ? "bg-emerald-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <BeakerIcon className="w-4 h-4" /> Dish Recipes (BOM)
          </button>
          <button
            onClick={() => setTab("logs")}
            className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 ${
              tab === "logs"
                ? "bg-emerald-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <ClockIcon className="w-4 h-4" /> Stock Movements ({stockLogs.length})
          </button>
        </div>

        {tab === "ingredients" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateIngredient}
              className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 h-fit"
            >
              <h2 className="font-black text-base">Add Ingredient</h2>
              <input
                required
                placeholder="Ingredient Name (e.g. Chicken Breast)"
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Category</label>
                  <input
                    value={ingCategory}
                    onChange={(e) => setIngCategory(e.target.value)}
                    placeholder="Produce, Meat..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Stock Unit</label>
                  <select
                    value={ingUnit}
                    onChange={(e) => setIngUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="g">g (grams)</option>
                    <option value="kg">kg (kilograms)</option>
                    <option value="ml">ml (milliliters)</option>
                    <option value="L">L (liters)</option>
                    <option value="pcs">pcs (pieces)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Opening Stock</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ingStock}
                    onChange={(e) => setIngStock(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Min Alert</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ingMinStock}
                    onChange={(e) => setIngMinStock(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Cost/{ingUnit}</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ingCost}
                    onChange={(e) => setIngCost(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Supplier</label>
                  <input
                    value={ingSupplier}
                    onChange={(e) => setIngSupplier(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Expiry Date</label>
                  <input
                    type="date"
                    value={ingExpiry}
                    onChange={(e) => setIngExpiry(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2"
              >
                <PlusIcon className="w-4 h-4" /> Save Ingredient
              </button>
            </form>

            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {ingredients.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No ingredients added yet.
                </div>
              ) : (
                ingredients.map((ing) => {
                  const isLow = ing.currentStock <= ing.minStock;
                  const isExpiring =
                    ing.expiryDate &&
                    new Date(ing.expiryDate).getTime() <= Date.now() + 7 * 86400000;
                  return (
                    <div
                      key={ing.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm">{ing.name}</span>
                          {ing.category && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                              {ing.category}
                            </span>
                          )}
                          {isLow && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-black flex items-center gap-1">
                              <ExclamationTriangleIcon className="w-3 h-3" /> Low Stock
                            </span>
                          )}
                          {isExpiring && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-black">
                              Expiring Soon
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Min: {ing.minStock} {ing.unit} · Cost: {currency}{" "}
                          {ing.costPerUnit}/{ing.unit}
                          {ing.supplierName ? ` · Supplier: ${ing.supplierName}` : ""}
                          {ing.expiryDate
                            ? ` · Exp: ${new Date(ing.expiryDate).toLocaleDateString()}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-base tabular-nums mr-1">
                          {ing.currentStock} {ing.unit}
                        </span>
                        <button
                          onClick={() => handleAdjustStock(ing.id, 10, "RESTOCK")}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-500/20"
                        >
                          +10
                        </button>
                        <button
                          onClick={() => handleAdjustStock(ing.id, -1, "WASTAGE")}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-500/20"
                        >
                          -1 Waste
                        </button>
                        <button
                          onClick={() => openEditIngredient(ing)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                          title="Edit Ingredient"
                        >
                          <PencilIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === "recipes" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddRecipeItem}
              className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 h-fit"
            >
              <h2 className="font-black text-base">Link Ingredient to Dish</h2>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Menu Dish / Product</label>
                <select
                  value={selectedDishId}
                  onChange={(e) => setSelectedDishId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({currency} {m.finalPrice})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Ingredient</label>
                <select
                  value={selectedIngId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedIngId(id);
                    const found = ingredients.find((i) => i.id === id);
                    if (found?.unit) setRecipeUnit(found.unit);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} (stock in {i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Quantity</label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={qtyRequired}
                    onChange={(e) => setQtyRequired(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Recipe Unit</label>
                  <select
                    value={recipeUnit}
                    onChange={(e) => setRecipeUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="g">g</option>
                    <option value="kg">kg</option>
                    <option value="ml">ml</option>
                    <option value="L">L</option>
                    <option value="tsp">tsp</option>
                    <option value="tbsp">tbsp</option>
                    <option value="cup">cup</option>
                    <option value="pcs">pcs</option>
                    <option value="slice">slice</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs"
              >
                Save Recipe Line
              </button>
            </form>

            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-black text-lg">
                    {selectedDish?.name || "Select a Dish"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Selling Price: {currency} {sellingPrice.toLocaleString()} · Estimated Food Cost:{" "}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {currency} {dishCost.toFixed(2)}
                    </span>{" "}
                    · Gross Margin:{" "}
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">
                      {grossMarginPct}%
                    </span>
                  </p>
                </div>
              </div>

              {activeDishRecipes.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No ingredients linked to this dish yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeDishRecipes.map((rec) => {
                    const convertedQty = convertUnitQty(
                      rec.quantityRequired,
                      rec.unit,
                      rec.ingredient?.unit
                    );
                    const lineCost = convertedQty * (rec.ingredient?.costPerUnit || 0);
                    return (
                      <div key={rec.id} className="py-3 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-sm">{rec.ingredient?.name}</p>
                          <p className="text-xs text-slate-500">
                            Uses {rec.quantityRequired} {rec.unit} per serving (={convertedQty.toFixed(3)}{" "}
                            {rec.ingredient?.unit}) · Est. {currency} {lineCost.toFixed(2)}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRemoveRecipeItem(rec.id)}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "logs" && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="font-black text-base mb-4">Stock Movement History</h3>
            {stockLogs.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No stock movements recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 uppercase border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Ingredient</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Delta</th>
                      <th className="py-2 pr-4">Before → After</th>
                      <th className="py-2 pr-4">Reason</th>
                      <th className="py-2">Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stockLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 font-bold">{log.ingredient?.name || "—"}</td>
                        <td className="py-2.5 pr-4">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-bold">
                            {log.changeType}
                          </span>
                        </td>
                        <td
                          className={`py-2.5 pr-4 font-black ${
                            log.quantityDelta >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {log.quantityDelta >= 0 ? `+${log.quantityDelta}` : log.quantityDelta}{" "}
                          {log.ingredient?.unit || ""}
                        </td>
                        <td className="py-2.5 pr-4">
                          {log.stockBefore} → {log.stockAfter}
                        </td>
                        <td className="py-2.5 pr-4">{log.reason || "—"}</td>
                        <td className="py-2.5">{log.staffName || "System"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Ingredient Modal */}
      {editingIng && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-lg">Edit Ingredient</h3>
              <button onClick={() => setEditingIng(null)} className="p-1 rounded-lg">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditIngredient} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-500">Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-slate-500">Unit</label>
                  <select
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="g">g</option>
                    <option value="kg">kg</option>
                    <option value="ml">ml</option>
                    <option value="L">L</option>
                    <option value="pcs">pcs</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500">Min Alert</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editMinStock}
                    onChange={(e) => setEditMinStock(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500">Cost/{editUnit}</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editCost}
                    onChange={(e) => setEditCost(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500">Supplier</label>
                  <input
                    value={editSupplier}
                    onChange={(e) => setEditSupplier(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500">Expiry Date</label>
                  <input
                    type="date"
                    value={editExpiry}
                    onChange={(e) => setEditExpiry(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingIng(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
