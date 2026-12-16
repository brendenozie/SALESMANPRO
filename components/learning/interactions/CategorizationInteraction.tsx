"use client";

import React, { useState } from "react";
import { CategorizationPayload } from "@/lib/learning-engine/activityEngine";

interface CategorizationInteractionProps {
  payload: CategorizationPayload;
  assignments: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSubmit: () => void;
  itemResults?: Record<string, boolean>;
  disabled?: boolean;
}

export default function CategorizationInteraction({
  payload,
  assignments,
  onChange,
  onSubmit,
  itemResults,
  disabled,
}: CategorizationInteractionProps) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);

  const assignToCategory = (itemId: string, categoryId: string) => {
    if (disabled) return;
    onChange({ ...assignments, [itemId]: categoryId });
    setSelectedItemId(null);
  };

  const unassign = (itemId: string) => {
    if (disabled) return;
    const next = { ...assignments };
    delete next[itemId];
    onChange(next);
  };

  const unassignedItems = payload.items.filter((it) => !assignments[it.id]);
  const allAssigned = unassignedItems.length === 0;

  return (
    <div className="space-y-4">
      {payload.instruction && (
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {payload.instruction}
        </p>
      )}
      <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
        Tap an item below and tap a category box — or drag & drop items into categories.
      </p>

      {/* Unassigned Item Pool */}
      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
          Items to Sort ({unassignedItems.length} remaining)
        </p>
        <div className="flex flex-wrap gap-2">
          {unassignedItems.map((item) => {
            const isSelected = selectedItemId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                draggable={!disabled}
                disabled={disabled}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", item.id);
                  setDraggedItemId(item.id);
                }}
                onClick={() => setSelectedItemId(isSelected ? null : item.id)}
                className={`px-3.5 py-2 rounded-xl border-2 text-xs font-bold transition ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-600 text-white shadow"
                    : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-indigo-400 cursor-grab"
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {unassignedItems.length === 0 && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
              All items placed! Click &ldquo;Check Categories&rdquo; below.
            </span>
          )}
        </div>
      </div>

      {/* Category Drop Zones */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {payload.categories.map((cat) => {
          const placed = payload.items.filter((it) => assignments[it.id] === cat.id);
          return (
            <div
              key={cat.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain") || draggedItemId;
                if (id) assignToCategory(id, cat.id);
                setDraggedItemId(null);
              }}
              onClick={() => {
                if (selectedItemId) assignToCategory(selectedItemId, cat.id);
              }}
              role="region"
              aria-label={`Category: ${cat.label}`}
              className={`rounded-2xl border-2 p-4 min-h-[120px] transition ${
                selectedItemId
                  ? "border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/20 cursor-pointer"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              }`}
            >
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {cat.label}
              </h4>
              {cat.description && (
                <p className="text-xs text-slate-500 mt-0.5">{cat.description}</p>
              )}

              <div className="flex flex-wrap gap-2 mt-3">
                {placed.map((item) => {
                  const status = itemResults?.[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        unassign(item.id);
                      }}
                      title="Click to remove from category"
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                        status === true
                          ? "border-emerald-500 bg-emerald-100 text-emerald-900"
                          : status === false
                          ? "border-rose-500 bg-rose-100 text-rose-900"
                          : "border-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 hover:bg-rose-50"
                      }`}
                    >
                      {item.label} {!disabled && "×"}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={disabled || !allAssigned}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Categories ({Object.keys(assignments).length}/{payload.items.length})
      </button>
    </div>
  );
}
