"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  CloudIcon,
  FolderIcon,
  DocumentTextIcon,
  PhotoIcon,
  VideoCameraIcon,
  MusicalNoteIcon,
  ArchiveBoxIcon,
  TrashIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  Squares2X2Icon,
  ListBulletIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XMarkIcon,
  EyeIcon,
  PencilSquareIcon,
  ArrowsRightLeftIcon,
  LinkIcon,
  ChartBarIcon,
  ClockIcon,
  Cog6ToothIcon,
  SparklesIcon,
  BuildingStorefrontIcon,
  LockClosedIcon,
  GlobeAltIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  DocumentDuplicateIcon,
  BoltIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

type TabType =
  | "REGISTRY"
  | "S3_PREFIX_BROWSER"
  | "ANALYTICS"
  | "HEALTH_CENTER"
  | "RECYCLE_BIN"
  | "AUDIT_LOGS"
  | "POLICIES";

const MODULE_LABELS: Record<string, string> = {
  GHUBA_MARKETPLACE: "Ghuba Marketplace",
  PRODUCT_CATALOG: "Product Catalog",
  STORE_BRANDING: "Store Websites & Branding",
  REELS_VIDEO: "Reels & Video Feed",
  SCHOOL_LMS: "School & LMS",
  REPORT_CARDS: "Report Cards & Docs",
  RECEIPTS_INVOICES: "Receipts & Invoices",
  RIDER_KYC: "Rider KYC & Logistics",
  USER_PROFILES: "Customer & Staff Profiles",
  AI_CONTENT: "AI Studio & Social",
  DATABASE_BACKUPS: "Database Backups",
  GENERAL_MEDIA: "General Media",
};

const CATEGORY_CARDS = [
  { id: "ALL", label: "All Assets", sub: "Complete Repository", icon: CloudIcon, color: "indigo" },
  { id: "IMAGE", label: "Images", sub: "WebP & Product Media", icon: PhotoIcon, color: "emerald" },
  { id: "VIDEO", label: "Videos & Reels", sub: "MP4 & HLS Streams", icon: VideoCameraIcon, color: "rose" },
  { id: "PDF", label: "Documents & PDFs", sub: "Books, Syllabi & KYC", icon: DocumentTextIcon, color: "amber" },
  { id: "RECEIPT", label: "Receipts & Reports", sub: "Invoices & Report Cards", icon: ArchiveBoxIcon, color: "sky" },
];

export function formatBytes(bytes?: number | null): string {
  const b = Number(bytes || 0);
  if (!b || b <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return `${parseFloat((b / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export default function CloudAssetManagerConsole({
  initialRole = "SUPER_ADMIN",
}: {
  initialRole?: string;
}) {
  const [activeTab, setActiveTab] = useState<TabType>("REGISTRY");
  const [viewMode, setViewMode] = useState<"GRID" | "TABLE">("GRID");

  // Filter & Search States
  const [buckets, setBuckets] = useState<any[]>([]);
  const [tenants, setTenants] = useState<any[]>([]);
  const [selectedBucket, setSelectedBucket] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedModule, setSelectedModule] = useState<string>("ALL");
  const [selectedTenant, setSelectedTenant] = useState<string>("ALL");
  const [selectedOrigin, setSelectedOrigin] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [onlyOrphans, setOnlyOrphans] = useState<boolean>(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<string>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState<number>(1);

  // Registry Data
  const [assets, setAssets] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>({
    total: 0,
    page: 1,
    limit: 24,
    totalPages: 1,
  });
  const [loadingRegistry, setLoadingRegistry] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Live S3 Prefix Browser State
  const [s3BrowseBucket, setS3BrowseBucket] = useState<string>("");
  const [s3Prefix, setS3Prefix] = useState<string>("");
  const [s3BrowseData, setS3BrowseData] = useState<any>(null);
  const [loadingS3Browse, setLoadingS3Browse] = useState<boolean>(false);

  // Analytics & Health Data
  const [analytics, setAnalytics] = useState<any>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(false);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditPagination, setAuditPagination] = useState<any>({ total: 0, page: 1, totalPages: 1 });
  const [auditSearch, setAuditSearch] = useState<string>("");
  const [auditActionFilter, setAuditActionFilter] = useState<string>("ALL");
  const [loadingAudit, setLoadingAudit] = useState<boolean>(false);

  // Inspector Drawer State
  const [inspectedAsset, setInspectedAsset] = useState<any>(null);
  const [loadingInspect, setLoadingInspect] = useState<boolean>(false);

  // Action Modals State
  const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
  const [deleteMode, setDeleteMode] = useState<"SOFT_DELETE" | "PERMANENT_DELETE">("SOFT_DELETE");
  const [deleteReason, setDeleteReason] = useState<string>("");
  const [forceOverrideRefs, setForceOverrideRefs] = useState<boolean>(false);
  const [deleteTargets, setDeleteTargets] = useState<any[]>([]);
  const [processingAction, setProcessingAction] = useState<boolean>(false);

  const [replaceModalOpen, setReplaceModalOpen] = useState<boolean>(false);
  const [replaceTarget, setReplaceTarget] = useState<any>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceReason, setReplaceReason] = useState<string>("");

  const [renameModalOpen, setRenameModalOpen] = useState<boolean>(false);
  const [renameTarget, setRenameTarget] = useState<any>(null);
  const [newFilename, setNewFilename] = useState<string>("");
  const [destinationPrefix, setDestinationPrefix] = useState<string>("");
  const [renameOperation, setRenameOperation] = useState<"RENAME" | "MOVE" | "COPY">("RENAME");

  const [uploadModalOpen, setUploadModalOpen] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCompanyId, setUploadCompanyId] = useState<string>("platform");
  const [uploadModule, setUploadModule] = useState<string>("GENERAL_MEDIA");
  const [uploadingProgress, setUploadingProgress] = useState<number>(0);

  const [syncingIndex, setSyncingIndex] = useState<boolean>(false);

  // Policy Form State
  const [policyForm, setPolicyForm] = useState<any>({
    recycleBinRetentionDays: 30,
    blockActiveReferenceDelete: true,
    requireReasonForDelete: true,
    requireReasonForReplace: true,
    presignedUrlExpirySeconds: 300,
    maxUploadSizeMb: 100,
    enableAutoQuarantineCopy: true,
    estimatedCostPerGbMonthUsd: 0.023,
  });

  // 1. Load Buckets & Tenants + Analytics Summary on mount
  const loadBucketsAndAnalytics = useCallback(async () => {
    try {
      setLoadingAnalytics(true);
      const [bRes, aRes] = await Promise.all([
        fetch("/api/super-admin/cloud-storage?mode=buckets", { credentials: "include" }),
        fetch("/api/super-admin/cloud-storage/analytics", { credentials: "include" }),
      ]);
      if (bRes.ok) {
        const bJson = await bRes.json();
        if (bJson.success) {
          setBuckets(bJson.data.buckets || []);
          setTenants(bJson.data.tenants || []);
          if (!s3BrowseBucket && bJson.data.buckets?.[0]?.name) {
            setS3BrowseBucket(bJson.data.buckets[0].name);
          }
        }
      }
      if (aRes.ok) {
        const aJson = await aRes.json();
        if (aJson.success) {
          setAnalytics(aJson.data);
          if (aJson.data.policy) {
            setPolicyForm(aJson.data.policy);
          }
        }
      }
    } catch (err) {
      console.error("Failed loading buckets/analytics:", err);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [s3BrowseBucket]);

  useEffect(() => {
    loadBucketsAndAnalytics();
  }, [loadBucketsAndAnalytics]);

  // 2. Load Asset Registry
  const loadRegistry = useCallback(async () => {
    try {
      setLoadingRegistry(true);
      const params = new URLSearchParams();
      params.set("mode", "registry");
      params.set("page", String(page));
      params.set("limit", "24");
      params.set("sortBy", sortBy);
      params.set("sortOrder", sortOrder);

      if (selectedBucket !== "ALL") params.set("bucket", selectedBucket);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (selectedCategory !== "ALL") params.set("category", selectedCategory);
      if (selectedModule !== "ALL") params.set("module", selectedModule);
      if (selectedTenant !== "ALL") params.set("companyId", selectedTenant);
      if (selectedOrigin !== "ALL") params.set("tenantOrigin", selectedOrigin);
      if (selectedStatus !== "ALL") params.set("status", selectedStatus);
      if (onlyOrphans) params.set("onlyOrphans", "true");
      if (onlyDuplicates) params.set("onlyDuplicates", "true");
      if (activeTab === "RECYCLE_BIN") params.set("recycleBin", "true");

      const res = await fetch(`/api/super-admin/cloud-storage?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (json.success) {
        setAssets(json.data.items || []);
        setPagination(json.data.pagination || { total: 0, page: 1, limit: 24, totalPages: 1 });
      } else {
        toast.error(json.error || "Failed to load cloud assets");
      }
    } catch (err: any) {
      toast.error(err.message || "Error loading asset registry");
    } finally {
      setLoadingRegistry(false);
    }
  }, [
    page,
    sortBy,
    sortOrder,
    selectedBucket,
    searchQuery,
    selectedCategory,
    selectedModule,
    selectedTenant,
    selectedOrigin,
    selectedStatus,
    onlyOrphans,
    onlyDuplicates,
    activeTab,
  ]);

  useEffect(() => {
    if (activeTab === "REGISTRY" || activeTab === "RECYCLE_BIN") {
      loadRegistry();
    }
  }, [activeTab, loadRegistry]);

  // 3. Load Live S3 Prefix Browser
  const loadS3PrefixBrowser = useCallback(
    async (prefixToLoad: string = s3Prefix, bucketToLoad: string = s3BrowseBucket) => {
      try {
        setLoadingS3Browse(true);
        const params = new URLSearchParams();
        params.set("mode", "s3-browse");
        if (bucketToLoad) params.set("bucket", bucketToLoad);
        if (prefixToLoad) params.set("prefix", prefixToLoad);

        const res = await fetch(`/api/super-admin/cloud-storage?${params.toString()}`, {
          credentials: "include",
        });
        const json = await res.json();
        if (json.success) {
          setS3BrowseData(json.data);
          setS3Prefix(json.data.currentPrefix || "");
        } else {
          toast.error(json.error || "Failed to browse S3 prefix");
        }
      } catch (err: any) {
        toast.error(err.message || "Failed to query S3 prefix");
      } finally {
        setLoadingS3Browse(false);
      }
    },
    [s3Prefix, s3BrowseBucket]
  );

  useEffect(() => {
    if (activeTab === "S3_PREFIX_BROWSER") {
      loadS3PrefixBrowser(s3Prefix, s3BrowseBucket);
    }
  }, [activeTab, s3Prefix, s3BrowseBucket, loadS3PrefixBrowser]);

  // 4. Load Audit Logs
  const loadAuditLogs = useCallback(
    async (auditPage = 1) => {
      try {
        setLoadingAudit(true);
        const params = new URLSearchParams();
        params.set("page", String(auditPage));
        params.set("limit", "30");
        if (auditSearch.trim()) params.set("search", auditSearch.trim());
        if (auditActionFilter !== "ALL") params.set("action", auditActionFilter);

        const res = await fetch(`/api/super-admin/cloud-storage/audit?${params.toString()}`, {
          credentials: "include",
        });
        const json = await res.json();
        if (json.success) {
          setAuditLogs(json.data.logs || []);
          setAuditPagination(json.data.pagination || { total: 0, page: 1, totalPages: 1 });
        }
      } catch (err) {
        console.error("Failed loading audit logs:", err);
      } finally {
        setLoadingAudit(false);
      }
    },
    [auditSearch, auditActionFilter]
  );

  useEffect(() => {
    if (activeTab === "AUDIT_LOGS") {
      loadAuditLogs(1);
    }
  }, [activeTab, loadAuditLogs]);

  // 5. Deep Asset Inspection (Live S3 HeadObject + Real-time Cross-Module DB References)
  const handleInspectAsset = async (item: { id?: string; storageKey?: string; storageBucket?: string }) => {
    try {
      setLoadingInspect(true);
      setInspectedAsset({ loading: true, previewItem: item });
      const params = new URLSearchParams();
      params.set("mode", "inspect");
      if (item.id && !item.id.startsWith("raw:")) params.set("id", item.id);
      if (item.storageKey) params.set("storageKey", item.storageKey);
      if (item.storageBucket) params.set("bucket", item.storageBucket);

      const res = await fetch(`/api/super-admin/cloud-storage?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (json.success) {
        setInspectedAsset(json.data);
      } else {
        toast.error(json.error || "Failed to inspect asset");
        setInspectedAsset(null);
      }
    } catch (err: any) {
      toast.error(err.message || "Error inspecting asset");
      setInspectedAsset(null);
    } finally {
      setLoadingInspect(false);
    }
  };

  // 6. Bidirectional S3 & DB Sync Indexer
  const handleSyncIndex = async () => {
    try {
      setSyncingIndex(true);
      const toastId = toast.loading("Scanning S3 buckets & cross-module database references...");
      const res = await fetch("/api/super-admin/cloud-storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "sync",
          bucket: selectedBucket !== "ALL" ? selectedBucket : undefined,
          maxS3Objects: 500,
        }),
      });
      const json = await res.json();
      toast.dismiss(toastId);
      if (json.success) {
        toast.success(json.message || "Storage synchronization completed!");
        loadRegistry();
        loadBucketsAndAnalytics();
      } else {
        toast.error(json.error || "Synchronization failed");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to synchronize storage");
    } finally {
      setSyncingIndex(false);
    }
  };

  // 7. Download Individual or Batch Selected Assets
  const handleDownloadAsset = async (item: { id?: string; storageKey?: string; storageBucket?: string }) => {
    try {
      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "DOWNLOAD_LINK",
          mediaAssetId: item.id && !item.id.startsWith("raw:") ? item.id : undefined,
          storageKey: item.storageKey,
          bucket: item.storageBucket,
        }),
      });
      const json = await res.json();
      if (json.success && json.data?.signedUrl) {
        window.open(json.data.signedUrl, "_blank", "noopener,noreferrer");
        toast.success(`Downloading ${json.data.filename}`);
      } else {
        toast.error(json.error || "Failed to generate download link");
      }
    } catch (err: any) {
      toast.error(err.message || "Download failed");
    }
  };

  const handleBatchDownload = async () => {
    const selectedList = assets.filter((a) => selectedIds.has(a.id));
    if (selectedList.length === 0) return;
    try {
      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "BATCH_DOWNLOAD_LINKS",
          items: selectedList.map((a) => ({
            mediaAssetId: a.id,
            storageKey: a.storageKey,
            bucket: a.storageBucket,
          })),
        }),
      });
      const json = await res.json();
      if (json.success && json.data?.links) {
        json.data.links.forEach((l: any, idx: number) => {
          setTimeout(() => {
            window.open(l.signedUrl, "_blank", "noopener,noreferrer");
          }, idx * 350);
        });
        toast.success(`Prepared ${json.data.links.length} signed download link(s)`);
      }
    } catch (err: any) {
      toast.error(err.message || "Batch download failed");
    }
  };

  // 8. Copy Presigned Access Link
  const handleGenerateShareLink = async (item: any) => {
    try {
      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "SHARE_LINK",
          mediaAssetId: item.id,
          storageKey: item.storageKey,
          bucket: item.storageBucket,
          expiresInSeconds: 3600,
        }),
      });
      const json = await res.json();
      if (json.success && json.data?.signedUrl) {
        await navigator.clipboard.writeText(json.data.signedUrl);
        toast.success("Copied 1-hour presigned S3 URL to clipboard!");
      } else {
        toast.error(json.error || "Could not generate presigned URL");
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // 9. Open Safe Delete Modal (checks live references first if single asset)
  const openSafeDeleteModal = async (
    targets: any[],
    mode: "SOFT_DELETE" | "PERMANENT_DELETE" = "SOFT_DELETE"
  ) => {
    setDeleteTargets(targets);
    setDeleteMode(mode);
    setDeleteReason("");
    setForceOverrideRefs(false);
    setDeleteModalOpen(true);

    if (targets.length === 1 && (!inspectedAsset || inspectedAsset.storageKey !== targets[0].storageKey)) {
      handleInspectAsset(targets[0]);
    }
  };

  const executeSafeDelete = async () => {
    if (!deleteReason || deleteReason.trim().length < 3) {
      toast.error("Please provide an administrative reason (min 3 characters).");
      return;
    }

    try {
      setProcessingAction(true);
      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: deleteMode,
          assetIds: deleteTargets
            .map((t) => t.id)
            .filter((id) => id && !String(id).startsWith("raw:")),
          storageKeys: deleteTargets.map((t) => t.storageKey).filter(Boolean),
          forceOverrideActiveReferences: forceOverrideRefs,
          reason: deleteReason.trim(),
        }),
      });
      const json = await res.json();
      const resultData = json.data;

      if (resultData?.blockedCount > 0) {
        const firstBlocked = resultData.results.find((r: any) => r.status === "BLOCKED");
        toast.error(firstBlocked?.message || "Deletion blocked by active database references.");
        if (firstBlocked && deleteTargets.length === 1) {
          setInspectedAsset((prev: any) => ({
            ...(prev || {}),
            references: firstBlocked.references,
            referenceCount: firstBlocked.referenceCount,
          }));
        }
        return;
      }

      if (json.success) {
        toast.success(
          deleteMode === "SOFT_DELETE"
            ? `Quarantined ${resultData.quarantinedCount} asset(s) in Recycle Bin.`
            : `Permanently deleted ${resultData.deletedCount} asset(s) from AWS S3.`
        );
        setDeleteModalOpen(false);
        setSelectedIds(new Set());
        setInspectedAsset(null);
        loadRegistry();
        loadBucketsAndAnalytics();
        if (activeTab === "S3_PREFIX_BROWSER") loadS3PrefixBrowser();
      } else {
        toast.error(json.error || "Deletion encountered an error");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to execute deletion");
    } finally {
      setProcessingAction(false);
    }
  };

  // 10. Restore from Recycle Bin
  const handleRestoreAssets = async (idsToRestore: string[]) => {
    if (idsToRestore.length === 0) return;
    try {
      setProcessingAction(true);
      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "RESTORE",
          assetIds: idsToRestore,
          reason: "Restored by administrator from Cloud Asset Manager Recycle Bin",
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(json.message || "Restored asset(s) to active S3 storage!");
        setSelectedIds(new Set());
        loadRegistry();
        loadBucketsAndAnalytics();
      } else {
        toast.error(json.error || "Restore failed");
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setProcessingAction(false);
    }
  };

  // 11. Replace Asset while Preserving Application References
  const executeReplaceAsset = async () => {
    if (!replaceTarget || !replaceFile) {
      toast.error("Please select a replacement file.");
      return;
    }
    if (!replaceReason || replaceReason.trim().length < 3) {
      toast.error("Please provide a reason for replacing this asset.");
      return;
    }

    try {
      setProcessingAction(true);
      const formData = new FormData();
      formData.append("file", replaceFile);
      formData.append("mediaAssetId", replaceTarget.id);
      formData.append("reason", replaceReason.trim());

      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const json = await res.json();
      if (json.success) {
        toast.success(json.message || "Asset replaced and references migrated!");
        setReplaceModalOpen(false);
        setReplaceFile(null);
        setReplaceReason("");
        loadRegistry();
        if (inspectedAsset?.asset?.id === replaceTarget.id) {
          handleInspectAsset({ id: replaceTarget.id, storageKey: json.data?.asset?.storageKey });
        }
      } else {
        toast.error(json.error || "Replacement failed");
      }
    } catch (err: any) {
      toast.error(err.message || "Error replacing asset");
    } finally {
      setProcessingAction(false);
    }
  };

  // 12. Rename / Move / Copy Asset on S3
  const executeRenameOrMove = async () => {
    if (!renameTarget) return;
    try {
      setProcessingAction(true);
      const res = await fetch("/api/super-admin/cloud-storage/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: renameOperation,
          mediaAssetId:
            renameTarget.id && !String(renameTarget.id).startsWith("raw:")
              ? renameTarget.id
              : undefined,
          sourceKey: renameTarget.storageKey,
          bucket: renameTarget.storageBucket,
          newFilename: newFilename.trim() || undefined,
          destinationPrefix: destinationPrefix.trim() || undefined,
          migrateReferences: true,
          reason: `Admin ${renameOperation} via Cloud Asset Manager`,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(json.message || `${renameOperation} completed!`);
        setRenameModalOpen(false);
        loadRegistry();
        if (activeTab === "S3_PREFIX_BROWSER") loadS3PrefixBrowser();
      } else {
        toast.error(json.error || `${renameOperation} failed`);
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setProcessingAction(false);
    }
  };

  // 13. Direct Admin Upload to S3
  const executeAdminUpload = async () => {
    if (!uploadFile) {
      toast.error("Please select a file to upload.");
      return;
    }
    try {
      setProcessingAction(true);
      setUploadingProgress(15);

      const category = uploadFile.type.startsWith("video/")
        ? "video"
        : uploadFile.type === "application/pdf"
        ? "book"
        : "image";

      const initRes = await fetch("/api/super-admin/cloud-storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "upload-session",
          filename: uploadFile.name,
          contentType: uploadFile.type || "application/octet-stream",
          fileSize: uploadFile.size,
          category,
          companyId: uploadCompanyId,
          applicationModule: uploadModule,
        }),
      });
      const initJson = await initRes.json();
      if (!initJson.success) {
        throw new Error(initJson.error || "Failed to initialize S3 upload session");
      }

      setUploadingProgress(45);
      const { uploadUrl, mediaId } = initJson.data;

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": initJson.data.contentType },
        body: uploadFile,
      });
      if (!putRes.ok) {
        throw new Error(`Direct S3 PUT failed with status ${putRes.status}`);
      }

      setUploadingProgress(80);
      await fetch("/api/media/verify-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          mediaId,
          companyId: uploadCompanyId,
          processVariants: true,
        }),
      });

      setUploadingProgress(100);
      toast.success(`Uploaded ${uploadFile.name} to AWS S3!`);
      setUploadModalOpen(false);
      setUploadFile(null);
      setUploadingProgress(0);
      loadRegistry();
      loadBucketsAndAnalytics();
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setProcessingAction(false);
    }
  };

  // 14. Save Storage & Retention Policy
  const handleSavePolicy = async () => {
    try {
      setProcessingAction(true);
      const res = await fetch("/api/super-admin/cloud-storage/analytics", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(policyForm),
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Updated Cloud Storage & Retention Policy!");
        setPolicyForm(json.data);
      } else {
        toast.error(json.error || "Failed to update policy");
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setProcessingAction(false);
    }
  };

  const toggleSelectAsset = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === assets.length && assets.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(assets.map((a) => a.id)));
    }
  };

  const summary = analytics?.summary || {};

  return (
    <div className="space-y-6 pb-16">
      {/* TOP COMMAND HEADER */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Connected to AWS S3
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                Authorized: {initialRole}
              </span>
              <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                Buckets: {buckets.map((b) => b.name).join(", ") || "tulivuappsbucket"}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Cloud Asset Manager
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-3xl">
              Centralized AWS S3 file & media administration across Ghuba Marketplace, Seller Reels, Store Websites, School Report Cards, Receipts, Rider KYC, and AI Studio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleSyncIndex}
              disabled={syncingIndex}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 disabled:opacity-50"
            >
              <ArrowPathIcon className={`h-4 w-4 ${syncingIndex ? "animate-spin text-indigo-500" : ""}`} />
              <span>{syncingIndex ? "Syncing S3 & DB..." : "Sync S3 & DB References"}</span>
            </button>

            <button
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-500/20 transition-all"
            >
              <ArrowUpTrayIcon className="h-4 w-4" />
              <span>Upload to S3</span>
            </button>
          </div>
        </div>

        {/* 4 LIVE KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/80">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Storage
              </span>
              <CloudIcon className="h-5 w-5 text-indigo-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {formatBytes(summary.combinedStorageBytes)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Active Media: {formatBytes(summary.totalActiveBytes)} • Est. ${summary.estimatedMonthlyCostUsd ?? "0.00"}/mo
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/80">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Indexed Files
              </span>
              <DocumentDuplicateIcon className="h-5 w-5 text-emerald-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {(summary.totalActiveObjects || 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              +{summary.backupObjectsCount || 0} DB Backups ({formatBytes(summary.backupTotalBytes)})
            </p>
          </div>

          <div
            onClick={() => {
              setActiveTab("REGISTRY");
              setOnlyOrphans(!onlyOrphans);
              setPage(1);
            }}
            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/80 cursor-pointer hover:border-amber-500/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Orphaned Files
              </span>
              <ExclamationTriangleIcon className="h-5 w-5 text-amber-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {(summary.orphanedCount || 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
              {formatBytes(summary.orphanedBytes)} unreferenced • Click to filter
            </p>
          </div>

          <div
            onClick={() => {
              setActiveTab("REGISTRY");
              setOnlyDuplicates(!onlyDuplicates);
              setPage(1);
            }}
            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/80 cursor-pointer hover:border-rose-500/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Potential Duplicates
              </span>
              <SparklesIcon className="h-5 w-5 text-rose-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {(summary.duplicateFilesCount || 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
              {formatBytes(summary.duplicateTotalWastedBytes)} redundant • Checksum analysis
            </p>
          </div>
        </div>

        {/* STORAGE CATEGORY QUICK CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4">
          {CATEGORY_CARDS.map((cat) => {
            const isSelected = selectedCategory === cat.id && activeTab === "REGISTRY";
            const catStat = analytics?.byCategory?.find((c: any) => c.category === cat.id);
            return (
              <button
                key={cat.id}
                onClick={() => {
                  setActiveTab("REGISTRY");
                  setSelectedCategory(cat.id);
                  setPage(1);
                }}
                className={`text-left p-3.5 rounded-2xl border transition-all ${
                  isSelected
                    ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/20"
                    : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <cat.icon className={`h-5 w-5 ${isSelected ? "text-white" : "text-indigo-500"}`} />
                  {catStat && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {catStat.count} ({formatBytes(catStat.bytes)})
                    </span>
                  )}
                </div>
                <p className="text-xs font-extrabold">{cat.label}</p>
                <p className={`text-[10px] truncate ${isSelected ? "text-indigo-100" : "text-slate-400"}`}>
                  {cat.sub}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* PRIMARY MODULE NAVIGATION TABS */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: "REGISTRY", label: "Search All Assets", icon: MagnifyingGlassIcon },
          { id: "S3_PREFIX_BROWSER", label: "S3 Bucket & Folder Browser", icon: FolderIcon },
          { id: "ANALYTICS", label: "Storage Analytics & Quotas", icon: ChartBarIcon },
          { id: "HEALTH_CENTER", label: "Storage Health & Cleanup Center", icon: BoltIcon },
          {
            id: "RECYCLE_BIN",
            label: `Recycle Bin & Restoration (${summary.recycleBinCount || 0})`,
            icon: TrashIcon,
          },
          { id: "AUDIT_LOGS", label: "File Activity & Audit Logs", icon: ClockIcon },
          { id: "POLICIES", label: "Security & Access Policies", icon: Cog6ToothIcon },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as TabType);
                setSelectedIds(new Set());
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all ${
                active
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1 & TAB 5: ASSET REGISTRY & RECYCLE BIN */}
      {(activeTab === "REGISTRY" || activeTab === "RECYCLE_BIN") && (
        <div className="space-y-4">
          {/* FILTER & SEARCH BAR */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-xs">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by filename, S3 object key, checksum, MIME type, company ID or asset ID..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <select
                value={selectedModule}
                onChange={(e) => {
                  setSelectedModule(e.target.value);
                  setPage(1);
                }}
                className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="ALL">All Application Modules</option>
                {Object.entries(MODULE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                value={selectedTenant}
                onChange={(e) => {
                  setSelectedTenant(e.target.value);
                  setPage(1);
                }}
                className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 max-w-xs"
              >
                <option value="ALL">All Stores / Tenants</option>
                <option value="UNASSIGNED">Platform / Unassigned</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.storeOrigin || "STORE"})
                  </option>
                ))}
              </select>

              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [field, dir] = e.target.value.split(":");
                  setSortBy(field);
                  setSortOrder(dir as "asc" | "desc");
                  setPage(1);
                }}
                className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="createdAt:desc">Newest Uploaded</option>
                <option value="createdAt:asc">Oldest Uploaded</option>
                <option value="size:desc">Largest File Size</option>
                <option value="size:asc">Smallest File Size</option>
                <option value="usageCount:desc">Most Referenced</option>
                <option value="originalName:asc">Filename (A-Z)</option>
              </select>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
                <button
                  onClick={() => setViewMode("GRID")}
                  className={`p-2 rounded-xl transition-all ${
                    viewMode === "GRID"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                      : "text-slate-400"
                  }`}
                  title="Grid View"
                >
                  <Squares2X2Icon className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setViewMode("TABLE")}
                  className={`p-2 rounded-xl transition-all ${
                    viewMode === "TABLE"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                      : "text-slate-400"
                  }`}
                  title="Table View"
                >
                  <ListBulletIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setOnlyOrphans(!onlyOrphans);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                    onlyOrphans
                      ? "bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Orphaned Only ({summary.orphanedCount || 0})
                </button>

                <button
                  onClick={() => {
                    setOnlyDuplicates(!onlyDuplicates);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                    onlyDuplicates
                      ? "bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Duplicate Checksums ({summary.duplicateFilesCount || 0})
                </button>

                <select
                  value={selectedOrigin}
                  onChange={(e) => {
                    setSelectedOrigin(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  <option value="ALL">All Ecosystems (Ghuba + SalesmanPro)</option>
                  <option value="GHUBA">Ghuba Marketplace Only</option>
                  <option value="SALESMANPRO">SalesmanPro SaaS Only</option>
                  <option value="PLATFORM">Platform Core / AI</option>
                </select>

                {(searchQuery ||
                  selectedCategory !== "ALL" ||
                  selectedModule !== "ALL" ||
                  selectedTenant !== "ALL" ||
                  selectedOrigin !== "ALL" ||
                  onlyOrphans ||
                  onlyDuplicates) && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("ALL");
                      setSelectedModule("ALL");
                      setSelectedTenant("ALL");
                      setSelectedOrigin("ALL");
                      setOnlyOrphans(false);
                      setOnlyDuplicates(false);
                      setPage(1);
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline px-2"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={toggleSelectAll}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {selectedIds.size === assets.length && assets.length > 0
                    ? "Deselect Page"
                    : "Select All on Page"}
                </button>
                <span className="text-xs font-bold text-slate-400">
                  Showing {assets.length} of {pagination.total} assets
                </span>
              </div>
            </div>
          </div>

          {/* BULK OPERATIONS ACTION BAR */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-indigo-950 text-white shadow-lg">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-xl bg-indigo-500 text-xs font-black">
                  {selectedIds.size} Selected
                </span>
                <span className="text-xs text-indigo-200">
                  Bulk operations verify database references before modifying S3 objects.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleBatchDownload}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-all"
                >
                  <ArrowDownTrayIcon className="h-4 w-4" />
                  <span>Download Selected</span>
                </button>

                {activeTab === "RECYCLE_BIN" ? (
                  <>
                    <button
                      onClick={() => handleRestoreAssets(Array.from(selectedIds))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold transition-all"
                    >
                      <ArrowPathIcon className="h-4 w-4" />
                      <span>Restore Selected</span>
                    </button>
                    <button
                      onClick={() =>
                        openSafeDeleteModal(
                          assets.filter((a) => selectedIds.has(a.id)),
                          "PERMANENT_DELETE"
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold transition-all"
                    >
                      <TrashIcon className="h-4 w-4" />
                      <span>Permanently Purge</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() =>
                      openSafeDeleteModal(
                        assets.filter((a) => selectedIds.has(a.id)),
                        "SOFT_DELETE"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold transition-all"
                  >
                    <TrashIcon className="h-4 w-4" />
                    <span>Move to Recycle Bin</span>
                  </button>
                )}

                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="p-2 rounded-xl hover:bg-white/10 text-indigo-200"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ASSET GRID OR TABLE */}
          {loadingRegistry ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse p-4"
                />
              ))}
            </div>
          ) : assets.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <CloudIcon className="h-12 w-12 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
              <h3 className="text-base font-black text-slate-800 dark:text-slate-200">
                No matching cloud storage assets found
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Click &ldquo;Sync S3 &amp; DB References&rdquo; above to scan and index objects from your configured AWS S3 buckets and database tables.
              </p>
            </div>
          ) : viewMode === "GRID" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {assets.map((asset) => {
                const isSelected = selectedIds.has(asset.id);
                const isImage =
                  asset.category === "IMAGE" || (asset.mimeType || "").startsWith("image/");
                const isVideo =
                  asset.category === "VIDEO" || (asset.mimeType || "").startsWith("video/");
                const refCount = asset.referenceCount || 0;

                return (
                  <div
                    key={asset.id}
                    className={`group rounded-3xl bg-white dark:bg-slate-900 border transition-all overflow-hidden flex flex-col justify-between ${
                      isSelected
                        ? "border-indigo-500 ring-2 ring-indigo-500/20"
                        : "border-slate-200/80 dark:border-slate-800 hover:border-indigo-400"
                    }`}
                  >
                    <div>
                      {/* Preview Header */}
                      <div className="relative h-44 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                        {isImage && asset.cdnUrl ? (
                          <img
                            src={asset.thumbnailUrl || asset.cdnUrl}
                            alt={asset.originalName || "S3 Asset"}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                          />
                        ) : isVideo && asset.cdnUrl ? (
                          <video
                            src={asset.cdnUrl}
                            className="w-full h-full object-cover"
                            muted
                            playsInline
                            preload="metadata"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-slate-400">
                            <DocumentTextIcon className="h-12 w-12 text-indigo-400" />
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {asset.fileExtension || asset.category || "FILE"}
                            </span>
                          </div>
                        )}

                        {/* Checkbox */}
                        <div className="absolute top-3 left-3 z-10">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectAsset(asset.id)}
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                        </div>

                        {/* Reference Pill */}
                        <div className="absolute top-3 right-3 flex items-center gap-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase backdrop-blur-md ${
                              refCount > 0
                                ? "bg-emerald-500/90 text-white"
                                : "bg-amber-500/90 text-white"
                            }`}
                          >
                            {refCount > 0 ? `${refCount} Ref${refCount > 1 ? "s" : ""}` : "Orphan"}
                          </span>
                        </div>

                        {/* Hover Actions */}
                        <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-3">
                          <button
                            onClick={() => handleInspectAsset(asset)}
                            className="p-2.5 rounded-2xl bg-white text-slate-900 hover:bg-indigo-50 shadow-md"
                            title="Inspect Metadata & References"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDownloadAsset(asset)}
                            className="p-2.5 rounded-2xl bg-white text-slate-900 hover:bg-indigo-50 shadow-md"
                            title="Download from S3"
                          >
                            <ArrowDownTrayIcon className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => {
                              setReplaceTarget(asset);
                              setReplaceModalOpen(true);
                            }}
                            className="p-2.5 rounded-2xl bg-white text-slate-900 hover:bg-indigo-50 shadow-md"
                            title="Replace File (Preserves References)"
                          >
                            <ArrowsRightLeftIcon className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() =>
                              openSafeDeleteModal(
                                [asset],
                                activeTab === "RECYCLE_BIN" ? "PERMANENT_DELETE" : "SOFT_DELETE"
                              )
                            }
                            className="p-2.5 rounded-2xl bg-rose-600 text-white hover:bg-rose-500 shadow-md"
                            title="Safe Delete"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 truncate">
                            {MODULE_LABELS[asset.applicationModule] || asset.applicationModule}
                          </span>
                          <span className="text-[11px] font-bold text-slate-400 shrink-0">
                            {formatBytes(asset.size)}
                          </span>
                        </div>

                        <p
                          onClick={() => handleInspectAsset(asset)}
                          className="text-xs font-extrabold text-slate-900 dark:text-white truncate cursor-pointer hover:text-indigo-500"
                          title={asset.originalName || asset.storageKey}
                        >
                          {asset.originalName || asset.storedFilename || asset.storageKey}
                        </p>

                        <p className="text-[10px] font-mono text-slate-400 truncate" title={asset.storageKey}>
                          {asset.storageKey}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate max-w-[140px]">
                        {asset.company?.name || asset.tenantOrigin || "Platform"}
                      </span>
                      <span>{new Date(asset.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* TABLE VIEW */
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/50 dark:bg-slate-950/50">
                    <th className="p-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === assets.length && assets.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300"
                      />
                    </th>
                    <th className="p-3.5">Asset & S3 Key</th>
                    <th className="p-3.5">Module & Category</th>
                    <th className="p-3.5">Tenant / Owner</th>
                    <th className="p-3.5">Size & Type</th>
                    <th className="p-3.5">References</th>
                    <th className="p-3.5">Uploaded</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                  {assets.map((asset) => {
                    const refCount = asset.referenceCount || 0;
                    return (
                      <tr
                        key={asset.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="p-3.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(asset.id)}
                            onChange={() => toggleSelectAsset(asset.id)}
                            className="rounded border-slate-300"
                          />
                        </td>
                        <td className="p-3.5 max-w-xs">
                          <div
                            onClick={() => handleInspectAsset(asset)}
                            className="font-bold text-slate-900 dark:text-white truncate cursor-pointer hover:text-indigo-500"
                          >
                            {asset.originalName || asset.storedFilename}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 truncate">
                            {asset.storageBucket}: {asset.storageKey}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                            {MODULE_LABELS[asset.applicationModule] || asset.applicationModule}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">{asset.category}</div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {asset.company?.name || "Platform"}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {asset.owner?.email || asset.tenantOrigin}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-bold">{formatBytes(asset.size)}</div>
                          <div className="text-[10px] text-slate-400">{asset.mimeType}</div>
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              refCount > 0
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {refCount > 0 ? `${refCount} Active` : "Orphaned (0)"}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-500">
                          {new Date(asset.createdAt).toLocaleDateString()}
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handleInspectAsset(asset)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                              title="Inspect"
                            >
                              <EyeIcon className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDownloadAsset(asset)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                              title="Download"
                            >
                              <ArrowDownTrayIcon className="h-4 w-4" />
                            </button>
                            {activeTab === "RECYCLE_BIN" ? (
                              <button
                                onClick={() => handleRestoreAssets([asset.id])}
                                className="p-1.5 rounded-lg hover:bg-emerald-500/10 text-emerald-600"
                                title="Restore"
                              >
                                <ArrowPathIcon className="h-4 w-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  setReplaceTarget(asset);
                                  setReplaceModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg hover:bg-indigo-500/10 text-indigo-600"
                                title="Replace"
                              >
                                <ArrowsRightLeftIcon className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              onClick={() =>
                                openSafeDeleteModal(
                                  [asset],
                                  activeTab === "RECYCLE_BIN" ? "PERMANENT_DELETE" : "SOFT_DELETE"
                                )
                              }
                              className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-600"
                              title="Delete"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* PAGINATION CONTROLS */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-500">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total objects)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE S3 BUCKET & FOLDER PREFIX BROWSER */}
      {activeTab === "S3_PREFIX_BROWSER" && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={s3BrowseBucket}
                onChange={(e) => {
                  setS3BrowseBucket(e.target.value);
                  setS3Prefix("");
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-900 dark:text-white"
              >
                {buckets.map((b) => (
                  <option key={b.name} value={b.name}>
                    s3://{b.name} ({b.region})
                  </option>
                ))}
              </select>

              <button
                onClick={() => setS3Prefix("")}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs font-bold hover:text-indigo-500"
              >
                Root /
              </button>

              {(s3BrowseData?.breadcrumbs || []).map((bc: any) => (
                <React.Fragment key={bc.prefix}>
                  <ChevronRightIcon className="h-3.5 w-3.5 text-slate-400" />
                  <button
                    onClick={() => setS3Prefix(bc.prefix)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs font-bold hover:text-indigo-500"
                  >
                    {bc.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {s3BrowseData?.bucket && (
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  Versioning: {s3BrowseData.bucket.versioningStatus}
                </span>
              )}
              <button
                onClick={() => loadS3PrefixBrowser(s3Prefix, s3BrowseBucket)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
                title="Refresh S3 Prefix"
              >
                <ArrowPathIcon className={`h-4 w-4 ${loadingS3Browse ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {loadingS3Browse ? (
            <div className="py-12 text-center text-xs font-bold text-slate-400">
              Querying live AWS S3 prefix via ListObjectsV2...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Folders (CommonPrefixes) */}
              {s3BrowseData?.folders?.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2.5">
                    Storage Prefixes / Folders ({s3BrowseData.folders.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    {s3BrowseData.folders.map((folder: any) => (
                      <button
                        key={folder.prefix}
                        onClick={() => setS3Prefix(folder.prefix)}
                        className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-indigo-50/60 dark:bg-slate-950 dark:hover:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800 text-left transition-all"
                      >
                        <FolderIcon className="h-6 w-6 text-amber-500 shrink-0" />
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {folder.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Objects at current prefix */}
              <div>
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2.5">
                  Objects in /{s3Prefix} ({s3BrowseData?.objects?.length || 0})
                </h4>
                {s3BrowseData?.objects?.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">
                    No direct files at this prefix level. Select a subfolder above to drill down.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    {(s3BrowseData?.objects || []).map((obj: any) => (
                      <div
                        key={obj.key}
                        className="flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <DocumentTextIcon className="h-5 w-5 text-indigo-500 shrink-0" />
                          <div className="min-w-0">
                            <p
                              onClick={() =>
                                handleInspectAsset({
                                  id: obj.dbAsset?.id,
                                  storageKey: obj.key,
                                  storageBucket: s3BrowseBucket,
                                })
                              }
                              className="font-bold text-slate-900 dark:text-white truncate cursor-pointer hover:text-indigo-500"
                            >
                              {obj.name}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400 truncate">
                              {obj.key} • ETag: {obj.eTag || "N/A"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <span className="font-bold text-slate-600 dark:text-slate-300">
                            {formatBytes(obj.size)}
                          </span>
                          <span className="text-[11px] text-slate-400 hidden sm:inline">
                            {new Date(obj.lastModified).toLocaleDateString()}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() =>
                                handleInspectAsset({
                                  id: obj.dbAsset?.id,
                                  storageKey: obj.key,
                                  storageBucket: s3BrowseBucket,
                                })
                              }
                              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                              title="Inspect S3 Object & References"
                            >
                              <EyeIcon className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() =>
                                handleDownloadAsset({
                                  id: obj.dbAsset?.id,
                                  storageKey: obj.key,
                                  storageBucket: s3BrowseBucket,
                                })
                              }
                              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                              title="Download Object"
                            >
                              <ArrowDownTrayIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STORAGE ANALYTICS & QUOTAS */}
      {activeTab === "ANALYTICS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Storage by Application Module */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Storage Consumption by Application Module
            </h3>
            <div className="space-y-3">
              {(analytics?.byModule || []).map((m: any) => {
                const pct =
                  summary.combinedStorageBytes > 0
                    ? Math.min(100, Math.round((m.bytes / summary.combinedStorageBytes) * 100))
                    : 0;
                return (
                  <div key={m.module} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {MODULE_LABELS[m.module] || m.module}
                      </span>
                      <span className="font-semibold text-slate-500">
                        {formatBytes(m.bytes)} ({m.count} files • {pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${Math.max(pct, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Storage by Store / Tenant */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Top Tenants & Stores by Storage Usage
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto pr-1">
              {(analytics?.byTenant || []).map((t: any) => (
                <div key={t.companyId} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{t.companyName}</p>
                    <p className="text-[10px] text-slate-400">
                      Origin: {t.origin} • {t.count} objects
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-black text-slate-800 dark:text-slate-200">
                      {formatBytes(t.bytes)}
                    </span>
                    <button
                      onClick={() => {
                        setSelectedTenant(
                          t.companyId === "PLATFORM_UNASSIGNED" ? "UNASSIGNED" : t.companyId
                        );
                        setActiveTab("REGISTRY");
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Largest Files in S3 */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Largest S3 Objects
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(analytics?.largestFiles || []).map((f: any) => (
                <div key={f.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-3">
                    <p
                      onClick={() => handleInspectAsset({ id: f.id, storageKey: f.storageKey })}
                      className="font-bold text-slate-900 dark:text-white truncate cursor-pointer hover:text-indigo-500"
                    >
                      {f.originalName}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {f.companyName} • {MODULE_LABELS[f.applicationModule] || f.applicationModule}
                    </p>
                  </div>
                  <span className="font-black text-rose-600 dark:text-rose-400 shrink-0">
                    {formatBytes(f.size)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Historical Monthly Storage Growth */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Historical Storage Growth & Bucket Breakdown
            </h3>
            <div className="space-y-2">
              {(analytics?.byBucket || []).map((b: any) => (
                <div
                  key={b.bucket}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 flex items-center justify-between text-xs"
                >
                  <span className="font-mono font-bold">s3://{b.bucket}</span>
                  <span className="font-black">
                    {formatBytes(b.bytes)} ({b.count} objects)
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h4 className="text-[11px] font-black uppercase text-slate-400">
                Monthly Upload Volume
              </h4>
              {(analytics?.historicalGrowth || []).slice(-6).map((m: any) => (
                <div key={m.month} className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-slate-600 dark:text-slate-400">
                    {m.month}
                  </span>
                  <span className="font-bold">
                    +{formatBytes(m.bytes)} ({m.count} files)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STORAGE HEALTH & CLEANUP CENTER */}
      {activeTab === "HEALTH_CENTER" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(analytics?.healthFindings || []).map((finding: any) => (
              <div
                key={finding.code}
                className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        finding.severity === "WARNING"
                          ? "bg-amber-500/15 text-amber-600"
                          : "bg-emerald-500/15 text-emerald-600"
                      }`}
                    >
                      {finding.severity}
                    </span>
                    <span className="text-xs font-black text-slate-500">
                      {finding.count} items • {formatBytes(finding.bytesImpact)}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {finding.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {finding.explanation}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                    {finding.recommendedAction}
                  </span>
                  {finding.code === "ORPHANED_ASSETS" && (
                    <button
                      onClick={() => {
                        setOnlyOrphans(true);
                        setActiveTab("REGISTRY");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shrink-0"
                    >
                      Review Orphans
                    </button>
                  )}
                  {finding.code === "DUPLICATE_CHECKSUMS" && (
                    <button
                      onClick={() => {
                        setOnlyDuplicates(true);
                        setActiveTab("REGISTRY");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shrink-0"
                    >
                      Review Duplicates
                    </button>
                  )}
                  {finding.code === "RECYCLE_BIN_RETENTION" && (
                    <button
                      onClick={() => setActiveTab("RECYCLE_BIN")}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shrink-0"
                    >
                      Open Recycle Bin
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Duplicate Checksum Groups Breakdown */}
          {analytics?.duplicateCandidates?.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Cryptographic Checksum (ETag/MD5) Duplicate Groups
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.duplicateCandidates.map((group: any) => (
                  <div key={group.checksum} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                        Checksum: {group.checksum} ({group.count} identical copies)
                      </span>
                      <span className="font-black text-rose-600">
                        Redundant Waste: {formatBytes(group.wastedBytes)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.assets.map((a: any) => (
                        <button
                          key={a.id}
                          onClick={() => handleInspectAsset({ id: a.id, storageKey: a.storageKey })}
                          className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold hover:border-indigo-500"
                        >
                          {a.originalName} ({a.companyName})
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: IMMUTABLE AUDIT LOGS */}
      {activeTab === "AUDIT_LOGS" && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Immutable Cloud Storage Administrator Audit Trail
              </h3>
              <p className="text-xs text-slate-500">
                Every view, download, upload, replacement, quarantine, restoration, and permanent deletion is permanently logged.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search admin email, S3 key, reason..."
                className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="ALL">All Actions</option>
                <option value="UPLOAD">UPLOAD</option>
                <option value="DOWNLOAD">DOWNLOAD</option>
                <option value="REPLACE">REPLACE</option>
                <option value="RENAME">RENAME</option>
                <option value="MOVE">MOVE</option>
                <option value="SOFT_DELETE">SOFT_DELETE</option>
                <option value="RESTORE">RESTORE</option>
                <option value="PERMANENT_DELETE">PERMANENT_DELETE</option>
                <option value="SYNC_INDEX">SYNC_INDEX</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-400">
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Administrator</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">S3 Key / Target</th>
                  <th className="p-3">Reason & Outcome</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {loadingAudit ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      Loading audit records...
                    </td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No audit events recorded matching filter criteria.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="p-3 whitespace-nowrap text-slate-500">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {log.actorEmail}
                        </div>
                        <span className="text-[10px] font-black uppercase text-amber-600">
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[11px]">
                          {log.action}
                        </span>
                      </td>
                      <td className="p-3 max-w-xs">
                        <div className="font-mono text-[11px] truncate" title={log.storageKey}>
                          {log.storageKey || "—"}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Bucket: {log.storageBucket || "default"}
                        </div>
                      </td>
                      <td className="p-3 max-w-sm">
                        <div className="text-slate-700 dark:text-slate-300">
                          {log.reason || "—"}
                        </div>
                        {log.failureReason && (
                          <div className="text-[11px] text-rose-600 font-semibold mt-0.5">
                            {log.failureReason}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            log.status === "SUCCESS"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : log.status === "BLOCKED"
                              ? "bg-amber-500/15 text-amber-600"
                              : "bg-rose-500/15 text-rose-600"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: SECURITY, RETENTION & ACCESS POLICIES */}
      {activeTab === "POLICIES" && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 max-w-3xl space-y-6">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Cloud Storage Security, Quarantine & Retention Policy
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Configure global safeguards for SUPER_ADMIN and GHUBA_ADMIN file management operations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Recycle Bin Quarantine Retention (Days)
              </label>
              <input
                type="number"
                value={policyForm.recycleBinRetentionDays}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, recycleBinRetentionDays: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Presigned Download URL Expiry (Seconds)
              </label>
              <input
                type="number"
                value={policyForm.presignedUrlExpirySeconds}
                onChange={(e) =>
                  setPolicyForm({
                    ...policyForm,
                    presignedUrlExpirySeconds: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                AWS S3 Standard Cost Estimate ($ USD / GB / Month)
              </label>
              <input
                type="number"
                step="0.001"
                value={policyForm.estimatedCostPerGbMonthUsd}
                onChange={(e) =>
                  setPolicyForm({
                    ...policyForm,
                    estimatedCostPerGbMonthUsd: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Max Admin Upload Size (MB)
              </label>
              <input
                type="number"
                value={policyForm.maxUploadSizeMb}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, maxUploadSizeMb: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {[
              {
                key: "blockActiveReferenceDelete",
                label:
                  "Block deletion of assets actively referenced by products, listings, websites, or schools unless explicitly overridden",
              },
              {
                key: "requireReasonForDelete",
                label: "Require mandatory administrator justification reason for all deletions",
              },
              {
                key: "requireReasonForReplace",
                label: "Require mandatory administrator reason before replacing an asset",
              },
              {
                key: "enableAutoQuarantineCopy",
                label:
                  "Copy soft-deleted objects to S3 '_quarantine/' prefix for guaranteed restoration",
              },
            ].map((toggle) => (
              <label key={toggle.key} className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(policyForm[toggle.key])}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, [toggle.key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {toggle.label}
                </span>
              </label>
            ))}
          </div>

          <button
            onClick={handleSavePolicy}
            disabled={processingAction}
            className="px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-500/20"
          >
            {processingAction ? "Saving..." : "Save Policy Settings"}
          </button>
        </div>
      )}

      {/* DEEP ASSET METADATA & REFERENCE INSPECTOR DRAWER */}
      {inspectedAsset && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 border-l border-slate-200 dark:border-slate-800 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                  Live S3 & Database Inspector
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white truncate max-w-md">
                  {inspectedAsset.asset?.originalName ||
                    inspectedAsset.storageKey?.split("/").pop() ||
                    "Inspecting Asset..."}
                </h3>
              </div>
              <button
                onClick={() => setInspectedAsset(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {loadingInspect ? (
              <div className="py-16 text-center text-xs font-bold text-slate-400">
                Verifying S3 HeadObject metadata & scanning database references...
              </div>
            ) : (
              <>
                {/* Media Preview */}
                <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 p-3 flex items-center justify-center max-h-64 overflow-hidden">
                  {inspectedAsset.cdnUrl &&
                  (inspectedAsset.s3LiveMetadata?.contentType?.startsWith("image/") ||
                    inspectedAsset.asset?.mimeType?.startsWith("image/") ||
                    /\.(webp|jpg|jpeg|png|gif)$/i.test(inspectedAsset.storageKey || "")) ? (
                    <img
                      src={inspectedAsset.cdnUrl}
                      alt="Asset preview"
                      className="max-h-56 object-contain rounded-xl"
                    />
                  ) : inspectedAsset.cdnUrl &&
                    (inspectedAsset.s3LiveMetadata?.contentType?.startsWith("video/") ||
                      inspectedAsset.asset?.mimeType?.startsWith("video/") ||
                      /\.(mp4|webm|mov)$/i.test(inspectedAsset.storageKey || "")) ? (
                    <video
                      src={inspectedAsset.cdnUrl}
                      controls
                      className="max-h-56 rounded-xl"
                    />
                  ) : (
                    <div className="py-8 text-center">
                      <DocumentTextIcon className="h-12 w-12 mx-auto text-indigo-500 mb-2" />
                      <a
                        href={inspectedAsset.cdnUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-indigo-600 hover:underline"
                      >
                        Open Direct File Preview in New Tab
                      </a>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      handleDownloadAsset({
                        id: inspectedAsset.asset?.id,
                        storageKey: inspectedAsset.storageKey,
                        storageBucket: inspectedAsset.bucket,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    <ArrowDownTrayIcon className="h-4 w-4" />
                    <span>Download</span>
                  </button>

                  <button
                    onClick={() =>
                      handleGenerateShareLink({
                        id: inspectedAsset.asset?.id,
                        storageKey: inspectedAsset.storageKey,
                        storageBucket: inspectedAsset.bucket,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                  >
                    <LinkIcon className="h-4 w-4" />
                    <span>Copy Presigned Link</span>
                  </button>

                  {inspectedAsset.asset && (
                    <button
                      onClick={() => {
                        setReplaceTarget(inspectedAsset.asset);
                        setReplaceModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                    >
                      <ArrowsRightLeftIcon className="h-4 w-4" />
                      <span>Replace File</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setRenameTarget({
                        id: inspectedAsset.asset?.id,
                        storageKey: inspectedAsset.storageKey,
                        storageBucket: inspectedAsset.bucket,
                      });
                      setNewFilename(inspectedAsset.storageKey?.split("/").pop() || "");
                      setDestinationPrefix(
                        inspectedAsset.storageKey?.includes("/")
                          ? inspectedAsset.storageKey.slice(
                              0,
                              inspectedAsset.storageKey.lastIndexOf("/") + 1
                            )
                          : ""
                      );
                      setRenameModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                  >
                    <PencilSquareIcon className="h-4 w-4" />
                    <span>Rename / Move</span>
                  </button>

                  <button
                    onClick={() =>
                      openSafeDeleteModal(
                        [
                          {
                            id: inspectedAsset.asset?.id || `raw:${inspectedAsset.storageKey}`,
                            storageKey: inspectedAsset.storageKey,
                            storageBucket: inspectedAsset.bucket,
                            originalName: inspectedAsset.asset?.originalName,
                          },
                        ],
                        "SOFT_DELETE"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    <TrashIcon className="h-4 w-4" />
                    <span>Safe Delete</span>
                  </button>
                </div>

                {/* Live S3 HeadObject Status */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black uppercase text-[10px] text-slate-400">
                      Live AWS S3 Object Verification
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        inspectedAsset.s3LiveMetadata?.existsInS3
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-rose-500/15 text-rose-600"
                      }`}
                    >
                      {inspectedAsset.s3LiveMetadata?.existsInS3
                        ? "VERIFIED IN S3"
                        : "MISSING IN S3"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="text-slate-400 block text-[10px]">S3 Bucket</span>
                      <span className="font-mono font-bold">{inspectedAsset.bucket}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Content Size</span>
                      <span className="font-bold">
                        {formatBytes(
                          inspectedAsset.s3LiveMetadata?.contentLength ||
                            inspectedAsset.asset?.size
                        )}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400 block text-[10px]">S3 Object Key</span>
                      <span className="font-mono text-[11px] break-all">
                        {inspectedAsset.storageKey}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">ETag / Checksum</span>
                      <span className="font-mono text-[11px]">
                        {inspectedAsset.s3LiveMetadata?.eTag ||
                          inspectedAsset.asset?.checksum ||
                          "N/A"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Dimensions / Media</span>
                      <span className="font-bold">
                        {inspectedAsset.asset?.width
                          ? `${inspectedAsset.asset.width} × ${inspectedAsset.asset.height}px`
                          : inspectedAsset.s3LiveMetadata?.contentType || "Standard"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Active Database References */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                      Active Application References ({inspectedAsset.referenceCount || 0})
                    </h4>
                    {inspectedAsset.referenceCount > 0 ? (
                      <span className="text-[11px] font-bold text-emerald-600">
                        Protected against accidental deletion
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-amber-600">
                        Orphaned — Zero active DB links
                      </span>
                    )}
                  </div>

                  {(inspectedAsset.references || []).length === 0 ? (
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300">
                      No active database records (products, marketplace listings, store logos, rider KYC, school courses, or receipts) reference this file.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                      {inspectedAsset.references.map((ref: any, idx: number) => (
                        <div key={idx} className="p-3 text-xs flex items-center justify-between">
                          <div>
                            <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 font-bold text-[10px] mr-2">
                              {MODULE_LABELS[ref.applicationModule] || ref.applicationModule}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {ref.entityLabel}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Model: {ref.entityType}.{ref.entityField} (ID: {ref.entityId}) • Tenant:{" "}
                              {ref.companyName || ref.tenantOrigin}
                            </div>
                          </div>
                          {ref.isCritical && (
                            <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 text-[10px] font-black">
                              CRITICAL
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SAFE DELETE / QUARANTINE CONFIRMATION MODAL */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <ExclamationTriangleIcon className="h-7 w-7 shrink-0" />
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {deleteMode === "PERMANENT_DELETE"
                    ? "Confirm Permanent AWS S3 Deletion"
                    : "Move Asset(s) to Recoverable Quarantine Recycle Bin"}
                </h3>
                <p className="text-xs text-slate-500">
                  Target count: {deleteTargets.length} asset(s)
                </p>
              </div>
            </div>

            {inspectedAsset && deleteTargets.length === 1 && inspectedAsset.referenceCount > 0 && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-2">
                <p className="font-black text-rose-600">
                  WARNING: This asset is actively referenced by {inspectedAsset.referenceCount} record(s)!
                </p>
                <ul className="list-disc pl-4 text-[11px] text-slate-700 dark:text-slate-300">
                  {inspectedAsset.references.slice(0, 4).map((r: any, i: number) => (
                    <li key={i}>
                      {r.entityType}.{r.entityField}: <strong>{r.entityLabel}</strong> ({r.companyName || r.tenantOrigin})
                    </li>
                  ))}
                </ul>
                <label className="flex items-center gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceOverrideRefs}
                    onChange={(e) => setForceOverrideRefs(e.target.checked)}
                    className="rounded border-rose-400 text-rose-600"
                  />
                  <span className="font-bold text-rose-600">
                    I understand the impact and explicitly authorize overriding reference protection
                  </span>
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Mandatory Administrative Reason (Recorded in Audit Log)
              </label>
              <textarea
                rows={3}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Explain why this file is being quarantined or deleted..."
                className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={executeSafeDelete}
                disabled={processingAction}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {processingAction
                  ? "Verifying & Executing..."
                  : deleteMode === "PERMANENT_DELETE"
                  ? "Permanently Delete from S3"
                  : "Quarantine in Recycle Bin"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONTROLLED ASSET REPLACEMENT MODAL */}
      {replaceModalOpen && replaceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Replace S3 Asset & Migrate All References
            </h3>
            <p className="text-xs text-slate-500">
              Replacing <strong>{replaceTarget.originalName || replaceTarget.storageKey}</strong> will upload the new file, regenerate WebP variants if applicable, update all referencing products/listings/websites automatically, and archive the old version for rollback.
            </p>

            <div>
              <label className="block text-xs font-bold mb-1">Select Replacement File</label>
              <input
                type="file"
                onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:px-3 file:py-2 file:rounded-xl file:border-0 file:bg-indigo-600 file:text-white file:font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Replacement Reason</label>
              <input
                type="text"
                value={replaceReason}
                onChange={(e) => setReplaceReason(e.target.value)}
                placeholder="e.g., Updated high-resolution product photo / corrected document"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setReplaceModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={executeReplaceAsset}
                disabled={processingAction}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {processingAction ? "Replacing & Migrating..." : "Replace Asset Safely"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RENAME / MOVE / COPY MODAL */}
      {renameModalOpen && renameTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Rename, Move or Copy S3 Object
            </h3>
            <p className="text-xs font-mono text-slate-500 break-all">
              Source: {renameTarget.storageKey}
            </p>

            <div className="flex gap-2">
              {(["RENAME", "MOVE", "COPY"] as const).map((op) => (
                <button
                  key={op}
                  onClick={() => setRenameOperation(op)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    renameOperation === op
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600"
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Target Folder Prefix</label>
              <input
                type="text"
                value={destinationPrefix}
                onChange={(e) => setDestinationPrefix(e.target.value)}
                placeholder="companies/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Target Filename</label>
              <input
                type="text"
                value={newFilename}
                onChange={(e) => setNewFilename(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setRenameModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={executeRenameOrMove}
                disabled={processingAction}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                {processingAction ? "Executing on S3..." : `Execute ${renameOperation}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN UPLOAD MODAL */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Upload New Asset to AWS S3
            </h3>

            <div>
              <label className="block text-xs font-bold mb-1">Assign to Store / Tenant Scope</label>
              <select
                value={uploadCompanyId}
                onChange={(e) => setUploadCompanyId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="platform">Platform Global Scope</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.storeOrigin})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Application Module</label>
              <select
                value={uploadModule}
                onChange={(e) => setUploadModule(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                {Object.entries(MODULE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Choose File</label>
              <input
                type="file"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:px-3 file:py-2 file:rounded-xl file:border-0 file:bg-indigo-600 file:text-white file:font-bold"
              />
            </div>

            {uploadingProgress > 0 && (
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full transition-all"
                  style={{ width: `${uploadingProgress}%` }}
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={executeAdminUpload}
                disabled={processingAction || !uploadFile}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {processingAction ? "Uploading to S3..." : "Upload & Verify"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

