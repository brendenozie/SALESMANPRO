"use client";

import React, { useCallback, useEffect, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import { CalendarIcon, PlusIcon } from "@heroicons/react/24/outline";
import { Badge, ConfirmDelete, Dialog, Screen, State, adminRequest, errorText, field, panel, plainButton, primaryButton } from "@/components/admin/media/kit";

interface Item {
  id: string;
  title: string;
  type: string;
  status: string;
  publishDate: string | null;
}
interface Album {
  id: string;
  title: string;
}
const TYPE_LABEL: Record<string, string> = { Article: "Feature", PhotoAlbum: "Photo gallery", VideoAlbum: "Video album" };

const pad = (n: number) => String(n).padStart(2, "0");
/** The value a date and time box expects, in this computer's time zone. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function ScheduleClient({ companyId }: { companyId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [photoAlbums, setPhotoAlbums] = useState<Album[]>([]);
  const [videoAlbums, setVideoAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [remove, setRemove] = useState<Item | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [content, photos, videos] = await Promise.all([
        adminRequest<{ items: Item[] }>(companyId, "content?status=Scheduled&limit=100"),
        adminRequest<Album[]>(companyId, "photos-albums"),
        adminRequest<Album[]>(companyId, "videos-albums"),
      ]);
      setItems(content?.items || []);
      setPhotoAlbums(photos || []);
      setVideoAlbums(videos || []);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [companyId]);
  useEffect(() => {
    load();
  }, [load]);

  const change = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setEditing(null);
      setRemove(null);
      await load();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const now = Date.now();
  return (
    <Screen
      title="Publishing schedule"
      intro="Items go on your website by themselves at the time you choose."
      actions={<button type="button" onClick={() => setEditing("new")} className={primaryButton}><PlusIcon className="h-4 w-4" /> Schedule something</button>}
    >
      <Toaster position="top-right" />
      <State
        loading={loading}
        error={error}
        onRetry={load}
        empty={items.length === 0 && (
          <>
            <CalendarIcon className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-3 font-semibold text-slate-900 dark:text-white">Nothing is scheduled</p>
          </>
        )}
      >
        <ul className={`${panel} divide-y divide-slate-200 dark:divide-slate-800`}>
          {items.map((item) => {
            const live = Boolean(item.publishDate && new Date(item.publishDate).getTime() <= now);
            return (
              <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <Badge tone={live ? "green" : "amber"}>{live ? "On the website" : "Waiting"}</Badge>
                    {TYPE_LABEL[item.type] || item.type}
                    <span>{item.publishDate ? new Date(item.publishDate).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "No date"}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!live && (
                    <button type="button" disabled={busy} onClick={() => change(() => adminRequest(companyId, `content/${item.id}`, "PUT", { status: "Published", publishDate: new Date().toISOString() }), "Published. It is on your website now.")} className={primaryButton}>
                      Publish now
                    </button>
                  )}
                  <button type="button" onClick={() => setEditing(item)} className={plainButton}>Change time</button>
                  <button type="button" disabled={busy} onClick={() => change(() => adminRequest(companyId, `content/${item.id}`, "PUT", { status: "Draft" }), "Moved back to drafts.")} className={plainButton}>Unschedule</button>
                  <button type="button" onClick={() => setRemove(item)} className={`${plainButton} !text-rose-700 dark:!text-rose-400`}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      </State>

      {editing && (
        <ScheduleDialog
          item={editing === "new" ? null : editing}
          photoAlbums={photoAlbums}
          videoAlbums={videoAlbums}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={(data) =>
            change(
              () => (editing === "new" ? adminRequest(companyId, "content", "POST", { ...data, status: "Scheduled" }) : adminRequest(companyId, `content/${editing.id}`, "PUT", { title: data.title, publishDate: data.publishDate, status: "Scheduled" })),
              "Scheduled.",
            )
          }
        />
      )}
      {remove && <ConfirmDelete what={`“${remove.title}”`} detail="The item is removed. The album it shows is kept." busy={busy} onCancel={() => setRemove(null)} onConfirm={() => change(() => adminRequest(companyId, `content/${remove.id}`, "DELETE"), "Deleted.")} />}
    </Screen>
  );
}

function ScheduleDialog({ item, photoAlbums, videoAlbums, busy, onClose, onSave }: { item: Item | null; photoAlbums: Album[]; videoAlbums: Album[]; busy: boolean; onClose: () => void; onSave: (data: Record<string, any>) => void }) {
  const [form, setForm] = useState({ title: item?.title || "", type: item?.type || "VideoAlbum", albumId: "", description: "", publishDate: toLocalInput(item?.publishDate || null) });
  const albums = form.type === "PhotoAlbum" ? photoAlbums : form.type === "VideoAlbum" ? videoAlbums : [];
  return (
    <Dialog title={item ? "Change the time" : "Schedule something"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            title: form.title,
            type: form.type,
            description: form.description,
            publishDate: new Date(form.publishDate).toISOString(),
            ...(form.type === "PhotoAlbum" ? { photoAlbumId: form.albumId } : form.type === "VideoAlbum" ? { videoAlbumId: form.albumId } : {}),
          });
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-medium">Title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} /></label>
        {!item && (
          <>
            <label className="block text-sm font-medium">
              What to publish
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, albumId: "" })} className={field}>
                <option value="VideoAlbum">Video album</option>
                <option value="PhotoAlbum">Photo gallery</option>
                <option value="Article">Text feature</option>
              </select>
            </label>
            {form.type !== "Article" && (
              <label className="block text-sm font-medium">
                Album
                <select required value={form.albumId} onChange={(e) => setForm({ ...form, albumId: e.target.value })} className={field}>
                  <option value="">Choose an album</option>
                  {albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
                {form.type === "VideoAlbum" && <span className="mt-1 block font-normal text-slate-600 dark:text-slate-400">Only its published videos are shown.</span>}
              </label>
            )}
            <label className="block text-sm font-medium">Text<textarea rows={3} maxLength={20000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} /></label>
          </>
        )}
        <label className="block text-sm font-medium">Date and time<input type="datetime-local" required value={form.publishDate} onChange={(e) => setForm({ ...form, publishDate: e.target.value })} className={field} /></label>
        <div className="flex justify-end"><button disabled={busy} className={primaryButton}>{busy ? "Saving..." : "Save"}</button></div>
      </form>
    </Dialog>
  );
}
