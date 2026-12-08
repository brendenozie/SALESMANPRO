'use client';

import React, { useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { motion, AnimatePresence } from "framer-motion";
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import useSWR, { mutate } from 'swr';
import toast from 'react-hot-toast';
import {
  BuildingStorefrontIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  PlusIcon,
  SparklesIcon
} from "@heroicons/react/24/outline";

// Assuming these are imported from your components directory
import PricingSection from './PricingSection';
import StoreCard from '@/components/stores/StoreCard';
import StoreLaunchKitModal from '@/components/stores/StoreLaunchKitModal';

// --- Fetcher Definition ---
const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error('Network response was not ok');
  const resJson = await res.json();
  return resJson.data;
};

// --- Store Interface ---
interface Store {
  id: string;
  name: string;
  slug: string;
  domain: string;
  companyId: string;
  subscriptionStatus: string;
  description?: string;
  bannerUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  category?: string;
  isTrial?: boolean;
  isTrialExpired?: boolean;
  trialEndsAt?: string | null;
}

// ------------------------------------------------------------------
// --- 1. REUSABLE SUB-COMPONENTS ---
// ------------------------------------------------------------------

const ConfirmationModal = ({ 
  isOpen, 
  title, 
  message, 
  onConfirm, 
  onCancel, 
  isProcessing 
}: { 
  isOpen: boolean; 
  title: string; 
  message: string; 
  onConfirm: () => void; 
  onCancel: () => void;
  isProcessing: boolean;
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm overflow-y-auto h-full w-full flex items-center justify-center z-50 p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative p-6 bg-white dark:bg-slate-900 w-full max-w-sm shadow-2xl rounded-2xl text-center border border-slate-100 dark:border-slate-800"
      >
        <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-rose-50 dark:bg-rose-950/30 mb-4">
          <ExclamationTriangleIcon className="h-6 w-6 text-rose-600 dark:text-rose-400" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{title}</h3>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{message}</p>
        <div className="mt-6 flex justify-center space-x-3">
          <button 
            type="button" 
            onClick={onCancel} 
            disabled={isProcessing}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm transition-all disabled:opacity-50"
          >
            Cancel
          </button>
          <button 
            type="button" 
            onClick={onConfirm}
            disabled={isProcessing}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-semibold text-white shadow-md shadow-rose-600/10 text-sm transition-all disabled:opacity-70 flex items-center justify-center gap-2"
          >
            {isProcessing ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Deleting...
              </>
            ) : (
              'Delete'
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const SkeletonCard = () => (
  <div className="relative flex flex-col justify-between bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm p-6 overflow-hidden">
    <div className="w-full h-36 bg-slate-200 dark:bg-slate-800 rounded-xl mb-4 animate-pulse" />
    <div className="space-y-3 flex-1">
      <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded-md w-3/4 animate-pulse" />
      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md animate-pulse" />
      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-5/6 animate-pulse" />
    </div>
    <div className="flex justify-end mt-6 space-x-2 pt-4 border-t border-slate-100 dark:border-slate-800/40">
      <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded-md animate-pulse" />
      <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded-md animate-pulse" />
    </div>
  </div>
);

const EmptyState = ({ title, message, buttonText, onButtonClick }: { title: string; message: string; buttonText: string; onButtonClick: () => void; }) => (
  <div className="text-center py-20 px-4 max-w-md mx-auto col-span-1 sm:col-span-2 lg:col-span-3 flex flex-col items-center justify-center">
    <div className="p-4 bg-orange-50 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400 rounded-2xl mb-4">
      <BuildingStorefrontIcon className="h-12 w-12" />
    </div>
    <h3 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{title}</h3>
    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{message}</p>
    <button 
      type="button" 
      onClick={onButtonClick} 
      className="mt-6 inline-flex items-center px-5 py-3 font-bold rounded-xl text-white bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 shadow-md shadow-orange-500/10 active:scale-98 transition-all duration-200 text-sm"
    >
      <PlusIcon className="-ml-1 mr-2 h-4 w-4 stroke-[2.5]" aria-hidden="true" />
      {buttonText}
    </button>
  </div>
);
    
const PaginationControls = ({ page, totalPages, onPageChange } : {
  page: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
}) => (
  <div className="mt-16 flex justify-center items-center gap-2">
    <button
      onClick={() => onPageChange(page - 1)}
      disabled={page <= 1}
      className="p-2.5 flex items-center justify-center border border-slate-200 dark:border-slate-800 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-all"
    >
      <ArrowLeftIcon className="h-4 w-4 stroke-[2.5]" />
    </button>
    <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 px-4 py-2 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
      Page {page} <span className="text-slate-400 font-normal">/</span> {totalPages}
    </span>
    <button
      onClick={() => onPageChange(page + 1)}
      disabled={page >= totalPages}
      className="p-2.5 flex items-center justify-center border border-slate-200 dark:border-slate-800 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-all"
    >
      <ArrowRightIcon className="h-4 w-4 stroke-[2.5]" />
    </button>
  </div>
);

// ------------------------------------------------------------------
// --- 2. PRICING MODAL CONTAINER ---
// ------------------------------------------------------------------

const PricingModal = ({ isOpen, onClose, companyId, email, category, onSubscriptionSuccess, isSubscriptionActive }: { 
  isOpen: boolean, 
  onClose: () => void, 
  companyId: string | null,
  email: string,
  category: string,
  onSubscriptionSuccess: () => void,
  isSubscriptionActive: boolean
}) => {
  return (
    <AnimatePresence>
      {isOpen && companyId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-md overflow-y-auto h-full w-full flex justify-center z-40 p-3 sm:p-6"
        >
          <motion.div
            initial={{ y: "30px", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "30px", opacity: 0 }}
            transition={{ type: "spring", duration: 0.4 }}
            className="relative bg-slate-50 dark:bg-slate-950 rounded-2xl shadow-2xl w-full max-w-7xl my-auto border border-slate-200 dark:border-slate-800"
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 z-50 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-colors"
            >
              <XMarkIcon className="h-5 w-5 stroke-[2.5]" />
            </button>
            <div className="overflow-y-auto h-full max-h-[calc(100vh-6rem)] rounded-2xl">
              <PricingSection 
                companyId={companyId} 
                email={email}
                category={category}
                onSubscriptionSuccess={onSubscriptionSuccess}
                isSubscriptionActive={isSubscriptionActive}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// ------------------------------------------------------------------
// --- 2.5 WELCOME CREDITS ONBOARDING MODAL ---
// ------------------------------------------------------------------

const WelcomeCreditsModal = ({
  isOpen,
  onClose,
  credits,
  storeSlug,
}: {
  isOpen: boolean;
  onClose: () => void;
  credits: number;
  storeSlug?: string;
}) => {
  const router = useRouter();
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-md overflow-y-auto h-full w-full flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative p-6 sm:p-8 bg-white dark:bg-slate-900 w-full max-w-md shadow-2xl rounded-3xl text-center border border-slate-100 dark:border-slate-800"
      >
        <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white mb-5 shadow-lg shadow-orange-500/20">
          <SparklesIcon className="h-8 w-8" />
        </div>
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800/60 mb-3">
          Starter AI Onboarding Gift
        </span>
        <h3 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          Welcome to SalesmanPro!
        </h3>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Your store has received <strong className="text-orange-600 font-black">{credits} introductory AI credits</strong> so you can immediately explore SalesmanPro AI Studio, generate marketing campaigns, and automate customer responses.
        </p>
        <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs text-slate-500 text-left space-y-1">
          <p className="font-semibold text-slate-700 dark:text-slate-200">What you can test with your trial credits:</p>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>AI-assisted product descriptions & SEO tags</li>
            <li>Multi-day social media marketing campaigns</li>
            <li>Automated WhatsApp concierge auto-replies</li>
          </ul>
        </div>
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm transition-all"
          >
            Explore Dashboard
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (storeSlug) {
                router.push(`/admin/${storeSlug}/social`);
              }
            }}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 font-bold text-white shadow-lg shadow-orange-500/20 text-sm transition-all"
          >
            Launch Marketing AI
          </button>
        </div>
      </motion.div>
    </div>
  );
};

// ------------------------------------------------------------------
// --- 3. MAIN STORES DASHBOARD ENGINE ---
// ------------------------------------------------------------------

// --- 3. MAIN STORES DASHBOARD ENGINE ---
// ------------------------------------------------------------------

export default function StoresPage() {
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);
  
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [isSubscriptionActive, setIsSubscriptionActive] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
  const [duplicatingStoreId, setDuplicatingStoreId] = useState<string | null>(null);
  const [launchKitStore, setLaunchKitStore] = useState<{
    slug: string;
    name?: string;
    credits?: number;
  } | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();

  // --- STATE PRESERVATION: Handle pagination memory ---
  const pageParam = searchParams.get('page');
  const page = parseInt(pageParam || '1', 10);
    
  // Check if we are currently processing a token login
  const isProcessingToken = searchParams.has('auth_token');

  // --- Auth & Loading Pipeline ---
  
  // 1. If loading natively OR if we are unauthenticated but currently processing a token, show loading.
  const isAuthLoading = status === 'loading' || (status === 'unauthenticated' && isProcessingToken);
  const shouldRedirectToSignIn = status === 'unauthenticated' && !isProcessingToken;

  // 2. Redirect unauthenticated users inside useEffect (preserving React Rules of Hooks)
  useEffect(() => {
    if (shouldRedirectToSignIn && typeof window !== 'undefined') {
      const queryString = searchParams.toString() ? `?${searchParams.toString()}` : '';
      const callbackUrl = `${window.location.origin}${pathname}${queryString}`;

      const authUrl = new URL("https://auth.salesmanpro.store/signin");
      authUrl.searchParams.set("callbackUrl", callbackUrl);

      window.location.href = authUrl.toString();
    }
  }, [shouldRedirectToSignIn, pathname, searchParams]);

  useEffect(() => {
    // If the user navigates here without a page parameter, check if they had one previously
    if (!pageParam) {
      const savedPage = sessionStorage.getItem('storesLastPage');
      if (savedPage && savedPage !== '1') {
        router.replace(`${pathname}?page=${savedPage}`);
      }
    } else {
      // Always save the current valid page state
      sessionStorage.setItem('storesLastPage', pageParam);
    }
  }, [pageParam, pathname, router]);

  useEffect(() => {
    if (searchParams.get('welcome') === 'true') {
      const slug = searchParams.get('slug') || '';
      const credits = parseInt(searchParams.get('credits') || '50', 10);
      if (slug) {
        setLaunchKitStore({ slug, credits });
      }
      setIsWelcomeModalOpen(true);
    }
  }, [searchParams]);

  // --- SWR Data Fetching Engine ---
  // Don't fetch if we don't have a user ID yet
  const { 
    data: stores = [], 
    error: storesError, 
    isLoading: isStoresLoading 
  } = useSWR<Store[]>(
    session?.user?.id ? `/api/stores` : null,
    fetcher
  );

  // Fetch server-side cross-device onboarding draft (Desktop <-> Mobile <-> Android)
  const {
    data: serverDraft,
    mutate: mutateDraft,
  } = useSWR<any>(
    session?.user?.id ? `/api/stores/drafts` : null,
    fetcher
  );

  const [localDraftPreview, setLocalDraftPreview] = useState<{ name?: string; category?: string } | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('salesmanpro_store_draft');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.name || parsed.category || parsed.slug)) {
          setLocalDraftPreview({ name: parsed.name, category: parsed.category });
        }
      }
    } catch {}
  }, []);

  const resumableDraft = serverDraft || localDraftPreview;

  const handleDiscardDraft = async () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('salesmanpro_store_draft');
      localStorage.removeItem('storeForm');
    }
    setLocalDraftPreview(null);
    if (serverDraft?.id) {
      await fetch(`/api/stores/drafts?id=${encodeURIComponent(serverDraft.id)}`, { method: 'DELETE' }).catch(() => {});
      await mutateDraft(null, false);
    }
  };

  // --- Restore Scroll Position after Data Load ---
  useLayoutEffect(() => {
    if (!isStoresLoading && stores.length > 0) {
      const savedScroll = sessionStorage.getItem('storesScrollY');
      if (savedScroll) {
        window.scrollTo({ top: parseInt(savedScroll, 10), behavior: 'instant' });
        sessionStorage.removeItem('storesScrollY'); // Clear it after use
      }
    }
  }, [isStoresLoading, stores.length]);

  // --- Pagination Logic ---
  const pageSize = 12;
  const totalPages = useMemo(() => Math.ceil(stores.length / pageSize) || 1, [stores.length, pageSize]);
  const paginatedStores = useMemo(() => {
    const start = (page - 1) * pageSize;
    return stores.slice(start, start + pageSize);
  }, [stores, page, pageSize]);

  // --- Core Actions ---
  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(newPage));
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleEdit = (id: string) => {
    // Save exactly where the user is physically looking before they leave
    sessionStorage.setItem('storesScrollY', window.scrollY.toString());
    
    // Construct a return URL so the edit page knows where to send them back
    const currentUrl = encodeURIComponent(`${pathname}?${searchParams.toString()}`);
    router.push(`/stores/${id}/edit?returnUrl=${currentUrl}`);
  };

  const handleDeleteClick = (store: Store) => {
    setStoreToDelete(store);
    setIsDeleteModalOpen(true);
  };

  const handleManageSubscription = (id: string, category: string, isSubscriptionActive: boolean) => {
    setSelectedCompanyId(id);
    setSelectedCategory(category);
    setIsPricingModalOpen(true);
    setIsSubscriptionActive(isSubscriptionActive);
  };

  const handleSubscriptionSuccess = () => {
    setIsPricingModalOpen(false);
    mutate(`/api/stores`);
  };

  const confirmDelete = async () => {
    if (!storeToDelete) return;
    setIsDeleting(true);
    const targetId = storeToDelete.id;
    const targetName = storeToDelete.name;
    try {
      const res = await fetch(`/api/stores/${targetId}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        toast.error(json?.message || `Failed to delete "${targetName}".`);
        return;
      }

      await mutate<Store[]>(
        '/api/stores',
        (current) => (Array.isArray(current) ? current.filter((s) => s.id !== targetId) : []),
        { revalidate: true }
      );
      toast.success(`"${targetName}" has been deleted.`);
      setIsDeleteModalOpen(false);
      setStoreToDelete(null);

      // Edge case: If they delete the last item on a page, drop them back a page
      if (paginatedStores.length === 1 && page > 1) {
        handlePageChange(page - 1);
      }
    } catch (err) {
      console.error('Failed to delete store:', err);
      toast.error('Network error while deleting store.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreate = () => router.push(`/stores/create`);

  const handleDuplicateStore = async (store: Store) => {
    if (duplicatingStoreId) return;
    setDuplicatingStoreId(store.id);
    const toastId = toast.loading(`Duplicating "${store.name}"...`);
    try {
      const res = await fetch(`/api/stores/${store.id}/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        toast.error(json?.message || 'Failed to duplicate store.', { id: toastId });
        return;
      }
      toast.success(`Created "${json.data?.name || `${store.name} (Copy)`}"!`, { id: toastId });
      await mutate('/api/stores');
    } catch {
      toast.error('Network error while duplicating store.', { id: toastId });
    } finally {
      setDuplicatingStoreId(null);
    }
  };

  if (shouldRedirectToSignIn) {
    return null;
  }

  const isLoading = isAuthLoading || isStoresLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-10 transition-colors duration-300">
        <header className="max-w-7xl mx-auto flex items-center justify-between mb-10 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-2">
            <div className="h-9 bg-slate-200 dark:bg-slate-800 w-44 rounded-lg animate-pulse" />
            <div className="h-5 bg-slate-200 dark:bg-slate-800 w-64 rounded-md animate-pulse" />
          </div>
          <div className="h-12 w-44 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
        </header>
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {[...Array(6)].map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }

  if (storesError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center transition-colors duration-300">
        <div className="max-w-md p-8 bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800">
          <ExclamationTriangleIcon className="h-12 w-12 text-rose-500 mx-auto mb-4" />
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mb-2">Unable to Load Stores</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            We encountered an issue loading your stores. Please refresh the page or try again in a few moments.
          </p>
        </div>
      </div>
    );
  }

  // --- Primary App Stream Layout ---
  return (
    <>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50 p-4 sm:p-8 md:p-12 transition-colors duration-300">
        <div className="max-w-7xl mx-auto">
          {/* Dashboard Hub Header */}
          <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-10 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                Your Stores
              </h1>
              <p className="mt-1 text-sm md:text-base text-slate-500 dark:text-slate-400">
                Manage, monitor, and grow your online stores.
              </p>
            </div>
            <button
              onClick={handleCreate}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white px-5 py-3 rounded-xl font-bold shadow-md shadow-orange-500/10 active:scale-[0.98] transform transition-all duration-200 mt-4 sm:mt-0 text-sm"
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" />
              <span>Create New Store</span>
            </button>
          </header>

          {/* Cross-Device Resumable Onboarding Draft Banner */}
          {resumableDraft && (
            <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 dark:from-indigo-950/40 dark:to-violet-950/30 border border-indigo-200/80 dark:border-indigo-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <SparklesIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Continue Your Draft
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {resumableDraft.name || resumableDraft.category || 'Untitled Store Setup'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {serverDraft?.lastSavedAt
                      ? `Synced across devices • Last saved ${new Date(serverDraft.lastSavedAt).toLocaleString()}`
                      : 'Saved locally on this device — pick up right where you left off.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
                >
                  <span>Resume Setup</span>
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Core Content Layout Grid */}
          <motion.div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:grid-cols-2 lg:gap-8"
            initial="hidden"
            animate="visible"
            variants={{
              visible: { transition: { staggerChildren: 0.04 } }
            }}
          >
            {stores.length === 0 ? (
              <EmptyState
                title="You don't have any stores yet"
                message="Create your first online store in minutes with our guided setup and AI assistant."
                buttonText="Create Your First Store"
                onButtonClick={handleCreate}
              />
            ) : (
              paginatedStores.map(store => {
                const isActive = store.subscriptionStatus === "ACTIVE";
                
                return (
                  <motion.div
                    key={store.id}
                    variants={{
                      hidden: { opacity: 0, y: 12 },
                      visible: { opacity: 1, y: 0 }
                    }}
                  >
                    <StoreCard
                      {...store}
                      isActive={isActive}
                      onEdit={() => handleEdit(store.slug)}
                      onDelete={() => handleDeleteClick(store)}
                      onDuplicate={() => handleDuplicateStore(store)}
                      isDuplicating={duplicatingStoreId === store.id}
                      onShareQr={() => {
                        setLaunchKitStore({ slug: store.slug, name: store.name, credits: 0 });
                        setIsWelcomeModalOpen(true);
                      }}
                      onManageSubscription={
                        !isActive || store.isTrial
                          ? () => handleManageSubscription(store.id || store.slug, store.category || '', isActive)
                          : undefined
                      }
                    />
                  </motion.div>
                );
              })
            )}
          </motion.div>

          {/* Modular Nav Pagination Footprint */}
          {totalPages > 1 && (
            <PaginationControls
              page={page}
              totalPages={totalPages}
              onPageChange={handlePageChange}
            />
          )}
        </div>
      </div>
      
      {/* Store Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title="Delete Store"
        message={`Are you sure you want to delete "${storeToDelete?.name}"? This action cannot be undone, and your store catalog, pages, and settings will be removed.`}
        onConfirm={confirmDelete}
        onCancel={() => setIsDeleteModalOpen(false)}
        isProcessing={isDeleting}
      />

      {/* Subscription Checkout Gateway Modal Overlay */}
      <PricingModal
        isOpen={isPricingModalOpen}
        onClose={() => setIsPricingModalOpen(false)}
        companyId={selectedCompanyId}
        email={session?.user?.email || ''}
        category={selectedCategory}
        onSubscriptionSuccess={handleSubscriptionSuccess}
        isSubscriptionActive={false}
      />

      {/* Day-1 "Share Your Store" Launch Kit (QR Code + WhatsApp Share + Copy URL) */}
      <StoreLaunchKitModal
        isOpen={isWelcomeModalOpen}
        onClose={() => {
          setIsWelcomeModalOpen(false);
          setLaunchKitStore(null);
        }}
        welcomeCredits={launchKitStore?.credits ?? parseInt(searchParams.get('credits') || '0', 10)}
        storeSlug={launchKitStore?.slug || searchParams.get('slug') || ''}
        storeName={launchKitStore?.name}
      />
    </>
  );
}