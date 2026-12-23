"use client";

import React, { useEffect, useState } from "react";

const input = "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-[var(--primary-color)]";
const SWITCHES = [
  ["acceptingOrders", "Taking online orders", "Turn off to pause ordering straight away."],
  ["enforceOpeningHours", "Only during opening hours", "Uses the opening hours in your store details."],
  ["deliveryEnabled", "Delivery", ""],
  ["takeawayEnabled", "Takeaway", ""],
  ["dineInEnabled", "Order from the table", "Customers enter or scan their table number."],
  ["payLaterEnabled", "Customers may pay on delivery or at the restaurant", "Turn off to take payment with every order."],
] as const;

export function RestaurantOrderingTab({ companyId, showStatus }: { companyId: string; showStatus: (type: "success" | "error", message: string) => void }) {
  const [rules, setRules] = useState<any>(null);
  const [failed, setFailed] = useState("");
  const [saving, setSaving] = useState(false);
  const url = `/api/pos/restaurant/policies?companyId=${encodeURIComponent(companyId)}`;
  useEffect(() => {
    fetch(url).then((r) => r.json()).then((j) => (j.success ? setRules(j.data) : setFailed(j.message || "These settings could not be loaded."))).catch(() => setFailed("These settings could not be loaded."));
  }, [url]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { hasOpeningHours: _h, ...body } = rules;
      const res = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Could not save.");
      setRules(json.data);
      showStatus("success", "Ordering rules saved.");
    } catch (err: any) {
      showStatus("error", err.message);
    } finally {
      setSaving(false);
    }
  };

  if (failed) return <p role="alert" className="py-8 text-sm text-rose-600">{failed}</p>;
  if (!rules) return <p className="py-8 text-sm text-gray-500">Loading...</p>;
  const zones: any[] = rules.deliveryZones;
  const setZone = (i: number, patch: any) => setRules({ ...rules, deliveryZones: zones.map((z, n) => (n === i ? { ...z, ...patch } : z)) });
  return (
    <form onSubmit={save} className="space-y-6 text-gray-900">
      <h2 className="text-xl font-bold">Online ordering</h2>
      <div className="space-y-3">
        {SWITCHES.map(([key, label, hint]) => (
          <label key={key} className="flex cursor-pointer items-center justify-between gap-4 border-b border-gray-100 pb-3">
            <span><span className="block text-sm font-semibold">{label}</span>{hint && <span className="text-xs text-gray-500">{hint}</span>}{key === "enforceOpeningHours" && rules[key] && !rules.hasOpeningHours && <span className="block text-xs text-amber-700">You have not set opening hours yet, so this has no effect.</span>}</span>
            <input type="checkbox" className="h-5 w-5 accent-[var(--primary-color)]" checked={rules[key]} onChange={(e) => setRules({ ...rules, [key]: e.target.checked })} />
          </label>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold">Smallest delivery order (0 for none)<input type="number" min={0} className={input} value={rules.minDeliveryOrder} onChange={(e) => setRules({ ...rules, minDeliveryOrder: e.target.value })} /></label>
        <label className="text-sm font-semibold">Usual minutes to prepare (0 to hide)<input type="number" min={0} max={600} className={input} value={rules.prepMinutes} onChange={(e) => setRules({ ...rules, prepMinutes: e.target.value })} /></label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Delivery areas</legend>
        <p className="text-xs text-gray-500">With areas set, you deliver only there and each has its own fee. Without any, the store&apos;s standard delivery rate applies everywhere.</p>
        {zones.map((z, i) => (
          <div key={i} className="flex gap-2">
            <input aria-label="Area" placeholder="Area, such as Kilimani" className={input} value={z.name} onChange={(e) => setZone(i, { name: e.target.value })} />
            <input aria-label="Fee" type="number" min={0} className={`${input} max-w-[8rem]`} value={z.fee} onChange={(e) => setZone(i, { fee: e.target.value })} />
            <button type="button" className="px-3 text-sm text-rose-600" onClick={() => setRules({ ...rules, deliveryZones: zones.filter((_, n) => n !== i) })}>Remove</button>
          </div>
        ))}
        <button type="button" className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold" onClick={() => setRules({ ...rules, deliveryZones: [...zones, { name: "", fee: 0 }] })}>Add an area</button>
      </fieldset>
      <button disabled={saving} className="rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Saving..." : "Save"}</button>
    </form>
  );
}
