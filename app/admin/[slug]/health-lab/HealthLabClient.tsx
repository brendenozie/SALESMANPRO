"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BeakerIcon,
  PlusCircleIcon,
  CheckBadgeIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

interface LabOrderRow {
  id: string;
  patientId: string;
  patientName: string;
  testName: string;
  testCategory: string;
  sampleCode: string;
  priority: string;
  status: string;
  price: number;
  results?: any;
  resultNotes: string;
  verifiedAt: string | null;
  createdAt: string;
}

interface PatientOption {
  id: string;
  name: string;
}

export default function HealthLabClient({ companyId }: { companyId: string; slug: string }) {
  const [orders, setOrders] = useState<LabOrderRow[]>([]);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newOrder, setNewOrder] = useState({
    patientId: "",
    testName: "",
    testCategory: "Hematology",
    priority: "ROUTINE",
    price: 0,
    generateInvoice: false,
  });

  const [resultOrder, setResultOrder] = useState<LabOrderRow | null>(null);
  const [resultSummary, setResultSummary] = useState("");
  const [resultNotes, setResultNotes] = useState("");

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ companyId, status: statusFilter });
      if (search) params.set("search", search);
      const res = await fetch(`/api/admin/health-lab?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to load lab orders");
      }
      setOrders(Array.isArray(json.data) ? json.data : []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [companyId, statusFilter, search]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    fetch(`/api/admin/patients?companyId=${encodeURIComponent(companyId)}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((json) => {
        const list = Array.isArray(json?.data) ? json.data : [];
        setPatients(list.map((p: any) => ({ id: p.id, name: p.name })));
      })
      .catch(() => {});
  }, [companyId]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/health-lab", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newOrder, companyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to create lab order");
      }
      setIsNewOpen(false);
      setNewOrder({
        patientId: "",
        testName: "",
        testCategory: "Hematology",
        priority: "ROUTINE",
        price: 0,
        generateInvoice: false,
      });
      fetchOrders();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const advanceStatus = async (id: string, nextStatus: string) => {
    try {
      const res = await fetch("/api/admin/health-lab", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, companyId, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update lab order");
      }
      fetchOrders();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const submitResults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultOrder) return;
    try {
      const res = await fetch("/api/admin/health-lab", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: resultOrder.id,
          companyId,
          status: "COMPLETED",
          results: { summary: resultSummary },
          resultNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save results");
      }
      setResultOrder(null);
      setResultSummary("");
      setResultNotes("");
      fetchOrders();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div className="flex items-center gap-3">
            <BeakerIcon className="w-8 h-8 text-teal-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                Laboratory & Diagnostics
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Sample tracking, investigation processing, and clinical result verification.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsNewOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl shadow transition"
          >
            <PlusCircleIcon className="w-5 h-5" /> New Lab Order
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>
        )}

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow p-6">
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by patient, test name, or sample code..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white outline-none"
              />
              <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ORDERED">Ordered</option>
              <option value="SAMPLE_COLLECTED">Sample Collected</option>
              <option value="PROCESSING">Processing</option>
              <option value="COMPLETED">Completed (Unverified)</option>
              <option value="VERIFIED">Verified</option>
            </select>
          </div>

          {loading ? (
            <div className="py-10 text-center text-gray-500">Loading lab orders...</div>
          ) : orders.length === 0 ? (
            <div className="py-10 text-center text-gray-500">No laboratory orders found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Sample Code
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Patient
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Investigation
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3 text-xs font-mono text-gray-700 dark:text-gray-300">
                        {order.sampleCode}
                      </td>
                      <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white">
                        {order.patientName}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        <div>{order.testName}</div>
                        <div className="text-xs text-gray-400">
                          {order.testCategory} • {order.priority}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            order.status === "VERIFIED"
                              ? "bg-green-100 text-green-800"
                              : order.status === "COMPLETED"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {order.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {order.status === "ORDERED" && (
                          <button
                            onClick={() => advanceStatus(order.id, "SAMPLE_COLLECTED")}
                            className="px-2.5 py-1 bg-sky-600 text-white rounded-lg text-xs font-semibold"
                          >
                            Collect Sample
                          </button>
                        )}
                        {order.status === "SAMPLE_COLLECTED" && (
                          <button
                            onClick={() => advanceStatus(order.id, "PROCESSING")}
                            className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-xs font-semibold"
                          >
                            Start Processing
                          </button>
                        )}
                        {(order.status === "PROCESSING" || order.status === "SAMPLE_COLLECTED") && (
                          <button
                            onClick={() => {
                              setResultOrder(order);
                              setResultSummary(order.results?.summary || "");
                              setResultNotes(order.resultNotes || "");
                            }}
                            className="px-2.5 py-1 bg-amber-500 text-white rounded-lg text-xs font-semibold"
                          >
                            Enter Results
                          </button>
                        )}
                        {order.status === "COMPLETED" && (
                          <button
                            onClick={() => advanceStatus(order.id, "VERIFIED")}
                            className="px-2.5 py-1 bg-green-600 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckBadgeIcon className="w-4 h-4" /> Verify & Release
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isNewOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Create Lab Order
              </h2>
              <button onClick={() => setIsNewOpen(false)}>
                <XMarkIcon className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="space-y-4">
              <select
                required
                value={newOrder.patientId}
                onChange={(e) => setNewOrder({ ...newOrder, patientId: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              >
                <option value="">Select Patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Test Name (e.g., Complete Blood Count)"
                value={newOrder.testName}
                onChange={(e) => setNewOrder({ ...newOrder, testName: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Category"
                  value={newOrder.testCategory}
                  onChange={(e) => setNewOrder({ ...newOrder, testCategory: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                />
                <select
                  value={newOrder.priority}
                  onChange={(e) => setNewOrder({ ...newOrder, priority: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                >
                  <option value="ROUTINE">Routine</option>
                  <option value="URGENT">Urgent</option>
                  <option value="STAT">STAT</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Test Price"
                  value={newOrder.price}
                  onChange={(e) => setNewOrder({ ...newOrder, price: Number(e.target.value) })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                />
                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-200">
                  <input
                    type="checkbox"
                    checked={newOrder.generateInvoice}
                    onChange={(e) =>
                      setNewOrder({ ...newOrder, generateInvoice: e.target.checked })
                    }
                  />
                  Generate Invoice
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewOpen(false)}
                  className="px-4 py-2 rounded-xl border text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
                >
                  Submit Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resultOrder && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
              Enter Lab Results — {resultOrder.testName}
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              Sample: {resultOrder.sampleCode} • Patient: {resultOrder.patientName}
            </p>
            <form onSubmit={submitResults} className="space-y-4">
              <textarea
                rows={3}
                required
                placeholder="Structured findings / quantitative values"
                value={resultSummary}
                onChange={(e) => setResultSummary(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              />
              <textarea
                rows={2}
                placeholder="Technician remarks / reference ranges"
                value={resultNotes}
                onChange={(e) => setResultNotes(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResultOrder(null)}
                  className="px-4 py-2 rounded-xl border text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
                >
                  Save Unverified Results
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
