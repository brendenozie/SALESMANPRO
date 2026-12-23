"use client";

import React, { useEffect, useState } from "react";

interface Props {
  filters: Record<string, string>;
  onChange: (changes: Record<string, string | null>) => void;
  onReset: () => void;
  categories: { id: string; name: string }[];
}

const FIELD = "w-full bg-zinc-100 dark:bg-zinc-800 border border-transparent rounded-xl px-3 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-400";
const LABEL = "block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5";

/** Waits until typing stops before it changes the list. */
function TextFilter({ id, label, value, placeholder, onCommit }: { id: string; label: string; value: string; placeholder: string; onCommit: (value: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => onCommit(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text, value]);
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input id={id} type="search" value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} className={FIELD} />
    </div>
  );
}

export default function FilterSidebar({ filters, onChange, onReset, categories }: Props) {
  const select = (key: string, label: string, options: [string, string][]) => (
    <div>
      <label htmlFor={`filter-${key}`} className={LABEL}>{label}</label>
      <select id={`filter-${key}`} value={filters[key] || ""} onChange={(e) => onChange({ [key]: e.target.value || null })} className={FIELD}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-zinc-900 dark:text-white">Find an event</h2>
        <button type="button" onClick={onReset} className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-2">
          Reset
        </button>
      </div>
      <TextFilter id="filter-search" label="Search" placeholder="Name or description" value={filters.search || ""} onCommit={(v) => onChange({ search: v || null })} />
      <TextFilter id="filter-location" label="Location" placeholder="City or venue" value={filters.location || ""} onCommit={(v) => onChange({ location: v || null })} />
      {select("status", "Show", [["", "Upcoming"], ["live", "Happening now"], ["past", "Past"], ["all", "All"]])}
      {select("dateRange", "Date", [["", "Any date"], ["this-week", "Next 7 days"], ["this-month", "Next 30 days"]])}
      {categories.length > 0 && select("category", "Category", [["", "All categories"], ...categories.map((c) => [c.id, c.name] as [string, string])])}
      {select("sort", "Sort by", [["", "Soonest first"], ["date-desc", "Latest first"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"]])}
      <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
        <input type="checkbox" checked={filters.free === "1"} onChange={(e) => onChange({ free: e.target.checked ? "1" : null })} className="rounded" />
        Free events only
      </label>
    </div>
  );
}
