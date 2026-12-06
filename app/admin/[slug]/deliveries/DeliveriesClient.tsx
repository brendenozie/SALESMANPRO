'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import toast, { Toaster } from 'react-hot-toast';
import {
  PlusCircleIcon,
  MagnifyingGlassIcon,
  TruckIcon,
  MapPinIcon,
  ClockIcon,
  ClipboardDocumentCheckIcon,
  ArchiveBoxIcon,
  ArrowPathIcon,
  PencilSquareIcon,
  TrashIcon,
  UserGroupIcon,
  BoltIcon,
  EyeIcon,
  XMarkIcon,
  CheckCircleIcon,
  StarIcon,
  Cog6ToothIcon,
} from '@heroicons/react/24/outline';
import SummaryCard from './SummaryCard';
import DeliveryModal from './DeliveryModal';
import RequestExternalRiderModal from '@/components/admin/deliveries/RequestExternalRiderModal';
import DeliveryDetailsDrawer from '@/components/admin/deliveries/DeliveryDetailsDrawer';
import StoreDeliverySettingsModal from '@/components/admin/deliveries/StoreDeliverySettingsModal';

type DeliveryStatus = 'PENDING' | 'INPROGRESS' | 'DELIVERED' | 'CANCELLED';

interface Order {
  id: string;
  productName: string;
  totalFinalPrice: number;
  lat?: number;
  lng?: number;
  deliveryAddress: string;
  pickupAddress: string;
  customerName: string;
  customerPhone?: string;
  weight?: number;
}

interface Rider {
  id: string;
  name: string;
}

interface Delivery {
  id: string;
  trackingNumber: string;
  status: DeliveryStatus;
  riderId?: string;
  riderName?: string;
  pickupAddress?: string;
  deliveryAddress?: string;
  packageDescription?: string;
  packageValue?: number;
  weightKg?: number;
  deliveryFee?: number;
  orderIds?: string[];
  scheduledFor?: string;
  createdAt?: string;
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '';

const statusLabel = (status: DeliveryStatus) => {
  switch (status) {
    case 'PENDING':
      return 'Pending';
    case 'INPROGRESS':
      return 'In Progress';
    case 'DELIVERED':
      return 'Delivered';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
};

const statusColor = (status: DeliveryStatus) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'INPROGRESS':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'CANCELLED':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
};

interface DeliveriesClientProps {
  companyId: string;
}

export default function DeliveriesClient({ companyId }: DeliveriesClientProps) {
  const router = useRouter();
  const routeParams = useParams<{ slug?: string }>();
  const effectiveSlug = String(routeParams?.slug || companyId);
  const navigate = (url: string) => {
    router.push(url);
  };

  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [serviceTickets, setServiceTickets] = useState<any[]>([]);
  const [dispatchingTicketId, setDispatchingTicketId] = useState<string | null>(null);
  const [ticketRiderMap, setTicketRiderMap] = useState<Record<string, string>>({});
  const [ticketAddressMap, setTicketAddressMap] = useState<Record<string, string>>({});

  const [viewMode, setViewMode] = useState<'FLEET' | 'SERVICE_DISPATCH' | 'MARKETPLACE'>('FLEET');
  const [marketplaceRequests, setMarketplaceRequests] = useState<any[]>([]);
  const [showExternalRiderModal, setShowExternalRiderModal] = useState(false);
  const [selectedRequestBids, setSelectedRequestBids] = useState<any | null>(null);
  const [selectedDrawerDelivery, setSelectedDrawerDelivery] = useState<any | null>(null);
  const [selectedPrefillDelivery, setSelectedPrefillDelivery] = useState<any | null>(null);
  const [nearbyRidersData, setNearbyRidersData] = useState<any | null>(null);
  const [showRidersListModal, setShowRidersListModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('ALL');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Delivery | null>(null);

  /* =======================================================
     FETCH DATA
  ======================================================= */
  const fetchData = useCallback(async () => {
    if (!companyId) return;

    setIsLoading(true);

    try {
      const query = new URLSearchParams({
        companyId,
        ...(filter !== 'ALL' && { status: filter }),
      }).toString();

      const [dRes, rRes, oRes, mRes, jcRes] = await Promise.all([
        fetch(`/api/admin/deliveries?${query}`, {
          credentials: 'include',
        }),
        fetch(`/api/admin/transport/store-drivers?companyId=${companyId}`, {
          credentials: 'include',
        }),
        fetch(`/api/admin/deliveries/orders?companyId=${companyId}`, {
          credentials: 'include',
        }),
        fetch(`/api/admin/delivery-requests?companyId=${companyId}`),
        fetch(`/api/services/jobcards?slug=${encodeURIComponent(effectiveSlug)}&limit=100`, {
          credentials: 'include',
        }),
      ]);

      const dJson = await dRes.json();
      const rJson = await rRes.json();
      const oJson = await oRes.json();
      const mJson = await mRes.json();
      const jcJson = await jcRes.json().catch(() => ({ data: [] }));

      setDeliveries(dJson.data || []);
      setRiders(rJson.data || []);
      if (mJson.success) {
        setMarketplaceRequests(mJson.data || mJson.requests || []);
      }
      const dispatchable = (jcJson.data || []).filter((jc: any) =>
        ['READY_FOR_COLLECTION', 'DISPATCHED'].includes(String(jc.stage || ''))
      );
      setServiceTickets(dispatchable);

      const mappedOrders =
        (oJson.data?.items || []).map((item: any) => ({
          id: item.orderId || item.id,
          orderId: item.orderId || item.id,
          itemId: item.id,
          productName: item.productName || item.marketplaceListing?.name || 'Order Item',
          totalFinalPrice: item.totalFinalPrice || item.price || 0,
          lat: item.shippingAddress?.lat || item.deliveryLat,
          lng: item.shippingAddress?.lng || item.deliveryLng,
          deliveryAddress: item.shippingAddress?.display_name || item.deliveryAddress || 'Destination',
          pickupAddress: item.pickupAddress || 'Warehouse',
          customerName: item.name || 'Customer',
          customerPhone: item.phone,
        })) || [];

      setOrders(mappedOrders);
    } catch (error) {
      toast.error('Failed to sync deliveries.');
    } finally {
      setIsLoading(false);
    }
  }, [companyId, filter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Fetch online nearby Ghuba riders
  useEffect(() => {
    if (!companyId) return;
    fetch(`/api/admin/deliveries/nearby-riders?companyId=${companyId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setNearbyRidersData(data);
        }
      })
      .catch(() => {});
  }, [companyId]);

  // Real-time polling for incoming bids and on-demand rider updates when on Marketplace view
  useEffect(() => {
    if (viewMode !== 'MARKETPLACE' || !companyId) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/admin/delivery-requests?companyId=${companyId}`);
        const mJson = await res.json();
        if (mJson.success) {
          setMarketplaceRequests(mJson.data || mJson.requests || []);
        }
      } catch {
        // Silent fail on background poll
      }
    }, 12000);

    return () => clearInterval(interval);
  }, [viewMode, companyId]);

  /* =======================================================
     SAVE
  ======================================================= */
  const saveDelivery = async (payload: any) => {
    setIsSubmitting(true);

    try {
      const method = editing ? 'PATCH' : 'POST';

      const url = editing
        ? `/api/admin/deliveries/${editing.id}`
        : `/api/admin/deliveries`;

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          ...payload,
          companyId,
        }),
      });

      if (!res.ok) {
        throw new Error();
      }

      toast.success(editing ? 'Delivery updated' : 'Dispatch created');

      setShowModal(false);
      setEditing(null);
      fetchData();
    } catch {
      toast.error('Could not save dispatch.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /* =======================================================
     MARKETPLACE ACTIONS
  ======================================================= */
  const handleAcceptBid = async (requestId: string, bidId: string) => {
    try {
      toast.loading('Assigning rider...', { id: 'accept-bid' });
      const res = await fetch(`/api/admin/delivery-requests/${requestId}/bids/${bidId}/accept`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Rider assigned successfully!', { id: 'accept-bid' });
        setSelectedRequestBids(null);
        fetchData();
      } else {
        toast.error(data.message || 'Failed to accept bid', { id: 'accept-bid' });
      }
    } catch {
      toast.error('Network error assigning rider', { id: 'accept-bid' });
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    if (!confirm('Cancel this delivery request?')) return;
    try {
      toast.loading('Cancelling request...', { id: 'cancel-req' });
      const res = await fetch(`/api/admin/delivery-requests/${requestId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Store cancelled request' }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Delivery request cancelled', { id: 'cancel-req' });
        fetchData();
      } else {
        toast.error(data.message || 'Failed to cancel', { id: 'cancel-req' });
      }
    } catch {
      toast.error('Network error cancelling request', { id: 'cancel-req' });
    }
  };

  /* =======================================================
     DELETE
  ======================================================= */
  const deleteDelivery = async (id: string) => {
    if (!confirm('Delete this delivery?')) return;

    try {
      const res = await fetch(`/api/admin/deliveries/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!res.ok) throw new Error();

      toast.success('Deleted');
      fetchData();
    } catch {
      toast.error('Delete failed');
    }
  };

  /* =======================================================
     QUICK STATUS TRANSITION
  ======================================================= */
  const handleQuickStatusChange = async (id: string, newStatus: string) => {
    try {
      toast.loading(`Updating status to ${newStatus}...`, { id: `status-${id}` });
      const res = await fetch(`/api/admin/deliveries/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Delivery updated to ${newStatus}`, { id: `status-${id}` });
        setDeliveries((prev) =>
          prev.map((d) => (d.id === id ? { ...d, status: newStatus as any } : d))
        );
        if (selectedDrawerDelivery?.id === id) {
          setSelectedDrawerDelivery((prev: any) => ({ ...prev, status: newStatus }));
        }
      } else {
        toast.error(data.message || 'Status update failed', { id: `status-${id}` });
      }
    } catch {
      toast.error('Network error updating status', { id: `status-${id}` });
    }
  };

  /* =======================================================
     FILTERED & STATS
  ======================================================= */
  const filtered = useMemo(() => {
    return deliveries.filter((d) => {
      const term = search.toLowerCase();

      return (
        d.trackingNumber?.toLowerCase().includes(term) ||
        d.riderName?.toLowerCase().includes(term) ||
        d.deliveryAddress?.toLowerCase().includes(term)
      );
    });
  }, [deliveries, search]);

  const stats = useMemo(() => {
    return {
      total: deliveries.length,
      active: deliveries.filter((x) => x.status === 'INPROGRESS').length,
      pending: deliveries.filter((x) => x.status === 'PENDING').length,
      done: deliveries.filter((x) => x.status === 'DELIVERED').length,
    };
  }, [deliveries]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-10 space-y-8 font-sans transition-colors">
      <Toaster position="bottom-center" />

      {/* HERO */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
        <div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-indigo-950 dark:text-white tracking-tight">
            VelocityHub
          </h1>
          <p className="uppercase tracking-[0.35em] text-xs text-slate-400 font-bold mt-2">
            Logistics & Hybrid Delivery Operations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowExternalRiderModal(true)}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-600/20 flex items-center gap-2 transition"
          >
            <BoltIcon className="h-5 w-5" />
            Request External Rider
          </button>

          <button
            onClick={() => {
              setEditing(null);
              navigate(`/admin/${effectiveSlug}/deliveries-dispatch`);
            }}
            className="px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 transition"
          >
            <PlusCircleIcon className="h-5 w-5" />
            New Fleet Dispatch
          </button>

          <button
            onClick={() => setShowSettingsModal(true)}
            className="p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition flex items-center justify-center border border-slate-200 dark:border-slate-700 shadow-sm"
            title="Configure Logistics & Ghuba Rider Settings"
          >
            <Cog6ToothIcon className="h-5 w-5 text-slate-600 dark:text-slate-300" />
          </button>
        </div>
      </div>

      {/* GHUBA RIDER RADAR BANNER */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 text-white p-6 shadow-xl border border-emerald-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative flex items-center justify-center">
            <span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-black text-[10px] uppercase tracking-wider border border-emerald-500/30">
                Live Ghuba Rider Radar
              </span>
              <span className="text-xs text-slate-400">
                Regional On-Demand Network
              </span>
            </div>
            <h3 className="text-lg font-black tracking-tight mt-1 flex items-center gap-2">
              <span>{nearbyRidersData ? nearbyRidersData.count : '—'} Verified Ghuba Riders Online Nearby</span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Average pickup response: <span className="font-bold text-emerald-400">~3 mins</span> • Base delivery fee: <span className="font-bold text-emerald-400">from KES 200</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          {nearbyRidersData && nearbyRidersData.riders?.length > 0 && (
            <button
              onClick={() => setShowRidersListModal(true)}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition border border-white/10"
            >
              View Active Couriers ({nearbyRidersData.riders.length})
            </button>
          )}

          <button
            onClick={() => {
              setSelectedPrefillDelivery(null);
              setShowExternalRiderModal(true);
            }}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 transition"
          >
            <BoltIcon className="w-4 h-4" />
            Broadcast Delivery
          </button>
        </div>
      </div>

      {/* VIEW TOGGLE */}
      <div className="flex items-center gap-2 p-1.5 bg-slate-200/80 rounded-2xl w-fit">
        <button
          onClick={() => setViewMode('FLEET')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 ${
            viewMode === 'FLEET'
              ? 'bg-white dark:bg-slate-900 text-indigo-950 dark:text-white shadow-md'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <TruckIcon className="w-4 h-4" />
          Store Fleet Deliveries ({deliveries.length})
        </button>

        <button
          onClick={() => setViewMode('SERVICE_DISPATCH')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 ${
            viewMode === 'SERVICE_DISPATCH'
              ? 'bg-cyan-600 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ArchiveBoxIcon className="w-4 h-4" />
          Garment &amp; Service Dispatch ({serviceTickets.length})
        </button>

        <button
          onClick={() => setViewMode('MARKETPLACE')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 ${
            viewMode === 'MARKETPLACE'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <UserGroupIcon className="w-4 h-4" />
          External Rider Network ({marketplaceRequests.length})
        </button>
      </div>

      {/* GARMENT & SERVICE JOB CARD DISPATCH VIEW */}
      {viewMode === 'SERVICE_DISPATCH' && (
        <div className="bg-white dark:bg-slate-900 rounded-[2rem] shadow-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Garment &amp; Service Tickets Ready for Dispatch
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assign a rider to create a tracked delivery and automatically move the ticket to DISPATCHED.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchData}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Refresh Queue
            </button>
          </div>
          {serviceTickets.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500 dark:text-slate-400">
              No tickets currently in READY_FOR_COLLECTION or DISPATCHED.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {serviceTickets.map((jc: any) => {
                const selectedRiderId = ticketRiderMap[jc.id] || '';
                const deliveryAddress = ticketAddressMap[jc.id] || '';
                const isDispatched = jc.stage === 'DISPATCHED';
                return (
                  <div
                    key={jc.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
                          #{jc.jobNumber}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{jc.customerName}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{jc.customerPhone}</p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          isDispatched
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        }`}
                      >
                        {jc.stage.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
                      <span>Amount: <strong>KES {Number(jc.finalAmount || 0).toLocaleString()}</strong></span>
                      {jc.servicePayload?.rackLocation && (
                        <span className="px-2 py-0.5 rounded bg-cyan-100 dark:bg-cyan-900/40 text-cyan-800 dark:text-cyan-300 text-[10px] font-semibold">
                          Rack {jc.servicePayload.rackLocation}
                        </span>
                      )}
                    </div>
                    {!isDispatched ? (
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <input
                          type="text"
                          placeholder="Customer delivery address..."
                          value={deliveryAddress}
                          onChange={(e) => setTicketAddressMap((prev) => ({ ...prev, [jc.id]: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedRiderId}
                            onChange={(e) => setTicketRiderMap((prev) => ({ ...prev, [jc.id]: e.target.value }))}
                            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          >
                            <option value="">-- Select Store Rider (Optional) --</option>
                            {riders.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={dispatchingTicketId === jc.id}
                            onClick={async () => {
                              setDispatchingTicketId(jc.id);
                              try {
                                const delRes = await fetch('/api/admin/deliveries', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    companyId,
                                    riderId: selectedRiderId || null,
                                    pickupAddress: 'Store Front / Garment Rack',
                                    deliveryAddress: deliveryAddress.trim() || 'Customer Doorstep',
                                    customerName: jc.customerName,
                                    customerContact: jc.customerPhone,
                                    packageDescription: `Dry Cleaning Ticket #${jc.jobNumber}`,
                                    packageValue: Number(jc.finalAmount || 0),
                                    notes: `jobCardId:${jc.id}`,
                                  }),
                                });
                                if (!delRes.ok) {
                                  const errJson = await delRes.json().catch(() => ({}));
                                  throw new Error(errJson.message || 'Failed to create delivery');
                                }
                                await fetch('/api/services/jobcards', {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    companyId,
                                    id: jc.id,
                                    stage: 'DISPATCHED',
                                  }),
                                });
                                toast.success(`Ticket #${jc.jobNumber} dispatched!`);
                                await fetchData();
                              } catch (err: any) {
                                toast.error(err.message || 'Dispatch failed');
                              } finally {
                                setDispatchingTicketId(null);
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {dispatchingTicketId === jc.id ? 'Dispatching...' : 'Assign & Dispatch'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                        <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                          In transit with courier
                        </span>
                        <button
                          type="button"
                          disabled={dispatchingTicketId === jc.id}
                          onClick={async () => {
                            setDispatchingTicketId(jc.id);
                            try {
                              await fetch('/api/services/jobcards', {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ companyId, id: jc.id, stage: 'DELIVERED' }),
                              });
                              toast.success(`Ticket #${jc.jobNumber} marked DELIVERED`);
                              await fetchData();
                            } finally {
                              setDispatchingTicketId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Mark Delivered
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FLEET VIEW */}
      {viewMode === 'FLEET' && (
        <div className="space-y-8">
          {/* STATS */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <SummaryCard
              title="Total Fleet"
              value={stats.total}
              icon={ArchiveBoxIcon}
              color="bg-indigo-950"
            />
            <SummaryCard
              title="In Progress"
              value={stats.active}
              icon={TruckIcon}
              color="bg-blue-600"
            />
            <SummaryCard
              title="Pending"
              value={stats.pending}
              icon={ClockIcon}
              color="bg-amber-500"
            />
            <SummaryCard
              title="Delivered"
              value={stats.done}
              icon={ClipboardDocumentCheckIcon}
              color="bg-emerald-600"
            />
          </div>

          {/* TABLE */}
          <div className="bg-white rounded-[2rem] shadow-xl overflow-hidden">
            {/* Top Bar */}
            <div className="p-6 border-b flex flex-col lg:flex-row gap-4 justify-between">
              <div className="relative w-full lg:w-96">
                <MagnifyingGlassIcon className="h-5 w-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  placeholder="Search tracking / rider / destination"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-2xl bg-slate-50 pl-12 pr-4 py-4 text-xs font-semibold"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {['ALL', 'PENDING', 'INPROGRESS', 'DELIVERED', 'CANCELLED'].map((x) => (
                  <button
                    key={x}
                    onClick={() => setFilter(x)}
                    className={`px-4 py-3 rounded-xl text-xs font-black tracking-widest ${
                      filter === x
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {x}
                  </button>
                ))}
              </div>
            </div>

            {/* Body */}
            {isLoading ? (
              <div className="p-20 flex flex-col items-center">
                <ArrowPathIcon className="h-10 w-10 animate-spin text-indigo-600" />
                <p className="mt-3 text-sm font-bold text-slate-400">
                  Loading deliveries...
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 text-left">
                    <tr>
                      <th className="px-6 py-4 text-xs">Tracking</th>
                      <th className="px-6 py-4 text-xs">Status</th>
                      <th className="px-6 py-4 text-xs">Route</th>
                      <th className="px-6 py-4 text-xs">Internal Driver</th>
                      <th className="px-6 py-4 text-xs">Fee</th>
                      <th className="px-6 py-4 text-xs">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map((row) => (
                      <tr key={row.id} className="border-t hover:bg-slate-50 transition">
                        <td className="px-6 py-5">
                          <button
                            onClick={() => setSelectedDrawerDelivery(row)}
                            className="font-mono font-black text-indigo-950 hover:text-indigo-600 transition flex items-center gap-1.5 text-xs group"
                            title="View Waybill & Details"
                          >
                            <span>#{row.trackingNumber}</span>
                            <EyeIcon className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600" />
                          </button>
                        </td>

                        <td className="px-6 py-5">
                          <div className="flex flex-col gap-1.5">
                            <span
                              className={`px-3 py-1 rounded-full border text-[11px] font-black w-fit ${statusColor(
                                row.status
                              )}`}
                            >
                              {statusLabel(row.status)}
                            </span>

                            <select
                              value={row.status}
                              onChange={(e) => handleQuickStatusChange(row.id, e.target.value)}
                              className="text-[10px] font-bold bg-slate-100 hover:bg-slate-200 border-0 rounded-lg py-1 px-1.5 text-slate-700 cursor-pointer focus:ring-1 focus:ring-indigo-500 w-fit"
                              title="Advance status"
                            >
                              <option value="PENDING">Pending</option>
                              <option value="INPROGRESS">In Progress</option>
                              <option value="DELIVERED">Delivered</option>
                              <option value="CANCELLED">Cancelled</option>
                            </select>
                          </div>
                        </td>

                        <td className="px-6 py-5">
                          <div className="space-y-1">
                            <div className="text-xs text-slate-400 flex gap-2">
                              <MapPinIcon className="h-4 w-4 shrink-0" />
                              <span className="truncate max-w-xs">{row.pickupAddress}</span>
                            </div>
                            <div className="font-bold text-sm flex gap-2">
                              <TruckIcon className="h-4 w-4 text-indigo-600 shrink-0" />
                              <span className="truncate max-w-xs">{row.deliveryAddress}</span>
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-5">
                          <p className="font-semibold text-xs text-slate-800">
                            {row.riderName || 'Unassigned'}
                          </p>
                          {(!row.riderName || row.riderName === 'Unassigned' || row.status === 'PENDING') && (
                            <button
                              onClick={() => {
                                setSelectedPrefillDelivery(row);
                                setShowExternalRiderModal(true);
                              }}
                              className="mt-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-sm transition"
                              title="Broadcast this delivery to nearby Ghuba riders"
                            >
                              <BoltIcon className="w-3 h-3" />
                              Send to Ghuba Rider
                            </button>
                          )}
                        </td>

                        <td className="px-6 py-5 font-black text-emerald-600 text-xs">
                          KES {row.deliveryFee || 0}
                        </td>

                        <td className="px-6 py-5">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setSelectedDrawerDelivery(row)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                              title="View Details & Shipping Slip"
                            >
                              <EyeIcon className="h-4 w-4" />
                            </button>

                            <button
                              onClick={() => {
                                setEditing(row);
                                setShowModal(true);
                              }}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200"
                              title="Edit Route"
                            >
                              <PencilSquareIcon className="h-4 w-4 text-indigo-600" />
                            </button>

                            <button
                              onClick={() => deleteDelivery(row.id)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200"
                              title="Delete Delivery"
                            >
                              <TrashIcon className="h-4 w-4 text-red-500" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {!filtered.length && (
                      <tr>
                        <td
                          colSpan={6}
                          className="text-center py-16 text-slate-400 font-semibold"
                        >
                          No fleet deliveries found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MARKETPLACE VIEW */}
      {viewMode === 'MARKETPLACE' && (
        <div className="space-y-8">
          {/* STATS */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <SummaryCard
              title="Total Requests"
              value={marketplaceRequests.length}
              icon={ArchiveBoxIcon}
              color="bg-emerald-950"
            />
            <SummaryCard
              title="Searching / Bidding"
              value={
                marketplaceRequests.filter(
                  (x) =>
                    x.status === 'SEARCHING_FOR_RIDER' ||
                    x.status === 'OFFERED' ||
                    x.status === 'BIDDING'
                ).length
              }
              icon={ClockIcon}
              color="bg-amber-500"
            />
            <SummaryCard
              title="Assigned / Transit"
              value={
                marketplaceRequests.filter(
                  (x) =>
                    x.status === 'RIDER_ASSIGNED' ||
                    x.status === 'IN_TRANSIT' ||
                    x.status === 'RIDER_EN_ROUTE_TO_PICKUP'
                ).length
              }
              icon={TruckIcon}
              color="bg-blue-600"
            />
            <SummaryCard
              title="Delivered"
              value={
                marketplaceRequests.filter((x) => x.status === 'DELIVERED').length
              }
              icon={ClipboardDocumentCheckIcon}
              color="bg-emerald-600"
            />
          </div>

          {/* TABLE */}
          <div className="bg-white rounded-[2rem] shadow-xl overflow-hidden">
            <div className="p-6 border-b flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-indigo-950">On-Demand Rider Requests</h3>
                <p className="text-xs text-slate-400">Broadcasted to independent riders in your area</p>
              </div>
              <button
                onClick={() => fetchData()}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowPathIcon className="w-4 h-4" /> Refresh
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 text-left">
                  <tr>
                    <th className="px-6 py-4 text-xs">Request ID</th>
                    <th className="px-6 py-4 text-xs">Status</th>
                    <th className="px-6 py-4 text-xs">Pickup / Destination</th>
                    <th className="px-6 py-4 text-xs">Assigned Rider</th>
                    <th className="px-6 py-4 text-xs">Offered Fee</th>
                    <th className="px-6 py-4 text-xs">Incoming Bids</th>
                    <th className="px-6 py-4 text-xs">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {marketplaceRequests.map((req) => (
                    <tr key={req.id} className="border-t hover:bg-slate-50">
                      <td className="px-6 py-5 font-black text-indigo-950 text-xs">
                        #{req.id.slice(-6).toUpperCase()}
                      </td>

                      <td className="px-6 py-5">
                        <span
                          className={`px-3 py-1.5 rounded-full border text-[11px] font-black uppercase ${
                            req.status === 'DELIVERED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : req.status === 'CANCELLED'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : req.status === 'RIDER_ASSIGNED' || req.status === 'IN_TRANSIT'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {req.status?.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="px-6 py-5">
                        <div className="space-y-1 text-xs">
                          <p className="text-slate-500 truncate max-w-xs">
                            From: {req.pickupAddress}
                          </p>
                          <p className="font-bold text-slate-800 truncate max-w-xs">
                            To: {req.dropoffAddress}
                          </p>
                        </div>
                      </td>

                      <td className="px-6 py-5">
                        {req.assignment?.rider ? (
                          <div className="text-xs">
                            <p className="font-bold text-slate-900">{req.assignment.rider.fullName}</p>
                            <p className="text-slate-500">{req.assignment.rider.phone}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Searching nearby...</span>
                        )}
                      </td>

                      <td className="px-6 py-5 font-black text-emerald-600 text-xs">
                        KES {req.offeredFee?.toLocaleString()}
                        {req.allowBidding && (
                          <span className="block text-[10px] text-indigo-500 font-semibold">Bidding open</span>
                        )}
                      </td>

                      <td className="px-6 py-5">
                        {req.bids && req.bids.length > 0 ? (
                          <button
                            onClick={() => setSelectedRequestBids(req)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1.5 transition"
                          >
                            <EyeIcon className="w-3.5 h-3.5" />
                            {req.bids.length} Bid{req.bids.length > 1 ? 's' : ''} Received
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">0 bids</span>
                        )}
                      </td>

                      <td className="px-6 py-5">
                        {req.status === 'SEARCHING_FOR_RIDER' ||
                        req.status === 'OFFERED' ||
                        req.status === 'BIDDING' ? (
                          <button
                            onClick={() => handleCancelRequest(req.id)}
                            className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold transition"
                            title="Cancel Request"
                          >
                            <XMarkIcon className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}

                  {!marketplaceRequests.length && (
                    <tr>
                      <td
                        colSpan={7}
                        className="text-center py-16 text-slate-400 font-semibold"
                      >
                        No external rider requests yet. Click "Request External Rider" to broadcast an order.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Review Incoming Bids */}
      {selectedRequestBids && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-black text-lg text-slate-900">Rider Bids for Order</h3>
                <p className="text-xs text-slate-500">
                  Offered: KES {selectedRequestBids.offeredFee?.toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedRequestBids(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="divide-y text-xs max-h-80 overflow-y-auto">
              {selectedRequestBids.bids?.map((bid: any) => (
                <div key={bid.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-800 text-sm">{bid.rider?.fullName || 'Rider'}</p>
                    <p className="text-slate-500">
                      ETA: {bid.estimatedMinutes || 20} mins • Rating: 5.0
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-black text-emerald-600 text-sm">
                      KES {bid.proposedFee?.toLocaleString()}
                    </span>
                    <button
                      onClick={() => handleAcceptBid(selectedRequestBids.id, bid.id)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition flex items-center gap-1 shadow-md shadow-emerald-600/20"
                    >
                      <CheckCircleIcon className="w-4 h-4" /> Accept
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      <DeliveryModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditing(null);
        }}
        riders={riders}
        orders={orders}
        delivery={editing}
        onSave={saveDelivery}
        isSubmitting={isSubmitting}
      />

      <RequestExternalRiderModal
        isOpen={showExternalRiderModal}
        onClose={() => {
          setShowExternalRiderModal(false);
          setSelectedPrefillDelivery(null);
        }}
        orders={orders}
        companyId={companyId}
        onSuccess={fetchData}
        prefillDelivery={selectedPrefillDelivery}
      />

      {/* DELIVERY DETAILS DRAWER & PRINTABLE WAYBILL */}
      <DeliveryDetailsDrawer
        isOpen={!!selectedDrawerDelivery}
        onClose={() => setSelectedDrawerDelivery(null)}
        delivery={selectedDrawerDelivery}
        onQuickStatusChange={handleQuickStatusChange}
        onRefresh={fetchData}
      />

      {/* ACTIVE GHUBA COURIERS RADAR MODAL */}
      {showRidersListModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-black text-lg text-slate-900 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Active Ghuba Couriers Nearby
                </h3>
                <p className="text-xs text-slate-500">
                  Approved, online, and ready for dispatch in your area
                </p>
              </div>
              <button
                onClick={() => setShowRidersListModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="divide-y text-xs max-h-80 overflow-y-auto">
              {nearbyRidersData?.riders?.map((r: any) => (
                <div key={r.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center font-bold text-indigo-700">
                      {r.name?.slice(0, 2).toUpperCase() || 'RD'}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-sm">{r.name}</p>
                      <p className="text-slate-500 text-[11px]">
                        {r.riderType} • {r.operatingArea} • ⭐ {r.rating || 5.0}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                      {r.distanceKm > 0 ? `${r.distanceKm} km away` : 'Online'}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {r.totalDeliveries || 0} completed
                    </p>
                  </div>
                </div>
              ))}

              {(!nearbyRidersData?.riders || nearbyRidersData.riders.length === 0) && (
                <div className="py-8 text-center text-slate-400">
                  No online riders detected in this radius right now.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STORE LOGISTICS CONFIGURATION MODAL */}
      <StoreDeliverySettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        companyId={companyId}
      />
    </div>
  );
}