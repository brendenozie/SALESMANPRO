"use client";

import React, { useState } from "react";
import { OrderingPayload } from "@/lib/learning-engine/activityEngine";
import { ArrowDownIcon, ArrowUpIcon, Bars3Icon } from "@heroicons/react/24/outline";

interface OrderingInteractionProps {
  payload: OrderingPayload;
  orderedIds: string[];
  onChange: (next: string[]) => void;
  onSubmit: () => void;
  itemResults?: Record<string, boolean>;
  disabled?: boolean;
}

export default function OrderingInteraction({
  payload,
  orderedIds,
  onChange,
  onSubmit,
  itemResults,
  disabled,
}: OrderingInteractionProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (disabled || toIdx < 0 || toIdx >= orderedIds.length || fromIdx === toIdx) return;
    const copy = [...orderedIds];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    onChange(copy);
  };

  return (
    <div className="space-y-3">
      {payload.instruction && (
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {payload.instruction}
        </p>
      )}
      <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
        Drag cards or use the Up / Down buttons to place them in the right order.
      </p>

      <div className="space-y-2" role="list" aria-label="Sequence items">
        {orderedIds.map((id, idx) => {
          const item = payload.items.find((i) => i.id === id);
          if (!item) return null;
          const status = itemResults?.[id];

          return (
            <div
              key={id}
              role="listitem"
              draggable={!disabled}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) moveItem(dragIndex, idx);
                setDragIndex(null);
              }}
              className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3.5 transition ${
                status === true
                  ? "border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30"
                  : status === false
                  ? "border-rose-400 bg-rose-50/70 dark:bg-rose-950/30"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-grab active:cursor-grabbing"
              }`}
            >
              <div className="flex items-center gap-3">
                <Bars3Icon className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {item.label}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={disabled || idx === 0}
                  onClick={() => moveItem(idx, idx - 1)}
                  aria-label={`Move ${item.label} up`}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                >
                  <ArrowUpIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={disabled || idx === orderedIds.length - 1}
                  onClick={() => moveItem(idx, idx + 1)}
                  aria-label={`Move ${item.label} down`}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                >
                  <ArrowDownIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Order
      </button>
    </div>
  );
}
