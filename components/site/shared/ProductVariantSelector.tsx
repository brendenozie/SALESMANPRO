"use client";

import React from "react";
import { ResolvedVariantContract } from "@/lib/products/variant-engine";

const COLOR_SWATCH_HEX: Record<string, string> = {
  black: "#111827",
  "midnight black": "#09090b",
  white: "#F9FAFB",
  red: "#EF4444",
  blue: "#3B82F6",
  "alpine blue": "#38BDF8",
  navy: "#1E3A8A",
  green: "#10B981",
  emerald: "#059669",
  gold: "#F59E0B",
  yellow: "#EAB308",
  silver: "#9CA3AF",
  gray: "#6B7280",
  grey: "#6B7280",
  "space gray": "#4B5563",
  purple: "#8B5CF6",
  pink: "#EC4899",
  rose: "#F43F5E",
  orange: "#F97316",
  brown: "#78350F",
  beige: "#F5F5DC",
  cream: "#FEF3C7",
};

export interface ProductVariantSelectorProps {
  resolved: ResolvedVariantContract;
  onSelect: (category: string, value: string) => void;
  currency?: string;
  accentColor?: string;
  variant?: "auto" | "dark" | "compact-dark";
  showMetaBar?: boolean;
  className?: string;
}

export const ProductVariantSelector: React.FC<ProductVariantSelectorProps> = ({
  resolved,
  onSelect,
  currency = "KES",
  accentColor,
  variant = "auto",
  showMetaBar = true,
  className = "",
}) => {
  if (!resolved.hasVariants || resolved.groups.length === 0) {
    return null;
  }

  const isCompactDark = variant === "compact-dark";
  const isDark = variant === "dark" || isCompactDark;

  return (
    <div
      className={
        isCompactDark
          ? `space-y-2.5 bg-zinc-900/60 p-3 rounded-2xl border border-zinc-800/90 ${className}`
          : isDark
            ? `space-y-4 bg-zinc-900/70 p-5 rounded-2xl border border-zinc-800 ${className}`
            : `space-y-4 bg-white dark:bg-zinc-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm ${className}`
      }
      data-testid="product-variant-selector"
    >
      {resolved.groups.map((group) => {
        const isColorGroup =
          group.categoryKey === "color" || group.categoryKey === "colour";

        return (
          <div key={group.categoryKey} className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                className={
                  isDark
                    ? "text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                    : "text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 dark:text-zinc-500"
                }
              >
                {group.category}:{" "}
                <span
                  className={
                    isDark
                      ? "text-white font-black"
                      : "text-slate-900 dark:text-white font-black"
                  }
                >
                  {group.selectedValue || "Select"}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {group.options.map((opt) => {
                const swatchHex = isColorGroup
                  ? COLOR_SWATCH_HEX[opt.name.toLowerCase()]
                  : undefined;

                const showConflictHint =
                  !opt.isDisabled &&
                  !opt.isSelected &&
                  (!opt.existsWithCurrentSelection || !opt.inStockWithCurrentSelection);

                const activeStyle =
                  opt.isSelected && accentColor
                    ? {
                        backgroundColor: accentColor,
                        borderColor: accentColor,
                        color: "#ffffff",
                      }
                    : undefined;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.isDisabled}
                    onClick={() => onSelect(group.category, opt.name)}
                    aria-pressed={opt.isSelected}
                    title={
                      opt.statusLabel
                        ? `${opt.name} (${opt.statusLabel})`
                        : showConflictHint
                          ? `Select ${opt.name} (updates dependent attributes)`
                          : opt.name
                    }
                    style={activeStyle}
                    className={[
                      isCompactDark
                        ? "text-xs px-2.5 py-1.5 rounded-lg font-bold border transition-all flex items-center gap-1.5"
                        : "text-xs px-3.5 py-2 rounded-xl font-bold border transition-all flex items-center gap-1.5",
                      opt.isDisabled
                        ? isDark
                          ? "bg-zinc-900/40 text-zinc-600 border-zinc-800/60 line-through cursor-not-allowed opacity-55"
                          : "bg-slate-100/70 dark:bg-zinc-900/40 text-slate-400 dark:text-zinc-600 border-slate-200/50 dark:border-zinc-800/60 line-through cursor-not-allowed opacity-60"
                        : opt.isSelected
                          ? accentColor
                            ? "shadow-sm scale-[1.02]"
                            : isDark
                              ? "bg-amber-500 text-zinc-950 border-amber-400 font-black shadow-sm"
                              : "bg-slate-950 dark:bg-white text-white dark:text-zinc-950 border-transparent font-black shadow-sm scale-[1.02]"
                          : showConflictHint
                            ? isDark
                              ? "bg-zinc-900 text-zinc-300 border-dashed border-zinc-600 hover:border-amber-400"
                              : "bg-slate-50 dark:bg-zinc-800/50 text-slate-600 dark:text-zinc-300 border-dashed border-slate-300 dark:border-zinc-700 hover:border-emerald-500"
                            : isDark
                              ? "bg-zinc-800 text-zinc-200 border-zinc-700 hover:border-zinc-500"
                              : "bg-slate-50 dark:bg-zinc-800/60 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700 hover:border-slate-400 dark:hover:border-zinc-500",
                    ].join(" ")}
                  >
                    {swatchHex && (
                      <span
                        className="w-3 h-3 rounded-full border border-black/20 dark:border-white/25 shrink-0"
                        style={{ backgroundColor: swatchHex }}
                      />
                    )}
                    <span>{opt.name}</span>
                    {opt.extraPrice > 0 && !opt.isDisabled && (
                      <span
                        className={
                          opt.isSelected
                            ? "text-[10px] opacity-90 font-semibold"
                            : isDark
                              ? "text-[10px] text-zinc-400 font-medium"
                              : "text-[10px] text-slate-400 dark:text-zinc-400 font-medium"
                        }
                      >
                        (+{currency} {opt.extraPrice.toLocaleString()})
                      </span>
                    )}
                    {opt.statusLabel && (
                      <span className="text-[9px] uppercase tracking-wider font-extrabold opacity-80 no-underline">
                        ({opt.statusLabel})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {showMetaBar && (
        <div
          className={
            isDark
              ? "pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              : "pt-3 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          }
        >
          <span
            className={
              isDark
                ? "font-mono text-zinc-400 font-semibold"
                : "font-mono text-slate-500 dark:text-zinc-400 font-semibold"
            }
          >
            SKU: <strong className={isDark ? "text-zinc-200" : "text-slate-700 dark:text-zinc-200"}>{resolved.sku}</strong>
          </span>

          {resolved.isAvailable ? (
            <span className="font-bold text-emerald-500 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {resolved.stockQuantity !== null
                ? resolved.stockQuantity <= 5
                  ? `Only ${resolved.stockQuantity} left in stock`
                  : `In Stock (${resolved.stockQuantity} available)`
                : "In Stock"}
            </span>
          ) : (
            <span className="font-bold text-rose-500 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              {resolved.validationError || "Out of Stock"}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default ProductVariantSelector;
