"use client";

import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { parseDetailedMediaList } from "@/lib/media-normalizer";
import { TrashIcon, StarIcon, PencilSquareIcon, CheckIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";

export interface GalleryItem {
  id: string;
  imageUrl: string;
  caption?: string | null;
  altText?: string | null;
  featured?: boolean;
  order?: number;
  mediaType?: "IMAGE" | "VIDEO" | string;
}

function SortableMedia({
  item,
  onDelete,
  onToggleFeatured,
  onSaveMetadata,
}: {
  item: GalleryItem;
  onDelete: (id: string) => void;
  onToggleFeatured: (id: string, featured: boolean) => void;
  onSaveMetadata: (id: string, caption: string, altText: string) => Promise<void>;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const [isEditing, setIsEditing] = useState(false);
  const [caption, setCaption] = useState(item.caption || "");
  const [altText, setAltText] = useState(item.altText || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCaption(item.caption || "");
    setAltText(item.altText || "");
  }, [item.caption, item.altText]);

  const { videos } = parseDetailedMediaList([item.imageUrl]);
  const isVideo = item.mediaType === "VIDEO" || videos.length > 0;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveMetadata(item.id, caption, altText);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
      }}
      className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:shadow-md dark:border-slate-700 dark:bg-slate-800"
    >
      <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
        {isVideo ? (
          <div className="relative flex h-44 w-full items-center justify-center bg-slate-900">
            <video
              src={item.imageUrl}
              className="h-44 w-full object-cover"
              muted
              playsInline
              preload="metadata"
            />
            <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
              Video
            </span>
          </div>
        ) : (
          <div className="relative h-44 w-full bg-slate-100 dark:bg-slate-900">
            <img
              src={item.imageUrl}
              alt={item.altText || item.caption || "Gallery item"}
              className="h-44 w-full object-cover"
              loading="lazy"
            />
          </div>
        )}
      </div>

      <div className="absolute right-2 top-2 flex items-center gap-1.5 opacity-95 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsEditing((prev) => !prev);
          }}
          className="rounded-lg bg-black/55 p-1.5 text-white backdrop-blur-md transition-colors hover:bg-black/75"
          title="Edit caption and alt text"
        >
          <PencilSquareIcon className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFeatured(item.id, !item.featured);
          }}
          className={`rounded-lg p-1.5 backdrop-blur-md transition-colors ${
            item.featured
              ? "bg-amber-500 text-white shadow-sm"
              : "bg-black/55 text-white hover:bg-black/75"
          }`}
          title={item.featured ? "Remove featured spotlight" : "Feature this item"}
        >
          {item.featured ? <StarSolid className="h-3.5 w-3.5" /> : <StarIcon className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (confirm("Delete this gallery media item?")) {
              onDelete(item.id);
            }
          }}
          className="rounded-lg bg-rose-600/85 p-1.5 text-white backdrop-blur-md transition-colors hover:bg-rose-600"
          title="Delete media"
        >
          <TrashIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {isEditing ? (
        <div className="space-y-2 border-t border-slate-100 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Caption..."
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="text"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Alt text..."
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              title="Cancel"
            >
              <XMarkIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded bg-indigo-600 p-1 text-white hover:bg-indigo-700 disabled:opacity-50"
              title="Save"
            >
              <CheckIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        (item.caption || item.altText) && (
          <div className="border-t border-slate-100 bg-white/95 p-2.5 text-[11px] dark:border-slate-700/60 dark:bg-slate-800/95">
            <p className="truncate font-medium text-slate-700 dark:text-slate-200">
              {item.caption || item.altText}
            </p>
          </div>
        )
      )}
    </div>
  );
}

export default function GalleryReorderGrid({
  galleryId,
  companyId,
  items,
  onItemsChanged,
}: {
  galleryId: string;
  companyId?: string;
  items: GalleryItem[];
  onItemsChanged?: () => Promise<void>;
}) {
  const [images, setImages] = useState<GalleryItem[]>(items);
  const sensors = useSensors(useSensor(PointerSensor));

  useEffect(() => {
    setImages(items);
  }, [items, galleryId]);

  const tenantQuery = companyId ? `?companyId=${companyId}` : "";

  const onDragEnd = async (event: any) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = images.findIndex((i) => i.id === active.id);
    const newIndex = images.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const previous = images;
    const newOrder = arrayMove(images, oldIndex, newIndex);
    setImages(newOrder);

    try {
      const res = await fetch(`/api/admin/galleries-items/reorder${tenantQuery}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          galleryId,
          orderedIds: newOrder.map((i) => i.id),
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || "Failed to reorder items");
      }
      toast.success("Order updated");
      if (onItemsChanged) await onItemsChanged();
    } catch (e: any) {
      setImages(previous);
      toast.error(e.message || "Could not save new order");
    }
  };

  const handleDelete = async (id: string) => {
    const previous = images;
    setImages((prev) => prev.filter((i) => i.id !== id));
    try {
      const res = await fetch(
        `/api/admin/galleries-items?id=${id}${companyId ? `&companyId=${companyId}` : ""}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || "Failed to delete item");
      }
      toast.success("Media item deleted");
      if (onItemsChanged) await onItemsChanged();
    } catch (e: any) {
      setImages(previous);
      toast.error(e.message || "Could not delete media item");
    }
  };

  const handleToggleFeatured = async (id: string, featured: boolean) => {
    const previous = images;
    setImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, featured } : item))
    );
    try {
      const res = await fetch(`/api/admin/galleries-items${tenantQuery}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, featured }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || "Failed to update featured state");
      }
      toast.success(featured ? "Marked as featured" : "Removed from featured");
      if (onItemsChanged) await onItemsChanged();
    } catch (e: any) {
      setImages(previous);
      toast.error(e.message || "Could not update item");
    }
  };

  const handleSaveMetadata = async (id: string, caption: string, altText: string) => {
    const res = await fetch(`/api/admin/galleries-items${tenantQuery}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, caption: caption || null, altText: altText || null }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      toast.error(json.message || "Failed to save metadata");
      throw new Error(json.message || "Failed to save metadata");
    }
    setImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, caption, altText } : item))
    );
    toast.success("Media details saved");
    if (onItemsChanged) await onItemsChanged();
  };

  if (!images || images.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-12 text-center text-slate-400 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500">
        <p className="text-sm">No media items in this gallery yet.</p>
        <p className="mt-1 text-xs text-slate-400">
          Upload images or videos on the left to populate this gallery.
        </p>
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={images.map((i) => i.id)}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {images.map((item) => (
            <SortableMedia
              key={item.id}
              item={item}
              onDelete={handleDelete}
              onToggleFeatured={handleToggleFeatured}
              onSaveMetadata={handleSaveMetadata}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
