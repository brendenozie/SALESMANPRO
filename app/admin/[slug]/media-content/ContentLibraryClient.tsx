"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import { DocumentTextIcon, FilmIcon, PhotoIcon, PlusIcon } from "@heroicons/react/24/outline";
import { uploadMediaFileWithProgress } from "@/lib/media/uploadClient";
import {
  Badge, ConfirmDelete, Dialog, PriceFields, Screen, State, adminRequest, errorText, field, panel, plainButton, primaryButton, toPrice, type PriceValue,
} from "@/components/admin/media/kit";

type Status = "Draft" | "Scheduled" | "Published" | "Archived";
interface Item {
  id: string;
  title: string;
  description?: string | null;
  excerpt?: string | null;
  type: string;
  status: Status;
  publishDate?: string | null;
  contentUrl?: string | null;
  thumbnailUrl?: string | null;
  category?: string | null;
  tags: string[];
  isPremium: boolean;
  price: number;
  photoAlbumId?: string | null;
  videoAlbumId?: string | null;
  createdAt: string;
}
interface Album {
  id: string;
  title: string;
}

const TYPES = [
  { value: "Article", label: "Text feature", Icon: DocumentTextIcon },
  { value: "VideoAlbum", label: "Video", Icon: FilmIcon },
  { value: "PhotoAlbum", label: "Photo gallery", Icon: PhotoIcon },
];
const typeOf = (type: string) => TYPES.find((t) => t.value === type) || TYPES[0];
const STATUS_TONE = { Published: "green", Scheduled: "amber", Draft: "slate", Archived: "slate" } as const;
const select = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
const pad = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function ContentLibraryClient({ companyId, slug, currency = "KES" }: { companyId: string; slug?: string; currency?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [remove, setRemove] = useState<Item | null>(null);

  // One request when typing stops, not one per letter.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(text.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [text]);

  const load = useCallback(async () => {
    setError("");
    try {
      const q = new URLSearchParams({ page: String(page), limit: "15" });
      if (search) q.set("search", search);
      if (type) q.set("type", type);
      if (status) q.set("status", status);
      const data = await adminRequest<{ items: Item[]; totalItems: number; totalPages: number }>(companyId, `content?${q}`);
      setItems(data?.items || []);
      setTotal(data?.totalItems || 0);
      setPages(data?.totalPages || 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [companyId, page, search, type, status]);
  useEffect(() => {
    load();
  }, [load]);

  const change = async (key: string, work: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await work();
      toast.success(done);
      setEditing(null);
      setRemove(null);
      await load();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy("");
    }
  };
  const filtered = Boolean(search || type || status);

  return (
    <Screen
      title="Content library"
      intro="Features that bring text, a video or a gallery together on one page of your website."
      actions={
        <>
          {slug && <Link href={`/site/${slug}/media/products`} target="_blank" className={plainButton}>See on website</Link>}
          <button type="button" onClick={() => setEditing("new")} className={primaryButton}><PlusIcon className="h-4 w-4" /> New item</button>
        </>
      }
    >
      <Toaster position="top-right" />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search" aria-label="Search" className={`${select} flex-1`} />
        <select aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className={select}>
          <option value="">All types</option>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={select}>
          <option value="">Any status</option>
          {Object.keys(STATUS_TONE).map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <State
        loading={loading}
        error={error}
        onRetry={load}
        empty={items.length === 0 && (filtered ? "Nothing matches. Try another word or filter." : (
          <>
            <p className="font-semibold text-slate-900 dark:text-white">Nothing here yet</p>
            <button type="button" onClick={() => setEditing("new")} className={`${primaryButton} mt-4`}>New item</button>
          </>
        ))}
      >
        <ul className={`${panel} divide-y divide-slate-200 dark:divide-slate-800`}>
          {items.map((item) => {
            const { Icon, label } = typeOf(item.type);
            return (
              <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" className="h-full w-full object-cover" /> : <Icon className="h-6 w-6 text-slate-400" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <Badge tone={STATUS_TONE[item.status] || "slate"}>{item.status}</Badge>
                    {label}
                    {item.category && <span>{item.category}</span>}
                    <span>{item.isPremium ? `${currency} ${item.price.toLocaleString()}` : "Free"}</span>
                    <span>{new Date(item.publishDate || item.createdAt).toLocaleDateString()}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.status === "Published" ? (
                    <button type="button" disabled={busy === item.id} onClick={() => change(item.id, () => adminRequest(companyId, `content/${item.id}`, "PUT", { status: "Draft" }), "Taken off your website.")} className={plainButton}>Unpublish</button>
                  ) : (
                    <button type="button" disabled={busy === item.id} onClick={() => change(item.id, () => adminRequest(companyId, `content/${item.id}`, "PUT", { status: "Published", ...(item.publishDate && new Date(item.publishDate) > new Date() ? { publishDate: new Date().toISOString() } : {}) }), "Published. It is on your website now.")} className={primaryButton}>Publish</button>
                  )}
                  <button type="button" onClick={() => setEditing(item)} className={plainButton}>Edit</button>
                  <button type="button" onClick={() => setRemove(item)} className={`${plainButton} !text-rose-700 dark:!text-rose-400`}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <span>{total} items</span>
            <div className="flex items-center gap-3">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={plainButton}>Previous</button>
              Page {page} of {pages}
              <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className={plainButton}>Next</button>
            </div>
          </div>
        )}
      </State>

      {editing && (
        <ItemDialog
          item={editing === "new" ? null : editing}
          companyId={companyId}
          currency={currency}
          busy={busy === "save"}
          onClose={() => setEditing(null)}
          onSave={(data) => change("save", () => (editing === "new" ? adminRequest(companyId, "content", "POST", data) : adminRequest(companyId, `content/${editing.id}`, "PUT", data)), "Saved.")}
        />
      )}
      {remove && (
        <ConfirmDelete
          what={`“${remove.title}”`}
          detail="The item is removed, also from your website. The album it shows is kept. To hide it for now, unpublish it."
          busy={busy === "remove"}
          onCancel={() => setRemove(null)}
          onConfirm={() => change("remove", () => adminRequest(companyId, `content/${remove.id}`, "DELETE"), "Deleted.")}
        />
      )}
    </Screen>
  );
}

function ItemDialog({ item, companyId, currency, busy, onClose, onSave }: { item: Item | null; companyId: string; currency: string; busy: boolean; onClose: () => void; onSave: (data: Record<string, unknown>) => void }) {
  const [form, setForm] = useState({
    title: item?.title || "",
    description: item?.description || "",
    type: item?.type || "Article",
    status: (item?.status || "Published") as Status,
    publishDate: toLocalInput(item?.publishDate),
    category: item?.category || "",
    tags: (item?.tags || []).filter((t) => t !== "featured").join(", "),
    contentUrl: item?.contentUrl || "",
    thumbnailUrl: item?.thumbnailUrl || "",
    albumId: (item?.type === "PhotoAlbum" ? item?.photoAlbumId : item?.videoAlbumId) || "",
  });
  const [price, setPrice] = useState<PriceValue>({ isPremium: Boolean(item?.isPremium), price: item?.price ? String(item.price) : "" });
  const [albums, setAlbums] = useState<{ PhotoAlbum: Album[]; VideoAlbum: Album[] }>({ PhotoAlbum: [], VideoAlbum: [] });
  const [progress, setProgress] = useState("");
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));

  useEffect(() => {
    Promise.all([adminRequest<Album[]>(companyId, "photos-albums"), adminRequest<Album[]>(companyId, "videos-albums")])
      .then(([PhotoAlbum, VideoAlbum]) => setAlbums({ PhotoAlbum: PhotoAlbum || [], VideoAlbum: VideoAlbum || [] }))
      .catch((err) => toast.error(errorText(err)));
  }, [companyId]);

  const upload = async (file: File | undefined, kind: "image" | "video") => {
    if (!file) return;
    try {
      const url = await uploadMediaFileWithProgress(file, { type: kind, companyId, onProgress: (p) => setProgress(`Uploading ${p}%`) });
      set(kind === "image" ? { thumbnailUrl: url } : { contentUrl: url });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setProgress("");
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
    onSave({
      title: form.title,
      description: form.description,
      type: form.type,
      status: form.status,
      publishDate: form.publishDate ? new Date(form.publishDate).toISOString() : "",
      category: form.category,
      tags: item?.tags.includes("featured") ? [...tags, "featured"] : tags,
      contentUrl: form.type === "VideoAlbum" ? form.contentUrl : "",
      thumbnailUrl: form.thumbnailUrl,
      photoAlbumId: form.type === "PhotoAlbum" ? form.albumId : "",
      videoAlbumId: form.type === "VideoAlbum" ? form.albumId : "",
      ...toPrice(price),
    });
  };

  const choices = form.type === "PhotoAlbum" ? albums.PhotoAlbum : form.type === "VideoAlbum" ? albums.VideoAlbum : [];
  return (
    <Dialog title={item ? "Edit item" : "New item"} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">Title<input required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} className={field} /></label>
        <label className="block text-sm font-medium">Text<textarea rows={5} maxLength={20000} value={form.description} onChange={(e) => set({ description: e.target.value })} className={field} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Type
            <select value={form.type} onChange={(e) => set({ type: e.target.value, albumId: "" })} className={field}>
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          {form.type !== "Article" && (
            <label className="block text-sm font-medium">
              Album
              <select required={form.type === "PhotoAlbum" || !form.contentUrl} value={form.albumId} onChange={(e) => set({ albumId: e.target.value })} className={field}>
                <option value="">{form.type === "VideoAlbum" ? "None, use the file below" : "Choose an album"}</option>
                {choices.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </select>
            </label>
          )}
        </div>
        {form.type === "VideoAlbum" && (
          <label className="block text-sm font-medium">
            Video file, when it is not in an album
            <input type="file" accept="video/*" onChange={(e) => upload(e.target.files?.[0], "video")} className="mt-2 block w-full text-sm" />
            {form.contentUrl && <span className="mt-1 block break-all font-normal text-slate-600 dark:text-slate-400">Using {form.contentUrl.split("/").pop()} <button type="button" className="underline" onClick={() => set({ contentUrl: "" })}>Remove</button></span>}
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Status
            <select value={form.status} onChange={(e) => set({ status: e.target.value as Status })} className={field}>
              <option value="Published">Published</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Draft">Draft</option>
              <option value="Archived">Archived</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            {form.status === "Scheduled" ? "Goes live at" : "Date (optional)"}
            <input type="datetime-local" required={form.status === "Scheduled"} value={form.publishDate} onChange={(e) => set({ publishDate: e.target.value })} className={field} />
          </label>
          <label className="block text-sm font-medium">Category<input maxLength={100} value={form.category} onChange={(e) => set({ category: e.target.value })} className={field} /></label>
          <label className="block text-sm font-medium">Tags, separated by commas<input value={form.tags} onChange={(e) => set({ tags: e.target.value })} className={field} /></label>
        </div>
        <PriceFields value={price} onChange={setPrice} currency={currency} />
        <label className="block text-sm font-medium">
          Picture
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {form.thumbnailUrl && <img src={form.thumbnailUrl} alt="" className="mt-1 h-32 rounded-lg object-cover" />}
          <input type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0], "image")} className="mt-2 block w-full text-sm" />
        </label>
        <div className="flex items-center justify-end gap-3">
          <span role="status" className="text-sm text-slate-600 dark:text-slate-400">{progress}</span>
          <button disabled={busy || Boolean(progress)} className={primaryButton}>{busy ? "Saving..." : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}
