"use client";

import AddEditBlogModal from "@/components/AddBlogModal";
import { formatArticleDate } from "@/components/blog/formatDate";
import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  EyeIcon,
  HandThumbUpIcon,
  CalendarIcon,
  DocumentTextIcon,
  SparklesIcon,
  ShareIcon,
  ClockIcon,
  ChatBubbleLeftRightIcon,
  EnvelopeIcon,
  ChartBarIcon,
  DocumentDuplicateIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import type { BlogItem } from "./page";
import type { EditorialAction } from "@/lib/blog/permissions";

const STATUS_LABELS: Record<string, string> = {
  IDEA: "Idea",
  ASSIGNED: "Assigned",
  DRAFT: "Draft",
  SUBMITTED: "Waiting for review",
  UNDER_REVIEW: "Under review",
  REVISION_REQUESTED: "Changes requested",
  APPROVED: "Approved",
  SCHEDULED: "Scheduled",
  PUBLISHED: "Published",
  UPDATED: "Published (updated)",
  ARCHIVED: "Archived",
  REJECTED: "Rejected",
};

const MOVE_LABELS: Record<string, string> = {
  IDEA: "Move to ideas",
  ASSIGNED: "Mark as assigned",
  DRAFT: "Back to draft",
  SUBMITTED: "Submit for review",
  UNDER_REVIEW: "Start review",
  REVISION_REQUESTED: "Request changes",
  APPROVED: "Approve",
  PUBLISHED: "Publish now",
  ARCHIVED: "Archive",
  REJECTED: "Reject",
};

const COMMENT_POLICY_LABELS: Record<string, string> = {
  NONE: "Publish all comments at once",
  GUESTS: "Hold comments from people who are not signed in",
  ALL: "Hold every comment",
};

interface BlogsClientProps {
  companyId: string;
  companySlug: string;
  blogs: BlogItem[];
  categoriesData: any[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  perPage: number;
  /** What this person may do, from lib/blog/access.ts. The APIs enforce the same rules. */
  can: EditorialAction[];
  userId: string;
  team: Array<{ id: string; name: string; jobTitle: string }>;
}

type StudioTab = "articles" | "categories" | "comments" | "newsletter" | "analytics";

const SOCIAL_PLATFORMS = [
  "FACEBOOK",
  "INSTAGRAM",
  "LINKEDIN",
  "X",
  "WHATSAPP",
  "TIKTOK",
  "YOUTUBE",
] as const;

export default function BlogsClient({
  companyId,
  companySlug,
  categoriesData,
  blogs: initialBlogs,
  totalItems,
  totalPages,
  currentPage,
  can,
  userId,
  team,
}: BlogsClientProps) {
  const allowed = (action: EditorialAction) => can.includes(action);
  const canEditBlog = (b: { authorId?: string | null; assignedToId?: string | null }) =>
    allowed("EDIT_ANY") ||
    (allowed("EDIT_OWN") && b.authorId === userId) ||
    (allowed("EDIT_ASSIGNED") && b.assignedToId === userId);
  const canDeleteBlog = (b: { authorId?: string | null; status: string }) =>
    (allowed("DELETE_ANY") || (allowed("DELETE_OWN") && b.authorId === userId)) &&
    (allowed("PUBLISH_ARTICLE") || !["PUBLISHED", "UPDATED"].includes(b.status));
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialTabParam = searchParams.get("tab");
  const validTabs = (
    [
      ["articles", true],
      ["categories", allowed("CREATE_CONTENT")],
      ["comments", allowed("MODERATE_COMMENTS")],
      ["newsletter", allowed("MANAGE_SUBSCRIBERS")],
      ["analytics", allowed("VIEW_ANALYTICS")],
    ] as Array<[StudioTab, boolean]>
  )
    .filter(([, show]) => show)
    .map(([id]) => id);
  const resolvedInitialTab: StudioTab = validTabs.includes(initialTabParam as StudioTab)
    ? (initialTabParam as StudioTab)
    : "articles";

  const [activeTab, setActiveTab] = useState<StudioTab>(resolvedInitialTab);

  // Auto-open blog editor when navigated with ?editBlogId=<id> or ?action=new
  useEffect(() => {
    const actionParam = searchParams.get("action");
    if (actionParam === "new" && allowed("CREATE_CONTENT")) {
      setShowAddModal(true);
    }
    // Notifications link here with the article to open.
    const openBlogId = searchParams.get("openBlogId");
    if (openBlogId) void openInspector({ id: openBlogId });
    const editBlogId = searchParams.get("editBlogId");
    if (!editBlogId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/${companySlug}/blogs/${editBlogId}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data?.blog) return showToast("err", data?.error || "Could not open this article.");
        if (data.permissions?.canEdit) {
          setSelectedBlog(data.blog);
          setShowEditModal(true);
        } else {
          void openInspector({ id: editBlogId });
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams, companySlug]);

  useEffect(() => {
    const t = searchParams.get("tab") as StudioTab | null;
    if (t && validTabs.includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);
  const [blogs, setBlogs] = useState<BlogItem[]>(initialBlogs);
  const [totalCount, setTotalCount] = useState<number>(totalItems);
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get("status") || "ALL");
  const [healthFilter, setHealthFilter] = useState<string>(searchParams.get("health") || "");
  const [categoryFilter, setCategoryFilter] = useState<string>(searchParams.get("category") || "");
  const [sortBy, setSortBy] = useState<string>(searchParams.get("sort") || "updated");
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get("search") || "");
  const [onlyMine, setOnlyMine] = useState(searchParams.get("mine") === "true");
  const [articlesLoading, startNavigation] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Categories Management Tab
  const [blogCategories, setBlogCategories] = useState<any[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedBlog, setSelectedBlog] = useState<BlogItem | null>(null);

  // Editorial Inspector Modal (Lifecycle, Revisions, AI, Social Distribution)
  const [inspectorBlog, setInspectorBlog] = useState<any | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [scheduleInput, setScheduleInput] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(["FACEBOOK", "LINKEDIN"]);
  const [socialMessage, setSocialMessage] = useState("");
  const [aiOutput, setAiOutput] = useState<string>("");
  const [editorialNote, setEditorialNote] = useState("");
  const [compareRevision, setCompareRevision] = useState<any | null>(null);
  const [inspectorRights, setInspectorRights] = useState<{
    canEdit: boolean;
    canAssign: boolean;
    canDistribute: boolean;
    transitions: string[];
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState("");

  // Comments Moderation Tab
  const [comments, setComments] = useState<any[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentFilter, setCommentFilter] = useState<string>(searchParams.get("commentStatus") || "ALL");
  const [pendingComments, setPendingComments] = useState(0);
  const [commentPolicy, setCommentPolicy] = useState<string>("GUESTS");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  // Newsletter Tab
  const [newsletterData, setNewsletterData] = useState<any | null>(null);
  const [newsletterLoading, setNewsletterLoading] = useState(false);
  const [campaignSubject, setCampaignSubject] = useState("");
  const [campaignBody, setCampaignBody] = useState("");

  // Analytics Tab
  const [analyticsData, setAnalyticsData] = useState<any | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  useEffect(() => {
    setBlogs(initialBlogs);
    setTotalCount(totalItems);
  }, [initialBlogs, totalItems]);

  const showToast = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const handlePageChange = (pageNumber: number) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of ["openBlogId", "editBlogId", "action"]) params.delete(key);
    params.set("page", pageNumber.toString());
    startNavigation(() => router.push(`${pathname}?${params.toString()}`));
  };

  const getStatusStyles = (status: string) => {
    switch (status) {
      case "PUBLISHED":
      case "UPDATED":
        return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
      case "SCHEDULED":
      case "APPROVED":
        return "bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20";
      case "SUBMITTED":
      case "UNDER_REVIEW":
        return "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20";
      case "DRAFT":
      case "IDEA":
      case "ASSIGNED":
      case "REVISION_REQUESTED":
        return "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20";
      case "ARCHIVED":
      case "REJECTED":
      case "CANCELLED":
        return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-500/10 dark:text-gray-400 dark:border-gray-500/20";
    }
  };

  /** Filters live in the address, so the server list, counts and page numbers always agree. */
  const reloadArticles = async (overrides?: {
    status?: string;
    health?: string;
    category?: string;
    sort?: string;
    search?: string;
    mine?: boolean;
  }) => {
    if (!overrides) {
      startNavigation(() => router.refresh());
      return;
    }
    const mine = overrides.mine ?? onlyMine;
    const next: Record<string, string> = {
      status: overrides.status ?? statusFilter,
      health: overrides.health ?? healthFilter,
      category: overrides.category ?? categoryFilter,
      sort: overrides.sort ?? sortBy,
      search: (overrides.search ?? searchQuery).trim(),
      mine: mine ? "true" : "",
    };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value && !(key === "status" && value === "ALL") && !(key === "sort" && value === "updated")) {
        params.set(key, value);
      }
    }
    startNavigation(() => router.push(`${pathname}?${params.toString()}`));
  };

  const handleRestoreFromTrash = async (blog: BlogItem) => {
    setBusyId(blog.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${blog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_trash" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Restore failed");
      showToast("ok", `Restored "${blog.title}" to Drafts.`);
      await reloadArticles();
      router.refresh();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRunScheduled = async () => {
    setBusyId("cron");
    try {
      const res = await fetch(`/api/cron/blogs/publish?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to run scheduled publish");
      showToast("ok", data.message || "Scheduled publications processed.");
      await reloadArticles();
      router.refresh();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (blog: BlogItem) => {
    if (!confirm(`Move "${blog.title}" to trash?`)) return;
    setBusyId(blog.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${blog.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setBlogs((prev) => prev.filter((b) => b.id !== blog.id));
      showToast("ok", `Deleted "${blog.title}".`);
      router.refresh();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (blog: BlogItem) => {
    setBusyId(blog.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${blog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Duplicate failed");
      showToast("ok", `Duplicated "${blog.title}" as a draft.`);
      await reloadArticles();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const openInspector = async (blog: { id: string }) => {
    setInspectorLoading(true);
    setAiOutput("");
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${blog.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load article details");
      setInspectorBlog(data.blog);
      setInspectorRights(data.permissions);
      setSocialMessage(`${data.blog.title}\n\n${data.blog.excerpt || ""}`.trim());
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setInspectorLoading(false);
    }
  };

  const closeInspector = () => {
    setInspectorBlog(null);
    setDecisionNote("");
    if (searchParams.get("openBlogId")) router.replace(pathname);
  };

  const handleTransition = async (targetStatus: string) => {
    if (!inspectorBlog) return;
    if (targetStatus === "REVISION_REQUESTED" && !decisionNote.trim()) {
      showToast("err", "Write a note first, so the author knows what to change.");
      return;
    }
    setBusyId(inspectorBlog.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${inspectorBlog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transition",
          targetStatus,
          note: decisionNote.trim() || undefined,
          // The picker has no time zone, so send the exact moment.
          scheduledAt: targetStatus === "SCHEDULED" ? new Date(scheduleInput).toISOString() : undefined,
          timezone:
            targetStatus === "SCHEDULED" ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || "Could not update the article");
      showToast("ok", `"${inspectorBlog.title}": ${STATUS_LABELS[targetStatus] || targetStatus}.`);
      setDecisionNote("");
      await openInspector(inspectorBlog);
      await reloadArticles();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAssign = async (assignedToId: string) => {
    if (!inspectorBlog) return;
    setBusyId("assign");
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${inspectorBlog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "assign", assignedToId: assignedToId || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || "Could not assign the article");
      showToast("ok", assignedToId ? "Assigned. They have been notified." : "Assignment removed.");
      await openInspector(inspectorBlog);
      await reloadArticles();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreRevision = async (revisionId: string) => {
    if (!inspectorBlog) return;
    setBusyId(revisionId);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${inspectorBlog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", revisionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Restore failed");
      showToast("ok", "Revision restored.");
      await openInspector(inspectorBlog);
      await reloadArticles();
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRunAI = async (task: string) => {
    if (!inspectorBlog) return;
    setBusyId("ai");
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${inspectorBlog.id}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, title: inspectorBlog.title, content: inspectorBlog.content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI request failed");
      setAiOutput(typeof data.output === "string" ? data.output : JSON.stringify(data.output, null, 2));
      showToast("ok", `AI ${task} completed.`);
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDistribute = async () => {
    if (!inspectorBlog || selectedPlatforms.length === 0) return;
    setBusyId("distribute");
    try {
      const res = await fetch(`/api/admin/${companySlug}/blogs/${inspectorBlog.id}/distribute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platforms: selectedPlatforms,
          customMessage: socialMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Distribution failed");
      const results = (data.destinations || []) as Array<{ platform: string; status: string; shareUrl?: string }>;
      const manual = results.filter((d) => d.status === "MANUAL_REQUIRED").map((d) => d.platform);
      const failed = results.filter((d) => d.status === "UNSUPPORTED_MEDIA").map((d) => d.platform);
      const sent = results.length - manual.length - failed.length;
      showToast(
        sent > 0 ? "ok" : "err",
        [
          sent > 0 ? `Sent to ${sent} connected channel(s).` : "Nothing was posted.",
          manual.length ? `Not connected: ${manual.join(", ")}.` : "",
          failed.length ? `Needs a video: ${failed.join(", ")}.` : "",
        ].join(" ")
      );
      await openInspector(inspectorBlog);
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setBusyId(null);
    }
  };

  const loadComments = async (filter = commentFilter) => {
    setCommentsLoading(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-comments?status=${encodeURIComponent(filter)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load comments");
      setComments(data.comments || []);
      setPendingComments(data.pending || 0);
      setCommentPolicy(data.policy);
    } catch (e: any) {
      showToast("err", e.message);
    } finally {
      setCommentsLoading(false);
    }
  };

  const sendComment = async (method: "PATCH" | "POST", body: Record<string, any>, done: string) => {
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-comments`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Could not save");
      showToast("ok", done);
      await loadComments();
      return true;
    } catch (e: any) {
      showToast("err", e.message);
      return false;
    }
  };

  const moderateComment = (commentId: string, status: string) =>
    sendComment("PATCH", { commentId, status }, `Comment marked as ${status.toLowerCase()}.`);

  const loadNewsletter = async () => {
    setNewsletterLoading(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}/newsletter`);
      const data = await res.json();
      if (res.ok) setNewsletterData(data);
    } finally {
      setNewsletterLoading(false);
    }
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("campaign");
    try {
      const res = await fetch(`/api/admin/${companySlug}/newsletter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: campaignSubject, htmlContent: campaignBody }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || "Failed to send campaign");
      setCampaignSubject("");
      setCampaignBody("");
      const { deliveredCount = 0, recipientCount = 0, status } = data.campaign || {};
      showToast(
        status === "FAILED" ? "err" : "ok",
        status === "FAILED"
          ? "The newsletter could not be sent. Check your email settings."
          : `Newsletter handed to the mail service for ${deliveredCount} of ${recipientCount} subscribers.`
      );
      loadNewsletter();
    } catch (err: any) {
      showToast("err", err.message);
    } finally {
      setBusyId(null);
    }
  };

  const loadAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-analytics?days=30`);
      const data = await res.json();
      if (res.ok) setAnalyticsData(data);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const loadCategories = async () => {
    setCategoriesLoading(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-categories`);
      const data = await res.json();
      if (res.ok && data.categories) setBlogCategories(data.categories);
    } finally {
      setCategoriesLoading(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusyId("create-cat");
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: catName.trim(), description: catDesc.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create category");
      setCatName("");
      setCatDesc("");
      showToast("ok", `Category "${data.category.name}" created.`);
      await loadCategories();
    } catch (err: any) {
      showToast("err", err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleCategoryVisibility = async (cat: any) => {
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-categories`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cat.id, isVisible: !cat.isVisible }),
      });
      if (res.ok) {
        await loadCategories();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCategory = async (cat: any) => {
    if (!confirm(`Delete category "${cat.name}"?`)) return;
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}/blog-categories?id=${encodeURIComponent(cat.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      showToast("ok", `Category "${cat.name}" deleted.`);
      await loadCategories();
    } catch (err: any) {
      showToast("err", err.message);
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    if (activeTab === "categories") loadCategories();
    if (activeTab === "comments") loadComments(commentFilter);
    if (activeTab === "newsletter") loadNewsletter();
    if (activeTab === "analytics") loadAnalytics();
  }, [activeTab, commentFilter]);

  const filteredBlogs = blogs;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4 sm:px-6 lg:px-8 transition-colors duration-300">
      <div className="max-w-7xl mx-auto">
        {notice && (
          <div
            className={`mb-4 px-4 py-3 rounded-xl text-sm font-medium border ${
              notice.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Editorial Studio
            </h1>
            <p className="mt-1 text-sm sm:text-base text-gray-500 dark:text-gray-400">
              Authoring, editorial approvals, scheduled publishing, social distribution, and reader engagement.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/site/${companySlug}/blog/listings`}
              target="_blank"
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              <ArrowTopRightOnSquareIcon className="h-4 w-4" /> Public Blog
            </Link>
            {allowed("PUBLISH_ARTICLE") && <button
              onClick={handleRunScheduled}
              disabled={busyId === "cron"}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50"
            >
              <ClockIcon className="h-4 w-4" />
              {busyId === "cron" ? "Publishing..." : "Publish due posts"}
            </button>}
            {allowed("CREATE_CONTENT") && <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-5 rounded-xl font-medium shadow-md transition-all"
            >
              <PlusIcon className="h-5 w-5" />
              <span>Create Post</span>
            </button>}
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-200 dark:border-gray-800 pb-3">
          {[
            { id: "articles", label: "Articles", icon: DocumentTextIcon },
            { id: "categories", label: "Categories", icon: SparklesIcon },
            { id: "comments", label: "Comment Moderation", icon: ChatBubbleLeftRightIcon },
            { id: "newsletter", label: "Newsletter", icon: EnvelopeIcon },
            { id: "analytics", label: "Analytics", icon: ChartBarIcon },
          ].filter((t) => validTabs.includes(t.id as StudioTab)).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as StudioTab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: ARTICLES */}
        {activeTab === "articles" && (
          <>
            <div className="flex flex-col lg:flex-row gap-3 mb-6 bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700/60">
              <div className="flex flex-1 gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") reloadArticles({ search: searchQuery });
                  }}
                  placeholder="Search title, excerpt, or author..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                />
                <button
                  type="button"
                  onClick={() => reloadArticles({ search: searchQuery })}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                >
                  Search
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={onlyMine}
                  onClick={() => {
                    setOnlyMine(!onlyMine);
                    reloadArticles({ mine: !onlyMine });
                  }}
                  className={`px-3 py-2 rounded-xl border text-sm font-medium ${
                    onlyMine
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                  }`}
                >
                  My articles
                </button>
                <select
                  aria-label="Status"
                  value={statusFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStatusFilter(next);
                    reloadArticles({ status: next });
                  }}
                  className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                >
                  <option value="ALL">All Statuses</option>
                  {["DRAFT", "SUBMITTED", "UNDER_REVIEW", "REVISION_REQUESTED", "APPROVED", "SCHEDULED", "PUBLISHED", "REJECTED", "ARCHIVED"].map(
                    (s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    )
                  )}
                  <option value="TRASH">Trash (Deleted)</option>
                </select>
                <select
                  value={healthFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setHealthFilter(next);
                    reloadArticles({ health: next });
                  }}
                  className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                >
                  <option value="">All Health</option>
                  <option value="pending-review">Pending Review</option>
                  <option value="overdue-scheduled">Overdue Scheduled</option>
                  <option value="missing-image">Missing Featured Image</option>
                  <option value="missing-seo">Missing SEO Description</option>
                </select>
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategoryFilter(next);
                    reloadArticles({ category: next });
                  }}
                  className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                >
                  <option value="">All Categories</option>
                  {categoriesData.map((c: any) => {
                    const name = c.displayName || c.name;
                    return (
                      <option key={c.id || name} value={name}>
                        {name}
                      </option>
                    );
                  })}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSortBy(next);
                    reloadArticles({ sort: next });
                  }}
                  className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                >
                  <option value="updated">Recently Updated</option>
                  <option value="newest">Newest Created</option>
                  <option value="views">Most Viewed</option>
                  <option value="likes">Most Liked</option>
                </select>
                {(statusFilter !== "ALL" || healthFilter || categoryFilter || onlyMine || searchQuery.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ALL");
                      setHealthFilter("");
                      setCategoryFilter("");
                      setSearchQuery("");
                      setSortBy("updated");
                      setOnlyMine(false);
                      reloadArticles({ status: "ALL", health: "", category: "", search: "", sort: "updated", mine: false });
                    }}
                    className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex items-center text-xs font-medium text-gray-500 dark:text-gray-400 px-2 shrink-0">
                {articlesLoading ? "Loading..." : `${filteredBlogs.length} shown (${totalCount} matching)`}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 xl:gap-8">
              {filteredBlogs.length === 0 && (
                <div className="col-span-full flex flex-col items-center justify-center py-20 px-4 text-center bg-white dark:bg-gray-800 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700">
                  <DocumentTextIcon className="h-12 w-12 text-indigo-500 mb-3" />
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">No posts found</h3>
                  {allowed("CREATE_CONTENT") && <button
                    onClick={() => setShowAddModal(true)}
                    className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-medium"
                  >
                    <PlusIcon className="h-5 w-5" /> Write a post
                  </button>}
                </div>
              )}

              {filteredBlogs.map((blog) => (
                <div
                  key={blog.id}
                  className="group flex flex-col bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700/60 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                >
                  <div className="relative h-48 w-full overflow-hidden bg-gray-100 dark:bg-gray-900">
                    {blog.coverImage ? (
                      <img src={blog.coverImage} alt={blog.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400">
                        <DocumentTextIcon className="h-12 w-12 opacity-50" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex gap-1.5">
                      {blog.isPremium ? (
                        <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-amber-500/90 text-white">
                          {blog.currency || "KES"} {blog.price || 0}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-emerald-600/85 text-white">
                          Free
                        </span>
                      )}
                    </div>
                    <div className="absolute top-3 right-3">
                      <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getStatusStyles(blog.status)}`}>
                        {STATUS_LABELS[blog.status] || blog.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col flex-grow p-5">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {(blog.categories || []).slice(0, 3).map((c) => (
                        <span
                          key={c}
                          className="text-[10px] uppercase tracking-wider font-semibold bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400 px-2 py-0.5 rounded-md"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2 line-clamp-2">{blog.title}</h3>
                    {blog.excerpt && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 line-clamp-2 flex-grow">{blog.excerpt}</p>
                    )}

                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                      By {blog.author?.name || "Editorial Team"}
                      {blog.assignedToId ? ` · Assigned to ${blog.assignedToId === userId ? "you" : team.find((t) => t.id === blog.assignedToId)?.name || "a teammate"}` : ""}
                    </p>
                    <div className="flex items-center gap-4 mt-auto pt-3 border-t border-gray-100 dark:border-gray-700/60 text-xs text-gray-500 dark:text-gray-400">
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="h-4 w-4" />
                        {formatArticleDate(blog.publishedAt || blog.createdAt)}
                      </span>
                      <span className="flex items-center gap-1 ml-auto">
                        <EyeIcon className="h-4 w-4" /> {blog.views || 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <HandThumbUpIcon className="h-4 w-4" /> {blog.likes || 0}
                      </span>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700/60 flex flex-wrap justify-between gap-2">
                    {statusFilter === "TRASH" ? (
                      <button
                        onClick={() => handleRestoreFromTrash(blog)}
                        disabled={busyId === blog.id}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Restore to Drafts
                      </button>
                    ) : (
                      <>
                    <button
                      onClick={() => openInspector(blog)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 hover:bg-indigo-100"
                    >
                      <SparklesIcon className="h-3.5 w-3.5" /> Review & workflow
                    </button>
                    <div className="flex items-center gap-1">
                      {canEditBlog(blog) && <button
                        onClick={async () => {
                          if (blog.content !== undefined) {
                            setSelectedBlog(blog);
                            setShowEditModal(true);
                            return;
                          }
                          setBusyId(blog.id);
                          try {
                            const res = await fetch(`/api/admin/${companySlug}/blogs/${blog.id}`);
                            const data = await res.json();
                            if (res.ok && data?.blog) {
                              setSelectedBlog({ ...blog, ...data.blog });
                              setShowEditModal(true);
                            } else {
                              showToast("err", data?.error || "Failed to load article content");
                            }
                          } catch {
                            showToast("err", "Failed to load article content");
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        disabled={busyId === blog.id}
                        className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                        title="Edit"
                        aria-label={`Edit ${blog.title}`}
                      >
                        <PencilSquareIcon className="h-4 w-4" />
                      </button>}
                      {allowed("CREATE_CONTENT") && <button
                        onClick={() => handleDuplicate(blog)}
                        disabled={busyId === blog.id}
                        className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                        title="Duplicate"
                        aria-label={`Duplicate ${blog.title}`}
                      >
                        <DocumentDuplicateIcon className="h-4 w-4" />
                      </button>}
                      {canDeleteBlog(blog) && <button
                        onClick={() => handleDelete(blog)}
                        disabled={busyId === blog.id}
                        className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-rose-100 hover:text-rose-600"
                        title="Delete"
                        aria-label={`Delete ${blog.title}`}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>}
                    </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-10 flex justify-center items-center space-x-2">
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const pageNumber = idx + 1;
                  const isActive = currentPage === pageNumber;
                  return (
                    <button
                      key={idx}
                      onClick={() => handlePageChange(pageNumber)}
                      disabled={isActive}
                      className={`min-w-[40px] h-10 flex items-center justify-center rounded-xl text-sm font-semibold ${
                        isActive
                          ? "bg-indigo-600 text-white"
                          : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                      }`}
                    >
                      {pageNumber}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TAB 2: CATEGORIES */}
        {activeTab === "categories" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6">
              <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Create Blog Category</h2>
              <form onSubmit={handleCreateCategory} className="space-y-3">
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category name (e.g. Engineering)..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                />
                <textarea
                  rows={3}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Optional description..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                />
                <button
                  type="submit"
                  disabled={busyId === "create-cat"}
                  className="w-full px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busyId === "create-cat" ? "Creating..." : "Add Category"}
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6">
              <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Dedicated Blog Categories</h2>
              {categoriesLoading ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Loading categories...</p>
              ) : blogCategories.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  No dedicated blog categories yet. Create one to organize your public blog.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {blogCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-gray-900 dark:text-white">{cat.name}</span>
                          <span className="text-xs text-gray-500 dark:text-gray-400">/{cat.slug}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              cat.isVisible
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                                : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                            }`}
                          >
                            {cat.isVisible ? "Visible" : "Hidden"}
                          </span>
                          <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                            {cat.articleCount ?? 0} articles
                          </span>
                        </div>
                        {cat.description && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{cat.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleCategoryVisibility(cat)}
                          disabled={busyId === cat.id}
                          className="px-2.5 py-1 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          {cat.isVisible ? "Hide" : "Show"}
                        </button>
                        {allowed("EDIT_ANY") && <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          disabled={busyId === cat.id}
                          className="px-2.5 py-1 text-xs rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 font-medium hover:bg-rose-200"
                        >
                          Delete
                        </button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: COMMENT MODERATION */}
        {activeTab === "comments" && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Reader comments{pendingComments > 0 ? ` (${pendingComments} waiting)` : ""}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <select
                  aria-label="Show comments"
                  value={commentFilter}
                  onChange={(e) => setCommentFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                >
                  <option value="ALL">All comments</option>
                  <option value="PENDING">Waiting for approval</option>
                  <option value="APPROVED">Published</option>
                  <option value="REPORTED">Reported</option>
                  <option value="HIDDEN">Hidden</option>
                  <option value="SPAM">Spam</option>
                </select>
                <select
                  aria-label="Comment approval rule"
                  value={commentPolicy}
                  onChange={(e) =>
                    sendComment("POST", { action: "set_policy", policy: e.target.value }, "Comment rule saved.")
                  }
                  className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                >
                  {Object.entries(COMMENT_POLICY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {commentsLoading ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">No comments here.</p>
            ) : (
              <div className="space-y-3">
                {comments.map((c) => (
                  <div key={c.id} className="p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                    <div className="flex flex-col sm:flex-row justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-1">
                          {c.blog?.title || "Article"} ·{" "}
                          {c.status === "PENDING" ? "Waiting for approval" : c.status === "APPROVED" ? "Published" : c.status.toLowerCase()}
                          {c.reportCount > 0 ? ` · Reported ${c.reportCount}×` : ""}
                        </div>
                        {c.parent && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate mb-1">
                            In reply to {c.parent.authorName || "Reader"}: {c.parent.content}
                          </p>
                        )}
                        <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words">{c.content}</p>
                        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          {c.user?.name || c.authorName || "Reader"}
                          {c.user?.email || c.authorEmail ? ` (${c.user?.email || c.authorEmail})` : ""} ·{" "}
                          {new Date(c.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-start gap-2 shrink-0">
                        {c.status !== "APPROVED" && (
                          <button onClick={() => moderateComment(c.id, "APPROVED")} className="px-2.5 py-1 text-xs rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold">
                            Approve
                          </button>
                        )}
                        <button onClick={() => { setReplyingTo(replyingTo === c.id ? null : c.id); setReplyText(""); }} className="px-2.5 py-1 text-xs rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 font-semibold">
                          Reply
                        </button>
                        {c.status !== "HIDDEN" && (
                          <button onClick={() => moderateComment(c.id, "HIDDEN")} className="px-2.5 py-1 text-xs rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 font-semibold">
                            Hide
                          </button>
                        )}
                        {c.status !== "SPAM" && (
                          <button onClick={() => moderateComment(c.id, "SPAM")} className="px-2.5 py-1 text-xs rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 font-semibold">
                            Spam
                          </button>
                        )}
                        <button
                          onClick={() => { if (confirm("Delete this comment?")) moderateComment(c.id, "DELETED"); }}
                          className="px-2.5 py-1 text-xs rounded-lg bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200 font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {replyingTo === c.id && (
                      <form
                        className="mt-3 flex flex-col sm:flex-row gap-2"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (await sendComment("POST", { action: "reply", commentId: c.id, content: replyText }, "Reply published.")) {
                            setReplyingTo(null);
                            setReplyText("");
                          }
                        }}
                      >
                        <textarea
                          required
                          autoFocus
                          rows={2}
                          maxLength={2000}
                          aria-label="Your reply"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Your reply appears publicly under this comment"
                          className="flex-1 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                        />
                        <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 self-start">
                          Publish reply
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: NEWSLETTER */}
        {activeTab === "newsletter" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6">
              <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Send Newsletter Campaign</h2>
              <form onSubmit={handleSendCampaign} className="space-y-3">
                <input
                  type="text"
                  required
                  value={campaignSubject}
                  onChange={(e) => setCampaignSubject(e.target.value)}
                  placeholder="Campaign subject..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                />
                <textarea
                  required
                  rows={5}
                  value={campaignBody}
                  onChange={(e) => setCampaignBody(e.target.value)}
                  placeholder="HTML or text newsletter body..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100"
                />
                <button
                  type="submit"
                  disabled={busyId === "campaign"}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busyId === "campaign" ? "Sending..." : "Send to Active Subscribers"}
                </button>
              </form>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6">
              <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Subscribers & History</h2>
              {newsletterLoading ? (
                <p className="text-sm text-gray-500">Loading newsletter metrics...</p>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                      <div className="text-2xl font-bold text-emerald-600">{newsletterData?.stats?.activeCount ?? 0}</div>
                      <div className="text-xs text-gray-500">Active</div>
                    </div>
                    <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900">
                      <div className="text-2xl font-bold text-gray-900 dark:text-white">{newsletterData?.stats?.unsubscribedCount ?? 0}</div>
                      <div className="text-xs text-gray-500">Unsubscribed</div>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30">
                      <div className="text-2xl font-bold text-indigo-600">{newsletterData?.campaigns?.length ?? 0}</div>
                      <div className="text-xs text-gray-500">Campaigns</div>
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-2">
                    {(newsletterData?.subscribers || []).slice(0, 15).map((s: any) => (
                      <div key={s.id} className="flex justify-between text-xs py-1.5 border-b border-gray-100 dark:border-gray-700 text-gray-800 dark:text-gray-200">
                        <span>{s.email}</span>
                        <span className="font-semibold">{s.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: ANALYTICS */}
        {activeTab === "analytics" && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">30-Day Content Performance</h2>
            {analyticsLoading ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Loading analytics...</p>
            ) : !analyticsData?.summary ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">No analytics data available.</p>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    ["Total Views", analyticsData.summary.totalViews ?? 0],
                    ["Reads", analyticsData.summary.totalReads ?? 0],
                    ["Read Rate", `${analyticsData.summary.readCompletionRate ?? 0}%`],
                    ["Likes", analyticsData.summary.totalLikes ?? 0],
                    ["Shares", analyticsData.summary.totalShares ?? 0],
                    ["Bookmarks", analyticsData.summary.totalBookmarks ?? 0],
                    ["Published comments", analyticsData.summary.approvedComments ?? 0],
                    ["New subscribers", analyticsData.summary.newSubscribers ?? 0],
                    ["New enquiries", analyticsData.summary.newEnquiries ?? 0],
                    ["Paid unlocks revenue", (analyticsData.summary.paywallRevenue ?? 0).toLocaleString()],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                      <div className="text-2xl font-bold text-gray-900 dark:text-white">{val}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
                    </div>
                  ))}
                </div>
                {Array.isArray(analyticsData.topArticles) && analyticsData.topArticles.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">Top Performing Articles (30d)</h3>
                    <div className="space-y-2">
                      {analyticsData.topArticles.slice(0, 8).map((art: any) => (
                        <div
                          key={art.id}
                          className="flex items-center justify-between gap-4 p-3 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 dark:text-white truncate">{art.title}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {art.status} {art.category ? `· ${art.category}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-4 shrink-0 text-xs font-semibold text-gray-700 dark:text-gray-300">
                            <span>{art.views ?? 0} views</span>
                            <span>{art.reads ?? 0} reads</span>
                            <span>{art.likes ?? 0} likes</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* EDITORIAL INSPECTOR MODAL */}
      {(inspectorBlog || inspectorLoading) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Review and workflow" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 border border-gray-200 dark:border-gray-700 space-y-6">
            {inspectorLoading ? (
              <p className="text-sm text-gray-500">Loading editorial studio details...</p>
            ) : (
              <>
                <div className="flex justify-between items-start gap-4">
                  <div>
                    <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getStatusStyles(inspectorBlog.status)}`}>
                      {STATUS_LABELS[inspectorBlog.status] || inspectorBlog.status}
                    </span>
                    <h2 className="text-xl font-bold mt-2 text-gray-900 dark:text-white">{inspectorBlog.title}</h2>
                  </div>
                  <button
                    onClick={closeInspector}
                    className="px-3 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-sm font-medium"
                  >
                    Close
                  </button>
                </div>

                {/* Lifecycle Actions */}
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800 space-y-3">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <CheckCircleIcon className="h-4 w-4 text-indigo-500" /> Next step
                  </h3>
                  {(inspectorRights?.transitions || []).length === 0 ? (
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      {["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(inspectorBlog.status)
                        ? "Waiting for an editor. You will be notified of the decision."
                        : "There is nothing for you to do on this article right now."}
                    </p>
                  ) : (
                    <>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        aria-label="Note to the author or reviewer"
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                        placeholder="Add a note. It is sent with your decision. Required when you request changes."
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        {inspectorRights!.transitions
                          .filter((st) => MOVE_LABELS[st])
                          .map((st) => (
                            <button
                              key={st}
                              onClick={() => handleTransition(st)}
                              disabled={busyId === inspectorBlog.id}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-indigo-500 disabled:opacity-40"
                            >
                              {st === "DRAFT" && ["PUBLISHED", "UPDATED"].includes(inspectorBlog.status)
                                ? "Unpublish"
                                : MOVE_LABELS[st]}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                  {inspectorRights?.transitions.includes("SCHEDULED") && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <input
                        type="datetime-local"
                        aria-label="Publish at"
                        value={scheduleInput}
                        onChange={(e) => setScheduleInput(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                      />
                      <button
                        onClick={() => handleTransition("SCHEDULED")}
                        disabled={!scheduleInput || busyId === inspectorBlog.id}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white disabled:opacity-40"
                      >
                        Schedule
                      </button>
                      <span className="text-xs text-gray-500 dark:text-gray-400">Your local time</span>
                    </div>
                  )}
                  {inspectorRights?.canAssign ? (
                    <label className="flex flex-wrap items-center gap-2 pt-2 text-xs font-medium">
                      Assigned to
                      <select
                        value={inspectorBlog.assignedToId || ""}
                        disabled={busyId === "assign"}
                        onChange={(e) => handleAssign(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                      >
                        <option value="">Nobody</option>
                        {inspectorBlog.assignee && !team.some((t) => t.id === inspectorBlog.assignedToId) && (
                          <option value={inspectorBlog.assignedToId}>{inspectorBlog.assignee.name}</option>
                        )}
                        {team.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}{t.jobTitle ? ` (${t.jobTitle})` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : inspectorBlog.assignee ? (
                    <p className="text-xs">Assigned to {inspectorBlog.assignee.name}</p>
                  ) : null}
                  {inspectorBlog.editorialBrief && (
                    <p className="text-xs whitespace-pre-wrap">Brief: {inspectorBlog.editorialBrief}</p>
                  )}
                </div>

                {/* AI Editorial Assistant */}
                {inspectorRights?.canEdit && allowed("USE_AI_ASSIST") && <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-3">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <SparklesIcon className="h-4 w-4 text-indigo-500" /> AI Editorial Assistant
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {[
                      ["SEO_META", "Generate SEO"],
                      ["SUMMARY", "Summarize"],
                      ["PROOFREAD", "Improve Clarity"],
                      ["SOCIAL_CAPTIONS", "Social Captions"],
                      ["HEADLINES", "Suggest Headlines"],
                    ].map(([task, label]) => (
                      <button
                        key={task}
                        onClick={() => handleRunAI(task)}
                        disabled={busyId === "ai"}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {aiOutput && (
                    <pre className="p-3 rounded-lg bg-white dark:bg-gray-900 text-xs whitespace-pre-wrap border border-indigo-100 dark:border-indigo-900 max-h-48 overflow-y-auto">
                      {aiOutput}
                    </pre>
                  )}
                </div>}

                {/* Social Media Distribution */}
                {inspectorRights?.canDistribute && ["PUBLISHED", "UPDATED"].includes(inspectorBlog.status) && <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800 space-y-3">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <ShareIcon className="h-4 w-4 text-indigo-500" /> Social Distribution
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {SOCIAL_PLATFORMS.map((p) => {
                      const checked = selectedPlatforms.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() =>
                            setSelectedPlatforms((prev) =>
                              checked ? prev.filter((x) => x !== p) : [...prev, p]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            checked
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700"
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={3}
                    value={socialMessage}
                    onChange={(e) => setSocialMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                  <button
                    onClick={handleDistribute}
                    disabled={busyId === "distribute" || selectedPlatforms.length === 0}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busyId === "distribute" ? "Distributing..." : "Publish to Selected Channels"}
                  </button>
                  {(inspectorBlog.socialPosts || []).length > 0 && (
                    <div className="pt-2 space-y-1.5 border-t border-gray-200 dark:border-gray-700">
                      <div className="text-xs font-semibold text-gray-500">Distribution History</div>
                      {(inspectorBlog.socialPosts || []).slice(0, 5).map((sp: any) => (
                        <div key={sp.id} className="text-xs flex flex-wrap gap-1.5 items-center">
                          <span className="font-medium">{new Date(sp.createdAt).toLocaleDateString()}</span>
                          {(sp.publications || []).map((pub: any) => (
                            <span
                              key={pub.id}
                              className="px-2 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px]"
                            >
                              {pub.platform}: {pub.status}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>}

                {/* Internal Editorial Notes */}
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800 space-y-3">
                  <h3 className="text-sm font-bold">Internal Editorial Notes ({inspectorBlog.editorialComments?.length || 0})</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editorialNote}
                      onChange={(e) => setEditorialNote(e.target.value)}
                      placeholder="Add internal review feedback or brief note..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!editorialNote.trim() || busyId === "note"}
                      onClick={async () => {
                        setBusyId("note");
                        try {
                          const res = await fetch(`/api/admin/${companySlug}/blogs/${inspectorBlog.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "editorial_comment", content: editorialNote.trim() }),
                          });
                          if (res.ok) {
                            setEditorialNote("");
                            showToast("ok", "Editorial note added.");
                            await openInspector(inspectorBlog);
                          }
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white disabled:opacity-50"
                    >
                      Post Note
                    </button>
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1.5">
                    {(inspectorBlog.editorialComments || []).map((ec: any) => (
                      <div key={ec.id} className="text-xs p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                        <span className="font-semibold">{ec.authorName || "Staff"}</span>
                        {ec.type !== "COMMENT" ? ` (${ec.type.toLowerCase().replace(/_/g, " ")})` : ""} ·{" "}
                        {new Date(ec.createdAt).toLocaleString()}
                        <div className="whitespace-pre-wrap">{ec.content}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Revisions & Audit Trail */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800 space-y-2">
                    <h3 className="text-sm font-bold">Revision History ({inspectorBlog.revisions?.length || 0})</h3>
                    <div className="max-h-36 overflow-y-auto space-y-1.5">
                      {(inspectorBlog.revisions || []).map((rev: any) => (
                        <div key={rev.id} className="flex items-center justify-between gap-2 text-xs py-1 border-b border-gray-200 dark:border-gray-700">
                          <span className="truncate">
                            v{rev.version} · {rev.changeSummary || (rev.isAutosave ? "Autosave" : "Snapshot")}{rev.authorName ? ` by ${rev.authorName}` : ""} · {new Date(rev.createdAt).toLocaleString()}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => setCompareRevision(rev)}
                              className="text-gray-600 dark:text-gray-300 font-semibold hover:underline"
                            >
                              Compare
                            </button>
                            {inspectorRights?.canEdit && (
                              <button
                                onClick={() => handleRestoreRevision(rev.id)}
                                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800 space-y-2">
                    <h3 className="text-sm font-bold">Audit Log ({inspectorBlog.auditLogs?.length || 0})</h3>
                    <div className="max-h-36 overflow-y-auto space-y-1.5">
                      {(inspectorBlog.auditLogs || []).map((log: any) => (
                        <div key={log.id} className="text-xs py-1 border-b border-gray-200 dark:border-gray-700">
                          <span className="font-semibold">{log.action}</span>
                          {log.fromStatus && log.toStatus ? ` (${log.fromStatus} → ${log.toStatus})` : ""} ·{" "}
                          {log.actorName || "System"} · {new Date(log.createdAt).toLocaleString()}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Existing Add/Edit Blog Modal */}
      {showEditModal && selectedBlog && (
        <AddEditBlogModal
          show={showEditModal}
          categoriesData={categoriesData}
          onClose={() => setShowEditModal(false)}
          initialData={selectedBlog}
          companyId={companyId}
          companySlug={companySlug}
          can={can}
          onSuccess={(message) => {
            setShowEditModal(false);
            if (message) showToast("ok", message);
            reloadArticles();
          }}
        />
      )}
      {showAddModal && (
        <AddEditBlogModal
          show={showAddModal}
          categoriesData={categoriesData}
          onClose={() => setShowAddModal(false)}
          companyId={companyId}
          companySlug={companySlug}
          can={can}
          onSuccess={(message) => {
            setShowAddModal(false);
            if (message) showToast("ok", message);
            reloadArticles();
          }}
        />
      )}

      {/* Revision Side-by-Side Comparison Modal */}
      {compareRevision && inspectorBlog && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-5xl w-full max-h-[88vh] flex flex-col border border-gray-200 dark:border-gray-700 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Compare Revision v{compareRevision.version} vs Current (v{inspectorBlog.version || 1})
                </h3>
                <p className="text-xs text-gray-500">
                  Saved {new Date(compareRevision.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {inspectorRights?.canEdit && <button
                  onClick={async () => {
                    const id = compareRevision.id;
                    setCompareRevision(null);
                    await handleRestoreRevision(id);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Use this version
                </button>}
                <button
                  onClick={() => setCompareRevision(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 border border-amber-200 dark:border-amber-800/40 rounded-xl p-4 bg-amber-50/40 dark:bg-amber-950/10">
                <div className="text-xs font-bold uppercase text-amber-700 dark:text-amber-400">
                  Revision v{compareRevision.version}
                </div>
                <div className="text-sm font-bold text-gray-900 dark:text-white">{compareRevision.title}</div>
                {compareRevision.excerpt && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">{compareRevision.excerpt}</p>
                )}
                <pre className="text-xs whitespace-pre-wrap font-mono text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-950 p-3 rounded-lg border border-gray-200 dark:border-gray-800 max-h-96 overflow-y-auto">
                  {(compareRevision.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}
                </pre>
              </div>
              <div className="space-y-2 border border-emerald-200 dark:border-emerald-800/40 rounded-xl p-4 bg-emerald-50/40 dark:bg-emerald-950/10">
                <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  Current version (v{inspectorBlog.version || 1})
                </div>
                <div className="text-sm font-bold text-gray-900 dark:text-white">{inspectorBlog.title}</div>
                {inspectorBlog.excerpt && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">{inspectorBlog.excerpt}</p>
                )}
                <pre className="text-xs whitespace-pre-wrap font-mono text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-950 p-3 rounded-lg border border-gray-200 dark:border-gray-800 max-h-96 overflow-y-auto">
                  {(inspectorBlog.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
