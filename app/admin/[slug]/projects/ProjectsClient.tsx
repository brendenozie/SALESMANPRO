"use client";

import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Project, ProjectMilestoneItem } from "./page";
import MediaLibraryPickerModal, { PickedMediaAsset } from "@/components/admin/MediaLibraryPickerModal";
import { toast, Toaster } from "react-hot-toast";
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  BriefcaseIcon,
  CheckCircleIcon,
  CloudArrowUpIcon,
  CurrencyDollarIcon,
  DocumentTextIcon,
  FolderOpenIcon,
  GlobeAltIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlayCircleIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  TrophyIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface ClientProps {
  projectsData: Project[];
  companyId: string;
  slug?: string;
}

function parseMediaUrls(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
      }
    } catch {}
  }
  return [trimmed];
}

function serializeMediaUrls(urls: string[]): string | null {
  const clean = Array.from(new Set(urls.map((u) => u.trim()).filter(Boolean)));
  if (clean.length === 0) return null;
  if (clean.length === 1) return clean[0];
  return JSON.stringify(clean);
}

export async function uploadFiles(
  files: File[],
  type: "image" | "video" | "book",
  onProgress?: (progress: number, file: File) => void
): Promise<{ url: string; key: string; contentType: string }[]> {
  if (!files?.length) return [];

  const uploads = files.map(async (file) => {
    const res = await fetch(
      `${apiBaseUrl}/media/upload-session?filename=${encodeURIComponent(file.name)}&type=${type}&contentType=${encodeURIComponent(file.type)}`
    );

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to get upload URL: ${text}`);
    }

    const { uploadUrl, publicUrl, key, contentType } = await res.json();

    const xhr = new XMLHttpRequest();
    await new Promise<void>((resolve, reject) => {
      xhr.open("PUT", uploadUrl);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100), file);
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200) resolve();
        else reject(new Error(`Upload failed for ${file.name}: ${xhr.status}`));
      };

      xhr.onerror = () => reject(new Error(`Network error for ${file.name}`));
      xhr.send(file);
    });

    return { url: publicUrl, key, contentType };
  });

  return Promise.all(uploads);
}

const Modal = ({
  children,
  isOpen,
  onClose,
  title,
  maxWidth = "max-w-2xl",
}: {
  children: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
}) =>
  isOpen ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div
        className={`relative w-full ${maxWidth} rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900`}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          title="Close"
          aria-label="Close modal"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>

        <h3 className="mb-4 pr-8 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        <div className="text-slate-700 dark:text-slate-300">{children}</div>
      </div>
    </div>
  ) : null;

const statusStyles: Record<Project["status"], string> = {
  PLANNING: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300",
  ONGOING: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300",
  ARCHIVED: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  CANCELLED: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300",
};

const statusLabels: Record<Project["status"], string> = {
  PLANNING: "Planning",
  ONGOING: "Active",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
  CANCELLED: "Cancelled",
};

const StatCard = ({
  title,
  value,
  icon,
  accentClass,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  accentClass: string;
}) => (
  <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {title}
      </p>
      <h3 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{value}</h3>
    </div>
    <div
      className={`flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 ${accentClass}`}
    >
      {icon}
    </div>
  </div>
);

const ProjectCard = ({
  project,
  selected,
  onToggleSelect,
  onEdit,
  onDelete,
  onToggleArchive,
  onTogglePublic,
  onToggleFeatured,
  onOpenMilestones,
}: {
  project: Project;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onEdit: (p: Project) => void;
  onDelete: (id: string) => void;
  onToggleArchive: (p: Project) => void;
  onTogglePublic: (p: Project) => void;
  onToggleFeatured: (p: Project) => void;
  onOpenMilestones: (p: Project) => void;
}) => {
  const media = parseMediaUrls(project.mediaUrls);
  const docs = parseMediaUrls(project.documentUrls);
  const milestones = project.milestones || [];
  const completedMilestones = milestones.filter((m) => m.status === "COMPLETED").length;

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition-colors dark:bg-slate-900 ${
        selected
          ? "border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400"
          : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
      }`}
    >
      <div>
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect(project.id)}
              aria-label={`Select ${project.name}`}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="min-w-0">
              <h4 className="line-clamp-1 text-base font-bold text-slate-900 dark:text-slate-100">
                {project.name}
              </h4>
              {(project.clientName || project.category || project.location) && (
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {[project.clientName, project.category, project.location].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyles[project.status]}`}
          >
            {statusLabels[project.status] || project.status}
          </span>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTogglePublic(project)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              project.isPublic
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }`}
            title="Toggle visibility on public portfolio"
          >
            <GlobeAltIcon className="h-3 w-3" />
            {project.isPublic ? "Public" : "Private"}
          </button>

          <button
            type="button"
            onClick={() => onToggleFeatured(project)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              project.isFeatured
                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }`}
            title="Toggle featured status on public portfolio"
          >
            {project.isFeatured ? <StarSolid className="h-3 w-3" /> : <StarIcon className="h-3 w-3" />}
            {project.isFeatured ? "Featured" : "Feature"}
          </button>

          {docs.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
              <DocumentTextIcon className="h-3 w-3" />
              {docs.length} PDF{docs.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <p className="mb-4 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {project.description || "No project description added yet."}
        </p>

        {media.length > 0 && (
          <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
            {media.slice(0, 4).map((url, idx) => (
              <img
                key={idx}
                src={url}
                alt={`${project.name} attachment ${idx + 1}`}
                className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
              />
            ))}
            {media.length > 4 && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                +{media.length - 4} more
              </span>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Budget:{" "}
            <strong className="font-semibold text-slate-800 dark:text-slate-200">
              {project.budget !== null && project.budget !== undefined
                ? `$${project.budget.toLocaleString()}`
                : "Not set"}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onOpenMilestones(project)}
            className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <TrophyIcon className="h-3.5 w-3.5" />
            {milestones.length > 0
              ? `${completedMilestones}/${milestones.length} milestones`
              : "Add milestones"}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400 dark:text-slate-500">
            Updated {new Date(project.updatedAt).toLocaleDateString()}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleArchive(project)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              title={project.status === "ARCHIVED" ? "Restore project" : "Archive project"}
            >
              <ArchiveBoxIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(project)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              title="Edit project"
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(project.id)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              title="Delete project"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ProjectForm = ({
  onSubmit,
  onCancel,
  isLoading,
  companyId,
  project,
}: {
  onSubmit: (project: any) => void;
  onCancel: () => void;
  isLoading: boolean;
  companyId: string;
  project?: Project;
}) => {
  const [name, setName] = useState(project?.name || "");
  const [clientName, setClientName] = useState(project?.clientName || "");
  const [description, setDescription] = useState(project?.description || "");
  const [objectives, setObjectives] = useState(project?.objectives || "");
  const [deliverables, setDeliverables] = useState(project?.deliverables || "");
  const [outcomes, setOutcomes] = useState(project?.outcomes || "");
  const [category, setCategory] = useState(project?.category || "");
  const [location, setLocation] = useState(project?.location || "");
  const [startDate, setStartDate] = useState(
    project?.startDate ? new Date(project.startDate).toISOString().split("T")[0] : ""
  );
  const [endDate, setEndDate] = useState(
    project?.endDate ? new Date(project.endDate).toISOString().split("T")[0] : ""
  );
  const [status, setStatus] = useState<Project["status"]>(project?.status || "PLANNING");
  const [budget, setBudget] = useState<string>(
    project?.budget !== null && project?.budget !== undefined ? project.budget.toString() : ""
  );
  const [isPublic, setIsPublic] = useState<boolean>(Boolean(project?.isPublic));
  const [isFeatured, setIsFeatured] = useState<boolean>(Boolean(project?.isFeatured));
  const [seoTitle, setSeoTitle] = useState(project?.seoTitle || "");
  const [seoDescription, setSeoDescription] = useState(project?.seoDescription || "");
  const [mediaUrls, setMediaUrls] = useState<string[]>(() => parseMediaUrls(project?.mediaUrls));
  const [documentUrls, setDocumentUrls] = useState<string[]>(() => parseMediaUrls(project?.documentUrls));
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<"image" | "document" | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploading(true);
    setFormError(null);
    try {
      const results = await uploadFiles(files, "image", (progress, file) => {
        setUploadProgress((prev) => ({ ...prev, [file.name]: progress }));
      });
      setMediaUrls((prev) => [...prev, ...results.map((r) => r.url)]);
      toast.success("Images uploaded");
    } catch (err: any) {
      setFormError(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
      setUploadProgress({});
    }
  };

  const handleDocumentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploading(true);
    setFormError(null);
    try {
      const results = await uploadFiles(files, "book", (progress, file) => {
        setUploadProgress((prev) => ({ ...prev, [file.name]: progress }));
      });
      setDocumentUrls((prev) => [...prev, ...results.map((r) => r.url)]);
      toast.success("Documents uploaded");
    } catch (err: any) {
      setFormError(`Document upload failed: ${err.message}`);
    } finally {
      setUploading(false);
      setUploadProgress({});
    }
  };

  const handlePickedAssets = (assets: PickedMediaAsset[]) => {
    if (pickerMode === "image") {
      setMediaUrls((prev) => [...prev, ...assets.map((a) => a.url)]);
    } else if (pickerMode === "document") {
      setDocumentUrls((prev) => [...prev, ...assets.map((a) => a.url)]);
    }
    setPickerMode(null);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setFormError("Project name is required.");
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return setFormError("End date cannot be earlier than start date.");
    }

    const payload: any = {
      name: name.trim(),
      clientName: clientName.trim() || null,
      description: description.trim() || null,
      objectives: objectives.trim() || null,
      deliverables: deliverables.trim() || null,
      outcomes: outcomes.trim() || null,
      category: category.trim() || null,
      location: location.trim() || null,
      startDate: startDate ? new Date(startDate).toISOString() : null,
      endDate: endDate ? new Date(endDate).toISOString() : null,
      status,
      budget: budget !== "" ? parseFloat(budget) : null,
      isPublic: isFeatured ? true : isPublic,
      isFeatured,
      seoTitle: seoTitle.trim() || null,
      seoDescription: seoDescription.trim() || null,
      mediaUrls: serializeMediaUrls(mediaUrls),
      documentUrls: serializeMediaUrls(documentUrls),
    };

    if (project?.id) {
      onSubmit({ ...project, ...payload });
    } else {
      onSubmit({ ...payload, companyId });
    }
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500";
  const labelCls =
    "mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400";

  return (
    <form onSubmit={handleFormSubmit} className="max-h-[78vh] space-y-4 overflow-y-auto pr-1">
      {formError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Project Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputCls}
            placeholder="e.g. Regional Office Expansion"
            required
          />
        </div>
        <div>
          <label className={labelCls}>Client / Partner</label>
          <input
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className={inputCls}
            placeholder="e.g. Acme Holdings"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Category</label>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={inputCls}
            placeholder="e.g. Infrastructure, Consulting"
          />
        </div>
        <div>
          <label className={labelCls}>Location</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={inputCls}
            placeholder="e.g. Nairobi, Remote"
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Case Study Summary / Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className={inputCls}
          placeholder="Summarize the project scope and context..."
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Deliverables</label>
          <textarea
            value={deliverables}
            onChange={(e) => setDeliverables(e.target.value)}
            rows={2}
            className={inputCls}
            placeholder="Key deliverables shipped..."
          />
        </div>
        <div>
          <label className={labelCls}>Measured Outcomes</label>
          <textarea
            value={outcomes}
            onChange={(e) => setOutcomes(e.target.value)}
            rows={2}
            className={inputCls}
            placeholder="Business results, ROI, or impact..."
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Objectives</label>
        <input
          type="text"
          value={objectives}
          onChange={(e) => setObjectives(e.target.value)}
          className={inputCls}
          placeholder="Primary goals..."
        />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <label className={labelCls}>Start Date</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>End Date</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as Project["status"])}
            className={inputCls}
          >
            <option value="PLANNING">Planning</option>
            <option value="ONGOING">Active</option>
            <option value="COMPLETED">Completed</option>
            <option value="ARCHIVED">Archived</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Budget ($)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className={inputCls}
            placeholder="0.00"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Show on Public Portfolio</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={isFeatured}
            onChange={(e) => {
              setIsFeatured(e.target.checked);
              if (e.target.checked) setIsPublic(true);
            }}
            className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
          />
          <span>Feature in Showcase</span>
        </label>
      </div>

      {/* Images */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className={labelCls}>Project Images</label>
          <button
            type="button"
            onClick={() => setPickerMode("image")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <FolderOpenIcon className="h-3.5 w-3.5" />
            Choose from Media Library
          </button>
        </div>
        <div
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
            uploading
              ? "pointer-events-none border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              : "border-slate-200 bg-slate-50 hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-800/50"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            multiple
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />
          <CloudArrowUpIcon className="mx-auto mb-1 h-6 w-6 text-slate-400" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {uploading ? "Uploading..." : "Click to upload project images"}
          </p>
        </div>

        {mediaUrls.length > 0 && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {mediaUrls.map((url, index) => (
              <div
                key={index}
                className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
              >
                <img src={url} alt={`Attachment ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setMediaUrls((prev) => prev.filter((_, idx) => idx !== index))}
                  className="absolute right-1 top-1 rounded-full bg-rose-600 p-1 text-white opacity-0 shadow transition-opacity group-hover:opacity-100"
                  aria-label="Remove image"
                >
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PDF / Document Attachments */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className={labelCls}>Supporting Documents (PDF Brochures / Case Studies)</label>
          <button
            type="button"
            onClick={() => setPickerMode("document")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <FolderOpenIcon className="h-3.5 w-3.5" />
            Choose from Media Library
          </button>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="file"
            ref={docInputRef}
            multiple
            onChange={handleDocumentChange}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => docInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <DocumentTextIcon className="h-4 w-4" />
            Upload PDF Document
          </button>
        </div>
        {documentUrls.length > 0 && (
          <ul className="space-y-1.5">
            {documentUrls.map((url, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {url.split("/").pop() || `Document ${idx + 1}`}
                </a>
                <button
                  type="button"
                  onClick={() => setDocumentUrls((prev) => prev.filter((_, i) => i !== idx))}
                  className="ml-2 text-slate-400 hover:text-rose-600"
                  aria-label="Remove document"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {Object.keys(uploadProgress).length > 0 && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          {Object.entries(uploadProgress).map(([filename, progress]) => (
            <div key={filename} className="text-xs">
              <div className="mb-1 flex justify-between truncate text-slate-600 dark:text-slate-300">
                <span>{filename}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SEO */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-2">
        <div>
          <label className={labelCls}>SEO Meta Title</label>
          <input
            type="text"
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            className={inputCls}
            placeholder="Custom search title (optional)"
          />
        </div>
        <div>
          <label className={labelCls}>SEO Meta Description</label>
          <input
            type="text"
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
            className={inputCls}
            placeholder="Search snippet description (optional)"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          disabled={isLoading || uploading}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-50"
          disabled={isLoading || uploading}
        >
          {isLoading ? "Saving..." : project?.id ? "Save Changes" : "Create Project"}
        </button>
      </div>

      <MediaLibraryPickerModal
        isOpen={pickerMode !== null}
        onClose={() => setPickerMode(null)}
        companyId={companyId}
        allowedTypes={pickerMode === "document" ? ["DOCUMENT", "BOOK"] : ["IMAGE"]}
        multiple={true}
        onSelect={handlePickedAssets}
      />
    </form>
  );
};

const MilestonesModalContent = ({
  project,
  companyId,
  onProjectsUpdated,
}: {
  project: Project;
  companyId: string;
  onProjectsUpdated: () => Promise<void>;
}) => {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<"PENDING" | "IN_PROGRESS" | "COMPLETED" | "DELAYED">("PENDING");
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  const milestones: ProjectMilestoneItem[] = project.milestones || [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/project-milestones?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          title: title.trim(),
          dueDate: dueDate || null,
          status,
          progress: status === "COMPLETED" ? 100 : progress,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to add milestone");
      }
      setTitle("");
      setDueDate("");
      setStatus("PENDING");
      setProgress(0);
      await onProjectsUpdated();
      toast.success("Milestone added");
    } catch (err: any) {
      toast.error(err.message || "Could not add milestone");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (m: ProjectMilestoneItem) => {
    const nextStatus = m.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED";
    const nextProgress = nextStatus === "COMPLETED" ? 100 : 50;
    try {
      const res = await fetch(`${apiBaseUrl}/admin/project-milestones/${m.id}?companyId=${companyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, progress: nextProgress }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update milestone");
      }
      await onProjectsUpdated();
      toast.success(nextStatus === "COMPLETED" ? "Milestone marked completed" : "Milestone reopened");
    } catch (err: any) {
      toast.error(err.message || "Could not update milestone");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this milestone?")) return;
    try {
      const res = await fetch(`${apiBaseUrl}/admin/project-milestones/${id}?companyId=${companyId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to delete milestone");
      }
      await onProjectsUpdated();
      toast.success("Milestone deleted");
    } catch (err: any) {
      toast.error(err.message || "Could not delete milestone");
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50"
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Add Milestone / Achievement
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            placeholder="Milestone title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="DELAYED">Delayed</option>
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              Progress:
              <input
                type="number"
                min={0}
                max={100}
                value={status === "COMPLETED" ? 100 : progress}
                onChange={(e) => setProgress(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              %
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Adding..." : "Add Milestone"}
          </button>
        </div>
      </form>

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {milestones.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No milestones yet for this project.
          </p>
        ) : (
          milestones.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate text-sm font-medium ${
                    m.status === "COMPLETED" ? "line-through text-slate-400" : "text-slate-900 dark:text-slate-100"
                  }`}
                >
                  {m.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {m.progress}% · {m.status.toLowerCase().replace("_", " ")}
                  {m.dueDate ? ` · Due ${new Date(m.dueDate).toLocaleDateString()}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleComplete(m)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {m.status === "COMPLETED" ? "Reopen" : "Complete"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                  title="Delete milestone"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

const ProjectsClient: React.FC<ClientProps> = ({
  projectsData: initialProjectsData,
  companyId,
  slug,
}) => {
  const searchParams = useSearchParams();
  const [projectsData, setProjectsData] = useState<Project[]>(initialProjectsData);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"updated" | "created" | "name" | "budget">("updated");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [milestonesProjectId, setMilestonesProjectId] = useState<string | null>(null);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(false);

  const itemsPerPage = 6;

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const projectIdParam = searchParams?.get("projectId");
    if (projectIdParam) {
      const target = projectsData.find((p) => p.id === projectIdParam);
      if (target) setMilestonesProjectId(target.id);
    }
  }, [searchParams]);

  const refreshProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/projects?companyId=${companyId}`);
      if (res.ok) {
        const response = await res.json();
        if (!response.success || !Array.isArray(response.data)) {
          throw new Error(response.message || "Projects response was invalid.");
        }
        setProjectsData(response.data);
      } else {
        throw new Error(`Failed to fetch projects: ${res.statusText}`);
      }
    } catch (err: any) {
      setError(err.message || "Failed to refresh projects.");
      toast.error(err.message || "Failed to refresh projects");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  const filteredProjects = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return (projectsData || [])
      .filter((project) => {
        if (statusFilter === "PUBLIC" && !project.isPublic) return false;
        if (statusFilter !== "ALL" && statusFilter !== "PUBLIC" && project.status !== statusFilter) return false;
        if (!query) return true;
        return (
          project.name.toLowerCase().includes(query) ||
          (project.clientName || "").toLowerCase().includes(query) ||
          (project.description || "").toLowerCase().includes(query) ||
          (project.category || "").toLowerCase().includes(query) ||
          (project.location || "").toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.name.localeCompare(b.name);
        if (sortBy === "budget") return (b.budget || 0) - (a.budget || 0);
        if (sortBy === "created") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [projectsData, searchTerm, statusFilter, sortBy]);

  const totalProjects = projectsData.length;
  const ongoingProjects = projectsData.filter((p) => p.status === "ONGOING").length;
  const completedProjects = projectsData.filter((p) => p.status === "COMPLETED").length;
  const publicProjects = projectsData.filter((p) => p.isPublic).length;

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / itemsPerPage));
  const paginatedProjects = useMemo(() => {
    const indexOfFirstItem = (currentPage - 1) * itemsPerPage;
    return filteredProjects.slice(indexOfFirstItem, indexOfFirstItem + itemsPerPage);
  }, [filteredProjects, currentPage]);

  const statusCounts = useMemo(() => {
    return projectsData.reduce((acc, project) => {
      const label = statusLabels[project.status] || project.status;
      acc[label] = (acc[label] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  }, [projectsData]);

  const chartSeries = Object.values(statusCounts);
  const chartLabels = Object.keys(statusCounts);

  const chartOptions: any = {
    chart: { type: "donut", background: "transparent" },
    labels: chartLabels,
    colors: ["#f59e0b", "#10b981", "#0ea5e9", "#64748b", "#ef4444"],
    legend: {
      position: "bottom" as const,
      labels: { colors: isDark ? "#cbd5e1" : "#475569" },
    },
    stroke: { show: true, colors: [isDark ? "#0f172a" : "#ffffff"] },
    dataLabels: { enabled: false },
    plotOptions: { pie: { donut: { size: "76%" } } },
    tooltip: { theme: isDark ? "dark" : "light" },
  };

  const handleAddProject = async (newProject: Omit<Project, "id" | "createdAt" | "updatedAt">) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/projects?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newProject),
      });

      if (res.ok) {
        setIsAddModalOpen(false);
        await refreshProjects();
        toast.success("Project created");
      } else {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to add project.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to add project.");
      toast.error(err.message || "Failed to add project");
    } finally {
      setLoading(false);
    }
  };

  const handleEditProject = async (updatedProject: Project) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/projects/${updatedProject.id}?companyId=${companyId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedProject),
      });

      if (res.ok) {
        setIsEditModalOpen(false);
        await refreshProjects();
        toast.success("Project updated");
      } else {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to update project.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to update project.");
      toast.error(err.message || "Failed to update project");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleArchive = async (project: Project) => {
    const nextStatus = project.status === "ARCHIVED" ? "ONGOING" : "ARCHIVED";
    await handleEditProject({ ...project, status: nextStatus });
  };

  const handleTogglePublic = async (project: Project) => {
    await handleEditProject({ ...project, isPublic: !project.isPublic });
  };

  const handleToggleFeatured = async (project: Project) => {
    const nextFeatured = !project.isFeatured;
    await handleEditProject({
      ...project,
      isFeatured: nextFeatured,
      isPublic: nextFeatured ? true : project.isPublic,
    });
  };

  const handleDeleteProject = async (id: string) => {
    if (!confirm("Are you sure you want to delete this project? This action cannot be undone.")) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/projects/${id}?companyId=${companyId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        await refreshProjects();
        toast.success("Project deleted");
      } else {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to delete project.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to delete project.");
      toast.error(err.message || "Failed to delete project");
    } finally {
      setLoading(false);
    }
  };

  const handleBulkAction = async (
    action: "PUBLISH" | "UNPUBLISH" | "FEATURE" | "ARCHIVE" | "RESTORE" | "DELETE"
  ) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (action === "DELETE" && !confirm(`Delete ${ids.length} selected project(s)? This cannot be undone.`)) {
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/projects/bulk?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Bulk action failed");
      }
      setSelectedIds(new Set());
      await refreshProjects();
      toast.success(json.message || "Bulk action completed");
    } catch (err: any) {
      toast.error(err.message || "Bulk action failed");
    } finally {
      setLoading(false);
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = paginatedProjects.map((p) => p.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const milestonesProject = useMemo(
    () => projectsData.find((p) => p.id === milestonesProjectId) || null,
    [projectsData, milestonesProjectId]
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8 lg:px-8">
      <Toaster position="top-right" reverseOrder={false} />

      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            {slug && (
              <Link
                href={`/admin/${slug}`}
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <ArrowLeftIcon className="h-3.5 w-3.5" />
                Back to Company Portfolio
              </Link>
            )}
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Projects and case studies</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Manage portfolio projects, milestones, case studies, and what appears on your public website.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={refreshProjects}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              disabled={loading}
            >
              <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
            >
              <PlusIcon className="h-4 w-4" />
              Add project
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            title="Total projects"
            value={totalProjects}
            icon={<ListBulletIcon className="h-5 w-5" />}
            accentClass="text-slate-600 dark:text-slate-300"
          />
          <StatCard
            title="Active"
            value={ongoingProjects}
            icon={<PlayCircleIcon className="h-5 w-5" />}
            accentClass="text-amber-600 dark:text-amber-400"
          />
          <StatCard
            title="Completed"
            value={completedProjects}
            icon={<CheckCircleIcon className="h-5 w-5" />}
            accentClass="text-emerald-600 dark:text-emerald-400"
          />
          <StatCard
            title="Publicly visible"
            value={publicProjects}
            icon={<GlobeAltIcon className="h-5 w-5" />}
            accentClass="text-indigo-600 dark:text-indigo-400"
          />
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by project name, client, description, category, or location..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All projects</option>
              <option value="PUBLIC">Publicly visible</option>
              <option value="PLANNING">Planning</option>
              <option value="ONGOING">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort projects"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="updated">Recently updated</option>
              <option value="created">Newest created</option>
              <option value="name">Name (A–Z)</option>
              <option value="budget">Budget (high–low)</option>
            </select>
          </div>
        </div>

        {/* Bulk Action Toolbar */}
        {paginatedProjects.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={
                  paginatedProjects.length > 0 &&
                  paginatedProjects.every((p) => selectedIds.has(p.id))
                }
                onChange={toggleSelectAllVisible}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <span>
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : "Select all on page"}
              </span>
            </label>

            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleBulkAction("PUBLISH")}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  Make Public
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction("UNPUBLISH")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Make Private
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction("FEATURE")}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  Feature
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction("ARCHIVE")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction("DELETE")}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-1">
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Status breakdown
            </h2>
            <div className="flex min-h-[240px] items-center justify-center">
              {typeof window !== "undefined" && chartSeries.length > 0 ? (
                <Chart options={chartOptions} series={chartSeries} type="donut" width="100%" height={240} />
              ) : (
                <div className="text-center text-sm text-slate-500 dark:text-slate-400">
                  No project status data yet.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-2">
            {paginatedProjects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
                <BriefcaseIcon className="mx-auto mb-3 h-8 w-8 text-slate-400" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No projects match your current filters
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Create a new project or adjust your search criteria.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                >
                  <PlusIcon className="h-4 w-4" />
                  Add project
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {paginatedProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    selected={selectedIds.has(project.id)}
                    onToggleSelect={toggleSelectId}
                    onEdit={(p) => {
                      setCurrentProject(p);
                      setIsEditModalOpen(true);
                    }}
                    onDelete={handleDeleteProject}
                    onToggleArchive={handleToggleArchive}
                    onTogglePublic={handleTogglePublic}
                    onToggleFeatured={handleToggleFeatured}
                    onOpenMilestones={(p) => setMilestonesProjectId(p.id)}
                  />
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Previous
                </button>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Create Project">
        <ProjectForm
          companyId={companyId}
          onSubmit={handleAddProject}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={loading}
        />
      </Modal>

      {isEditModalOpen && currentProject && (
        <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Edit Project">
          <ProjectForm
            companyId={companyId}
            project={currentProject}
            onSubmit={handleEditProject}
            onCancel={() => setIsEditModalOpen(false)}
            isLoading={loading}
          />
        </Modal>
      )}

      {milestonesProject && (
        <Modal
          isOpen={Boolean(milestonesProject)}
          onClose={() => setMilestonesProjectId(null)}
          title={`Milestones · ${milestonesProject.name}`}
          maxWidth="max-w-2xl"
        >
          <MilestonesModalContent
            project={milestonesProject}
            companyId={companyId}
            onProjectsUpdated={refreshProjects}
          />
        </Modal>
      )}
    </main>
  );
};

export default ProjectsClient;
