"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  UserIcon,
  EnvelopeIcon,
  PhoneIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  CalendarDaysIcon,
  ClipboardDocumentListIcon,
  WalletIcon,
  ArrowPathIcon,
  CheckIcon,
  DocumentTextIcon,
  TagIcon,
  BriefcaseIcon,
  FireIcon,
  SparklesIcon,
  FunnelIcon,
  XMarkIcon,
  Squares2X2Icon,
  ListBulletIcon,
  ChartBarIcon,
  ArrowTrendingUpIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import toast, { Toaster } from "react-hot-toast";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type ClientStatus = "ACTIVE" | "EXPIRED" | "FROZEN" | "PENDING";
export type ConsumerType = "lead" | "buyer" | "hybrid";
export type ConsumerStage =
  | "new"
  | "contacted"
  | "qualified"
  | "negotiation"
  | "converted"
  | "lost";
export type ConsumerStatus = "active" | "suspended" | "archived";

export type ConsumerProfile = {
  id: string;
  userId: string;
  loginCode?: string;
  companyId?: string;

  user: {
    name: string;
    email: string;
    phone?: string;
    image?: string;
  };

  bio?: string;
  type: ConsumerType;
  stage: ConsumerStage;
  source?: string;
  assignedAgent?: string;
  interest: string[];

  preferredTypes: string[];
  budgetRange?: string;
  budgetMin?: number;
  budgetMax?: number;

  totalOrders: number;
  totalSpent: number;
  averageOrderValue: number;
  lastPurchaseAt?: string;

  activityScore: number;
  lastActivity?: string;
  lastLogin?: string;

  tags: string[];
  notes?: string;
  status: ConsumerStatus;

  membershipType?: string;
  membershipStatus: ClientStatus;
  joinDate?: string;
  photoUrl?: string;
  inquiryCount?: number;
  dealStatus?: string;
};

/* -------------------------------------------------------------------------- */
/* STYLING HELPERS                                                            */
/* -------------------------------------------------------------------------- */

const getStatusBadge = (status: ClientStatus) => {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25";
    case "EXPIRED":
      return "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/25";
    case "FROZEN":
      return "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/25";
    case "PENDING":
      return "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-500/25";
    default:
      return "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700";
  }
};

const getStageBadge = (stage: ConsumerStage) => {
  switch (stage) {
    case "converted":
      return "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950";
    case "negotiation":
      return "bg-indigo-600 dark:bg-indigo-500 text-white";
    case "qualified":
      return "bg-violet-600 dark:bg-violet-500 text-white";
    case "contacted":
      return "bg-sky-600 dark:bg-sky-500 text-white";
    case "new":
      return "bg-blue-600 dark:bg-blue-500 text-white";
    case "lost":
      return "bg-zinc-500 dark:bg-zinc-700 text-white";
    default:
      return "bg-zinc-600 text-white";
  }
};

const AvatarThumb = ({
  src,
  name,
  size = "md",
}: {
  src?: string;
  name: string;
  size?: "sm" | "md";
}) => {
  const [failed, setFailed] = useState(false);
  const dims =
    size === "sm" ? "h-11 w-11 rounded-xl" : "h-13 w-13 rounded-2xl";

  if (src && !failed) {
    return (
      <div
        className={`relative ${dims} overflow-hidden bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0`}
      >
        <Image
          src={src}
          alt={name || "Consumer"}
          fill
          className="object-cover"
          sizes={size === "sm" ? "44px" : "52px"}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25 flex items-center justify-center shrink-0`}
    >
      <UserIcon className={size === "sm" ? "h-5 w-5" : "h-6 w-6"} />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* CONSUMER CARD COMPONENT (GRID VIEW)                                        */
/* -------------------------------------------------------------------------- */

const ConsumerCard = ({
  consumer,
  onEdit,
  onDelete,
  onHistory,
}: {
  consumer: ConsumerProfile;
  onEdit: () => void;
  onDelete: () => void;
  onHistory: () => void;
}) => {
  const avatarSrc = consumer.photoUrl || consumer.user?.image;
  const displayName = consumer.user?.name || "Unnamed Client";
  const displayEmail = consumer.user?.email || "";

  return (
    <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/60 rounded-3xl p-5 sm:p-6 transition flex flex-col justify-between group">
      <div>
        {/* Top Row: Avatar, Identity, Engagement Score */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <AvatarThumb src={avatarSrc} name={displayName} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-zinc-900 dark:text-white text-base tracking-tight truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                  {displayName}
                </h3>
                <span
                  className={`text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full border ${getStatusBadge(
                    consumer.membershipStatus
                  )}`}
                >
                  {consumer.membershipStatus}
                </span>
              </div>
              {displayEmail && (
                <a
                  href={`mailto:${displayEmail}`}
                  className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition flex items-center gap-1.5 mt-1 truncate"
                >
                  <EnvelopeIcon className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">{displayEmail}</span>
                </a>
              )}
            </div>
          </div>

          <div
            title="Engagement Score"
            className={`px-2.5 py-1 rounded-xl flex items-center gap-1 text-xs font-extrabold font-mono tabular-nums border shrink-0 ${
              consumer.activityScore >= 70
                ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/25"
                : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <FireIcon className="h-3.5 w-3.5" />
            <span>{consumer.activityScore}</span>
          </div>
        </div>

        {/* Bio */}
        {consumer.bio && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-3 mt-4 line-clamp-2 leading-relaxed">
            {consumer.bio}
          </p>
        )}

        {/* Classification Pills */}
        <div className="flex flex-wrap gap-1.5 mt-4">
          <span className="text-[10px] font-bold px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg uppercase tracking-wider border border-zinc-200/80 dark:border-zinc-700/60">
            {consumer.type}
          </span>
          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-lg uppercase tracking-wider ${getStageBadge(
              consumer.stage
            )}`}
          >
            {consumer.stage}
          </span>
          {consumer.membershipType && (
            <span className="text-[10px] font-bold px-2.5 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/25 rounded-lg">
              {consumer.membershipType}
            </span>
          )}
        </div>

        {/* Deal Capacity & Preferences */}
        <div className="mt-4 grid grid-cols-2 gap-3 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-3.5">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-bold block">
              Deal Capacity
            </span>
            <p className="text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 font-bold font-mono tabular-nums flex items-center gap-1 mt-0.5 truncate">
              <WalletIcon className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">
                {consumer.budgetRange ||
                  (consumer.totalSpent > 0
                    ? `KES ${consumer.totalSpent.toLocaleString()}`
                    : "Unset")}
              </span>
            </p>
          </div>
          <div className="border-l border-zinc-200 dark:border-zinc-800 pl-3 min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-bold block">
              Preference
            </span>
            <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 font-semibold mt-0.5 truncate">
              {consumer.preferredTypes?.length > 0
                ? consumer.preferredTypes.join(", ")
                : "None"}
            </p>
          </div>
        </div>

        {/* Pipeline & Activity Metrics */}
        <div className="mt-4 space-y-1.5 text-xs text-zinc-500 dark:text-zinc-400 px-0.5">
          <div className="flex justify-between items-center gap-2">
            <span className="flex items-center gap-1.5">
              <ClipboardDocumentListIcon className="h-3.5 w-3.5 text-zinc-400" />
              <span>Activity</span>
            </span>
            <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
              {consumer.totalOrders} orders • {consumer.inquiryCount || 0}{" "}
              inquiries
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="flex items-center gap-1.5">
              <CalendarDaysIcon className="h-3.5 w-3.5 text-zinc-400" />
              <span>Last Active</span>
            </span>
            <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
              {consumer.lastActivity
                ? new Date(consumer.lastActivity).toLocaleDateString()
                : "Never"}
            </span>
          </div>
        </div>

        {/* Tags */}
        {consumer.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
            {consumer.tags.map((tag, index) => (
              <span
                key={`${tag}-${index}`}
                className="text-[10px] font-semibold px-2 py-0.5 bg-zinc-100 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 rounded-md inline-flex items-center gap-1"
              >
                <TagIcon className="h-2.5 w-2.5 text-zinc-400" />
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onHistory}
          className="px-3 py-2 text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/25 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
          title="View client history"
        >
          <ClipboardDocumentListIcon className="h-3.5 w-3.5" />
          <span>History</span>
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="px-3.5 py-2 text-xs font-bold bg-zinc-100 hover:bg-indigo-600 dark:bg-zinc-800 dark:hover:bg-indigo-500 text-zinc-700 hover:text-white dark:text-zinc-200 dark:hover:text-white rounded-xl transition flex items-center gap-1.5 cursor-pointer"
        >
          <PencilSquareIcon className="h-3.5 w-3.5" />
          <span>Edit</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="px-3 py-2 text-xs font-bold bg-rose-50 hover:bg-rose-600 dark:bg-rose-500/10 dark:hover:bg-rose-500 text-rose-600 hover:text-white dark:text-rose-400 dark:hover:text-white rounded-xl transition flex items-center gap-1.5 cursor-pointer"
          title="Remove consumer"
        >
          <TrashIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* CONSUMER ROW COMPONENT (LIST VIEW)                                         */
/* -------------------------------------------------------------------------- */

const ConsumerListItem = ({
  consumer,
  onEdit,
  onDelete,
  onHistory,
}: {
  consumer: ConsumerProfile;
  onEdit: () => void;
  onDelete: () => void;
  onHistory: () => void;
}) => {
  const avatarSrc = consumer.photoUrl || consumer.user?.image;
  const displayName = consumer.user?.name || "Unnamed Client";

  return (
    <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/60 rounded-2xl p-4 transition flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <AvatarThumb src={avatarSrc} name={displayName} size="sm" />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-zinc-900 dark:text-white text-sm sm:text-base truncate">
              {displayName}
            </h3>
            <span
              className={`text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full border ${getStatusBadge(
                consumer.membershipStatus
              )}`}
            >
              {consumer.membershipStatus}
            </span>
            <span
              className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-md ${getStageBadge(
                consumer.stage
              )}`}
            >
              {consumer.stage}
            </span>
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-3 mt-1 flex-wrap">
            {consumer.user?.email && (
              <span className="flex items-center gap-1 truncate">
                <EnvelopeIcon className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                {consumer.user.email}
              </span>
            )}
            {consumer.user?.phone && (
              <span className="flex items-center gap-1 font-mono">
                <PhoneIcon className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                {consumer.user.phone}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between md:justify-end gap-5 border-t md:border-t-0 pt-3 md:pt-0 border-zinc-100 dark:border-zinc-800">
        <div className="text-left md:text-right">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
            Deal Capacity
          </span>
          <span className="text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {consumer.budgetRange ||
              (consumer.totalSpent > 0
                ? `KES ${consumer.totalSpent.toLocaleString()}`
                : "Unset")}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onHistory}
            className="p-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 rounded-xl transition cursor-pointer"
            title="Client History"
          >
            <ClipboardDocumentListIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="p-2 bg-zinc-100 hover:bg-indigo-600 dark:bg-zinc-800 dark:hover:bg-indigo-500 text-zinc-700 hover:text-white dark:text-zinc-200 rounded-xl transition cursor-pointer"
            title="Edit Consumer"
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-2 bg-rose-50 hover:bg-rose-600 dark:bg-rose-500/10 dark:hover:bg-rose-500 text-rose-600 hover:text-white dark:text-rose-400 rounded-xl transition cursor-pointer"
            title="Remove Consumer"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* CREATE / UPDATE MODAL                                                      */
/* -------------------------------------------------------------------------- */

const AddEditModal = ({ open, onClose, consumer, onSave, loading }: any) => {
  const [form, setForm] = useState<any>({});

  useEffect(() => {
    if (consumer && consumer.id) {
      setForm({
        ...consumer,
        name: consumer.user?.name || "",
        email: consumer.user?.email || "",
        phone: consumer.user?.phone || "",
      });
    } else {
      setForm({
        type: "lead",
        stage: "new",
        status: "active",
        membershipStatus: "PENDING",
        totalOrders: 0,
        totalSpent: 0,
        activityScore: 40,
        interest: [],
        preferredTypes: [],
        tags: [],
        budgetRange: "",
      });
    }
  }, [consumer, open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 w-full max-w-2xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 max-h-[92dvh] overflow-y-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25 flex items-center justify-center shrink-0">
              <SparklesIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white">
                {consumer?.id ? "Edit Consumer Profile" : "Add Consumer Profile"}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Manage client contact details, pipeline stage, and deal capacity
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            aria-label="Close modal"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                <input
                  required
                  className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition"
                  placeholder="Client full name"
                  value={form.name || ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <EnvelopeIcon className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                <input
                  required
                  type="email"
                  className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition"
                  placeholder="client@example.com"
                  value={form.email || ""}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                Phone Number
              </label>
              <div className="relative">
                <PhoneIcon className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                <input
                  className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition"
                  placeholder="+254 700 000 000"
                  value={form.phone || ""}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                Avatar URL
              </label>
              <input
                className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition"
                placeholder="https://..."
                value={form.photoUrl || ""}
                onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-50 dark:bg-zinc-900/70 p-4 border border-zinc-200 dark:border-zinc-800 rounded-2xl">
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">
                Client Type
              </label>
              <select
                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-900 dark:text-white font-bold outline-none focus:border-indigo-500"
                value={form.type || "lead"}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="lead">Lead</option>
                <option value="buyer">Buyer</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">
                Pipeline Stage
              </label>
              <select
                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-900 dark:text-white font-bold outline-none focus:border-indigo-500"
                value={form.stage || "new"}
                onChange={(e) => setForm({ ...form, stage: e.target.value })}
              >
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="negotiation">Negotiation</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">
                Account Status
              </label>
              <select
                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-900 dark:text-white font-bold outline-none focus:border-indigo-500"
                value={form.membershipStatus || "PENDING"}
                onChange={(e) =>
                  setForm({ ...form, membershipStatus: e.target.value })
                }
              >
                <option value="PENDING">Pending</option>
                <option value="ACTIVE">Active</option>
                <option value="FROZEN">Frozen</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
              Notes / Bio
            </label>
            <div className="relative">
              <DocumentTextIcon className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
              <textarea
                rows={2}
                className="w-full pl-10 pr-4 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition resize-none"
                placeholder="Key context, preferences, or follow-up notes..."
                value={form.bio || ""}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                Preferred Types (Comma Separated)
              </label>
              <input
                className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition"
                placeholder="Apartment, SUV, Retainer"
                value={
                  Array.isArray(form.preferredTypes)
                    ? form.preferredTypes.join(", ")
                    : form.preferredTypes || ""
                }
                onChange={(e) =>
                  setForm({
                    ...form,
                    preferredTypes: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                Budget Range
              </label>
              <input
                className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500 transition"
                placeholder="e.g. KES 50,000 - 150,000"
                value={form.budgetRange || ""}
                onChange={(e) =>
                  setForm({ ...form, budgetRange: e.target.value })
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 font-bold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 font-extrabold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50 transition cursor-pointer"
            >
              {loading ? (
                <ArrowPathIcon className="h-4 w-4 animate-spin" />
              ) : (
                <CheckIcon className="h-4 w-4 stroke-[2.5]" />
              )}
              <span>Save Profile</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MAIN DASHBOARD PAGE                                                        */
/* -------------------------------------------------------------------------- */

export default function ConsumersClientPage({
  adminSlug,
  initialConsumers,
}: {
  adminSlug: string;
  initialConsumers: any[];
}) {
  const [consumers, setConsumers] = useState<ConsumerProfile[]>(
    initialConsumers || []
  );
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"all" | "lead" | "buyer" | "hybrid">("all");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid");
  const [editing, setEditing] = useState<Partial<ConsumerProfile> | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [historyConsumer, setHistoryConsumer] =
    useState<ConsumerProfile | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<{
    purchasedVehicles: any[];
    jobCards: any[];
    serviceReminders: any[];
    bookings: any[];
    packages: any[];
    invoices: any[];
    quotations: any[];
  } | null>(null);

  const openConsumerHistory = async (consumer: ConsumerProfile) => {
    setHistoryConsumer(consumer);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const qs = new URLSearchParams({
        userId: consumer.userId || "",
        clientName: consumer.user?.name || "",
        clientPhone: consumer.user?.phone || "",
      });
      const bookingQs = new URLSearchParams();
      if (consumer.id) bookingQs.set("consumerId", consumer.id);
      if (consumer.user?.phone) bookingQs.set("phone", consumer.user.phone);

      const [autoRes, timelineRes] = await Promise.allSettled([
        fetch(`/api/admin/automotive/consumer-history?${qs.toString()}`, {
          credentials: "include",
        }),
        fetch(
          `/api/admin/consumers/${encodeURIComponent(
            consumer.id
          )}/timeline?companyId=${encodeURIComponent(adminSlug)}`,
          { credentials: "include" }
        ),
      ]);

      const autoJson =
        autoRes.status === "fulfilled" && autoRes.value.ok
          ? await autoRes.value.json().catch(() => ({}))
          : {};
      const timelineJson =
        timelineRes.status === "fulfilled" && timelineRes.value.ok
          ? await timelineRes.value.json().catch(() => ({}))
          : {};

      setHistoryData({
        purchasedVehicles: autoJson?.data?.purchasedVehicles || [],
        jobCards: autoJson?.data?.jobCards || [],
        serviceReminders: autoJson?.data?.serviceReminders || [],
        bookings: Array.isArray(timelineJson?.data?.bookings)
          ? timelineJson.data.bookings
          : [],
        packages: Array.isArray(timelineJson?.data?.packages)
          ? timelineJson.data.packages
          : [],
        invoices: Array.isArray(timelineJson?.data?.invoices)
          ? timelineJson.data.invoices
          : [],
        quotations: Array.isArray(timelineJson?.data?.quotations)
          ? timelineJson.data.quotations
          : [],
      });
    } catch {
      setHistoryData({
        purchasedVehicles: [],
        jobCards: [],
        serviceReminders: [],
        bookings: [],
        packages: [],
        invoices: [],
        quotations: [],
      });
    } finally {
      setHistoryLoading(false);
    }
  };

  const stats = useMemo(() => {
    const total = consumers.length;
    const leads = consumers.filter((c) => c.type === "lead").length;
    const buyers = consumers.filter((c) => c.type === "buyer").length;
    const totalSpent = consumers.reduce(
      (acc, curr) => acc + (curr.totalSpent || 0),
      0
    );
    const avgScore =
      total > 0
        ? Math.round(
            consumers.reduce((acc, curr) => acc + (curr.activityScore || 0), 0) /
              total
          )
        : 0;

    return { total, leads, buyers, totalSpent, avgScore };
  }, [consumers]);

  const filteredConsumers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return consumers.filter((c) => {
      const targetString = `${c.user?.name || ""} ${c.user?.email || ""} ${
        c.user?.phone || ""
      }`.toLowerCase();
      const matchSearch = !q || targetString.includes(q);
      const matchView = view === "all" ? true : c.type === view;
      return matchSearch && matchView;
    });
  }, [consumers, search, view]);

  const handleSaveConsumer = async (formData: any) => {
    setLoading(true);
    const isEdit = !!editing?.id;

    try {
      const url = isEdit
        ? `/api/admin/consumers/${editing.id}`
        : `/api/admin/consumers?companyId=${adminSlug}`;

      const response = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, companyId: adminSlug }),
      });

      const resData = await response.json();

      if (response.ok && resData.success) {
        const savedItem = resData.data;
        if (isEdit) {
          setConsumers((prev) =>
            prev.map((c) => (c.id === savedItem.id ? savedItem : c))
          );
          toast.success("Consumer profile updated.");
        } else {
          setConsumers((prev) => [savedItem, ...prev]);
          toast.success("New consumer registered.");
        }
        setEditing(null);
      } else {
        toast.error(resData.message || "Operation failed.");
      }
    } catch {
      toast.error("Network connectivity issue.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConsumer = async (id: string) => {
    if (!window.confirm("Remove this consumer record from the directory?"))
      return;

    try {
      const response = await fetch(`/api/admin/consumers/${id}`, {
        method: "DELETE",
      });
      const resData = await response.json();

      if (response.ok && resData.success) {
        setConsumers((prev) => prev.filter((c) => c.id !== id));
        toast.success("Consumer removed.");
      } else {
        toast.error(resData.message || "Deletion failed.");
      }
    } catch {
      toast.error("Could not complete request.");
    }
  };

  return (
    <main className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-4 sm:p-6 lg:p-8 transition-colors">
      <Toaster position="top-right" />

      <div className="max-w-7xl mx-auto space-y-7">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              <span className="text-indigo-600 dark:text-indigo-400 text-[11px] font-extrabold uppercase tracking-widest">
                Consumer Portfolio
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Client Directory &amp; CRM
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              Track leads, buyers, deal capacity, bookings, and account history.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setEditing({})}
            className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 active:scale-[0.99] text-white dark:text-zinc-950 text-xs sm:text-sm font-extrabold px-4 py-2.5 rounded-xl transition cursor-pointer self-start sm:self-auto"
          >
            <PlusIcon className="h-4 w-4 stroke-[2.5]" />
            <span>Add Consumer</span>
          </button>
        </header>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Total Clients
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5">
                {stats.total}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <UserGroupIcon className="h-5 w-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Leads
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5">
                {stats.leads}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <ArrowTrendingUpIcon className="h-5 w-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Direct Buyers
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5">
                {stats.buyers}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <BriefcaseIcon className="h-5 w-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Avg. Score
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5">
                {stats.avgScore}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ChartBarIcon className="h-5 w-5" />
            </div>
          </div>
        </div>

        {/* Search, Type Filter & Layout Controls */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3.5">
          <div className="relative w-full md:w-88">
            <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or phone..."
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 rounded-xl py-2.5 pl-10 pr-9 text-xs sm:text-sm outline-none transition placeholder:text-zinc-400 text-zinc-900 dark:text-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="Clear search"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2.5">
            <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-1 rounded-xl overflow-x-auto">
              {(["all", "lead", "buyer", "hybrid"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setView(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    view === tab
                      ? "bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950"
                      : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setLayoutMode("grid")}
                className={`p-2 rounded-lg transition cursor-pointer ${
                  layoutMode === "grid"
                    ? "bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                }`}
                title="Grid View"
                aria-label="Grid View"
              >
                <Squares2X2Icon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("list")}
                className={`p-2 rounded-lg transition cursor-pointer ${
                  layoutMode === "list"
                    ? "bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                }`}
                title="List View"
                aria-label="List View"
              >
                <ListBulletIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Consumers Grid / List */}
        {filteredConsumers.length > 0 ? (
          layoutMode === "grid" ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredConsumers.map((c) => (
                <ConsumerCard
                  key={c.id}
                  consumer={c}
                  onEdit={() => setEditing(c)}
                  onDelete={() => handleDeleteConsumer(c.id)}
                  onHistory={() => openConsumerHistory(c)}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredConsumers.map((c) => (
                <ConsumerListItem
                  key={c.id}
                  consumer={c}
                  onEdit={() => setEditing(c)}
                  onDelete={() => handleDeleteConsumer(c.id)}
                  onHistory={() => openConsumerHistory(c)}
                />
              ))}
            </div>
          )
        ) : (
          <div className="border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl p-14 flex flex-col items-center justify-center text-center bg-white/60 dark:bg-zinc-900/30">
            <FunnelIcon className="h-9 w-9 text-zinc-400 dark:text-zinc-600 mb-3" />
            <h3 className="font-bold text-zinc-800 dark:text-zinc-200 text-sm sm:text-base">
              No Consumer Profiles Found
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mt-1">
              Adjust your search query or segment filter, or add a new consumer.
            </p>
          </div>
        )}

        {/* Create / Edit Modal */}
        <AddEditModal
          open={!!editing}
          consumer={editing}
          onClose={() => setEditing(null)}
          onSave={handleSaveConsumer}
          loading={loading}
        />

        {/* Consumer History Modal */}
        {historyConsumer && (
          <div
            className="fixed inset-0 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setHistoryConsumer(null);
            }}
          >
            <div className="bg-white dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 w-full max-w-2xl max-h-[88dvh] overflow-y-auto space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                    Client History — {historyConsumer.user?.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Bookings, retainers, invoices, quotations, vehicles, and service records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryConsumer(null)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  aria-label="Close history"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              {historyLoading ? (
                <div className="py-12 flex flex-col items-center justify-center text-zinc-400">
                  <ArrowPathIcon className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
                  <p className="text-xs font-semibold">Loading client records...</p>
                </div>
              ) : (
                <div className="space-y-5 text-sm">
                  {/* Bookings & Payment History */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                      Bookings &amp; Payments ({historyData?.bookings.length || 0})
                    </h4>
                    {historyData?.bookings.length ? (
                      (() => {
                        const allB = historyData.bookings;
                        const noShows = allB.filter(
                          (b: any) => b.status === "NO_SHOW"
                        ).length;
                        const completed = allB.filter(
                          (b: any) => b.status === "COMPLETED"
                        ).length;
                        const upcoming = allB.filter(
                          (b: any) =>
                            ![
                              "COMPLETED",
                              "CANCELLED",
                              "REJECTED",
                              "NO_SHOW",
                              "EXPIRED",
                            ].includes(b.status)
                        ).length;
                        const totalPaid = allB.reduce((sum: number, b: any) => {
                          if (b.paymentStatus === "COMPLETED")
                            return (
                              sum + Number(b.totalAmount || b.basePrice || 0)
                            );
                          if (b.depositPaid)
                            return sum + Number(b.depositAmount || 0);
                          return sum;
                        }, 0);

                        return (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                              <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                                <span className="text-zinc-500 block">
                                  Upcoming
                                </span>
                                <span className="font-bold font-mono text-indigo-600 dark:text-indigo-400">
                                  {upcoming}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                                <span className="text-zinc-500 block">
                                  Completed
                                </span>
                                <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                                  {completed}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                                <span className="text-zinc-500 block">
                                  No-Shows
                                </span>
                                <span className="font-bold font-mono text-rose-600 dark:text-rose-400">
                                  {noShows}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                                <span className="text-zinc-500 block">
                                  Paid / Deposits
                                </span>
                                <span className="font-bold font-mono text-zinc-900 dark:text-white">
                                  KES {Math.round(totalPaid).toLocaleString()}
                                </span>
                              </div>
                            </div>

                            <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                              {allB.map((b: any) => (
                                <li
                                  key={b.id}
                                  className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex justify-between items-center gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold text-zinc-900 dark:text-white truncate">
                                      {b.marketplaceListing?.name ||
                                        b.notes ||
                                        b.vertical ||
                                        "Service Booking"}
                                    </p>
                                    <p className="text-zinc-500 truncate">
                                      {b.bookingDate
                                        ? new Date(b.bookingDate)
                                            .toISOString()
                                            .split("T")[0]
                                        : ""}{" "}
                                      · {b.startTime} ·{" "}
                                      {b.assignedStaff?.user?.name ||
                                        "Unassigned"}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0 font-mono">
                                    <span className="font-semibold text-zinc-900 dark:text-white block">
                                      {b.status}
                                    </span>
                                    <span className="text-[11px] text-zinc-500">
                                      {b.paymentStatus} · KES{" "}
                                      {Number(
                                        b.totalAmount || b.basePrice || 0
                                      ).toLocaleString()}
                                    </span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })()
                    ) : (
                      <p className="text-xs text-zinc-500">
                        No service bookings recorded for this client.
                      </p>
                    )}
                  </div>

                  {/* Packages & Retainers */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                      Packages &amp; Retainers (
                      {historyData?.packages.length || 0})
                    </h4>
                    {historyData?.packages.length ? (
                      <ul className="space-y-2">
                        {historyData.packages.map((pkg: any) => (
                          <li
                            key={pkg.id}
                            className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs"
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-zinc-900 dark:text-white">
                                {pkg.packageName}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                                {pkg.status}
                              </span>
                            </div>
                            {Array.isArray(pkg.entitlements) &&
                              pkg.entitlements.length > 0 && (
                                <div className="space-y-1">
                                  {pkg.entitlements.map((ent: any) => (
                                    <div
                                      key={ent.id}
                                      className="flex items-center justify-between text-[11px]"
                                    >
                                      <span className="text-zinc-600 dark:text-zinc-300">
                                        {ent.title}
                                      </span>
                                      <div className="flex items-center gap-2 font-mono">
                                        <span className="font-bold text-zinc-900 dark:text-white">
                                          {ent.remainingUnits} of{" "}
                                          {ent.totalUnits} left
                                        </span>
                                        {ent.remainingUnits === 1 && (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                                            Renewal due
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-zinc-500">
                        No active packages or retainers.
                      </p>
                    )}
                  </div>

                  {/* Invoices & Quotations */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                        Invoices ({historyData?.invoices.length || 0})
                      </h4>
                      {historyData?.invoices.length ? (
                        <ul className="space-y-2">
                          {historyData.invoices.map((inv: any) => (
                            <li
                              key={inv.id}
                              className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex justify-between items-center text-xs"
                            >
                              <div>
                                <p className="font-bold font-mono text-zinc-900 dark:text-white">
                                  {inv.invoiceNumber}
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                  {inv.status}
                                </p>
                              </div>
                              <span className="font-bold font-mono text-zinc-900 dark:text-white">
                                {inv.currency}{" "}
                                {Number(inv.amount || 0).toLocaleString()}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-zinc-500">
                          No invoices recorded.
                        </p>
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                        Quotations ({historyData?.quotations.length || 0})
                      </h4>
                      {historyData?.quotations.length ? (
                        <ul className="space-y-2">
                          {historyData.quotations.map((q: any) => (
                            <li
                              key={q.id}
                              className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex justify-between items-center text-xs"
                            >
                              <div>
                                <p className="font-bold font-mono text-zinc-900 dark:text-white">
                                  {q.quotationNumber}
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                  {q.status}
                                </p>
                              </div>
                              <span className="font-bold font-mono text-zinc-900 dark:text-white">
                                {q.currency}{" "}
                                {Number(q.totalAmount || 0).toLocaleString()}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-zinc-500">
                          No quotations recorded.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Purchased Vehicles */}
                  {historyData?.purchasedVehicles.length ? (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                        Purchased Vehicles (
                        {historyData.purchasedVehicles.length})
                      </h4>
                      <ul className="space-y-2">
                        {historyData.purchasedVehicles.map((v) => (
                          <li
                            key={v.id}
                            className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex justify-between items-center text-xs"
                          >
                            <div>
                              <p className="font-semibold text-zinc-900 dark:text-white">
                                {v.propertyName}
                              </p>
                              <p className="text-zinc-500">
                                {v.status} · Logbook:{" "}
                                {v.logbookStatus || "PENDING"}
                              </p>
                            </div>
                            <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                              {Number(v.offerAmount || 0).toLocaleString()}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {/* Service Reminders */}
                  {historyData?.serviceReminders.length ? (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                        Service Reminders (
                        {historyData.serviceReminders.length})
                      </h4>
                      <ul className="space-y-2">
                        {historyData.serviceReminders.map((r) => (
                          <li
                            key={r.id}
                            className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex justify-between items-center text-xs"
                          >
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {r.taskName}
                            </span>
                            <span className="font-bold font-mono text-amber-700 dark:text-amber-300">
                              {r.status} ·{" "}
                              {r.dueDate
                                ? new Date(r.dueDate).toLocaleDateString()
                                : "TBD"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {/* Workshop Job Cards */}
                  {historyData?.jobCards.length ? (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                        Job Cards ({historyData.jobCards.length})
                      </h4>
                      <ul className="space-y-2">
                        {historyData.jobCards.map((j) => (
                          <li
                            key={j.id}
                            className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex justify-between items-center text-xs"
                          >
                            <div>
                              <span className="font-bold font-mono text-indigo-600 dark:text-indigo-400">
                                {j.jobNumber}
                              </span>{" "}
                              · {j.assetLabel || "Vehicle"}
                            </div>
                            <span className="font-semibold font-mono text-zinc-800 dark:text-zinc-200">
                              {j.status} ·{" "}
                              {Number(j.estimatedTotal || 0).toLocaleString()}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}