"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import { FilmIcon, PlusIcon } from "@heroicons/react/24/outline";
import { uploadMediaFileWithProgress, validateUploadFile } from "@/lib/media/uploadClient";
import { readVideoFile } from "@/lib/media/videoFile";
import {
  Badge, ConfirmDelete, Dialog, PriceFields, Screen, State, adminRequest, errorText, field, panel, plainButton, primaryButton, toPrice, type PriceValue,
} from "@/components/admin/media/kit";

interface Video {
  id: string;
  title: string;
  description: string;
  url: string;
  thumbnailUrl: string;
  duration: string;
  status: "DRAFT" | "PROCESSING" | "PUBLISHED" | "ARCHIVED" | "REJECTED";
  views: number;
  tags: string[];
  isPremium: boolean;
  price: number;
}
interface Album {
  id: string;
  title: string;
  description: string;
  videos: Video[];
}

const STATUS = {
  PUBLISHED: { tone: "green", label: "On the website" },
  DRAFT: { tone: "slate", label: "Draft" },
  PROCESSING: { tone: "amber", label: "Processing" },
  ARCHIVED: { tone: "slate", label: "Archived" },
  REJECTED: { tone: "rose", label: "Rejected" },
} as const;

const length = (seconds: string) => {
  const s = Math.round(Number(seconds) || 0);
  return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "";
};

export default function VideoGalleryClient({ companyId, slug, currency = "KES" }: { companyId: string; slug?: string; currency?: string }) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [upload, setUpload] = useState<{ album: Album | null } | null>(null);
  const [editAlbum, setEditAlbum] = useState<Album | null>(null);
  const [editVideo, setEditVideo] = useState<Video | null>(null);
  const [remove, setRemove] = useState<{ kind: "album"; item: Album } | { kind: "video"; item: Video } | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setAlbums((await adminRequest<Album[]>(companyId, "video-albums")) || []);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [companyId]);
  useEffect(() => {
    load();
  }, [load]);

  /** Runs a change, says how it went, and reloads. True when it worked. */
  const change = async (key: string, work: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await work();
      toast.success(done);
      await load();
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    } finally {
      setBusy("");
    }
  };

  const setStatus = (video: Video, status: Video["status"]) =>
    change(video.id, () => adminRequest(companyId, `videos/${video.id}`, "PUT", { status }), status === "PUBLISHED" ? "Published. It is on your website now." : "Taken off your website.");

  const confirmRemove = async () => {
    if (!remove) return;
    const path = remove.kind === "album" ? `video-albums/${remove.item.id}` : `videos/${remove.item.id}`;
    if (await change("remove", () => adminRequest(companyId, path, "DELETE"), "Deleted.")) setRemove(null);
  };

  return (
    <Screen
      title="Videos"
      intro="Upload videos into albums, set a price if you want one, then publish."
      actions={
        <>
          {slug && <Link href={`/site/${slug}/media/products?type=VIDEO`} target="_blank" className={plainButton}>See on website</Link>}
          <button type="button" onClick={() => setUpload({ album: null })} className={primaryButton}><PlusIcon className="h-4 w-4" /> New album</button>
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
            <FilmIcon className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-3 font-semibold text-slate-900 dark:text-white">No videos yet</p>
            <p className="mt-1 text-sm">Create an album and upload your first video.</p>
            <button type="button" onClick={() => setUpload({ album: null })} className={`${primaryButton} mt-4`}>New album</button>
          </>
        )}
      >
        <div className="space-y-6">
          {albums.map((album) => (
            <section key={album.id} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="font-semibold">{album.title}</h2>
                  {album.description && <p className="text-sm text-slate-600 dark:text-slate-400">{album.description}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setUpload({ album })} className={plainButton}>Add videos</button>
                  <button type="button" onClick={() => setEditAlbum(album)} className={plainButton}>Edit</button>
                  <button type="button" onClick={() => setRemove({ kind: "album", item: album })} className={`${plainButton} !text-rose-700 dark:!text-rose-400`}>Delete</button>
                </div>
              </div>
              {album.videos.length === 0 ? (
                <p className="p-4 text-sm text-slate-600 dark:text-slate-400">This album is empty.</p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {album.videos.map((video) => {
                    const status = STATUS[video.status] || STATUS.DRAFT;
                    return (
                      <li key={video.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                        <div className="relative flex aspect-video w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800 sm:w-40">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" className="h-full w-full object-cover" /> : <FilmIcon className="h-8 w-8 text-slate-400" />}
                          {length(video.duration) && <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 text-xs text-white">{length(video.duration)}</span>}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{video.title}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                            <Badge tone={status.tone}>{status.label}</Badge>
                            <span>{video.isPremium ? `${currency} ${video.price.toLocaleString()}` : "Free"}</span>
                            <span>{video.views.toLocaleString()} views</span>
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {video.status === "PUBLISHED" ? (
                            <button type="button" disabled={busy === video.id} onClick={() => setStatus(video, "DRAFT")} className={plainButton}>Unpublish</button>
                          ) : (
                            <button type="button" disabled={busy === video.id} onClick={() => setStatus(video, "PUBLISHED")} className={primaryButton}>Publish</button>
                          )}
                          <button type="button" onClick={() => setEditVideo(video)} className={plainButton}>Edit</button>
                          <button type="button" onClick={() => setRemove({ kind: "video", item: video })} className={`${plainButton} !text-rose-700 dark:!text-rose-400`}>Delete</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      </State>

      {upload && <UploadDialog album={upload.album} companyId={companyId} currency={currency} onClose={() => setUpload(null)} onDone={(n) => { setUpload(null); toast.success(n === 1 ? "Video added." : `${n} videos added.`); load(); }} />}
      {editAlbum && (
        <AlbumDialog
          album={editAlbum}
          busy={busy === "album"}
          onClose={() => setEditAlbum(null)}
          onSave={async (data) => {
            if (await change("album", () => adminRequest(companyId, `video-albums/${editAlbum.id}`, "PUT", data), "Album saved.")) setEditAlbum(null);
          }}
        />
      )}
      {editVideo && (
        <VideoDialog
          video={editVideo}
          companyId={companyId}
          currency={currency}
          busy={busy === "video"}
          onClose={() => setEditVideo(null)}
          onSave={async (data) => {
            if (await change("video", () => adminRequest(companyId, `videos/${editVideo.id}`, "PUT", data), "Video saved.")) setEditVideo(null);
          }}
        />
      )}
      {remove && (
        <ConfirmDelete
          what={`“${remove.item.title}”`}
          detail={remove.kind === "album" ? `The album and its ${remove.item.videos.length} videos are removed, also from your website.` : "The video is removed, also from your website. People who bought it lose it."}
          busy={busy === "remove"}
          onCancel={() => setRemove(null)}
          onConfirm={confirmRemove}
        />
      )}
    </Screen>
  );
}

function AlbumDialog({ album, busy, onClose, onSave }: { album: Album; busy: boolean; onClose: () => void; onSave: (d: { title: string; description: string }) => void }) {
  const [form, setForm] = useState({ title: album.title, description: album.description });
  return (
    <Dialog title="Edit album" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave(form); }} className="space-y-4">
        <label className="block text-sm font-medium">Title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} /></label>
        <label className="block text-sm font-medium">Description<textarea rows={3} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} /></label>
        <div className="flex justify-end"><button disabled={busy} className={primaryButton}>{busy ? "Saving..." : "Save"}</button></div>
      </form>
    </Dialog>
  );
}

function VideoDialog({ video, companyId, currency, busy, onClose, onSave }: { video: Video; companyId: string; currency: string; busy: boolean; onClose: () => void; onSave: (d: Record<string, unknown>) => void }) {
  const [form, setForm] = useState({ title: video.title, description: video.description, tags: video.tags.filter((t) => t !== "featured").join(", "), thumbnailUrl: video.thumbnailUrl });
  const [price, setPrice] = useState<PriceValue>({ isPremium: video.isPremium, price: video.price ? String(video.price) : "" });
  const [replacement, setReplacement] = useState<{ url: string; duration?: number } | null>(null);
  const [progress, setProgress] = useState("");

  const pick = async (file: File | undefined, type: "image" | "video") => {
    if (!file) return;
    try {
      const url = await uploadMediaFileWithProgress(file, { type, companyId, onProgress: (p) => setProgress(`Uploading ${p}%`) });
      if (type === "image") setForm((f) => ({ ...f, thumbnailUrl: url }));
      else setReplacement({ url, duration: (await readVideoFile(file)).duration });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setProgress("");
    }
  };

  return (
    <Dialog title="Edit video" onClose={onClose} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
          onSave({
            title: form.title,
            description: form.description,
            thumbnailUrl: form.thumbnailUrl,
            tags: video.tags.includes("featured") ? [...tags, "featured"] : tags,
            ...toPrice(price),
            ...(replacement || {}),
          });
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-medium">Title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} /></label>
        <label className="block text-sm font-medium">Description<textarea rows={4} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} /></label>
        <label className="block text-sm font-medium">
          Categories and tags, separated by commas
          <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="Documentary, Behind the scenes" className={field} />
        </label>
        <PriceFields value={price} onChange={setPrice} currency={currency} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Picture
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {form.thumbnailUrl && <img src={form.thumbnailUrl} alt="" className="mt-1 aspect-video w-full rounded-lg object-cover" />}
            <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0], "image")} className="mt-2 block w-full text-sm" />
          </label>
          <label className="block text-sm font-medium">
            Replace the video file
            <input type="file" accept="video/*" onChange={(e) => pick(e.target.files?.[0], "video")} className="mt-2 block w-full text-sm" />
            {replacement && <span className="mt-1 block text-emerald-700 dark:text-emerald-400">New file ready. Save to use it.</span>}
          </label>
        </div>
        <div className="flex items-center justify-end gap-3">
          <span role="status" className="text-sm text-slate-600 dark:text-slate-400">{progress}</span>
          <button disabled={busy || Boolean(progress)} className={primaryButton}>{busy ? "Saving..." : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function UploadDialog({ album, companyId, currency, onClose, onDone }: { album: Album | null; companyId: string; currency: string; onClose: () => void; onDone: (count: number) => void }) {
  const [form, setForm] = useState({ title: "", description: "" });
  const [price, setPrice] = useState<PriceValue>({ isPremium: false, price: "" });
  const [publish, setPublish] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const choose = (list: FileList | null) => {
    const chosen = Array.from(list || []);
    const problem = chosen.map((f) => [f.name, validateUploadFile(f, "video")] as const).find(([, p]) => p);
    setError(problem ? `${problem[0]}: ${problem[1]}` : "");
    setFiles(problem ? [] : chosen);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const videos: Array<Record<string, unknown>> = [];
      for (const [i, file] of files.entries()) {
        const label = files.length > 1 ? `Video ${i + 1} of ${files.length}` : "Uploading";
        const { duration, poster } = await readVideoFile(file);
        const url = await uploadMediaFileWithProgress(file, { type: "video", companyId, onProgress: (p) => setProgress(`${label}: ${p}%`) });
        // The picture is a nicety. Without it the video still works.
        const thumbnailUrl = poster ? await uploadMediaFileWithProgress(poster, { type: "image", companyId }).catch(() => "") : "";
        videos.push({ title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 200) || "Untitled video", url, thumbnailUrl, duration, status: publish ? "PUBLISHED" : "DRAFT", ...toPrice(price) });
      }
      setProgress("Saving...");
      if (album) for (const video of videos) await adminRequest(companyId, "videos", "POST", { ...video, albumId: album.id });
      else await adminRequest(companyId, "video-albums", "POST", { ...form, videoDetails: videos });
      onDone(videos.length);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setProgress("");
    }
  };

  return (
    <Dialog title={album ? `Add videos to ${album.title}` : "New album"} onClose={() => !progress && onClose()}>
      <form onSubmit={submit} className="space-y-4">
        {!album && (
          <>
            <label className="block text-sm font-medium">Album title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} /></label>
            <label className="block text-sm font-medium">Description<textarea rows={2} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} /></label>
          </>
        )}
        <label className="block text-sm font-medium">
          Video files (MP4, WebM or MOV, up to 100 MB each)
          <input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v" multiple required onChange={(e) => choose(e.target.files)} className="mt-2 block w-full text-sm" />
        </label>
        <PriceFields value={price} onChange={setPrice} currency={currency} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Publish on the website straight away</label>
        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          <span role="status" className="text-sm text-slate-600 dark:text-slate-400">{progress}</span>
          <button disabled={Boolean(progress) || files.length === 0} className={primaryButton}>{progress ? "Please wait..." : "Upload"}</button>
        </div>
      </form>
    </Dialog>
  );
}
