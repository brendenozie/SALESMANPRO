'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { uploadMediaFile } from '@/lib/media/uploadClient';
import { api, BUTTON, DANGER, Field, INPUT, PANEL, PRIMARY, Sheet } from '../travel-bookings/kit';

interface Destination {
  id: string; name: string; country: string; continent: string; description: string; longDescription: string | null; bannerImage: string; images: string[]; activities: string[];
  bestTimeToVisit: string | null; published: boolean; locationId: string;
}
const CONTINENTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania', 'Antarctica'];

/** The places the store travels to. Published ones are on the website, with the packages that go there. */
export default function DestinationManagementClient({ companyId }: { slug: string; companyId: string }) {
  const [rows, setRows] = useState<Destination[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Destination | 'new' | null>(null);
  const load = useCallback(() => {
    setError('');
    return api(`destinations`, companyId).then((r) => setRows(Array.isArray(r.data) ? r.data : r.data?.data || [])).catch((err) => setError(err.message));
  }, [companyId]);
  useEffect(() => { load(); }, [load]);

  const act = async (work: Promise<unknown>, done: string) => {
    try { await work; toast.success(done); await load(); } catch (err: any) { toast.error(err.message); }
  };
  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">Destinations</h1>
          <button type="button" onClick={() => setEditing('new')} className={PRIMARY}>Add destination</button>
        </header>
        {error ? <p role="alert" className="rounded-lg bg-rose-100 p-4 text-rose-900 dark:bg-rose-950 dark:text-rose-100">{error} <button type="button" onClick={load} className="underline">Try again</button></p>
          : !rows ? <p>Loading…</p>
            : rows.length === 0 ? <p className={`${PANEL} p-10 text-center`}>No destinations yet. Add the places you travel to, then choose them on your packages.</p>
              : (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {rows.map((d) => (
                    <li key={d.id} className={`${PANEL} overflow-hidden`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <div className="h-36 bg-slate-200 dark:bg-slate-800">{(d.bannerImage || d.images[0]) && <img src={d.bannerImage || d.images[0]} alt="" className="h-full w-full object-cover" />}</div>
                      <div className="space-y-3 p-4">
                        <div><h2 className="font-semibold">{d.name}</h2><p className="text-sm text-slate-600 dark:text-slate-300">{d.country}. {d.published ? 'On your website' : 'Not on your website'}</p></div>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => setEditing(d)} className={BUTTON}>Edit</button>
                          <button type="button" onClick={() => act(api(`destinations/${d.id}`, companyId, 'PATCH', { published: !d.published }), d.published ? 'Taken off your website' : 'Published')} className={BUTTON}>{d.published ? 'Unpublish' : 'Publish'}</button>
                          <button type="button" onClick={() => window.confirm(`Delete ${d.name}? It cannot be undone.`) && act(api(`destinations/${d.id}`, companyId, 'DELETE'), 'Destination deleted')} className={DANGER}>Delete</button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
      </div>
      {editing && <DestinationForm destination={editing === 'new' ? null : editing} companyId={companyId} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast.success('Destination saved'); load(); }} />}
    </div>
  );
}

function DestinationForm({ destination: d, companyId, onClose, onSaved }: { destination: Destination | null; companyId: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: d?.name || '', country: d?.country || '', continent: d?.continent || 'Africa', description: d?.description || '', longDescription: d?.longDescription || '', bestTimeToVisit: d?.bestTimeToVisit || '',
    activities: (d?.activities || []).join(', '), bannerImage: d?.bannerImage || '', images: (d?.images || []).join('\n'), published: d?.published ?? true,
  });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((old) => ({ ...old, [key]: e.target.value }));
  const upload = async (file: File | undefined, use: (url: string) => void) => {
    if (!file) return;
    setBusy('upload');
    setError('');
    try { use(await uploadMediaFile(file, 'image', companyId)); } catch (err: any) { setError(err.message || 'The picture could not be uploaded.'); } finally { setBusy(''); }
  };
  return (
    <Sheet title={d ? `Edit ${d.name}` : 'Add destination'} onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        setBusy('save');
        setError('');
        const body = { ...f, activities: f.activities.split(',').map((x) => x.trim()).filter(Boolean), images: f.images.split('\n').map((x) => x.trim()).filter(Boolean) };
        try { await api(d ? `destinations/${d.id}` : 'destinations', companyId, d ? 'PATCH' : 'POST', body); onSaved(); } catch (err: any) { setError(err.message); setBusy(''); }
      }}>
        <Field wide label="Name"><input required value={f.name} onChange={set('name')} className={INPUT} /></Field>
        <Field label="Country"><input required value={f.country} onChange={set('country')} className={INPUT} /></Field>
        <Field label="Continent"><select value={f.continent} onChange={set('continent')} className={INPUT}>{[...new Set([f.continent, ...CONTINENTS])].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field wide label="Short description"><textarea required rows={2} value={f.description} onChange={set('description')} className={INPUT} /></Field>
        <Field wide label="Full description"><textarea rows={5} value={f.longDescription} onChange={set('longDescription')} className={INPUT} /></Field>
        <Field label="Best time to visit"><input value={f.bestTimeToVisit} onChange={set('bestTimeToVisit')} placeholder="July to October" className={INPUT} /></Field>
        <Field label="Things to do, with commas"><input value={f.activities} onChange={set('activities')} className={INPUT} /></Field>
        <Field wide label="Main picture"><input type="file" accept="image/*" disabled={Boolean(busy)} onChange={(e) => upload(e.target.files?.[0], (url) => setF((old) => ({ ...old, bannerImage: url })))} className={INPUT} /></Field>
        <Field wide label="Or its address"><input value={f.bannerImage} onChange={set('bannerImage')} className={INPUT} /></Field>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {f.bannerImage && <img src={f.bannerImage} alt="" className="h-40 w-full rounded-lg object-cover sm:col-span-2" />}
        <Field wide label="Add a picture to the gallery"><input type="file" accept="image/*" disabled={Boolean(busy)} onChange={(e) => upload(e.target.files?.[0], (url) => setF((old) => ({ ...old, images: `${old.images}\n${url}`.trim() })))} className={INPUT} /></Field>
        <Field wide label="Gallery addresses, one per line"><textarea rows={3} value={f.images} onChange={set('images')} className={INPUT} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} />Show it on the website</label>
        {error && <p role="alert" className="rounded-lg bg-rose-100 px-3 py-2 text-sm text-rose-900 dark:bg-rose-950 dark:text-rose-100 sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2"><button type="submit" disabled={Boolean(busy)} className={PRIMARY}>{busy === 'upload' ? 'Uploading…' : busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Sheet>
  );
}
