"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";
import {
  resolveCategoryAttributes,
  getModelsForBrand,
  computeListingCompleteness,
} from "@/lib/marketplace/categoryAttributeRegistry";
import type { CategoryAttributeDefinition } from "@/lib/marketplace/categoryAttributeTypes";

interface DynamicCategoryAttributesFormProps {
  category: string;
  subCategoryName?: string;
  values: Record<string, any>;
  onChange: (key: string, value: any) => void;
  mode?: "quick" | "full";
  errors?: Record<string, string>;
  dbAttributes?: unknown;
}

export default function DynamicCategoryAttributesForm({
  category,
  subCategoryName,
  values,
  onChange,
  mode = "quick",
  errors = {},
  dbAttributes,
}: DynamicCategoryAttributesFormProps) {
  const [showAdvanced, setShowAdvanced] = useState(mode === "full");

  const allAttrs = useMemo(
    () => resolveCategoryAttributes(category, subCategoryName, dbAttributes),
    [category, subCategoryName, dbAttributes]
  );

  const essentialAttrs = useMemo(
    () => (mode === "full" ? allAttrs : allAttrs.filter((a) => a.quickAdd || a.required)),
    [allAttrs, mode]
  );

  const advancedAttrs = useMemo(
    () => (mode === "full" ? [] : allAttrs.filter((a) => !a.quickAdd && !a.required)),
    [allAttrs, mode]
  );

  if (allAttrs.length === 0) return null;

  const renderField = (attr: CategoryAttributeDefinition) => {
    const val = values[attr.key] ?? attr.defaultValue ?? "";
    const err = errors[attr.key];

    // Resolve dependent options (e.g., model depends on make/brand)
    let options = attr.options || [];
    if (attr.dependentOn) {
      const parentVal = values[attr.dependentOn] || values.brand || values.make;
      const depModels = getModelsForBrand(String(parentVal || ""), category);
      if (depModels.length > 0) {
        options = depModels;
      }
    }

    const labelEl = (
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          {attr.label}
          {attr.required ? (
            <span className="text-amber-500 ml-1">*</span>
          ) : (
            <span className="text-zinc-400 font-normal normal-case ml-1">(optional)</span>
          )}
        </label>
        {attr.unit && (
          <span className="text-[10px] font-semibold text-zinc-400">{attr.unit}</span>
        )}
      </div>
    );

    if (attr.type === "boolean") {
      const checked = val === true || val === "true";
      return (
        <div key={attr.key} className="col-span-1 sm:col-span-2">
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60 cursor-pointer hover:border-amber-500/50 transition-colors">
            <div>
              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-100 block">
                {attr.label}
              </span>
              {attr.description && (
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {attr.description}
                </span>
              )}
            </div>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => onChange(attr.key, e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded"
            />
          </label>
        </div>
      );
    }

    if (attr.type === "multiselect" && options.length > 0) {
      const selectedArr: string[] = Array.isArray(val)
        ? val.map(String)
        : typeof val === "string" && val
        ? val.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
      return (
        <div key={attr.key} className="col-span-1 sm:col-span-2">
          {labelEl}
          <div className="flex flex-wrap gap-1.5">
            {options.map((opt) => {
              const active = selectedArr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? selectedArr.filter((x) => x !== opt)
                      : [...selectedArr, opt];
                    onChange(attr.key, next);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                    active
                      ? "bg-amber-500 text-zinc-950 border-amber-500 shadow-sm"
                      : "bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-amber-500/50"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {err && <p className="mt-1 text-[11px] font-semibold text-red-500">{err}</p>}
        </div>
      );
    }

    if (attr.type === "select" && options.length > 0) {
      const hasCustomVal = val && !options.includes(String(val));
      const selectOptions = hasCustomVal ? [String(val), ...options] : options;
      return (
        <div key={attr.key}>
          {labelEl}
          {attr.allowCustom ? (
            <div className="space-y-1.5">
              <input
                list={`datalist-${attr.key}`}
                value={String(val)}
                onChange={(e) => onChange(attr.key, e.target.value)}
                placeholder={attr.placeholder || `Select or type ${attr.label.toLowerCase()}...`}
                className={`w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                  err ? "border-red-500" : "border-zinc-200 dark:border-zinc-800"
                }`}
              />
              <datalist id={`datalist-${attr.key}`}>
                {selectOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>
          ) : (
            <select
              value={String(val)}
              onChange={(e) => onChange(attr.key, e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                err ? "border-red-500" : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              <option value="">Select {attr.label}</option>
              {selectOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          )}
          {err && <p className="mt-1 text-[11px] font-semibold text-red-500">{err}</p>}
        </div>
      );
    }

    const inputType =
      attr.type === "number" || attr.type === "decimal" || attr.type === "currency"
        ? "number"
        : attr.type === "date"
        ? "date"
        : "text";

    return (
      <div key={attr.key}>
        {labelEl}
        <input
          type={inputType}
          step={attr.type === "decimal" ? "0.1" : undefined}
          value={String(val)}
          onChange={(e) => onChange(attr.key, e.target.value)}
          placeholder={attr.placeholder || `Enter ${attr.label.toLowerCase()}`}
          className={`w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
            err ? "border-red-500" : "border-zinc-200 dark:border-zinc-800"
          }`}
        />
        {attr.description && !err && (
          <p className="mt-1 text-[10px] text-zinc-400">{attr.description}</p>
        )}
        {err && <p className="mt-1 text-[11px] font-semibold text-red-500">{err}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 dark:bg-amber-500/10 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
            {category || "Category"} Specifications
          </h4>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {essentialAttrs.filter((a) => a.required).length} required
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {essentialAttrs.map(renderField)}
        </div>

        {advancedAttrs.length > 0 && (
          <div className="pt-2 border-t border-amber-500/15">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex items-center justify-between w-full text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 py-1"
            >
              <span>Additional Specifications ({advancedAttrs.length} optional)</span>
              {showAdvanced ? (
                <ChevronUpIcon className="w-4 h-4" />
              ) : (
                <ChevronDownIcon className="w-4 h-4" />
              )}
            </button>
            {showAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                {advancedAttrs.map(renderField)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ListingCompletenessBar(props: {
  name?: string;
  category?: string;
  subCategoryName?: string;
  description?: string;
  price?: number | string;
  quantity?: number | string;
  images?: any[];
  attributes?: Record<string, any>;
}) {
  const result = useMemo(() => computeListingCompleteness(props), [props]);

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5">
          {result.readyToPublish ? (
            <CheckCircleIcon className="w-4 h-4 text-emerald-500" />
          ) : (
            <ExclamationCircleIcon className="w-4 h-4 text-amber-500" />
          )}
          Listing Completeness
        </span>
        <span
          className={`font-black ${
            result.overallPercent >= 80
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-amber-600 dark:text-amber-400"
          }`}
        >
          {result.overallPercent}%
        </span>
      </div>
      <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            result.readyToPublish ? "bg-emerald-500" : "bg-amber-500"
          }`}
          style={{ width: `${result.overallPercent}%` }}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {result.sections.map((sec) => (
          <span
            key={sec.key}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
              sec.complete
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
            }`}
          >
            {sec.label}: {sec.complete ? "✓" : `${sec.percent}%`}
          </span>
        ))}
      </div>
    </div>
  );
}
