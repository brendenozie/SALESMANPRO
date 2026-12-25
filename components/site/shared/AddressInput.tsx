'use client';

import React, { useEffect, useId, useRef, useState } from 'react';

export interface PickedAddress { address: string; placeKey: string }

/** An address box with suggestions. Free text is always accepted; choosing a suggestion lets the price be worked out. */
export default function AddressInput({ slug, value, onChange, className, placeholder, id, required }: {
  slug: string; value: PickedAddress; onChange: (next: PickedAddress) => void; className?: string; placeholder?: string; id?: string; required?: boolean;
}) {
  const [places, setPlaces] = useState<Array<{ label: string; key: string }>>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false);
  const listId = useId();

  useEffect(() => {
    if (!typed.current || value.placeKey || value.address.trim().length < 3) { setPlaces([]); return; }
    const control = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/logistics/places?${new URLSearchParams({ companySlug: slug, q: value.address })}`, { signal: control.signal });
        const json = await res.json();
        setPlaces(json.places || []);
        setActive(-1);
        setOpen(true);
      } catch { /* The address can still be typed in full. */ }
    }, 450);
    return () => { clearTimeout(t); control.abort(); };
  }, [value.address, value.placeKey, slug]);

  const pick = (p: { label: string; key: string }) => { typed.current = false; onChange({ address: p.label, placeKey: p.key }); setOpen(false); setPlaces([]); };
  const shown = open && places.length > 0;

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <input
        id={id} type="text" required={required} autoComplete="off" role="combobox" aria-expanded={shown} aria-controls={listId} aria-autocomplete="list"
        value={value.address} placeholder={placeholder} className={className} maxLength={400}
        onFocus={() => setOpen(true)}
        onChange={(e) => { typed.current = true; onChange({ address: e.target.value, placeKey: '' }); }}
        onKeyDown={(e) => {
          if (!shown) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(places.length - 1, a + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(places[active]); }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {shown && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {places.map((p, i) => (
            <li key={p.key} role="option" aria-selected={i === active}>
              <button type="button" tabIndex={-1} onMouseDown={(e) => { e.preventDefault(); pick(p); }} className={`block w-full px-4 py-2.5 text-left text-sm text-slate-800 dark:text-slate-100 ${i === active ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{p.label}</button>
            </li>
          ))}
          <li className="px-4 pt-1 text-[11px] text-slate-500 dark:text-slate-400">© OpenStreetMap contributors</li>
        </ul>
      )}
    </div>
  );
}
