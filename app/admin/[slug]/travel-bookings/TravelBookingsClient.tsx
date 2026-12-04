// app/admin/[slug]/travel-bookings/TravelBookingsClient.tsx
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  XCircleIcon,
  TrashIcon,
  FunnelIcon,
  PlusIcon,
  TagIcon,
  ClockIcon,
  UserIcon,
  PencilIcon,
  CurrencyDollarIcon,
  MapPinIcon,
  BriefcaseIcon,
  PrinterIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';
import { motion, AnimatePresence } from 'framer-motion';
import ConfirmationModal from '@/components/ConfirmationModal';
import TravelBookingModal from './TravelBookingModal';
import toast from 'react-hot-toast';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export interface TravelBookingData {
  id: string;
  bookingRef?: string;
  title: string;
  description: string | null;
  bookingType: 'TOUR_PACKAGE_BOOKING' | 'CUSTOM_TRIP_BOOKING' | 'ACCOMMODATION_BOOKING' | 'FLIGHT_BOOKING' | 'OTHER_TRAVEL_SERVICE';
  startDate: string;
  endDate: string;
  totalPrice: number;
  status: 'CONFIRMED' | 'PENDING' | 'CANCELLED' | 'COMPLETED';
  notes: string | null;
  clientId: string;
  customerName: string;
  customerEmail: string;
  tourPackageId: string | null;
  tourPackageName: string;
  destinationId: string | null;
  destinationName: string;
  paymentStatus?: string;
  amountPaid?: number;
  balanceDue?: number;
  currency?: string;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.25, 1, 0.5, 1] }
  }
};

// --- REDESIGNED COMPACT SUB-CARD COMPONENT ---
const BookingCard = ({ booking, onEdit, onDelete, onUpdateStatus, onFinancialAction, onViewVoucher }: {
  booking: TravelBookingData;
  onEdit: (booking: TravelBookingData) => void;
  onDelete: (booking: TravelBookingData) => void;
  onUpdateStatus: (id: string, newStatus: TravelBookingData['status']) => void;
  onFinancialAction: (booking: TravelBookingData, mode: 'payment' | 'refund') => void;
  onViewVoucher: (booking: TravelBookingData) => void;
}) => {
  const statusStyles = {
    CONFIRMED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 ring-emerald-600/10 dark:ring-emerald-500/20',
    PENDING: 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 ring-amber-600/10 dark:ring-amber-500/20',
    CANCELLED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-400 ring-rose-600/10 dark:ring-rose-500/20',
    COMPLETED: 'bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-400 ring-sky-600/10 dark:ring-sky-500/20',
  };

  const getStatusIcon = (status: TravelBookingData['status']) => {
    switch (status) {
      case 'CONFIRMED': return <CheckCircleIcon className='h-3.5 w-3.5' />;
      case 'PENDING': return <ClockIcon className='h-3.5 w-3.5 animate-pulse' />;
      case 'CANCELLED': return <XCircleIcon className='h-3.5 w-3.5' />;
      case 'COMPLETED': return <CheckCircleIcon className='h-3.5 w-3.5' />;
    }
  };

  return (
    <motion.div
      variants={cardVariants}
      whileHover={{ y: -4 }}
      className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-all duration-200 backdrop-blur-sm relative overflow-hidden group"
    >
      <div>
        <div className="flex items-start justify-between gap-4 mb-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
            {booking.title}
          </h3>
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ring-1 ring-inset ${statusStyles[booking.status]}`}>
            {getStatusIcon(booking.status)}
            {booking.status.charAt(0).toUpperCase() + booking.status.slice(1).toLowerCase()}
          </span>
        </div>

        <p className="text-xs text-slate-400 dark:text-slate-500 line-clamp-2 mb-4 h-8">
          {booking.description || 'No descriptive context parameters provided.'}
        </p>

        <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800/60 pt-4 mb-4">
          <div className="flex items-center text-xs text-slate-600 dark:text-slate-400">
            <UserIcon className="w-4 h-4 mr-2.5 text-slate-400 dark:text-slate-500 shrink-0" />
            <span className="truncate"><strong className="text-slate-700 dark:text-slate-300 font-medium">Client:</strong> {booking.customerName}</span>
          </div>

          <div className="flex items-center text-xs text-slate-600 dark:text-slate-400">
            <TagIcon className="w-4 h-4 mr-2.5 text-slate-400 dark:text-slate-500 shrink-0" />
            <span className="truncate"><strong className="text-slate-700 dark:text-slate-300 font-medium">Type:</strong> {booking.bookingType.replace(/_/g, ' ')}</span>
          </div>

          {booking.tourPackageName !== 'N/A' && (
            <div className="flex items-center text-xs text-slate-600 dark:text-slate-400">
              <BriefcaseIcon className="w-4 h-4 mr-2.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate"><strong className="text-slate-700 dark:text-slate-300 font-medium">Package:</strong> {booking.tourPackageName}</span>
            </div>
          )}

          {booking.destinationName !== 'N/A' && (
            <div className="flex items-center text-xs text-slate-600 dark:text-slate-400">
              <MapPinIcon className="w-4 h-4 mr-2.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate"><strong className="text-slate-700 dark:text-slate-300 font-medium">Route:</strong> {booking.destinationName}</span>
            </div>
          )}

          <div className="flex items-center text-xs text-slate-600 dark:text-slate-400">
            <CalendarDaysIcon className="w-4 h-4 mr-2.5 text-slate-400 dark:text-slate-500 shrink-0" />
            <span><strong className="text-slate-700 dark:text-slate-300 font-medium">Window:</strong> {booking.startDate} → {booking.endDate}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800/60 pt-4 mt-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {booking.bookingRef || 'Valuation'} • {booking.paymentStatus || 'UNPAID'}
          </span>
          <div className="flex items-center font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
            <span className="text-xs mr-1">{booking.currency || 'KES'}</span>
            <span>{Number(booking.totalPrice || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        </div>
        {(booking.balanceDue ?? 0) > 0 && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mb-3 text-right">
            Paid: {Number(booking.amountPaid || 0).toLocaleString()} • Balance: {Number(booking.balanceDue || 0).toLocaleString()}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onEdit(booking)}
            className="inline-flex items-center justify-center gap-1.5 py-2 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/80 rounded-xl font-bold text-xs border border-slate-200/40 dark:border-slate-700/30 transition-all active:scale-[0.98]"
          >
            <PencilIcon className='w-3.5 h-3.5 stroke-[2]' />
            Modify
          </button>

          {booking.status === 'PENDING' && (
            <button
              onClick={() => onUpdateStatus(booking.id, 'CONFIRMED')}
              className="inline-flex items-center justify-center gap-1.5 py-2 bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-xl font-bold text-xs transition-all active:scale-[0.98] shadow-sm"
            >
              <CheckCircleIcon className='w-3.5 h-3.5 stroke-[2]' />
              Authorize
            </button>
          )}

          {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && booking.status !== 'PENDING' && (
            <button
              onClick={() => onUpdateStatus(booking.id, 'CANCELLED')}
              className="inline-flex items-center justify-center gap-1.5 py-2 bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-xl font-bold text-xs transition-all active:scale-[0.98]"
            >
              <XCircleIcon className='w-3.5 h-3.5 stroke-[2]' />
              Revoke
            </button>
          )}

          {(booking.balanceDue ?? 0) > 0 && booking.status !== 'CANCELLED' && (
            <button
              onClick={() => onFinancialAction(booking, 'payment')}
              className="inline-flex items-center justify-center gap-1.5 py-2 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 hover:bg-emerald-100 rounded-xl font-bold text-xs transition-all active:scale-[0.98]"
            >
              <CurrencyDollarIcon className='w-3.5 h-3.5' />
              Record Pay
            </button>
          )}

          {(booking.amountPaid ?? 0) > 0 && (
            <button
              onClick={() => onFinancialAction(booking, 'refund')}
              className="inline-flex items-center justify-center gap-1.5 py-2 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 hover:bg-amber-100 rounded-xl font-bold text-xs transition-all active:scale-[0.98]"
            >
              Refund
            </button>
          )}

          <button
            onClick={() => onViewVoucher(booking)}
            className="inline-flex items-center justify-center gap-1.5 py-2 bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/40 rounded-xl font-bold text-xs transition-all active:scale-[0.98]"
          >
            <DocumentTextIcon className='w-3.5 h-3.5' />
            Voucher
          </button>

          <button
            onClick={() => onDelete(booking)}
            className="col-span-1 inline-flex items-center justify-center gap-1.5 py-2 bg-white text-slate-400 dark:bg-slate-900 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 rounded-xl font-bold text-xs border border-transparent hover:border-red-100 dark:hover:border-red-950/50 transition-all active:scale-[0.98]"
          >
            <TrashIcon className='w-3.5 h-3.5' />
            Erase
          </button>
        </div>
      </div>
    </motion.div>
  );
};

interface TravelBookingsClientProps {
  slug: string;
  companyId: string;
}

export default function TravelBookingsClient({ slug, companyId }: TravelBookingsClientProps) {
  const [bookings, setBookings] = useState<TravelBookingData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<TravelBookingData['status'] | 'All'>('All');
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [currentBooking, setCurrentBooking] = useState<TravelBookingData | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [bookingToDelete, setBookingToDelete] = useState<TravelBookingData | null>(null);
  const [financialModal, setFinancialModal] = useState<{ booking: TravelBookingData; mode: 'payment' | 'refund' } | null>(null);
  const [finAmount, setFinAmount] = useState('');
  const [finMethod, setFinMethod] = useState('MPESA');
  const [finReference, setFinReference] = useState('');
  const [finSubmitting, setFinSubmitting] = useState(false);
  const [voucherBooking, setVoucherBooking] = useState<TravelBookingData | null>(null);

  const fetchBookings = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/travel-bookings?companyId=${companyId}`, {
        method: 'GET',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      });
      if (!response.ok) {
        throw new Error(`HTTP network error rejection code: ${response.status}`);
      }
      const data: TravelBookingData[] = (await response.json()).data;
      setBookings(data || []);
    } catch (err: any) {
      setError(err.message);
      console.error("Failed structural synchronization fetch:", err);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const filteredBookings = bookings.filter(booking =>
    filterStatus === 'All' || booking.status === filterStatus
  );

  const openAddModal = () => {
    setCurrentBooking(null);
    setIsBookingModalOpen(true);
  };

  const openEditModal = (booking: TravelBookingData) => {
    setCurrentBooking(booking);
    setIsBookingModalOpen(true);
  };

  const handleSaveBooking = (savedBooking: TravelBookingData) => {
    if (currentBooking) {
      setBookings(prev => prev.map(b => b.id === savedBooking.id ? savedBooking : b));
      toast.success(`Booking ledger parameter mapping updated.`);
    } else {
      setBookings(prev => [savedBooking, ...prev]);
      toast.success(`New booking index deployed successfully!`);
    }
    setIsBookingModalOpen(false);
  };

  const handleDeleteBookingClick = (booking: TravelBookingData) => {
    setBookingToDelete(booking);
    setIsConfirmModalOpen(true);
  };

  const confirmDeleteBooking = async () => {
    if (!bookingToDelete) return;

    setIsConfirmModalOpen(false);
    const toastId = toast.loading(`Erasure cycle executing for "${bookingToDelete.title}"...`);

    try {
      const response = await fetch(`${apiBaseUrl}/admin/travel-bookings/${bookingToDelete.id}?companyId=${companyId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Operational abort.`);
      }

      setBookings(prev => prev.filter(b => b.id !== bookingToDelete.id));
      toast.success(`Booking node unmapped from storage array.`, { id: toastId });
    } catch (err: any) {
      toast.error(`Erasure failed: ${err.message}`, { id: toastId });
    } finally {
      setBookingToDelete(null);
    }
  };

  const handleUpdateBookingStatus = async (id: string, newStatus: TravelBookingData['status']) => {
    const bookingToUpdate = bookings.find(b => b.id === id);
    if (!bookingToUpdate) return;

    const toastId = toast.loading(`Patching status mapping values...`);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/travel-bookings/${id}?companyId=${companyId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...bookingToUpdate, status: newStatus }),
      });

      if (!response.ok) throw new Error(`Operational modification mismatch layout.`);

      const updatedBooking: TravelBookingData = await response.json();
      setBookings(prev => prev.map(b => b.id === updatedBooking.id ? updatedBooking : b));
      toast.success(`State updated to ${newStatus}`, { id: toastId });
    } catch (err: any) {
      toast.error(`Status sync update failed.`, { id: toastId });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 md:p-8 text-slate-800 dark:text-slate-100 font-sans antialiased transition-colors duration-300">
      <div className="max-w-7xl mx-auto space-y-8">
        
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              Travel Bookings Center
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
              System dashboard architecture for managing enterprise transit configurations, client package matrix states, and financial transactions.
            </p>
          </div>

          <motion.button
            onClick={openAddModal}
            whileTap={{ scale: 0.98 }}
            className="inline-flex items-center justify-center gap-2 bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold text-xs py-3 px-5 rounded-xl hover:bg-slate-800 dark:hover:bg-slate-100 transition-all shadow-sm active:scale-95"
          >
            <PlusIcon className="h-4 w-4 stroke-[2.5]" />
            <span>Generate Booking Entry</span>
          </motion.button>
        </header>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/60 p-4 rounded-2xl shadow-sm backdrop-blur-md">
          <div className="flex items-center gap-2">
            <FunnelIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Filter Pipeline</span>
          </div>

          <div className="relative w-full sm:w-48">
            <select
              id="statusFilter"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as TravelBookingData['status'] | 'All')}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold py-2.5 pl-4 pr-8 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-950/10 dark:focus:ring-white/10 focus:border-slate-400 transition-all appearance-none cursor-pointer"
            >
              <option value="All">All Ledger Matrices</option>
              <option value="CONFIRMED">Confirmed Transits</option>
              <option value="PENDING">Pending Approval</option>
              <option value="CANCELLED">Revoked / Cancelled</option>
              <option value="COMPLETED">Fulfilled / Completed</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 border-l-4 border-r-4 border-t-4 border-transparent border-t-slate-500 dark:border-t-slate-400 w-0 h-0" />
          </div>
        </div>

        <main className="min-h-[40vh] relative">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center py-20"
              >
                <div className="w-8 h-8 border-2 border-slate-300 dark:border-slate-700 border-t-slate-900 dark:border-t-white rounded-full animate-spin mb-3" />
                <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">Synchronizing pipeline data objects...</p>
              </motion.div>
            ) : error ? (
              <motion.div
                key="error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-red-50 dark:bg-red-950/10 border border-red-200 dark:border-red-900/30 text-red-700 dark:text-red-400 p-6 rounded-2xl text-center"
              >
                <p className="font-bold text-sm mb-1">Operational Integration Block Failure</p>
                <p className="text-xs font-mono opacity-80">{error}</p>
              </motion.div>
            ) : filteredBookings.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="border border-dashed border-slate-200 dark:border-slate-800/80 rounded-2xl py-20 text-center bg-white dark:bg-transparent"
              >
                <p className="text-sm font-medium text-slate-400 dark:text-slate-500">
                  No tracking vectors matching the selected metrics are active.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="bookings"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5"
              >
                {filteredBookings.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    onEdit={openEditModal}
                    onDelete={handleDeleteBookingClick}
                    onUpdateStatus={handleUpdateBookingStatus}
                    onFinancialAction={(b, mode) => {
                      setFinancialModal({ booking: b, mode });
                      setFinAmount(mode === 'payment' ? String(b.balanceDue ?? b.totalPrice) : String(b.amountPaid ?? 0));
                      setFinReference('');
                    }}
                    onViewVoucher={(b) => setVoucherBooking(b)}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      <TravelBookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onSave={handleSaveBooking}
        booking={currentBooking}
        slug={slug as string}
      />

      <ConfirmationModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={confirmDeleteBooking}
        title="Confirm Index Deletion"
        message={`Are you completely sure you want to permanently unmap booking index reference "${bookingToDelete?.title || 'N/A'}"? This action modifies production indices.`}
        confirmText="Confirm Erasure"
      />

      {financialModal && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setFinancialModal(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
            <h3 className="text-lg font-bold mb-1">
              {financialModal.mode === 'payment' ? 'Record Offline Payment' : 'Issue Booking Refund'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {financialModal.booking.bookingRef || financialModal.booking.title} • {financialModal.booking.customerName}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFinSubmitting(true);
                try {
                  const payload =
                    financialModal.mode === 'payment'
                      ? {
                          recordPaymentAmount: Number(finAmount),
                          paymentMethod: finMethod,
                          paymentReference: finReference || undefined,
                          status: 'CONFIRMED',
                        }
                      : {
                          refundAmount: Number(finAmount),
                          refundReference: finReference || undefined,
                          status: 'CANCELLED',
                          cancellationReason: 'Refunded by administrator',
                        };
                  const res = await fetch(
                    `${apiBaseUrl}/admin/travel-bookings/${financialModal.booking.id}?companyId=${companyId}`,
                    {
                      method: 'PUT',
                      credentials: 'include',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(payload),
                    },
                  );
                  const json = await res.json();
                  if (!res.ok || !json.success) throw new Error(json.message || 'Action failed');
                  toast.success(financialModal.mode === 'payment' ? 'Payment recorded!' : 'Refund recorded!');
                  setFinancialModal(null);
                  await fetchBookings();
                } catch (err: any) {
                  toast.error(err.message);
                } finally {
                  setFinSubmitting(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">
                  Amount ({financialModal.booking.currency || 'KES'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={finAmount}
                  onChange={(e) => setFinAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                />
              </div>
              {financialModal.mode === 'payment' && (
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Payment Method</label>
                  <select
                    value={finMethod}
                    onChange={(e) => setFinMethod(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="MPESA">M-Pesa</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card / POS</option>
                  </select>
                </div>
              )}
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Transaction Reference</label>
                <input
                  type="text"
                  placeholder="e.g., QWE123XYZ"
                  value={finReference}
                  onChange={(e) => setFinReference(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFinancialModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={finSubmitting}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
                >
                  {finSubmitting ? 'Saving...' : financialModal.mode === 'payment' ? 'Save Payment' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE TRAVEL VOUCHER & RECEIPT MODAL */}
      {voucherBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-8 text-slate-900 dark:text-zinc-100">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-zinc-800 pb-4 mb-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-sky-600 dark:text-sky-400">
                  Official Travel Voucher &amp; Receipt
                </p>
                <h3 className="text-xl font-black mt-1">{voucherBooking.title}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Ref: <strong>{voucherBooking.bookingRef || voucherBooking.id.slice(-8).toUpperCase()}</strong> · Status: <strong>{voucherBooking.status}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoucherBooking(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 text-xs font-bold"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs mb-5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60">
                <p className="text-slate-400 uppercase font-semibold text-[10px]">Lead Traveler</p>
                <p className="font-bold text-sm mt-0.5">{voucherBooking.customerName}</p>
                <p className="text-slate-500 dark:text-zinc-400">{voucherBooking.customerEmail}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60">
                <p className="text-slate-400 uppercase font-semibold text-[10px]">Travel Window</p>
                <p className="font-bold text-sm mt-0.5">{voucherBooking.startDate} → {voucherBooking.endDate}</p>
                <p className="text-slate-500 dark:text-zinc-400">
                  {voucherBooking.destinationName !== 'N/A' ? voucherBooking.destinationName : voucherBooking.tourPackageName}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40 text-xs space-y-2 mb-6">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Package / Service</span>
                <span className="font-semibold">{voucherBooking.tourPackageName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Total Booking Value</span>
                <span className="font-bold">{voucherBooking.currency || 'KES'} {Number(voucherBooking.totalPrice || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Amount Paid</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {voucherBooking.currency || 'KES'} {Number(voucherBooking.amountPaid || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-zinc-700">
                <span className="font-bold">Balance Due</span>
                <span className={`font-black ${(voucherBooking.balanceDue ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {voucherBooking.currency || 'KES'} {Number(voucherBooking.balanceDue || 0).toLocaleString()} ({voucherBooking.paymentStatus || 'UNPAID'})
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
              >
                <PrinterIcon className="w-4 h-4" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setVoucherBooking(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}