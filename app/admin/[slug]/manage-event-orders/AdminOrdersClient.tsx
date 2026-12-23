"use client";

import ModalPortal from "@/components/admin/events/ModalPortal";
import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { eventDate, eventTime, money } from '@/lib/events/format';
import {
  ShoppingBagIcon,
  MagnifyingGlassIcon,
  EyeIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';


const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";;//process.env.NEXT_PUBLIC_API_URL || "/api";


// Define the types (important for clarity, matching the server component)
type Order = {
  id: string;
  currency?: string;
  checkoutReference?: string | null;
  collectedBy?: string | null;
  needsAttention?: string | null;
  refundRequestedAt?: string | null;
  refundReason?: string | null;
  refundedAt?: string | null;
  refundedBy?: string | null;
  statusReason?: string | null;
  cashierName?: string | null;
  messages?: { event: string; status: string; channel?: string; at: string }[];
  eventId: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  totalPrice: number;
  status: 'COMPLETED' | 'PENDING' | 'REFUNDED' | 'CANCELLED' | string;
  createdAt: string;
  paymentMethod?: string;
  paymentTransactionId?: string | null;
  items?: any[]; // For modal details
};

// Framer Motion variants (unchanged)
const sectionVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: "easeOut" },
  },
};

const tableRowVariants = {
  hidden: { opacity: 0, x: -20 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.4, ease: "easeOut" },
  },
};

// Component now accepts initial data from the Server Component
interface AdminOrdersClientProps {
  adminSlug: string;
  initialOrders: Order[]; // Initial data passed from server
}

export default function AdminOrdersClient({ adminSlug, initialOrders }: AdminOrdersClientProps) {
  // allData holds the master list (for filtering/refreshing against)
  const [allData, setAllData] = useState<Order[]>(initialOrders); 
  // orders holds the currently displayed (filtered/searched) list
  const [orders, setOrders] = useState<Order[]>(initialOrders); 

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  // Alerts about an order open it.
  const linkedOrder = useSearchParams()?.get('orderId') || '';
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(initialOrders.find((o) => o.id === linkedOrder) || null);
  const [isLoading, setIsLoading] = useState(false); // Initial data is already here
  const [error, setError] = useState<string | null>(null);

  // --- Core Client-Side Filtering Logic (Immediate UI update) ---
  const filterAndSearchOrders = useCallback(() => {
    let filtered = allData;

    // 1. Filter by Status
    if (filterStatus === 'NEEDS_DECISION') {
      filtered = filtered.filter(order => order.needsAttention || (order.refundRequestedAt && order.status === 'COMPLETED'));
    } else if (filterStatus) {
      filtered = filtered.filter(order => order.status === filterStatus);
    }

    // 2. Search by Term
    if (searchTerm) {
      const lowerSearchTerm = searchTerm.toLowerCase();
      filtered = filtered.filter(order =>
        order.id.toLowerCase().includes(lowerSearchTerm) ||
        order.checkoutReference?.toLowerCase().includes(lowerSearchTerm) ||
        order.paymentTransactionId?.toLowerCase().includes(lowerSearchTerm) ||
        order.customerName?.toLowerCase().includes(lowerSearchTerm) ||
        order.customerEmail?.toLowerCase().includes(lowerSearchTerm)
      );
    }

    setOrders(filtered);
  }, [allData, filterStatus, searchTerm]);


  useEffect(() => {
    // This runs on mount and whenever search/filter/allData changes.
    // This REPLACES the original `useEffect` that did initial/filter fetching.
    filterAndSearchOrders();
  }, [searchTerm, filterStatus, allData, filterAndSearchOrders]);


  // --- Data Refetching Function (Only for mutations/manual refresh) ---
  const refetchAllData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Endpoint used by the client for a full refresh
      const response = await fetch(`${apiBaseUrl}/admin/event-orders?companyId=${adminSlug}`);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      const data = await response.json();

      // Update the master data list, which triggers the filterAndSearchOrders effect
      const orderList = data.data?.orders || data.orders || [];
      setAllData(orderList);

    } catch (err: any) {
      setError(err.message || "Failed to refresh all orders.");
      // console.error("Orders refresh error:", err);
    } finally {
      setIsLoading(false);
    }
  };


  // --- CRUD/Action Handlers ---

  const handleConfirmPayment = async (orderId: string) => {
    if (!window.confirm(`Have you received this payment? The tickets become valid and the customer is told.`)) {
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/event-orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'PAID' }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      await refetchAllData();
    } catch (err: any) {
      setError(err.message || "Failed to confirm order payment.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeclineRefund = async (orderId: string) => {
    const note = window.prompt('Decline this refund request? The tickets stay valid. You can add a note for the customer:', '');
    if (note === null) return;
    await sendStatus(orderId, { status: 'DECLINE_REFUND', note });
  };

  const handleRefundCancel = async (orderId: string, currentStatus: string, needsAttention?: string | null) => {
    const normalized = String(currentStatus || "").toUpperCase();
    let newStatus: string;
    let confirmMessage: string;

    if (normalized === 'COMPLETED' || normalized === 'PAID' || needsAttention) {
      newStatus = 'REFUNDED';
      const byPlatform = allData.find((o) => o.id === orderId)?.collectedBy === 'PLATFORM';
      confirmMessage = `Record this order as refunded? This does not move money. ${byPlatform ? 'The platform collected this payment and it is in your balance: pay the customer back yourself, or ask support to return it and take it out of your balance.' : 'Send the payment back from your M-Pesa, Paystack, Stripe or PayPal account first.'} All tickets of the order stop working and the customer is told.`;
    } else if (normalized === 'PENDING') {
      newStatus = 'CANCELLED';
      confirmMessage = `Cancel this unpaid order? Its tickets go back on sale and the customer is told.`;
    } else {
      setError(`Order ${orderId} cannot be refunded/cancelled as it is already ${currentStatus}.`);
      return;
    }

    if (!window.confirm(confirmMessage)) return;
    await sendStatus(orderId, { status: newStatus });
  };

  const sendStatus = async (orderId: string, body: { status: string; note?: string }) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/event-orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      setSelectedOrder(null);
      await refetchAllData();
    } catch (err: any) {
      setError(err.message || "Failed to update order status.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleViewDetails = (orderId: string) => {
    const existingOrder = allData.find(o => o.id === orderId);
    if (existingOrder) {
      setSelectedOrder(existingOrder);
    } else {
      setError("Order details not found in current view.");
    }
  };

  const handleCloseDetails = () => {
    setSelectedOrder(null);
  };

  const handleReleaseExpired = async () => {
    if (!window.confirm("Release expired pending online orders (older than 30 minutes) and restore their ticket inventory?")) {
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/event-orders/reconcile-expired`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxAgeMinutes: 30 }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      await refetchAllData();
    } catch (err: any) {
      setError(err.message || "Failed to release expired orders.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = () => {
    if (orders.length === 0) return;
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "");
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const headers = ["Order ID", "Event", "Customer Name", "Customer Email", "Ticket", "Quantity", "Total", "Status", "Payment Method", "Date"];
    const rows = orders.map((o: any) => [
      o.id,
      o.eventTitle || o.eventId,
      o.customerName || "",
      o.customerEmail || "",
      o.ticketName || "",
      o.quantity ?? 1,
      o.totalPrice ?? 0,
      o.status,
      o.paymentMethod || "",
      o.createdAt ? new Date(o.createdAt).toISOString() : "",
    ]);
    const csvContent = [headers, ...rows].map(r => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `event_orders_${adminSlug}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-8 lg:p-10 font-sans relative overflow-hidden">
      <div className="max-w-7xl mx-auto relative z-10">
        <motion.h1
          initial="hidden"
          animate="visible"
          variants={sectionVariants}
          className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-2"
        >
          Manage <span className="text-indigo-600 dark:text-indigo-400">Orders</span>
        </motion.h1>
        <motion.p
          initial="hidden"
          animate="visible"
          variants={sectionVariants}
          transition={{ delay: 0.1 }}
          className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mb-8"
        >
          Track and reconcile all event ticket orders, payments, and refunds.
        </motion.p>

        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex flex-col xl:flex-row justify-between items-stretch xl:items-center mb-6 gap-4">
            {/* Search Input */}
            <div className="relative w-full xl:max-w-xs">
              <input
                type="text"
                placeholder="Search by order ID, customer name or email..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 text-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 xl:justify-end">
              {/* Status Filter */}
              <select
                className="w-full sm:w-auto bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white py-2.5 px-4 rounded-xl focus:outline-none focus:border-indigo-500 text-sm"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="NEEDS_DECISION">Needs a decision</option>
                <option value="COMPLETED">Paid / Completed</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              {/* Release Expired Pending Button */}
              <button
                onClick={handleReleaseExpired}
                className="inline-flex items-center px-4 py-2.5 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 text-sm font-semibold rounded-xl hover:bg-amber-100 dark:hover:bg-amber-900/50 transition w-full sm:w-auto justify-center disabled:opacity-50"
                disabled={isLoading}
                title="Cancel unpaid online orders older than 30 minutes and restore inventory"
              >
                Release Expired
              </button>

              {/* Export Button */}
              <button
                onClick={handleExport}
                className="inline-flex items-center px-4 py-2.5 bg-emerald-600 text-white text-sm font-semibold rounded-xl hover:bg-emerald-700 transition w-full sm:w-auto justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={orders.length === 0 || isLoading}
              >
                <ArrowDownTrayIcon className="w-4 h-4 mr-2" /> Export CSV
              </button>

              {/* Manual Refresh Button */}
              <button
                onClick={refetchAllData}
                className="inline-flex items-center px-4 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition w-full sm:w-auto justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isLoading}
                title="Refresh All Data from Server"
              >
                <ArrowPathIcon className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''} mr-2`} /> Refresh
              </button>
            </div>
          </div>

          {error && (
            <div className="bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 p-4 rounded-xl mb-6 flex items-center gap-3 text-sm">
              <ExclamationCircleIcon className="w-5 h-5 flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {isLoading && allData.length === 0 ? (
            <div className="text-center py-10">
              <ArrowPathIcon className="w-12 h-12 animate-spin text-indigo-500 mx-auto" />
              <p className="mt-4 text-base text-slate-500 dark:text-slate-400">Loading orders...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Order</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Customer</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                    <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-slate-500 dark:text-slate-400 text-sm">
                        <div className="flex flex-col items-center justify-center">
                          <ExclamationCircleIcon className="w-10 h-10 mb-3 opacity-40" />
                          <p className="font-medium">No orders found matching your criteria.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    orders.map((order: any) => (
                      <tr
                        key={order.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-4 whitespace-nowrap text-xs font-mono text-slate-700 dark:text-slate-300">
                          <div>{order.checkoutReference || order.id.slice(-8).toUpperCase()}</div>
                          {order.eventTitle && <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400 truncate max-w-[160px]">{order.eventTitle}</div>}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm">
                          <div className="font-medium text-slate-900 dark:text-white">{order.customerName}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{order.customerEmail}</div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white">
                          {money(Number(order.totalPrice || 0), order.currency)}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                          {order.createdAt ? eventDate(order.createdAt) : 'N/A'}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                            order.status === 'COMPLETED' || order.status === 'PAID' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                            order.status === 'PENDING' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                            'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}>
                            {order.status}
                          </span>
                          {order.needsAttention && <div className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">Needs a decision</div>}
                          {order.refundRequestedAt && order.status === 'COMPLETED' && <div className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">Refund requested</div>}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-right text-xs font-medium">
                          <div className="flex justify-end items-center gap-2">
                            <button
                              onClick={() => handleViewDetails(order.id)}
                              className="text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 p-2 rounded-lg transition"
                              title="View Details"
                              disabled={isLoading}
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                            {order.refundRequestedAt && order.status === 'COMPLETED' && (
                              <button
                                onClick={() => handleDeclineRefund(order.id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                disabled={isLoading}
                              >
                                Decline
                              </button>
                            )}
                            {(order.status === 'PENDING' || (order.needsAttention && order.status !== 'REFUNDED' && order.status !== 'COMPLETED')) && (
                              <button
                                onClick={() => handleConfirmPayment(order.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
                                disabled={isLoading}
                              >
                                Mark Paid
                              </button>
                            )}
                            {(order.status === 'COMPLETED' || order.status === 'PENDING' || (order.needsAttention && order.status !== 'REFUNDED')) && (
                              <button
                                onClick={() => handleRefundCancel(order.id, order.status, order.needsAttention)}
                                className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                                disabled={isLoading}
                              >
                                {order.status === 'PENDING' && !order.needsAttention ? 'Cancel' : 'Refund'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Order Details Modal */}
        {selectedOrder && (<ModalPortal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg max-h-[90vh] overflow-y-auto"
            >
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
                Order Details
              </h3>
              <div className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                {selectedOrder.needsAttention && <p role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-medium">{selectedOrder.needsAttention}</p>}
                {selectedOrder.refundRequestedAt && selectedOrder.status === 'COMPLETED' && (
                  <p className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-medium">
                    Refund requested on {eventTime(selectedOrder.refundRequestedAt)}{selectedOrder.refundReason ? `: ${selectedOrder.refundReason}` : ''}
                  </p>
                )}
                <p><strong className="text-slate-900 dark:text-white">Order:</strong> <span className="font-mono text-xs">{selectedOrder.checkoutReference || selectedOrder.id}</span></p>
                <p><strong className="text-slate-900 dark:text-white">Customer:</strong> {selectedOrder.customerName} ({selectedOrder.customerEmail})</p>
                <p><strong className="text-slate-900 dark:text-white">Total:</strong> {money(Number(selectedOrder.totalPrice || 0), selectedOrder.currency)}</p>
                <p><strong className="text-slate-900 dark:text-white">Date:</strong> {eventTime(selectedOrder.createdAt)}</p>
                <p>
                  <strong className="text-slate-900 dark:text-white">Status:</strong>{' '}
                  <span className={`px-2 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                    selectedOrder.status === 'COMPLETED' || selectedOrder.status === 'PAID' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                    selectedOrder.status === 'PENDING' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                    'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                  }`}>{selectedOrder.status}</span>
                </p>
                <p><strong className="text-slate-900 dark:text-white">Payment Method:</strong> {selectedOrder.paymentMethod || 'N/A'}{selectedOrder.collectedBy === 'PLATFORM' ? ' (collected by the platform)' : ''}</p>
                {selectedOrder.cashierName && <p><strong className="text-slate-900 dark:text-white">Sold by:</strong> {selectedOrder.cashierName}</p>}
                {selectedOrder.refundedAt && <p><strong className="text-slate-900 dark:text-white">Refunded:</strong> {eventTime(selectedOrder.refundedAt)} by {selectedOrder.refundedBy || 'staff'}</p>}
                {selectedOrder.paymentTransactionId && <p><strong className="text-slate-900 dark:text-white">Transaction ID:</strong> <span className="font-mono text-xs">{selectedOrder.paymentTransactionId}</span></p>}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Tickets:</h4>
                  {selectedOrder.items && selectedOrder.items.length > 0 ? (
                    <ul className="list-disc list-inside space-y-1 text-xs">
                      {selectedOrder.items.map((item: any, idx: number) => (
                        <li key={idx}>{item.quantity}x {item.name || item.ticketType || 'Ticket'} ({money(Number(item.price || 0), selectedOrder.currency)} each)</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="italic text-slate-400 text-xs">No items in this order.</p>
                  )}
                </div>
                {(selectedOrder as any).attendees?.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Issued Passes ({(selectedOrder as any).attendees.length}):</h4>
                    <ul className="space-y-1.5 text-xs">
                      {(selectedOrder as any).attendees.map((att: any) => (
                        <li key={att.id} className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                          <span>{att.fullName}</span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{att.checkInStatus}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              {(selectedOrder.messages?.length || 0) > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Messages to the customer</h4>
                  <ul className="space-y-1">
                    {selectedOrder.messages!.map((m, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span>{m.event.replace(/_/g, ' ').toLowerCase()}</span>
                        <span className={m.status === 'FAILED' || m.status === 'NO_CHANNEL' ? 'text-rose-600 dark:text-rose-400' : ''}>
                          {m.status === 'SENT' ? `sent by ${(m.channel || '').toLowerCase()}, ${eventTime(m.at)}` : m.status === 'PENDING' ? 'waiting' : m.status === 'NO_CHANNEL' ? 'no way to reach them' : 'not delivered yet'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex justify-end mt-6">
                <button
                  type="button"
                  onClick={handleCloseDetails}
                  className="px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        </ModalPortal>)}
      </div>
    </div>
  );
}