"use client";

import React, { useMemo, useState, useEffect } from "react";
import type {
  BarbershopBookingItem,
  BarbershopStaffPerformanceItem,
} from "@/lib/services/barbershopDashboard";

export interface SalonResourceItem {
  id: string;
  name: string;
  resourceType: string;
  capacity: number;
}

interface SalonTimelineGridProps {
  bookings: BarbershopBookingItem[];
  staff: BarbershopStaffPerformanceItem[];
  resources?: SalonResourceItem[];
  staffSingular: string;
  currency: string;
  onSelectBooking: (booking: BarbershopBookingItem) => void;
  onBookSlot: (staffId: string, startTime: string) => void;
  onRescheduleDrop: (booking: BarbershopBookingItem, targetStaffId: string, targetStartTime: string) => void;
}

const SLOT_MINUTES = 30;
const ROW_HEIGHT_PX = 48;
const DAY_START_MIN = 8 * 60; // 08:00
const DAY_END_MIN = 20 * 60; // 20:00

function toMin(t: string | null | undefined): number {
  const [h, m] = String(t || "09:00").split(":").map((n) => Number(n) || 0);
  return h * 60 + m;
}

function fmtMin(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

const BLOCK_COLORS: Record<string, string> = {
  CONFIRMED:
    "bg-emerald-500/15 border-emerald-500/40 text-emerald-900 dark:bg-emerald-950/85 dark:border-emerald-700 dark:text-emerald-200",
  CHECKED_IN:
    "bg-sky-500/15 border-sky-500/40 text-sky-900 dark:bg-sky-950/85 dark:border-sky-700 dark:text-sky-200",
  IN_PROGRESS:
    "bg-indigo-500/20 border-indigo-500/50 text-indigo-900 dark:bg-indigo-950/90 dark:border-indigo-600 dark:text-indigo-200",
  COMPLETED:
    "bg-teal-500/15 border-teal-500/40 text-teal-900 dark:bg-teal-950/85 dark:border-teal-700 dark:text-teal-200",
  REQUESTED:
    "bg-amber-500/15 border-amber-500/40 text-amber-900 dark:bg-amber-950/85 dark:border-amber-700 dark:text-amber-200",
  PENDING_APPROVAL:
    "bg-amber-500/15 border-amber-500/40 text-amber-900 dark:bg-amber-950/85 dark:border-amber-700 dark:text-amber-200",
};

export default function SalonTimelineGrid({
  bookings,
  staff,
  resources = [],
  staffSingular,
  currency,
  onSelectBooking,
  onBookSlot,
  onRescheduleDrop,
}: SalonTimelineGridProps) {
  const [dragBookingId, setDragBookingId] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<"staff" | "resource">("staff");
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const timeSlots = useMemo(() => {
    const list: number[] = [];
    for (let m = DAY_START_MIN; m < DAY_END_MIN; m += SLOT_MINUTES) {
      list.push(m);
    }
    return list;
  }, []);

  const activeBookings = useMemo(
    () =>
      bookings.filter(
        (b) => !["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status),
      ),
    [bookings],
  );

  const columns = useMemo(() => {
    if (groupBy === "resource") {
      const cols: Array<{
        id: string;
        name: string;
        subtitle: string;
        staffObj?: BarbershopStaffPerformanceItem;
      }> = resources.map((r) => ({
        id: r.id,
        name: r.name,
        subtitle: `${r.resourceType} · Cap ${r.capacity}`,
      }));
      if (activeBookings.some((b) => !b.resourceId) || cols.length === 0) {
        cols.push({
          id: "",
          name: "Unassigned Room / Chair",
          subtitle: "General Station",
        });
      }
      return cols;
    }

    const cols: Array<{
      id: string;
      name: string;
      subtitle: string;
      staffObj?: BarbershopStaffPerformanceItem;
    }> = staff.map((s) => ({
      id: s.id,
      name: s.name,
      subtitle: s.onLeaveToday
        ? "On Leave"
        : !s.isWorkingToday
        ? "Off Duty"
        : `${s.shiftStart || "09:00"}–${s.shiftEnd || "18:00"}`,
      staffObj: s,
    }));
    if (activeBookings.some((b) => !b.assignedStaffId) || cols.length === 0) {
      cols.push({
        id: "",
        name: `Unassigned ${staffSingular}`,
        subtitle: "Open Queue",
      });
    }
    return cols;
  }, [groupBy, resources, staff, activeBookings, staffSingular]);

  const handleDropOnCell = (e: React.DragEvent, colId: string, slotMin: number) => {
    e.preventDefault();
    if (!dragBookingId || groupBy !== "staff") return;
    const booking = activeBookings.find((b) => b.id === dragBookingId);
    setDragBookingId(null);
    if (!booking) return;
    const newTime = fmtMin(slotMin);
    if (booking.startTime === newTime && (booking.assignedStaffId || "") === colId) return;
    onRescheduleDrop(booking, colId, newTime);
  };

  const showNowLine = nowMinutes >= DAY_START_MIN && nowMinutes <= DAY_END_MIN;
  const nowTopPx = ((nowMinutes - DAY_START_MIN) / SLOT_MINUTES) * ROW_HEIGHT_PX;

  return (
    <div className="space-y-2">
      {resources.length > 0 && (
        <div className="flex items-center justify-end gap-1.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Group by:</span>
          <button
            type="button"
            onClick={() => setGroupBy("staff")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
              groupBy === "staff"
                ? "bg-amber-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {staffSingular}
          </button>
          <button
            type="button"
            onClick={() => setGroupBy("resource")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
              groupBy === "resource"
                ? "bg-amber-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Room / Chair
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40">
        <div className="min-w-[640px]">
          {/* Header Row */}
          <div
            className="grid border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 sticky top-0 z-20"
            style={{ gridTemplateColumns: `72px repeat(${columns.length}, minmax(150px, 1fr))` }}
          >
            <div className="px-2 py-2.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
              Time
            </div>
            {columns.map((col) => (
              <div
                key={col.id || "unassigned"}
                className="px-3 py-2 border-r last:border-r-0 border-slate-200 dark:border-slate-800"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{col.name}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{col.subtitle}</p>
              </div>
            ))}
          </div>

          {/* Time Rows */}
          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 relative">
            {showNowLine && (
              <div
                className="absolute left-0 right-0 z-10 pointer-events-none flex items-center"
                style={{ top: `${nowTopPx}px` }}
              >
                <span className="h-2 w-2 rounded-full bg-rose-500 -ml-1" />
                <div className="flex-1 h-[1.5px] bg-rose-500/80" />
              </div>
            )}

            {timeSlots.map((slotMin) => {
              const slotStr = fmtMin(slotMin);
              return (
                <div
                  key={slotMin}
                  className="grid"
                  style={{
                    minHeight: `${ROW_HEIGHT_PX}px`,
                    gridTemplateColumns: `72px repeat(${columns.length}, minmax(150px, 1fr))`,
                  }}
                >
                  <div className="px-2 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                    {slotStr}
                  </div>
                  {columns.map((col) => {
                    const st = col.staffObj;
                    const isOff = st ? st.onLeaveToday || !st.isWorkingToday : false;
                    const inBreak =
                      st?.breakStart && st?.breakEnd
                        ? slotMin >= toMin(st.breakStart) && slotMin < toMin(st.breakEnd)
                        : false;
                    const outsideShift =
                      st && st.isWorkingToday && st.shiftStart && st.shiftEnd
                        ? slotMin < toMin(st.shiftStart) || slotMin >= toMin(st.shiftEnd)
                        : false;

                    const cellBookings = activeBookings.filter((b) => {
                      const matchCol =
                        groupBy === "resource"
                          ? (b.resourceId || "") === col.id
                          : (b.assignedStaffId || "") === col.id;
                      if (!matchCol) return false;
                      const bStart = toMin(b.startTime);
                      return bStart >= slotMin && bStart < slotMin + SLOT_MINUTES;
                    });

                    const isBlocked = isOff || inBreak || outsideShift;

                    return (
                      <div
                        key={`${col.id || "unassigned"}-${slotMin}`}
                        onDragOver={(e) => {
                          if (!isBlocked && groupBy === "staff") e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (!isBlocked) handleDropOnCell(e, col.id, slotMin);
                        }}
                        onClick={() => {
                          if (!isBlocked && cellBookings.length === 0) {
                            onBookSlot(groupBy === "staff" ? col.id : "", slotStr);
                          }
                        }}
                        className={`p-1 border-r last:border-r-0 border-slate-100 dark:border-slate-800/70 relative transition ${
                          isOff || outsideShift
                            ? "bg-slate-100/70 dark:bg-slate-900/70 cursor-not-allowed"
                            : inBreak
                            ? "bg-amber-50/60 dark:bg-amber-950/20 cursor-not-allowed"
                            : "hover:bg-amber-50/40 dark:hover:bg-amber-950/10 cursor-pointer"
                        }`}
                        title={
                          inBreak
                            ? "Staff Break"
                            : isOff
                            ? col.subtitle
                            : cellBookings.length === 0
                            ? `Click to book ${col.name} at ${slotStr}`
                            : undefined
                        }
                      >
                        {inBreak && cellBookings.length === 0 && (
                          <span className="text-[10px] font-medium text-amber-600/80 dark:text-amber-400/70 px-1">
                            Break
                          </span>
                        )}
                        {cellBookings.map((b) => {
                          const cls = BLOCK_COLORS[b.status] || BLOCK_COLORS.CONFIRMED;
                          const spanHeight = Math.max(
                            40,
                            Math.round((Math.max(15, b.durationMinutes || 30) / SLOT_MINUTES) * ROW_HEIGHT_PX) - 6,
                          );
                          return (
                            <div
                              key={b.id}
                              draggable={groupBy === "staff"}
                              onDragStart={() => setDragBookingId(b.id)}
                              onDragEnd={() => setDragBookingId(null)}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectBooking(b);
                              }}
                              style={{ minHeight: `${spanHeight}px` }}
                              className={`p-1.5 rounded-lg border text-[11px] leading-tight cursor-grab active:cursor-grabbing shadow-xs relative z-[5] mb-1 ${cls}`}
                            >
                              <div className="flex items-center justify-between gap-1 font-bold">
                                <span className="truncate">{b.customerName}</span>
                                <span className="text-[9px] uppercase opacity-80 shrink-0">
                                  {b.paymentStatus === "COMPLETED" ? "Paid" : `${currency} ${b.totalAmount}`}
                                </span>
                              </div>
                              <p className="truncate opacity-90 text-[10px]">
                                {b.serviceName} · {b.durationMinutes}m
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
