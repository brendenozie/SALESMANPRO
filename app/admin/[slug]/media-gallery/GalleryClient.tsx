"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import { PhotoIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { uploadMediaFileWithProgress, validateUploadFile } from "@/lib/media/uploadClient";
import {
  Badge, ConfirmDelete, Dialog, PriceFields, Screen, State, adminRequest, errorText, field, panel, plainButton, primaryButton, toPrice, type PriceValue,
} from "@/components/admin/media/kit";

interface Photo {
  id: string;
  imageUrl: string;
  title?: string;
}
interface Album {
  id: string;
  title: string;
  description: string;
  isPremium: boolean;
  price: number;
  photos: Photo[];
}

export default function GalleryClient({ companyId, slug, currency = "KES" }: { companyId: string; slug?: string; currency?: string }) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ mode: "create" | "edit" | "photos"; album: Album | null } | null>(null);
  const [remove, setRemove] = useState<{ kind: "album"; item: Album } | { kind: "photo"; item: Photo } | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setAlbums((await adminRequest<Album[]>(companyId, "photo-albums")) || []);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [companyId]);
  useEffect(() => {
    load();
  }, [load]);

  const confirmRemove = async () => {
    if (!remove) return;
    setBusy(true);
    try {
      await adminRequest(companyId, remove.kind === "album" ? `photo-albums/${remove.item.id}` : `photos/${remove.item.id}`, "DELETE");
      toast.success("Deleted.");
      setRemove(null);
      await load();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title="Photo galleries"
      intro="Albums are on your website as soon as they have a photo."
      actions={
        <>
          {slug && <Link href={`/site/${slug}/media/products?type=GALLERY`} target="_blank" className={plainButton}>See on website</Link>}
          <button type="button" onClick={() => setForm({ mode: "create", album: null })} className={primaryButton}><PlusIcon className="h-4 w-4" /> New album</button>
        </>
      }
    >
      <Toaster position="top-right" />
      <State
        loading={loading}
        error={error}
        onRetry={load}
        empty={albums.length === 0 && (
          <>
            <PhotoIcon className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-3 font-semibold text-slate-900 dark:text-white">No galleries yet</p>
            <button type="button" onClick={() => setForm({ mode: "create", album: null })} className={`${primaryButton} mt-4`}>New album</button>
          </>
        )}
      >
        <div className="space-y-6">
          {albums.map((album) => (
            <section key={album.id} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 font-semibold">
                    {album.title}
                    {album.isPremium && <Badge tone="amber">{currency} {album.price.toLocaleString()}</Badge>}
                    {album.photos.length === 0 && <Badge tone="slate">Not on the website</Badge>}
                  </h2>
                  {album.description && <p className="text-sm text-slate-600 dark:text-slate-400">{album.description}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setForm({ mode: "photos", album })} className={plainButton}>Add photos</button>
                  <button type="button" onClick={() => setForm({ mode: "edit", album })} className={plainButton}>Edit</button>
                  <button type="button" onClick={() => setRemove({ kind: "album", item: album })} className={`${plainButton} !text-rose-700 dark:!text-rose-400`}>Delete</button>
                </div>
              </div>
              <ul className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-5 lg:grid-cols-8">
                {album.photos.map((photo) => (
                  <li key={photo.id} className="relative aspect-square overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.imageUrl} alt={photo.title || ""} loading="lazy" className="h-full w-full object-cover" />
                    <button type="button" onClick={() => setRemove({ kind: "photo", item: photo })} aria-label={`Delete photo ${photo.title || ""}`} className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white hover:bg-rose-600">
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </State>

      {form && <AlbumForm {...form} companyId={companyId} currency={currency} onClose={() => setForm(null)} onDone={(message) => { setForm(null); toast.success(message); load(); }} />}
      {remove && (
        <ConfirmDelete
          what={remove.kind === "album" ? `“${remove.item.title}”` : "this photo"}
          detail={remove.kind === "album" ? `The album and its ${remove.item.photos.length} photos are removed, also from your website.` : "The photo is removed from the album and your website."}
          busy={busy}
          onCancel={() => setRemove(null)}
          onConfirm={confirmRemove}
        />
      )}
    </Screen>
  );
}

function AlbumForm({ mode, album, companyId, currency, onClose, onDone }: { mode: "create" | "edit" | "photos"; album: Album | null; companyId: string; currency: string; onClose: () => void; onDone: (message: string) => void }) {
  const [form, setForm] = useState({ title: album?.title || "", description: album?.description || "" });
  const [price, setPrice] = useState<PriceValue>({ isPremium: Boolean(album?.isPremium), price: album?.price ? String(album.price) : "" });
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const choose = (list: FileList | null) => {
    const chosen = Array.from(list || []);
    const problem = chosen.map((f) => [f.name, validateUploadFile(f, "image")] as const).find(([, p]) => p);
    setError(problem ? `${problem[0]}: ${problem[1]}` : "");
    setFiles(problem ? [] : chosen);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setProgress("Saving...");
    try {
      const photoUrls: string[] = [];
      for (const [i, file] of files.entries()) {
        setProgress(`Photo ${i + 1} of ${files.length}`);
        photoUrls.push(await uploadMediaFileWithProgress(file, { type: "image", companyId }));
      }
      if (mode === "create") await adminRequest(companyId, "photo-albums", "POST", { ...form, ...toPrice(price), photoUrls });
      if (mode === "edit") await adminRequest(companyId, `photo-albums/${album!.id}`, "PUT", { ...form, ...toPrice(price) });
      if (mode === "photos") for (const imageUrl of photoUrls) await adminRequest(companyId, "photos", "POST", { albumId: album!.id, imageUrl });
      onDone(mode === "photos" ? "Photos added." : "Album saved.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setProgress("");
    }
  };

  return (
    <Dialog title={mode === "create" ? "New album" : mode === "edit" ? "Edit album" : `Add photos to ${album?.title}`} onClose={() => !progress && onClose()}>
      <form onSubmit={submit} className="space-y-4">
        {mode !== "photos" && (
          <>
            <label className="block text-sm font-medium">Title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} /></label>
            <label className="block text-sm font-medium">Description<textarea rows={3} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} /></label>
            <PriceFields value={price} onChange={setPrice} currency={currency} />
          </>
        )}
        {mode !== "edit" && (
          <label className="block text-sm font-medium">
            Photos (up to 15 MB each)
            <input type="file" accept="image/*" multiple required onChange={(e) => choose(e.target.files)} className="mt-2 block w-full text-sm" />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          <span role="status" className="text-sm text-slate-600 dark:text-slate-400">{progress}</span>
          <button disabled={Boolean(progress) || (mode !== "edit" && files.length === 0)} className={primaryButton}>{progress ? "Please wait..." : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}
