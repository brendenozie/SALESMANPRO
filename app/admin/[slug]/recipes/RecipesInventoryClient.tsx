"use client";

import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  BeakerIcon,
  CubeIcon,
  PlusIcon,
  TrashIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

interface Ingredient {
  id: string;
  name: string;
  category?: string | null;
  unit: string;
  currentStock: number;
  minStock: number;
  costPerUnit: number;
  supplierName?: string | null;
}

interface RecipeItem {
  id: string;
  marketplaceListingId: string;
  ingredientId: string;
  quantityRequired: number;
  unit: string;
  ingredient: Ingredient;
}

interface MenuItemOption {
  id: string;
  name: string;
  finalPrice: number;
  productId?: string | null;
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
  const [tab, setTab] = useState<"ingredients" | "recipes">("ingredients");
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Ingredient creation form
  const [ingName, setIngName] = useState("");
  const [ingUnit, setIngUnit] = useState("g");
  const [ingStock, setIngStock] = useState(0);
  const [ingMinStock, setIngMinStock] = useState(0);
  const [ingCost, setIngCost] = useState(0);

  // Recipe linking form
  const [selectedListingId, setSelectedListingId] = useState(menuItems[0]?.id || "");
  const [selectedIngId, setSelectedIngId] = useState("");
  const [qtyRequired, setQtyRequired] = useState(1);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ingRes, recRes] = await Promise.all([
        fetch(`/api/pos/restaurant/ingredients?companyId=${encodeURIComponent(companyId)}`),
        fetch(`/api/pos/restaurant/recipes?companyId=${encodeURIComponent(companyId)}`),
      ]);
      const ingJson = await ingRes.json();
      const recJson = await recRes.json();
      if (ingJson.success) {
        setIngredients(ingJson.data || []);
        if (!selectedIngId && ingJson.data?.[0]?.id) {
          setSelectedIngId(ingJson.data[0].id);
        }
      }
      if (recJson.success) setRecipes(recJson.data || []);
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
          unit: ingUnit,
          currentStock: Number(ingStock),
          minStock: Number(ingMinStock),
          costPerUnit: Number(ingCost),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to add ingredient");
      toast.success("Ingredient added");
      setIngName("");
      setIngStock(0);
      setIngMinStock(0);
      setIngCost(0);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAdjustStock = async (ingredientId: string, delta: number, changeType: "RESTOCK" | "WASTAGE") => {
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
    if (!selectedListingId || !selectedIngId) return;
    const menu = menuItems.find((m) => m.id === selectedListingId);
    try {
      const res = await fetch(`/api/pos/restaurant/recipes?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          marketplaceListingId: selectedListingId,
          productId: menu?.productId || null,
          ingredientId: selectedIngId,
          quantityRequired: Number(qtyRequired),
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

  const handleDeleteRecipeItem = async (recipeItemId: string) => {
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

  const activeDishRecipes = recipes.filter((r) => r.marketplaceListingId === selectedListingId);
  const activeDish = menuItems.find((m) => m.id === selectedListingId);
  const dishCost = activeDishRecipes.reduce(
    (sum, r) => sum + r.quantityRequired * (r.ingredient?.costPerUnit || 0),
    0
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 lg:p-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black flex items-center gap-3">
              <BeakerIcon className="w-8 h-8 text-emerald-500" />
              Recipes & Ingredient Inventory
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {companyName} — Bill of Materials (BOM) & automatic KDS stock deduction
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

        <div className="flex gap-2">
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
        </div>

        {tab === "ingredients" ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateIngredient}
              className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 h-fit"
            >
              <h2 className="font-black text-base">Add Ingredient</h2>
              <input
                required
                placeholder="Ingredient Name (e.g. Beef Patty)"
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Unit</label>
                  <select
                    value={ingUnit}
                    onChange={(e) => setIngUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="g">Grams (g)</option>
                    <option value="kg">Kilograms (kg)</option>
                    <option value="ml">Milliliters (ml)</option>
                    <option value="L">Liters (L)</option>
                    <option value="pcs">Pieces (pcs)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Cost / Unit ({currency})</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={ingCost}
                    onChange={(e) => setIngCost(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Opening Stock</label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={ingStock}
                    onChange={(e) => setIngStock(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Min Alert</label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={ingMinStock}
                    onChange={(e) => setIngMinStock(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center justify-center gap-2"
              >
                <PlusIcon className="w-4 h-4" /> Save Ingredient
              </button>
            </form>

            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {ingredients.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No ingredients configured yet.
                </div>
              ) : (
                ingredients.map((ing) => {
                  const low = ing.currentStock <= ing.minStock;
                  return (
                    <div key={ing.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">{ing.name}</span>
                          {low && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 font-bold flex items-center gap-1">
                              <ExclamationTriangleIcon className="w-3 h-3" /> Low Stock
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Stock: <strong>{ing.currentStock} {ing.unit}</strong> • Min: {ing.minStock} {ing.unit} • Cost: {currency} {ing.costPerUnit}/{ing.unit}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleAdjustStock(ing.id, 10, "RESTOCK")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/10 text-emerald-600 text-xs font-bold"
                        >
                          +10 {ing.unit}
                        </button>
                        <button
                          onClick={() => handleAdjustStock(ing.id, -1, "WASTAGE")}
                          className="px-3 py-1.5 rounded-lg bg-rose-600/10 text-rose-600 text-xs font-bold"
                        >
                          -1 Wastage
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddRecipeItem}
              className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 h-fit"
            >
              <h2 className="font-black text-base">Link Ingredient to Dish</h2>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Menu Dish</label>
                <select
                  value={selectedListingId}
                  onChange={(e) => setSelectedListingId(e.target.value)}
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
                  onChange={(e) => setSelectedIngId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} ({ing.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Quantity per Serving</label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={qtyRequired}
                  onChange={(e) => setQtyRequired(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!selectedListingId || !selectedIngId}
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-50"
              >
                Add to Dish Recipe
              </button>
            </form>

            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-black text-lg">{activeDish?.name || "Select a Dish"}</h3>
                  <p className="text-xs text-slate-500">
                    Selling Price: {currency} {(activeDish?.finalPrice || 0).toLocaleString()} • Estimated Food Cost:{" "}
                    <strong>{currency} {dishCost.toFixed(2)}</strong>
                  </p>
                </div>
              </div>

              {activeDishRecipes.length === 0 ? (
                <p className="text-sm text-slate-400 py-6 text-center">
                  No ingredients linked to this dish yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeDishRecipes.map((rec) => (
                    <div key={rec.id} className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-sm">{rec.ingredient?.name}</p>
                        <p className="text-xs text-slate-500">
                          {rec.quantityRequired} {rec.unit} per serving ({currency}{" "}
                          {(rec.quantityRequired * (rec.ingredient?.costPerUnit || 0)).toFixed(2)})
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteRecipeItem(rec.id)}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
