"use client";

import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  CalendarDaysIcon,
  PlusIcon,
  CheckCircleIcon,
  XCircleIcon,
  UserGroupIcon,
  ClockIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

interface ReservationItem {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  partySize: number;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: string;
  specialRequests?: string | null;
  tableId?: string | null;
  table?: {
    id: string;
    tableNumber: string;
    name?: string | null;
    capacity: number;
  } | null;
}

interface TableOption {
  id: string;
  tableNumber: string;
  name?: string | null;
  capacity: number;
}

export default function ReservationsClient({
  companyId,
  companyName,
}: {
  companyId: string;
  companyName: string;
  slug: string;
}) {
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [tables, setTables] = useState<TableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showModal, setShowModal] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [startTime, setStartTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [tableId, setTableId] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [resRes, tblRes] = await Promise.all([
        fetch(`/api/pos/restaurant/reservations?companyId=${encodeURIComponent(companyId)}&status=${statusFilter}`),
        fetch(`/api/pos/restaurant/tables?companyId=${encodeURIComponent(companyId)}`),
      ]);
      const resJson = await resRes.json();
      const tblJson = await tblRes.json();
      if (resJson.success) setReservations(resJson.data || []);
      if (tblJson.success) setTables(tblJson.data || []);
    } catch {
      toast.error("Failed to load reservations");
    } finally {
      setLoading(false);
    }
  }, [companyId, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/pos/restaurant/reservations?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          customerName,
          customerPhone,
          partySize,
          startTime,
          durationMinutes,
          tableId: tableId || null,
          specialRequests,
          autoAssignTable: !tableId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error || "Failed to create reservation");
      }
      toast.success("Reservation created");
      setShowModal(false);
      setCustomerName("");
      setCustomerPhone("");
      setSpecialRequests("");
      loadData();
    } catch (err: any) {
      toast.error(err.message || "Conflict or validation error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (reservationId: string, nextStatus: string, assignedTableId?: string | null) => {
    try {
      const res = await fetch(`/api/pos/restaurant/reservations?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          reservationId,
          status: nextStatus,
          ...(assignedTableId !== undefined ? { tableId: assignedTableId } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error || "Failed to update reservation");
      }
      toast.success(`Reservation marked ${nextStatus}`);
      loadData();
    } catch (err: any) {
      toast.error(err.message || "Update failed");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 lg:p-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black flex items-center gap-3">
              <CalendarDaysIcon className="w-8 h-8 text-amber-500" />
              Table Reservations
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {companyName} — Conflict-checked table bookings & seating management
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={loadData}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-2"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center gap-2"
            >
              <PlusIcon className="w-4 h-4" />
              New Reservation
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {["ALL", "PENDING", "CONFIRMED", "SEATED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold border transition ${
                statusFilter === s
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:border-amber-500"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-12 text-center text-slate-400 text-sm">Loading reservations...</div>
          ) : reservations.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              No reservations found for this filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reservations.map((r) => (
                <div key={r.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-base">{r.customerName}</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                        {r.status}
                      </span>
                      {r.table && (
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
                          Table {r.table.tableNumber} ({r.table.capacity}p)
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span>{r.customerPhone}</span>
                      <span className="flex items-center gap-1">
                        <UserGroupIcon className="w-3.5 h-3.5" /> {r.partySize} guests
                      </span>
                      <span className="flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" /> {new Date(r.startTime).toLocaleString()} ({r.durationMinutes}m)
                      </span>
                    </div>
                    {r.specialRequests && (
                      <p className="text-xs text-slate-400 italic">Note: {r.specialRequests}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={r.tableId || ""}
                      onChange={(e) => handleStatusUpdate(r.id, r.status, e.target.value || null)}
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="">Unassigned Table</option>
                      {tables
                        .filter((t) => t.capacity >= r.partySize)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            Table {t.tableNumber} ({t.capacity} seats)
                          </option>
                        ))}
                    </select>

                    {r.status === "PENDING" && (
                      <button
                        onClick={() => handleStatusUpdate(r.id, "CONFIRMED")}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <CheckCircleIcon className="w-4 h-4" /> Confirm
                      </button>
                    )}
                    {(r.status === "PENDING" || r.status === "CONFIRMED") && (
                      <button
                        onClick={() => handleStatusUpdate(r.id, "SEATED")}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                      >
                        Seat Guests
                      </button>
                    )}
                    {r.status === "SEATED" && (
                      <button
                        onClick={() => handleStatusUpdate(r.id, "COMPLETED")}
                        className="px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-bold"
                      >
                        Complete
                      </button>
                    )}
                    {["PENDING", "CONFIRMED"].includes(r.status) && (
                      <button
                        onClick={() => handleStatusUpdate(r.id, "CANCELLED")}
                        className="px-3 py-1.5 rounded-lg bg-rose-600/10 text-rose-600 text-xs font-bold flex items-center gap-1"
                      >
                        <XCircleIcon className="w-4 h-4" /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800"
          >
            <h2 className="text-xl font-black">New Table Reservation</h2>
            <input
              required
              placeholder="Guest Full Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
            <input
              required
              placeholder="Phone Number (e.g. 2547...)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">Party Size</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Duration (mins)</label>
                <input
                  type="number"
                  min={30}
                  step={15}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500">Date & Time</label>
              <input
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500">Table (Optional — auto-assigns if blank)</label>
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="">Auto-assign best available table</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    Table {t.tableNumber} ({t.capacity} seats)
                  </option>
                ))}
              </select>
            </div>
            <textarea
              placeholder="Special requests / allergies..."
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              rows={2}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-amber-500 text-white text-xs font-black disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Confirm Booking"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
