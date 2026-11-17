"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CubeIcon,
  PlusCircleIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";

interface InventoryRow {
  id: string;
  productId: string;
  name: string;
  sku: string;
  category: string;
  stock: number;
  minStock: number;
  status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  costPrice: number;
  sellingPrice: number;
  lastUpdated: string;
}

export default function InventoryClient({
  companyId,
}: {
  companyId: string;
  slug: string;
}) {
  const [items, setItems] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

    const [isAddOpen, setIsAddOpen] = useState(false);
    const [newItem, setNewItem] = useState({
      name: "",
      sku: "",
      stock: 20,
      minStock: 10,
      costPrice: 0,
      sellingPrice: 0,
    });

    const [restockItem, setRestockItem] = useState<InventoryRow | null>(null);
    const [restockQty, setRestockQty] = useState(10);

    const fetchInventory = useCallback(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ companyId, status: statusFilter });
        if (search) params.set("search", search);
        const res = await fetch(`/api/admin/health-inventory?${params.toString()}`, {
          credentials: "include",
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || json.error || "Failed to load inventory");
        }
        setItems(Array.isArray(json.data) ? json.data : []);
      } catch (e: any) {
        setError(e.message || "Error fetching inventory");
      } finally {
        setLoading(false);
      }
    }, [companyId, search, statusFilter]);

        useEffect(() => {
          const t = setTimeout(() => {
            fetchInventory();
          }, 250);
          return () => clearTimeout(t);
        }, [fetchInventory]);

        const handleCreate = async (e: React.FormEvent) => {
          e.preventDefault();
          try {
            const res = await fetch("/api/admin/health-inventory", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...newItem, companyId }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
              throw new Error(json.message || "Failed to create item");
            }
            setIsAddOpen(false);
            setNewItem({ name: "", sku: "", stock: 20, minStock: 10, costPrice: 0, sellingPrice: 0 });
            fetchInventory();
          } catch (e: any) {
            setError(e.message);
          }
        };

          const handleRestock = async (e: React.FormEvent) => {
            e.preventDefault();
            if (!restockItem) return;
            try {
              const res = await fetch("/api/admin/health-inventory", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: restockItem.id,
                  companyId,
                  quantityDelta: restockQty,
                }),
              });
              const json = await res.json();
              if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to restock item");
              }
              setRestockItem(null);
              setRestockQty(10);
              fetchInventory();
            } catch (e: any) {
              setError(e.message);
            }
          };

          const lowStockCount = items.filter((i) => i.status !== "IN_STOCK").length;

          return (
              <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 md:p-8">
                <div className="max-w-7xl mx-auto">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                    <div className="flex items-center gap-3">
                      <CubeIcon className="w-8 h-8 text-teal-600" />
                      <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                          Medical & Pharmacy Inventory
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          Real-time stock levels, reorder alerts, and medical supply restocking.
                        </p>
                      </div>
                    </div>

                          <button
                            onClick={() => setIsAddOpen(true)}
                            className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl shadow transition"
                          >
                            <PlusCircleIcon className="w-5 h-5" /> Add Medical Supply
                          </button>
                        </div>

                        {lowStockCount > 0 && (
                          <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-2 text-sm">
                            <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 shrink-0" />
                            <span>
                              <strong>{lowStockCount}</strong> item(s) are low or out of stock.
                            </span>
                          </div>
                        )}

                        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow p-6">
                          <div className="flex flex-col sm:flex-row gap-4 mb-6">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search by item name, SKU, or category..."
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                              />
                              <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            </div>
                            <select
                              value={statusFilter}
                              onChange={(e) => setStatusFilter(e.target.value)}
                              className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white"
                            >
                              <option value="ALL">All Stock Statuses</option>
                              <option value="IN_STOCK">In Stock</option>
                              <option value="LOW_STOCK">Low Stock</option>
                              <option value="OUT_OF_STOCK">Out of Stock</option>
                            </select>
                          </div>

                                  { error && (
                                    <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-sm">
                                      {error}
                                    </div>
                                  )}

                                {loading ? (
                                  <div className="py-10 text-center text-gray-500">Loading inventory...</div>
                                ) : items.length === 0 ? (
                                  <div className="py-10 text-center text-gray-500">
                                    No inventory items found. Add your first medical supply above.
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                                      <thead className="bg-gray-50 dark:bg-gray-700">
                                        <tr>
                                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                                            Item
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                                            Category
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                                            Stock / Min
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                                            Price
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                                            Status
                                          </th>
                                          <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">
                                            Action
                                          </th>
                                        </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                            {items.map((item) => (
                                              <tr key={item.id}>
                                                <td className="px-4 py-3">
                                                  <div className="font-semibold text-gray-900 dark:text-white">
                                                    {item.name}
                                                  </div>
                                                  <div className="text-xs text-gray-400">{item.sku}</div>
                                                </td>
                                                  <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                                                    {item.category}
                                                  </td>
                                                    <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                                                      {item.stock} / {item.minStock}
                                                    </td>
                                                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                                                        ${item.sellingPrice.toFixed(2)}
                                                      </td>
                                                        <td className="px-4 py-3">
                                                          <span
                                                            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${item.status === "IN_STOCK"
                                                                ? "bg-green-100 text-green-700"
                                                                : item.status === "LOW_STOCK"
                                                                  ? "bg-amber-100 text-amber-700"
                                                                  : "bg-red-100 text-red-700"
                                                              }`}
                                                          >
                                                            {item.status.replace("_", " ")}
                                                          </span>
                                                        </td>
                                                          <td className="px-4 py-3 text-right">
                                                            <button
                                                              onClick={() => {
                                                                setRestockItem(item);
                                                                setRestockQty(10);
                                                              }}
                                                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg text-xs font-semibold transition"
                                                            >
                                                              <ArrowPathIcon className="w-4 h-4" /> Restock
                                                            </button>
                                                          </td>
                                                        </tr>
                  ))}
                                                  </tbody>
                                                </table>
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        {isAddOpen && (
                                          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
                                            <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
                                              <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                                Add Medical Supply
                                              </h2>
                                              <form onSubmit={handleCreate} className="space-y-4">
                                                <input
                                                  type="text"
                                                  required
                                                  placeholder="Item Name (e.g., Amoxicillin 500mg)"
                                                  value={newItem.name}
                                                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                                                  className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                                />
                                                <input
                                                  type="text"
                                                  placeholder="SKU (optional)"
                                                  value={newItem.sku}
                                                  onChange={(e) => setNewItem({ ...newItem, sku: e.target.value })}
                                                  className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                                />
                                                <div className="grid grid-cols-2 gap-3">
                                                  <div>
                                                    <label className="text-xs text-gray-500">Initial Stock</label>
                                                    <input
                                                      type="number"
                                                      value={newItem.stock}
                                                      onChange={(e) =>
                                                        setNewItem({ ...newItem, stock: Number(e.target.value) })
                                                      }
                                                      className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="text-xs text-gray-500">Reorder Threshold</label>
                                                    <input
                                                      type="number"
                                                      value={newItem.minStock}
                                                      onChange={(e) =>
                                                        setNewItem({ ...newItem, minStock: Number(e.target.value) })
                                                      }
                                                      className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                                    />
                                                  </div>
                                                </div>
                                                <div className="grid grid-cols-2 gap-3">
                                                  <div>
                                                    <label className="text-xs text-gray-500">Cost Price</label>
                                                    <input
                                                      type="number"
                                                      step="0.01"
                                                      value={newItem.costPrice}
                                                      onChange={(e) =>
                                                        setNewItem({ ...newItem, costPrice: Number(e.target.value) })
                                                      }
                                                      className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="text-xs text-gray-500">Selling Price</label>
                                                    <input
                                                      type="number"
                                                      step="0.01"
                                                      value={newItem.sellingPrice}
                                                      onChange={(e) =>
                                                        setNewItem({ ...newItem, sellingPrice: Number(e.target.value) })
                                                      }
                                                      className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                                    />
                                                  </div>
                                                </div>
                                                <div className="flex justify-end gap-2 pt-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => setIsAddOpen(false)}
                                                    className="px-4 py-2 rounded-xl border text-sm"
                                                  >
                                                    Cancel
                                                  </button>
                                                  <button
                                                    type="submit"
                                                    className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
                                                  >
                                                    Save Item
                                                  </button>
                                                </div>
                                              </form>
                                            </div>
                                  </div>
                                )}

                                {restockItem && (
                                  <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
                                    <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-sm w-full p-6 shadow-xl">
                                      <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
                                        Restock {restockItem.name}
                                      </h2>
                                      <p className="text-xs text-gray-500 mb-4">
                                        Current Stock: {restockItem.stock}
                                      </p>
                                      <form onSubmit={handleRestock} className="space-y-4">
                                        <input
                                          type="number"
                                          required
                                          value={restockQty}
                                          onChange={(e) => setRestockQty(Number(e.target.value))}
                                          className="w-full rounded-xl border px-3 py-2 text-gray-900"
                                        />
                                        <div className="flex justify-end gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setRestockItem(null)}
                                            className="px-4 py-2 rounded-xl border text-sm"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            type="submit"
                                            className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
                                          >
                                            Apply Adjustment
                                          </button>
                                        </div>
                                      </form>
                                    </div>
                                  </div>
                                )}
                              </div>
                              );
}
