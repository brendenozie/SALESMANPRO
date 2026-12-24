"use client";

import React, { useState } from "react";
import { api, DANGER, fromField, INPUT, LABEL, Modal, PRIMARY, SECONDARY, toField } from "./shared";

type Option = { id: string; name: string };

/** Adds a class, or changes or cancels one. People already booked are moved with it and told. */
export default function ClassForm({ companyId, cls, trainers, locations, currency, onClose, onSaved }: { companyId: string; cls?: any; trainers: Option[]; locations: Option[]; currency: string; onClose: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({
    title: cls?.title || "", description: cls?.description || "", educatorId: cls?.educatorId || "", locationId: cls?.locationId || "", maxCapacity: String(cls?.maxCapacity || 20), price: String(cls?.price || 0),
    startTime: cls ? toField(cls.startTime) : "", endTime: cls ? toField(cls.endTime) : "", repeatWeeks: "1",
  });
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<any>) => setForm((f) => {
    const next = { ...f, [key]: e.target.value };
    // An hour is the usual length, and the end moves along with the start.
    if (key === "startTime" && e.target.value) {
      const length = f.startTime && f.endTime ? new Date(f.endTime).getTime() - new Date(f.startTime).getTime() : 3_600_000;
      next.endTime = toField(new Date(new Date(fromField(e.target.value)).getTime() + (length > 0 ? length : 3_600_000)));
    }
    return next;
  });
  const run = async (work: () => Promise<{ message?: string }>) => {
    setBusy(true);
    setError("");
    try { const r = await work(); onSaved(r.message || "Saved"); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  if (reason !== null) {
    return (
      <Modal title={`Cancel ${cls.title}?`} onClose={onClose}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(() => api(`fitness-class-schedules/${cls.id}${reason ? `?reason=${encodeURIComponent(reason)}` : ""}`, companyId, undefined, "DELETE")); }}>
          <p className="text-sm">{cls.bookedCount} booked{cls.waitlistCount ? `, ${cls.waitlistCount} waiting` : ""}. Everyone is told, and class credits are given back. Refund anyone who paid from Bookings.</p>
          <label className="block"><span className={LABEL}>What should they be told? (optional)</span><input value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT} /></label>
          {error && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setReason(null)} className={SECONDARY}>Back</button><button type="submit" disabled={busy} className={DANGER}>{busy ? "Cancelling…" : "Cancel the class"}</button></div>
        </form>
      </Modal>
    );
  }
  return (
    <Modal title={cls ? "Change class" : "Add a class"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const body = { title: form.title, description: form.description, educatorId: form.educatorId || null, locationId: form.locationId || null, maxCapacity: form.maxCapacity, price: form.price || 0, startTime: fromField(form.startTime), endTime: fromField(form.endTime) };
        void run(() => (cls ? api(`fitness-class-schedules/${cls.id}`, companyId, body, "PUT") : api("fitness-class-schedules", companyId, { ...body, repeatWeeks: form.repeatWeeks })));
      }}>
        <label className="block"><span className={LABEL}>Name</span><input required value={form.title} onChange={set("title")} placeholder="Morning spin" className={INPUT} /></label>
        <label className="block"><span className={LABEL}>Description (optional)</span><textarea rows={2} value={form.description} onChange={set("description")} className={INPUT} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label><span className={LABEL}>Trainer</span><select value={form.educatorId} onChange={set("educatorId")} className={INPUT}><option value="">Not decided</option>{trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label><span className={LABEL}>Branch</span><select value={form.locationId} onChange={set("locationId")} className={INPUT}><option value="">Any</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label><span className={LABEL}>Starts</span><input required type="datetime-local" value={form.startTime} onChange={set("startTime")} className={INPUT} /></label>
          <label><span className={LABEL}>Ends</span><input required type="datetime-local" value={form.endTime} onChange={set("endTime")} className={INPUT} /></label>
          <label><span className={LABEL}>Places</span><input required type="number" min={1} value={form.maxCapacity} onChange={set("maxCapacity")} className={INPUT} /></label>
          <label><span className={LABEL}>Price without a membership ({currency})</span><input type="number" min={0} step="0.01" value={form.price} onChange={set("price")} className={INPUT} /></label>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400">At 0, only members whose plan includes classes can book it online.</p>
        {!cls && <label className="block"><span className={LABEL}>Repeat</span><select value={form.repeatWeeks} onChange={set("repeatWeeks")} className={INPUT}><option value="1">Just once</option>{[4, 8, 12, 26].map((n) => <option key={n} value={n}>Every week, {n} times</option>)}</select></label>}
        {error && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
        <div className="flex flex-wrap justify-between gap-2 pt-2">{cls ? <button type="button" onClick={() => setReason("")} className={DANGER}>Cancel class</button> : <span />}<button type="submit" disabled={busy} className={PRIMARY}>{busy ? "Saving…" : "Save"}</button></div>
      </form>
    </Modal>
  );
}
