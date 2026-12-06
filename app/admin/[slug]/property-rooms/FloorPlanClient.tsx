"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HomeModernIcon,
  WrenchScrewdriverIcon,
  CheckCircleIcon,
  KeyIcon,
  CurrencyDollarIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export interface LiveFloorPlanRoom {
  id: string;
  roomNumber: string;
  floor?: number | null;
  type: string;
  capacity: number;
  rentPerMonth: number;
  isAvailable: boolean;
  allocations?: { id: string }[];
  maintenanceRequests?: { id: string; status: string }[];
}

interface FloorPlanClientProps {
  rooms?: LiveFloorPlanRoom[];
  blockName?: string;
}

export default function FloorPlanClient({ rooms = [], blockName }: FloorPlanClientProps) {
  const params = useParams();
  const slug = String(params?.slug || "property-management");
  const baseAdmin = `/admin/${slug}`;

  const floors = useMemo(() => {
    const set = new Set<number>();
    for (const r of rooms) {
      set.add(r.floor ?? 1);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [rooms]);

  const [selectedFloor, setSelectedFloor] = useState<number>(floors[0] ?? 1);
  const [selectedRoom, setSelectedRoom] = useState<LiveFloorPlanRoom | null>(null);

  const floorRooms = useMemo(
    () => rooms.filter((r) => (r.floor ?? 1) === selectedFloor),
    [rooms, selectedFloor]
  );

  const getStatus = (room: LiveFloorPlanRoom) => {
    const hasOpenMaint = (room.maintenanceRequests || []).some(
      (m) => m.status === "PENDING" || m.status === "IN_PROGRESS"
    );
    const activeCount = room.allocations?.length || 0;
    const isOccupied = !room.isAvailable || activeCount > 0;
    if (hasOpenMaint) return { label: "Maintenance", badge: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300", border: "border-rose-300 dark:border-rose-800" };
    if (isOccupied) return { label: "Occupied", badge: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300", border: "border-indigo-300 dark:border-indigo-800" };
    return { label: "Vacant", badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300", border: "border-emerald-300 dark:border-emerald-800" };
  };

  return (
    <div className="space-y-6">
      {/* Header & Floor Selector */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HomeModernIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            {blockName ? `${blockName} · Unit Matrix` : "Live Unit Matrix"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any unit to inspect occupancy, maintenance, or launch lease/billing actions.
          </p>
        </div>

        {floors.length > 0 && (
          <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            {floors.map((f) => (
              <button
                key={f}
                onClick={() => setSelectedFloor(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  selectedFloor === f
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                Floor {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live Unit Grid */}
      {floorRooms.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {floorRooms.map((room) => {
            const st = getStatus(room);
            return (
              <button
                key={room.id}
                onClick={() => setSelectedRoom(room)}
                className={`text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border ${st.border} hover:shadow-md transition-all space-y-2`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">
                    Unit {room.roomNumber}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${st.badge}`}>
                    {st.label}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {room.type} · Cap {room.capacity}
                </p>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  KES {Number(room.rentPerMonth || 0).toLocaleString()}/mo
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800">
          <CheckCircleIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No units on this floor yet</p>
        </div>
      )}

      {/* Slide-Over Unit Drawer */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full p-6 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase text-indigo-600 dark:text-indigo-400">Unit Details</p>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Unit {selectedRoom.roomNumber}
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedRoom(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Type &amp; Floor</p>
                  <p className="font-bold">{selectedRoom.type} · F{selectedRoom.floor ?? 1}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Monthly Rent</p>
                  <p className="font-bold">KES {Number(selectedRoom.rentPerMonth || 0).toLocaleString()}</p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <p className="text-xs font-bold uppercase text-slate-500">Quick Operations</p>
                <Link
                  href={`${baseAdmin}/property-leases`}
                  className="flex items-center gap-2 w-full p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-sm font-bold hover:bg-indigo-100 transition"
                >
                  <KeyIcon className="w-4 h-4" /> Create / View Lease
                </Link>
                <Link
                  href={`${baseAdmin}/property-fee-management`}
                  className="flex items-center gap-2 w-full p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-sm font-bold hover:bg-emerald-100 transition"
                >
                  <CurrencyDollarIcon className="w-4 h-4" /> Rent Invoices &amp; Payments
                </Link>
                <Link
                  href={`${baseAdmin}/property-maintenance-requests`}
                  className="flex items-center gap-2 w-full p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-sm font-bold hover:bg-amber-100 transition"
                >
                  <WrenchScrewdriverIcon className="w-4 h-4" /> Log Maintenance Request
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
