'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  DocumentTextIcon,
  PlusCircleIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  EyeIcon,
  CheckBadgeIcon,
  ClockIcon,
  BanknotesIcon,
  BuildingOfficeIcon,
  UserIcon,
  XMarkIcon,
  BriefcaseIcon,
  SparklesIcon, // Added for empty state flair
  TrashIcon,
  CalendarDaysIcon, // For delete button
} from '@heroicons/react/24/outline';
import { useParams, useSearchParams } from 'next/navigation';

// Import the new modal components
import { OfferFormModal } from './OfferFormModal';
import { OfferDetailsModal } from './OfferDetailsModal';

// Use a proper environment variable for your API base URL
const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";; // Ensure this points to your actual backend API

// --- Type Definitions ---
// Ensure this type matches your backend API's expected structure for OfferContract
export type OfferContract = {
  id: string;
  propertyId: string;
  propertyName: string;
  clientId: string;
  clientName: string;
  agentId: string;
  agentName: string;
  offerAmount: number;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Closed';
  offerDate: string; // ISO string
  closureDate?: string; // ISO string, optional
  notes?: string;
  contractUrl?: string; // Link to the contract document, optional
  depositAmount?: number;
  balanceDue?: number;
  financingStatus?: string;
  lenderName?: string;
  logbookStatus?: string;
  tradeInValue?: number;
  tradeInSummary?: string;
  handoverChecklist?: Record<string, boolean> | null;
  handoverCompletedAt?: string | null;
  createdAt: string; // Add these if your API provides them
  updatedAt: string; // Add these if your API provides them
};


interface Props {
  adminSlug: string;
}

export default function OffersClient({ adminSlug }: Props) {
  const searchParams = useSearchParams();
  const [offers, setOffers] = useState<OfferContract[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // State for Modals
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [offerToDelete, setOfferToDelete] = useState<OfferContract | null>(null);
  const [showCreateEditModal, setShowCreateEditModal] = useState(false);
  const [offerToEdit, setOfferToEdit] = useState<OfferContract | null>(null); // Null for create, object for edit
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [offerToView, setOfferToView] = useState<OfferContract | null>(null);
  const [handoverOffer, setHandoverOffer] = useState<OfferContract | null>(null);
  const [handoverChecks, setHandoverChecks] = useState<Record<string, boolean>>({
    logbookVerified: true,
    spareKeyAndManual: true,
    paymentCleared: true,
    insuranceConfirmed: false,
    pdiInspectionPassed: true,
    buyerIdVerified: true,
  });
  const [handoverSubmitting, setHandoverSubmitting] = useState(false);

  // Deal Desk Sub-queues: Trade-In Appraisals & Financing Applications
  const [activeDeskTab, setActiveDeskTab] = useState<'DEALS' | 'TRADE_INS' | 'FINANCING'>('DEALS');
  const [tradeIns, setTradeIns] = useState<any[]>([]);
  const [financingApps, setFinancingApps] = useState<any[]>([]);
  const [showTradeInForm, setShowTradeInForm] = useState(false);
  const [showFinancingForm, setShowFinancingForm] = useState(false);
  const [pendingTradeInId, setPendingTradeInId] = useState<string | null>(null);
  const [tradeInDraft, setTradeInDraft] = useState({
    clientName: '',
    clientPhone: '',
    vehicleMake: '',
    vehicleModel: '',
    vehicleYear: new Date().getFullYear(),
    registrationNo: '',
    mileageKm: 0,
    condition: 'Good',
    appraisedValue: 0,
  });
  const [financingDraft, setFinancingDraft] = useState({
    applicantName: '',
    applicantPhone: '',
    lenderName: '',
    requestedAmount: 0,
    depositAmount: 0,
    tenureMonths: 36,
  });

  const fetchOffers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Replace with your actual API endpoint for fetching offers
      const res = await fetch(`${apiBaseUrl}/admin/offers?companyId=${encodeURIComponent(adminSlug)}`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to fetch offers.');
      }
      const data = (await res.json()).data.results; // Assuming your API returns { data: [...] }
      // console.log("Fetched offers:", data);
      setOffers(data.sort((a: OfferContract, b: OfferContract) => new Date(b.offerDate).getTime() - new Date(a.offerDate).getTime()));
    } catch (err: any) {
      // console.error("Error fetching offers:", err);
      setError(err.message || "Failed to load offers.");
    } finally {
      setIsLoading(false);
    }
  }, [adminSlug, apiBaseUrl]);

  const fetchQueues = useCallback(async () => {
    try {
      const [tRes, fRes] = await Promise.all([
        fetch(`${apiBaseUrl}/admin/automotive/trade-ins`, { credentials: 'include' }),
        fetch(`${apiBaseUrl}/admin/automotive/financing`, { credentials: 'include' }),
      ]);
      if (tRes.ok) {
        const tJson = await tRes.json().catch(() => ({}));
        setTradeIns(tJson?.data?.results || []);
      }
      if (fRes.ok) {
        const fJson = await fRes.json().catch(() => ({}));
        setFinancingApps(fJson?.data?.results || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchOffers();
    fetchQueues();
  }, [fetchOffers, fetchQueues]);

  useEffect(() => {
    if (searchParams?.get('new') === '1') {
      const vId = searchParams.get('vehicleId') || '';
      const vName = searchParams.get('vehicleName') || '';
      const cName = searchParams.get('clientName') || '';
      setOfferToEdit({
        id: '',
        propertyId: vId,
        propertyName: vName,
        clientId: '',
        clientName: cName,
        agentId: '',
        agentName: '',
        offerAmount: 0,
        depositAmount: 0,
        balanceDue: 0,
        financingStatus: 'CASH',
        logbookStatus: 'PENDING',
        tradeInValue: 0,
        status: 'Pending',
        offerDate: new Date().toISOString(),
        createdAt: '',
        updatedAt: '',
      });
      setShowCreateEditModal(true);
    }
  }, [searchParams]);

  const handleCompleteHandover = async () => {
    if (!handoverOffer) return;
    setHandoverSubmitting(true);
    setError(null);
    try {
      const statusRes = await fetch(`${apiBaseUrl}/admin/automotive/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          listingId: handoverOffer.propertyId,
          targetStatus: 'SOLD',
          handover: {
            offerId: handoverOffer.id,
            clientName: handoverOffer.clientName,
            checklist: handoverChecks,
            completedAt: new Date().toISOString(),
          },
        }),
      });
      if (!statusRes.ok) {
        const errJson = await statusRes.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to mark vehicle as SOLD.');
      }

      await fetch(`${apiBaseUrl}/admin/offers/${encodeURIComponent(handoverOffer.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          status: 'Closed',
          closureDate: new Date().toISOString(),
          logbookStatus: 'COMPLETED',
          handoverChecklist: handoverChecks,
          handoverCompletedAt: new Date().toISOString(),
        }),
      });

      setHandoverOffer(null);
      await fetchOffers();
    } catch (err: any) {
      setError(err.message || 'Failed to complete vehicle handover.');
    } finally {
      setHandoverSubmitting(false);
    }
  };

  // --- Offer Actions ---

  const handleCreateNewOffer = () => {
    setOfferToEdit(null); // Ensure no offer is pre-filled for create mode
    setShowCreateEditModal(true);
  };

  const handleEditClick = (offer: OfferContract) => {
    setOfferToEdit(offer);
    setShowCreateEditModal(true);
  };

  const handleViewDetailsClick = (offer: OfferContract) => {
    setOfferToView(offer);
    setShowDetailsModal(true);
  };

  const handleDeleteClick = (offer: OfferContract) => {
    setOfferToDelete(offer);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!offerToDelete) return;

    setIsLoading(true);
    setError(null);
    try {
      // Replace with your actual API endpoint for deleting an offer
      const res = await fetch(`${apiBaseUrl}/admin/offers/${encodeURIComponent(offerToDelete.id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'credentials': 'include' },
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to delete offer.');
      }
      // Optimistically update UI, then refetch for data consistency
      setOffers(prev => prev.filter(o => o.id !== offerToDelete.id));
      setShowDeleteModal(false);
      setOfferToDelete(null);
      await fetchOffers(); // Re-fetch to ensure UI is in sync
    } catch (err: any) {
      setError(err.message || "Failed to delete offer.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = async (formData: Partial<OfferContract>) => {
    setIsLoading(true);
    setError(null);
    try {
      let res;
      if (offerToEdit && offerToEdit.id) {
        // Edit existing offer
        // Replace with your actual API endpoint for updating an offer
        res = await fetch(`${apiBaseUrl}/admin/offers/${encodeURIComponent(offerToEdit.id)}`, {
          method: 'PATCH', // Or PUT, depending on your API
          headers: { 'Content-Type': 'application/json', 'credentials': 'include' },
          body: JSON.stringify(formData),
        });
      } else {
        // Create new offer
        // Replace with your actual API endpoint for creating a new offer
        res = await fetch(`${apiBaseUrl}/admin/offers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'credentials': 'include' },
          body: JSON.stringify({ ...formData, companyId: adminSlug }), // Ensure companyId is sent for creation
        });
      }

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || `Failed to ${offerToEdit ? 'update' : 'create'} offer.`);
      }

      if (pendingTradeInId) {
        await fetch(`${apiBaseUrl}/admin/automotive/trade-ins`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ id: pendingTradeInId, status: 'APPLIED' }),
        }).catch(() => {});
        setPendingTradeInId(null);
      }

      setShowCreateEditModal(false);
      setOfferToEdit(null); // Clear editing state for next operation
      await fetchOffers(); // Re-fetch all offers to update the list
      await fetchQueues();
    } catch (err: any) {
      setError(err.message || `Failed to ${offerToEdit ? 'update' : 'create'} offer.`);
    } finally {
      setIsLoading(false);
    }
  };

  const updateOfferStatus = async (offerId: string, newStatus: OfferContract['status']) => {
    setIsLoading(true);
    setError(null);
    try {
      const payload: Partial<OfferContract> = { status: newStatus };
      if (newStatus === 'Closed' || newStatus === 'Accepted') {
        payload.closureDate = new Date().toISOString(); // Set closure date if accepted/closed
      } else if (newStatus === 'Pending' || newStatus === 'Rejected') {
        payload.closureDate = undefined; // Clear closure date if status changes from accepted/closed
      }

      // Replace with your actual API endpoint for updating offer status
      const res = await fetch(`${apiBaseUrl}/admin/offers/${encodeURIComponent(offerId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'credentials': 'include' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || `Failed to update offer status.`);
      }
      await fetchOffers(); // Re-fetch to get the latest data
    } catch (err: any) {
      setError(err.message || `Failed to update offer status.`);
    } finally {
      setIsLoading(false);
    }
  };


  const filteredOffers = useMemo(() => {
    return offers.filter(offer => {
      const matchesSearch = offer.propertyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        offer.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        offer.agentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (offer.notes?.toLowerCase().includes(searchTerm.toLowerCase()) || false);
      const matchesStatus = filterStatus === 'All' || offer.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [offers, searchTerm, filterStatus]);

  const uniqueStatuses = useMemo(() => {
    const statuses = Array.from(new Set(offers.map(o => o.status)));
    const order: OfferContract['status'][] = ['Pending', 'Accepted', 'Rejected', 'Closed'];
    return statuses.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }, [offers]);

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);
  };

  const getStatusBadgeClass = (status: OfferContract['status']) => {
    switch (status) {
      case 'Pending': return 'bg-yellow-100 text-yellow-800 ring-yellow-600/20';
      case 'Accepted': return 'bg-green-100 text-green-800 ring-green-600/20';
      case 'Rejected': return 'bg-red-100 text-red-800 ring-red-600/20';
      case 'Closed': return 'bg-purple-100 text-purple-800 ring-purple-600/20';
      default: return 'bg-gray-100 text-gray-800 ring-gray-600/20';
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-4">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <DocumentTextIcon className="h-9 w-9 text-emerald-600 dark:text-emerald-400 mr-3" />
            Deal Desk &amp; Contracts
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Manage vehicle offers, trade-in appraisals, financing approvals, and delivery handovers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeDeskTab === 'TRADE_INS' ? (
            <button
              onClick={() => setShowTradeInForm((v) => !v)}
              className="inline-flex items-center px-5 py-2.5 text-sm font-semibold rounded-xl shadow-sm text-white bg-amber-600 hover:bg-amber-700 transition-colors"
            >
              <PlusCircleIcon className="-ml-1 mr-2 h-5 w-5" />
              New Trade-In Appraisal
            </button>
          ) : activeDeskTab === 'FINANCING' ? (
            <button
              onClick={() => setShowFinancingForm((v) => !v)}
              className="inline-flex items-center px-5 py-2.5 text-sm font-semibold rounded-xl shadow-sm text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              <PlusCircleIcon className="-ml-1 mr-2 h-5 w-5" />
              New Financing Application
            </button>
          ) : (
            <button
              onClick={handleCreateNewOffer}
              className="inline-flex items-center px-5 py-2.5 border border-transparent text-sm font-semibold rounded-xl shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
            >
              <PlusCircleIcon className="-ml-1 mr-2 h-5 w-5" aria-hidden="true" />
              Create New Offer
            </button>
          )}
        </div>
      </div>

      {/* Deal Desk Queue Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { key: 'DEALS' as const, label: `Deals & Contracts (${offers.length})` },
          { key: 'TRADE_INS' as const, label: `Trade-In Appraisals (${tradeIns.length})` },
          { key: 'FINANCING' as const, label: `Financing Queue (${financingApps.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveDeskTab(tab.key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeDeskTab === tab.key
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loading and Error Indicators */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-12 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <svg className="animate-spin h-10 w-10 text-indigo-500 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="text-lg font-medium text-indigo-600 dark:text-indigo-400">Loading offers...</p>
        </div>
      )}
      {error && (
        <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 px-6 py-4 rounded-2xl relative shadow-sm flex items-center justify-between">
          <div className="flex items-center">
            <XMarkIcon className="h-6 w-6 text-rose-600 dark:text-rose-400 mr-3" />
            <div>
              <strong className="font-bold">Error:</strong>
              <span className="block sm:inline ml-2 text-sm">{error}</span>
            </div>
          </div>
          <button onClick={() => setError(null)} className="text-rose-600 dark:text-rose-400 hover:text-rose-900 focus:outline-none p-2 rounded-full hover:bg-rose-100 dark:hover:bg-rose-500/20">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Trade-In Appraisals Queue */}
      {activeDeskTab === 'TRADE_INS' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          {showTradeInForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch(`${apiBaseUrl}/admin/automotive/trade-ins`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify(tradeInDraft),
                });
                if (res.ok) {
                  setShowTradeInForm(false);
                  await fetchQueues();
                } else {
                  const err = await res.json().catch(() => ({}));
                  setError(err.message || 'Failed to save trade-in appraisal.');
                }
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
            >
              <input
                type="text"
                required
                placeholder="Client Name *"
                value={tradeInDraft.clientName}
                onChange={(e) => setTradeInDraft({ ...tradeInDraft, clientName: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Vehicle Make *"
                value={tradeInDraft.vehicleMake}
                onChange={(e) => setTradeInDraft({ ...tradeInDraft, vehicleMake: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Vehicle Model *"
                value={tradeInDraft.vehicleModel}
                onChange={(e) => setTradeInDraft({ ...tradeInDraft, vehicleModel: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Registration Plate"
                value={tradeInDraft.registrationNo}
                onChange={(e) => setTradeInDraft({ ...tradeInDraft, registrationNo: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                placeholder="Appraised Value"
                value={tradeInDraft.appraisedValue}
                onChange={(e) => setTradeInDraft({ ...tradeInDraft, appraisedValue: parseFloat(e.target.value) || 0 })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm px-4 py-2">
                Save Appraisal
              </button>
            </form>
          )}
          {tradeIns.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">No trade-in appraisals recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Client</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Trade-In Vehicle</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Appraised Value</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase text-slate-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tradeIns.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-semibold">{t.clientName}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {t.vehicleMake} {t.vehicleModel} {t.vehicleYear || ''} {t.registrationNo ? `• ${t.registrationNo}` : ''}
                      </td>
                      <td className="px-4 py-3 font-bold">{formatPrice(t.appraisedValue || 0)}</td>
                      <td className="px-4 py-3">
                        <select
                          value={t.status}
                          onChange={async (e) => {
                            await fetch(`${apiBaseUrl}/admin/automotive/trade-ins`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              credentials: 'include',
                              body: JSON.stringify({ id: t.id, status: e.target.value }),
                            });
                            await fetchQueues();
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-bold"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="APPROVED">APPROVED</option>
                          <option value="APPLIED">APPLIED</option>
                          <option value="DECLINED">DECLINED</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {t.status === 'APPROVED' && (
                          <button
                            onClick={() => {
                              setPendingTradeInId(t.id);
                              setOfferToEdit({
                                id: '',
                                propertyId: '',
                                propertyName: '',
                                clientId: '',
                                clientName: t.clientName || '',
                                agentId: '',
                                agentName: '',
                                offerAmount: 0,
                                depositAmount: 0,
                                tradeInValue: Number(t.appraisedValue || 0),
                                tradeInSummary: `${t.vehicleMake} ${t.vehicleModel} ${t.vehicleYear || ''}${t.registrationNo ? ` • ${t.registrationNo}` : ''}`.trim(),
                                financingStatus: 'CASH',
                                logbookStatus: 'PENDING',
                                status: 'Pending',
                                offerDate: new Date().toISOString(),
                                createdAt: '',
                                updatedAt: '',
                              });
                              setActiveDeskTab('DEALS');
                              setShowCreateEditModal(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                          >
                            Apply to Deal
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Financing Applications Queue */}
      {activeDeskTab === 'FINANCING' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          {showFinancingForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch(`${apiBaseUrl}/admin/automotive/financing`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify(financingDraft),
                });
                if (res.ok) {
                  setShowFinancingForm(false);
                  await fetchQueues();
                } else {
                  const err = await res.json().catch(() => ({}));
                  setError(err.message || 'Failed to save financing application.');
                }
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
            >
              <input
                type="text"
                required
                placeholder="Applicant Name *"
                value={financingDraft.applicantName}
                onChange={(e) => setFinancingDraft({ ...financingDraft, applicantName: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Lender / Bank"
                value={financingDraft.lenderName}
                onChange={(e) => setFinancingDraft({ ...financingDraft, lenderName: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                placeholder="Requested Loan Amount"
                value={financingDraft.requestedAmount}
                onChange={(e) => setFinancingDraft({ ...financingDraft, requestedAmount: parseFloat(e.target.value) || 0 })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                placeholder="Deposit Amount"
                value={financingDraft.depositAmount}
                onChange={(e) => setFinancingDraft({ ...financingDraft, depositAmount: parseFloat(e.target.value) || 0 })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="1"
                placeholder="Tenure (Months)"
                value={financingDraft.tenureMonths}
                onChange={(e) => setFinancingDraft({ ...financingDraft, tenureMonths: parseInt(e.target.value, 10) || 36 })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2">
                Submit Application
              </button>
            </form>
          )}
          {financingApps.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">No financing applications recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Applicant</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Lender</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Requested / Tenure</th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase text-slate-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {financingApps.map((f) => (
                    <tr key={f.id}>
                      <td className="px-4 py-3 font-semibold">{f.applicantName}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{f.lenderName || 'Unassigned'}</td>
                      <td className="px-4 py-3 font-bold">
                        {formatPrice(f.requestedAmount || 0)} <span className="text-xs font-normal text-slate-500">({f.tenureMonths || 36}m)</span>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={f.status}
                          onChange={async (e) => {
                            await fetch(`${apiBaseUrl}/admin/automotive/financing`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              credentials: 'include',
                              body: JSON.stringify({ id: f.id, status: e.target.value }),
                            });
                            await fetchQueues();
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-bold"
                        >
                          <option value="SUBMITTED">SUBMITTED</option>
                          <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                          <option value="APPROVED">APPROVED</option>
                          <option value="DECLINED">DECLINED</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {f.status === 'APPROVED' && (
                          <button
                            onClick={() => {
                              const total = Number(f.requestedAmount || 0) + Number(f.depositAmount || 0);
                              setPendingTradeInId(null);
                              setOfferToEdit({
                                id: '',
                                propertyId: f.listingId || '',
                                propertyName: '',
                                clientId: '',
                                clientName: f.applicantName || '',
                                agentId: '',
                                agentName: '',
                                offerAmount: total,
                                depositAmount: Number(f.depositAmount || 0),
                                tradeInValue: 0,
                                financingStatus: 'APPROVED',
                                lenderName: f.lenderName || '',
                                logbookStatus: 'PENDING',
                                status: 'Pending',
                                offerDate: new Date().toISOString(),
                                createdAt: '',
                                updatedAt: '',
                              });
                              setActiveDeskTab('DEALS');
                              setShowCreateEditModal(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                          >
                            Apply to Deal
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Search and Filters */}
      {activeDeskTab === 'DEALS' && !isLoading && !error && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
            <div className="relative col-span-full md:col-span-2">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <MagnifyingGlassIcon className="h-5 w-5 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search by listing, client, agent, or notes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full pl-11 pr-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-6 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-all duration-200"
              />
            </div>
            <div>
              <label htmlFor="filterStatus" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Filter by Status</label>
              <select
                id="filterStatus"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="block w-full py-2.5 px-3 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-all duration-200"
              >
                <option value="All">All Statuses</option>
                {uniqueStatuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Offers Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            {filteredOffers.length === 0 ? (
              <div className="text-center text-slate-500 dark:text-slate-400 py-16 bg-white dark:bg-slate-900">
                <DocumentTextIcon className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">No offers found</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Adjust your search filters or create a new offer.
                </p>
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-800 uppercase tracking-wider">
                      Property
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-800 uppercase tracking-wider">
                      Client
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-800 uppercase tracking-wider">
                      Agent
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-800 uppercase tracking-wider">
                      Offer Amount
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-800 uppercase tracking-wider">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-800 uppercase tracking-wider">
                      Offer Date
                    </th>
                    <th scope="col" className="relative px-6 py-4">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredOffers.map((offer) => (
                    <tr key={offer.id} className="hover:bg-indigo-50 transition-colors duration-200 ease-in-out">
                      <td className="px-6 py-4 whitespace-nowrap text-md font-medium text-gray-900">
                        <div className="flex items-center gap-2">
                          <BuildingOfficeIcon className="h-5 w-5 text-gray-500 flex-shrink-0" />
                          <span className="truncate max-w-[150px]">{offer.propertyName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center gap-2">
                          <UserIcon className="h-5 w-5 text-gray-500 flex-shrink-0" /> {offer.clientName}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center gap-2">
                          <BriefcaseIcon className="h-5 w-5 text-gray-500 flex-shrink-0" /> {offer.agentName}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-slate-300">
                        <div className="font-bold">{formatPrice(offer.offerAmount)}</div>
                        {(offer.depositAmount || offer.tradeInValue) ? (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Dep: {formatPrice(offer.depositAmount || 0)} • Bal: {formatPrice(offer.balanceDue ?? Math.max(0, offer.offerAmount - (offer.depositAmount || 0) - (offer.tradeInValue || 0)))}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span className={`px-3 py-1 inline-flex w-fit text-xs leading-5 font-bold rounded-full ring-1 ring-inset ${getStatusBadgeClass(offer.status)}`}>
                            {offer.status}
                          </span>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {offer.financingStatus || 'CASH'}{offer.logbookStatus ? ` • Logbook: ${offer.logbookStatus}` : ''}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center gap-2">
                          <CalendarDaysIcon className="h-4 w-4 text-gray-400 flex-shrink-0" />
                          {new Date(offer.offerDate).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => handleViewDetailsClick(offer)} // View details button
                            className="text-indigo-600 hover:text-indigo-800 p-2.5 rounded-full hover:bg-indigo-50 transition-all duration-200 transform hover:scale-110"
                            title="View Details"
                          >
                            <EyeIcon className="h-5 w-5" />
                          </button>
                          <button
                            onClick={() => handleEditClick(offer)}
                            className="text-blue-600 hover:text-blue-800 p-2.5 rounded-full hover:bg-blue-50 transition-all duration-200 transform hover:scale-110"
                            title="Edit Offer"
                          >
                            <PencilSquareIcon className="h-5 w-5" />
                          </button>
                          {offer.status === 'Pending' && (
                            <>
                              <button
                                onClick={() => updateOfferStatus(offer.id, 'Accepted')}
                                className="text-green-600 hover:text-green-800 p-2.5 rounded-full hover:bg-green-50 transition-all duration-200 transform hover:scale-110"
                                title="Mark as Accepted"
                                disabled={isLoading}
                              >
                                <CheckBadgeIcon className="h-5 w-5" />
                              </button>
                              <button
                                onClick={() => updateOfferStatus(offer.id, 'Rejected')}
                                className="text-red-600 hover:text-red-800 p-2.5 rounded-full hover:bg-red-50 transition-all duration-200 transform hover:scale-110"
                                title="Mark as Rejected"
                                disabled={isLoading}
                              >
                                <XMarkIcon className="h-5 w-5" />
                              </button>
                            </>
                          )}
                          {offer.status !== 'Closed' && offer.status !== 'Rejected' && (
                            <button
                              onClick={() => setHandoverOffer(offer)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                              title="Vehicle Handover Checklist & Mark Sold"
                            >
                              Handover
                            </button>
                          )}
                          {/* Always allow delete, but only prompt with modal */}
                          <button
                            onClick={() => handleDeleteClick(offer)}
                            className="text-gray-600 hover:text-gray-800 p-2.5 rounded-full hover:bg-gray-50 transition-all duration-200 transform hover:scale-110"
                            title="Delete Offer"
                          >
                            <TrashIcon className="h-5 w-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && offerToDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md transform transition-all duration-300 scale-100 opacity-100 border border-red-200">
            <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
              <TrashIcon className="h-7 w-7 text-red-500 mr-3" /> Confirm Deletion
            </h3>
            <p className="text-md text-gray-700 mb-6">
              Are you sure you want to delete the offer for "<span className="font-semibold">{offerToDelete.propertyName}</span>" from "<span className="font-semibold">{offerToDelete.clientName}</span>" with an amount of <span className="font-semibold">{formatPrice(offerToDelete.offerAmount)}</span>?
              This action <span className="font-bold text-red-600">cannot be undone</span>.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setOfferToDelete(null);
                }}
                className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors duration-200 shadow-sm"
                disabled={isLoading}
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-5 py-2.5 text-sm font-medium text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors duration-200 shadow-md flex items-center"
                disabled={isLoading}
              >
                {isLoading ? (
                  <svg className="animate-spin h-5 w-5 mr-3 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <TrashIcon className="h-5 w-5 mr-2" />
                )}
                {isLoading ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Offer Modal */}
      <OfferFormModal
        isOpen={showCreateEditModal}
        onClose={() => {
          setShowCreateEditModal(false);
          setOfferToEdit(null); // Clear editing state on close
          setPendingTradeInId(null);
          setError(null); // Clear any errors
        }}
        onSubmit={handleFormSubmit}
        offer={offerToEdit ?? undefined} // Pass the offer for edit mode (undefined if null)
        isLoading={isLoading}
        error={error}
        adminSlug={adminSlug} // Pass adminSlug (e.g., for companyId in API)
      />

      {/* View Offer Details Modal */}
      <OfferDetailsModal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setOfferToView(null); // Clear viewing state on close
        }}
        offer={offerToView} // Pass the offer to display
      />

      {/* Vehicle Handover Checklist & Mark Sold Modal */}
      {handoverOffer && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 w-full max-w-lg text-slate-900 dark:text-slate-100 space-y-5">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold">Vehicle Handover Checklist</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {handoverOffer.propertyName} • Buyer: {handoverOffer.clientName}
                </p>
              </div>
              <button
                onClick={() => setHandoverOffer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              {[
                { key: 'logbookVerified', label: 'Original Logbook / Title Transfer Verified' },
                { key: 'spareKeyAndManual', label: 'Spare Key, Owner Manual & Jack/Tools Handed Over' },
                { key: 'paymentCleared', label: 'Full Payment / Deposit + Financing Cleared' },
                { key: 'insuranceConfirmed', label: 'Buyer Insurance & Registration Confirmed' },
                { key: 'pdiInspectionPassed', label: 'Pre-Delivery Inspection (PDI) Signed Off' },
                { key: 'buyerIdVerified', label: 'Buyer National ID / KRA PIN & Signature Verified' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(handoverChecks[item.key])}
                    onChange={(e) =>
                      setHandoverChecks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-medium">{item.label}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Print Checklist
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setHandoverOffer(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={handoverSubmitting}
                  onClick={handleCompleteHandover}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {handoverSubmitting ? 'Completing...' : 'Complete Handover & Mark SOLD'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}