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
  Cog6ToothIcon,
} from '@heroicons/react/24/outline';
import SummaryCard from './SummaryCard';
import DeliveryModal from './DeliveryModal';
import RequestExternalRiderModal from '@/components/admin/deliveries/RequestExternalRiderModal';
import DeliveryDetailsDrawer from '@/components/admin/deliveries/DeliveryDetailsDrawer';
import StoreDeliverySettingsModal from '@/components/admin/deliveries/StoreDeliverySettingsModal';
import ShipmentPanel from '@/components/admin/deliveries/ShipmentPanel';
import { bucketOf } from '@/lib/logistics/deliveryStatusGroups';
import { money, statusLabel, statusTone as statusColor } from '@/lib/logistics/shipmentView';

const VALID_NEXT: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ON_HOLD', 'CANCELLED'],
  SCHEDULED: ['ON_HOLD', 'CANCELLED'],
  DRIVER_ASSIGNED: ['PICKED_UP', 'CANCELLED'],
  ASSIGNED: ['INPROGRESS', 'CANCELLED'],
  DRIVER_EN_ROUTE_TO_PICKUP: ['PICKED_UP', 'CANCELLED'],
  ARRIVED_AT_PICKUP: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['INPROGRESS', 'OUT_FOR_DELIVERY'],
  INPROGRESS: ['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_DELIVERY'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_DELIVERY'],
  ARRIVED_AT_DESTINATION: ['DELIVERED', 'FAILED_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED_DELIVERY'],
  FAILED_DELIVERY: ['RESCHEDULED', 'RETURNED', 'CANCELLED'],
  ON_HOLD: ['CONFIRMED', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
};
const FILTERS = [
  { id: 'ALL', name: 'All' },
  { id: 'awaiting_assignment', name: 'To arrange' },
  { id: 'awaiting_pickup', name: 'To collect' },
  { id: 'in_transit', name: 'On the way' },
  { id: 'delivered', name: 'Delivered' },
  { id: 'failed', name: 'Failed' },
  { id: 'cancelled', name: 'Cancelled' },
];

type DeliveryStatus = string;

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

/** The steps a quick change may offer, so that no choice is refused afterwards. */
const nextSteps = (status: string) =>
  (VALID_NEXT[status] || []).filter((x) => x !== status);

interface DeliveriesClientProps {
  companyId: string;
  canManage?: boolean;
  currency?: string;
}

export default function DeliveriesClient({ companyId, canManage = true, currency = 'KES' }: DeliveriesClientProps) {
  const [openShipment, setOpenShipment] = useState<string | null>(null);
  // A logistics booking has its own panel, with its price, messages and payment.
  const openDelivery = (row: any) => (row.serviceType ? setOpenShipment(row.id) : setSelectedDrawerDelivery(row));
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedRequestBids) setSelectedRequestBids(null);
        if (showRidersListModal) setShowRidersListModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedRequestBids, showRidersListModal]);

  const fetchData = useCallback(async () => {
    if (!companyId) return;

    setIsLoading(true);

    try {
      const query = new URLSearchParams({
        companyId,
        ...(filter !== 'ALL' && { bucket: filter }),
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
    } catch {
      toast.error('Failed to sync deliveries.');
    } finally {
      setIsLoading(false);
    }
  }, [companyId, effectiveSlug, filter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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
        // Silent background refresh
      }
    }, 12000);

    return () => clearInterval(interval);
  }, [viewMode, companyId]);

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
        const problem = await res.json().catch(() => ({}));
        throw new Error(problem.message || 'Could not save dispatch.');
      }

      toast.success(editing ? 'Delivery updated' : 'Dispatch created');

      setShowModal(false);
      setEditing(null);
      fetchData();
    } catch (e: any) {
      toast.error(e?.message || 'Could not save dispatch.');
    } finally {
      setIsSubmitting(false);
    }
  };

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

  const deleteDelivery = async (id: string) => {
    if (!confirm('Delete this delivery?')) return;

    try {
      const res = await fetch(`/api/admin/deliveries/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Delete failed');

      toast.success('Deleted');
      fetchData();
    } catch (e: any) {
      toast.error(e?.message || 'Delete failed');
    }
  };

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
          prev.map((d) => (d.id === id ? { ...d, status: newStatus as DeliveryStatus } : d))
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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return deliveries;
    return deliveries.filter((d) => {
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
      active: deliveries.filter((x) => bucketOf(x.status) === 'in_transit').length,
      pending: deliveries.filter((x) => ['awaiting_assignment', 'awaiting_pickup'].includes(bucketOf(x.status))).length,
      done: deliveries.filter((x) => bucketOf(x.status) === 'delivered').length,
    };
  }, [deliveries]);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-4 sm:p-6 lg:p-8 space-y-6 transition-colors">
      <Toaster position="bottom-center" />

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              <span className="uppercase tracking-widest text-[11px] text-indigo-600 dark:text-indigo-400 font-extrabold">
                Logistics &amp; Hybrid Delivery Operations
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-zinc-900 dark:text-white tracking-tight mt-1">
              Deliveries
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setShowExternalRiderModal(true)}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <BoltIcon className="h-4 w-4 stroke-[2.2]" />
              <span>Request External Rider</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditing(null);
                navigate(`/admin/${effectiveSlug}/deliveries-dispatch`);
              }}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <PlusCircleIcon className="h-4 w-4 stroke-[2.2]" />
              <span>New Fleet Dispatch</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="p-2.5 rounded-xl bg-white hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold transition flex items-center justify-center border border-zinc-200 dark:border-zinc-800 cursor-pointer"
              title="Configure Logistics & Rider Settings"
              aria-label="Configure Logistics & Rider Settings"
            >
              <Cog6ToothIcon className="h-5 w-5 text-zinc-600 dark:text-zinc-300" />
            </button>
          </div>
        </div>

        {/* Live Ghuba Rider Radar Strip */}
        <div className="rounded-3xl bg-zinc-900 dark:bg-zinc-900/90 text-white p-5 sm:p-6 border border-zinc-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative flex items-center justify-center mt-1 sm:mt-0 shrink-0">
              <span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-mono font-extrabold text-[10px] uppercase tracking-wider border border-emerald-500/30">
                  Live Ghuba Rider Radar
                </span>
                <span className="text-xs text-zinc-400">
                  Regional On-Demand Network
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight mt-1 font-mono tabular-nums">
                {nearbyRidersData ? nearbyRidersData.count : '—'} Verified Ghuba Riders Online Nearby
              </h2>
              <p className="text-xs text-zinc-300 mt-0.5">
                Avg pickup: <span className="font-bold text-emerald-400 font-mono">~3 mins</span> • Base fee: <span className="font-bold text-emerald-400 font-mono">from KES 200</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto">
            {nearbyRidersData && nearbyRidersData.riders?.length > 0 && (
              <button
                type="button"
                onClick={() => setShowRidersListModal(true)}
                className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs transition border border-zinc-700 cursor-pointer"
              >
                Active Couriers ({nearbyRidersData.riders.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedPrefillDelivery(null);
                setShowExternalRiderModal(true);
              }}
              className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <BoltIcon className="w-4 h-4 stroke-[2.2]" />
              <span>Broadcast Delivery</span>
            </button>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1.5 p-1.5 bg-zinc-200/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full sm:w-fit overflow-x-auto">
          <button
            type="button"
            onClick={() => setViewMode('FLEET')}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 shrink-0 cursor-pointer ${
              viewMode === 'FLEET'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white border border-zinc-200/80 dark:border-zinc-800'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <TruckIcon className="w-4 h-4" />
            <span>Store Fleet ({deliveries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('SERVICE_DISPATCH')}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 shrink-0 cursor-pointer ${
              viewMode === 'SERVICE_DISPATCH'
                ? 'bg-cyan-600 text-white'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <ArchiveBoxIcon className="w-4 h-4" />
            <span>Service Dispatch ({serviceTickets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('MARKETPLACE')}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 shrink-0 cursor-pointer ${
              viewMode === 'MARKETPLACE'
                ? 'bg-emerald-600 text-white'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <UserGroupIcon className="w-4 h-4" />
            <span>External Network ({marketplaceRequests.length})</span>
          </button>
        </div>

        {/* SERVICE DISPATCH VIEW */}
        {viewMode === 'SERVICE_DISPATCH' && (
          <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white">
                  Garment &amp; Service Tickets Ready for Dispatch
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Assign a rider to create a tracked delivery and move the ticket to DISPATCHED.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchData}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-xs font-bold transition cursor-pointer"
              >
                Refresh Queue
              </button>
            </div>

            {serviceTickets.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl text-xs text-zinc-500 dark:text-zinc-400">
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
                      className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
                            #{jc.jobNumber}
                          </span>
                          <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                            {jc.customerName}
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                            {jc.customerPhone}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                            isDispatched
                              ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/25'
                              : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/25'
                          }`}
                        >
                          {String(jc.stage || '').replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="text-xs text-zinc-600 dark:text-zinc-300 flex items-center justify-between">
                        <span>
                          Amount:{' '}
                          <strong className="font-mono tabular-nums">
                            KES {Number(jc.finalAmount || 0).toLocaleString()}
                          </strong>
                        </span>
                        {jc.servicePayload?.rackLocation && (
                          <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-200/80 dark:border-cyan-500/25 text-[10px] font-bold">
                            Rack {jc.servicePayload.rackLocation}
                          </span>
                        )}
                      </div>

                      {!isDispatched ? (
                        <div className="space-y-2 pt-2.5 border-t border-zinc-200 dark:border-zinc-800">
                          <input
                            type="text"
                            placeholder="Customer delivery address..."
                            value={deliveryAddress}
                            onChange={(e) =>
                              setTicketAddressMap((prev) => ({ ...prev, [jc.id]: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white outline-none focus:border-cyan-500"
                          />
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <select
                              value={selectedRiderId}
                              onChange={(e) =>
                                setTicketRiderMap((prev) => ({ ...prev, [jc.id]: e.target.value }))
                              }
                              className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-cyan-500"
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
                              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold disabled:opacity-50 transition cursor-pointer shrink-0"
                            >
                              {dispatchingTicketId === jc.id ? 'Dispatching...' : 'Assign & Dispatch'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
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
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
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
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
              <SummaryCard
                title="Shown"
                value={stats.total}
                icon={ArchiveBoxIcon}
                color="bg-indigo-600 dark:bg-indigo-500"
              />
              <SummaryCard
                title="In Progress"
                value={stats.active}
                icon={TruckIcon}
                color="bg-sky-600 dark:bg-sky-500"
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
                color="bg-emerald-600 dark:bg-emerald-500"
              />
            </div>

            <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row gap-4 justify-between">
                <div className="relative w-full lg:w-96">
                  <MagnifyingGlassIcon className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    placeholder="Search tracking, rider, or destination..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 pl-10 pr-4 py-2.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white outline-none transition"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {FILTERS.map(({ id: x, name }) => (
                    <button
                      key={x}
                      type="button"
                      onClick={() => setFilter(x)}
                      className={`px-3.5 py-2 rounded-xl text-[11px] font-extrabold tracking-wider transition cursor-pointer ${
                        filter === x
                          ? 'bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950'
                          : 'bg-zinc-100 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading ? (
                <div className="p-16 flex flex-col items-center justify-center">
                  <ArrowPathIcon className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                  <p className="mt-3 text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    Loading deliveries...
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-zinc-50 dark:bg-zinc-950/80 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <tr>
                        <th className="px-5 py-3.5">Tracking</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5">Route</th>
                        <th className="px-5 py-3.5">Internal Driver</th>
                        <th className="px-5 py-3.5">Fee</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                      {filtered.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/50 transition"
                        >
                          <td className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => openDelivery(row)}
                              className="font-mono font-extrabold text-zinc-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition flex items-center gap-1.5 group cursor-pointer"
                              title="View Waybill & Details"
                            >
                              <span>#{row.trackingNumber}</span>
                              <EyeIcon className="w-3.5 h-3.5 text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400" />
                            </button>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex flex-col gap-1.5">
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold w-fit ${statusColor(
                                  row.status
                                )}`}
                              >
                                {statusLabel(row.status)}
                              </span>

                              {canManage && !(row as any).serviceType && nextSteps(row.status).length > 0 && <select
                                value=""
                                aria-label="Change status"
                                onChange={(e) => e.target.value && handleQuickStatusChange(row.id, e.target.value)}
                                className="text-[10px] font-bold bg-zinc-100 dark:bg-zinc-950 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg py-1 px-2 text-zinc-700 dark:text-zinc-300 cursor-pointer w-fit outline-none"
                                title="Advance status"
                              >
                                <option value="">Change status</option>
                                {nextSteps(row.status).map((x) => <option key={x} value={x}>{statusLabel(x)}</option>)}
                              </select>}
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <div className="space-y-1">
                              <div className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                <span className="truncate max-w-xs">{row.pickupAddress}</span>
                              </div>
                              <div className="font-bold text-zinc-900 dark:text-white flex items-center gap-1.5">
                                <TruckIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                <span className="truncate max-w-xs">{row.deliveryAddress}</span>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                              {row.riderName || 'Unassigned'}
                            </p>
                            {canManage && bucketOf(row.status) === 'awaiting_assignment' && (!row.riderName ||
                              row.riderName === 'Unassigned' ||
                              row.status === 'PENDING') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPrefillDelivery(row);
                                  setShowExternalRiderModal(true);
                                }}
                                className="mt-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                                title="Broadcast this delivery to nearby Ghuba riders"
                              >
                                <BoltIcon className="w-3 h-3" />
                                <span>Send to Ghuba Rider</span>
                              </button>
                            )}
                          </td>

                          <td className="px-5 py-4 font-mono font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {money(row.deliveryFee, currency)}
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openDelivery(row)}
                                className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition cursor-pointer"
                                title="View Details & Shipping Slip"
                              >
                                <EyeIcon className="h-4 w-4" />
                              </button>

                              {canManage && !(row as any).serviceType && <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditing(row);
                                  setShowModal(true);
                                }}
                                className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-indigo-600 dark:text-indigo-400 transition cursor-pointer"
                                title="Edit Route"
                              >
                                <PencilSquareIcon className="h-4 w-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => deleteDelivery(row.id)}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                                title="Delete Delivery"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                              </>}
                            </div>
                          </td>
                        </tr>
                      ))}

                      {!filtered.length && (
                        <tr>
                          <td
                            colSpan={6}
                            className="text-center py-14 text-zinc-500 dark:text-zinc-400 font-semibold"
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
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
              <SummaryCard
                title="Total Requests"
                value={marketplaceRequests.length}
                icon={ArchiveBoxIcon}
                color="bg-emerald-600 dark:bg-emerald-500"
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
                color="bg-sky-600 dark:bg-sky-500"
              />
              <SummaryCard
                title="Delivered"
                value={
                  marketplaceRequests.filter((x) => x.status === 'DELIVERED').length
                }
                icon={ClipboardDocumentCheckIcon}
                color="bg-emerald-600 dark:bg-emerald-500"
              />
            </div>

            <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                    On-Demand Rider Requests
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Broadcasted to independent riders in your area
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchData()}
                  className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowPathIcon className="w-4 h-4" />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/80 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-5 py-3.5">Request ID</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Pickup / Destination</th>
                      <th className="px-5 py-3.5">Assigned Rider</th>
                      <th className="px-5 py-3.5">Offered Fee</th>
                      <th className="px-5 py-3.5">Bids</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                    {marketplaceRequests.map((req) => (
                      <tr
                        key={req.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/50 transition"
                      >
                        <td className="px-5 py-4 font-mono font-extrabold text-zinc-900 dark:text-white">
                          #{String(req.id || '').slice(-6).toUpperCase()}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold uppercase ${
                              req.status === 'DELIVERED'
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25'
                                : req.status === 'CANCELLED'
                                  ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/25'
                                  : req.status === 'RIDER_ASSIGNED' || req.status === 'IN_TRANSIT'
                                    ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-500/25'
                                    : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/25'
                            }`}
                          >
                            {String(req.status || '').replace(/_/g, ' ')}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <p className="text-zinc-500 dark:text-zinc-400 truncate max-w-xs">
                              From: {req.pickupAddress}
                            </p>
                            <p className="font-bold text-zinc-900 dark:text-white truncate max-w-xs">
                              To: {req.dropoffAddress}
                            </p>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          {req.assignment?.rider ? (
                            <div>
                              <p className="font-bold text-zinc-900 dark:text-white">
                                {req.assignment.rider.fullName}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400 font-mono">
                                {req.assignment.rider.phone}
                              </p>
                            </div>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-500 italic">
                              Searching nearby...
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 font-mono font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                          KES {Number(req.offeredFee || 0).toLocaleString()}
                          {req.allowBidding && (
                            <span className="block text-[10px] font-sans text-indigo-600 dark:text-indigo-400 font-semibold">
                              Bidding open
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          {req.bids && req.bids.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setSelectedRequestBids(req)}
                              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/25 font-bold flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <EyeIcon className="w-3.5 h-3.5" />
                              <span>
                                {req.bids.length} Bid{req.bids.length > 1 ? 's' : ''}
                              </span>
                            </button>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-500">0 bids</span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-right">
                          {req.status === 'SEARCHING_FOR_RIDER' ||
                          req.status === 'OFFERED' ||
                          req.status === 'BIDDING' ? (
                            <button
                              type="button"
                              onClick={() => handleCancelRequest(req.id)}
                              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                              title="Cancel Request"
                            >
                              <XMarkIcon className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {!marketplaceRequests.length && (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-center py-14 text-zinc-500 dark:text-zinc-400 font-semibold"
                        >
                          No external rider requests yet. Click &ldquo;Request External Rider&rdquo; to broadcast an order.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: Review Incoming Bids */}
      {selectedRequestBids && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRequestBids(null);
          }}
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-950 rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-zinc-900 dark:text-white">
                  Rider Bids for Order
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                  Offered: KES {Number(selectedRequestBids.offeredFee || 0).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequestBids(null)}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                aria-label="Close bids modal"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs max-h-80 overflow-y-auto">
              {selectedRequestBids.bids?.map((bid: any) => (
                <div
                  key={bid.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-bold text-zinc-900 dark:text-white text-sm">
                      {bid.rider?.fullName || 'Rider'}
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 font-mono">
                      ETA: {bid.estimatedMinutes || 20} mins • Rating: 5.0
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 text-sm">
                      KES {Number(bid.proposedFee || 0).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAcceptBid(selectedRequestBids.id, bid.id)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-extrabold transition flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircleIcon className="w-4 h-4" />
                      <span>Accept</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODALS & DRAWERS */}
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

      <ShipmentPanel shipmentId={openShipment} currency={currency} canManage={canManage} onClose={() => setOpenShipment(null)} onChanged={fetchData} />

      <DeliveryDetailsDrawer
        currency={currency}
        canManage={canManage}
        isOpen={!!selectedDrawerDelivery}
        onClose={() => setSelectedDrawerDelivery(null)}
        delivery={selectedDrawerDelivery}
        onQuickStatusChange={handleQuickStatusChange}
        onRefresh={fetchData}
      />

      {/* ACTIVE GHUBA COURIERS RADAR MODAL */}
      {showRidersListModal && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRidersListModal(false);
          }}
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-950 rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-zinc-900 dark:text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Active Ghuba Couriers Nearby</span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Approved, online, and ready for dispatch in your area
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRidersListModal(false)}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                aria-label="Close couriers modal"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs max-h-80 overflow-y-auto">
              {nearbyRidersData?.riders?.map((r: any) => (
                <div
                  key={r.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/25 flex items-center justify-center font-bold text-indigo-700 dark:text-indigo-400 shrink-0">
                      {r.name?.slice(0, 2).toUpperCase() || 'RD'}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-zinc-900 dark:text-white text-sm truncate">
                        {r.name}
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400 text-[11px] truncate">
                        {r.riderType} • {r.operatingArea} • {r.rating || 5.0}★
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-[10px] border border-emerald-200 dark:border-emerald-500/25">
                      {r.distanceKm > 0 ? `${r.distanceKm} km away` : 'Online'}
                    </span>
                    <p className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mt-0.5">
                      {r.totalDeliveries || 0} completed
                    </p>
                  </div>
                </div>
              ))}

              {(!nearbyRidersData?.riders || nearbyRidersData.riders.length === 0) && (
                <div className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                  No online riders detected in this radius right now.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <StoreDeliverySettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        companyId={companyId}
      />
    </div>
  );
}