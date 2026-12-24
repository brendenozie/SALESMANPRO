"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowsRightLeftIcon, CalendarDaysIcon, CheckCircleIcon, ClockIcon, 
  MapPinIcon, PencilIcon, PlusCircleIcon, TrashIcon, UserCircleIcon, 
  XMarkIcon, TagIcon, ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { motion, AnimatePresence } from 'framer-motion';
import ConfirmationModal from '@/components/ConfirmationModal';
import BookingModal, { BookingData } from './BookingModal';
import toast from 'react-hot-toast';
import ClassForm from '@/components/admin/fitness/ClassForm';
import ClassRegister from '@/components/admin/fitness/ClassRegister';
import { api, day, INPUT, LABEL, Modal, money, MoneyDialog, PRIMARY, when } from '@/components/admin/fitness/shared';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const bookingCardVariants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.4, ease: "easeOut" },
  },
};

const statusColors: Record<string, string> = {
  CONFIRMED: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  CANCELLED: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20',
  PENDING: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
  COMPLETED: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
  ATTENDED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
  NO_SHOW: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
  WAITLISTED: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30',
};

const statusIcons: Record<string, React.ReactNode> = {
  CONFIRMED: <CheckCircleIcon className='w-4 h-4' />,
  CANCELLED: <XMarkIcon className='w-4 h-4' />,
  PENDING: <ClockIcon className="w-4 h-4" />,
  COMPLETED: <CheckCircleIcon className='w-4 h-4' />,
  ATTENDED: <CheckCircleIcon className='w-4 h-4' />,
  NO_SHOW: <XMarkIcon className='w-4 h-4' />,
  WAITLISTED: <ClockIcon className='w-4 h-4' />,
};

const BookingCard = ({ 
  booking, 
  onEdit, 
  onDelete,
  onMarkAttendance,
  can,
  onConfirm,
  onCancel,
  onMoney,
}: { 
  booking: any; 
  can: any;
  onConfirm: () => void;
  onCancel: () => void;
  onMoney: () => void;
  onEdit: (booking: BookingData) => void; 
  onDelete: (booking: BookingData) => void;
  onMarkAttendance: (booking: BookingData, status: 'ATTENDED' | 'NO_SHOW') => void;
}) => {
  return (
    <motion.div
      className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-gray-100 dark:border-zinc-800/80 shadow-sm hover:shadow-xl dark:hover:shadow-zinc-950/40 hover:border-blue-500/40 dark:hover:border-purple-500/40 transition-all duration-300 flex flex-col justify-between group h-full"
      variants={bookingCardVariants}
      layout
    >
      <div>
        <div className="flex items-start justify-between gap-4 mb-3">
          <h3 className="text-lg font-bold text-gray-900 dark:text-zinc-100 leading-snug group-hover:text-blue-600 dark:group-hover:text-purple-400 transition-colors duration-200">
            {booking.title}
          </h3>
          <div className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap tracking-wide ${statusColors[booking.status]}`}>
            {statusIcons[booking.status]}
            {booking.status.charAt(0).toUpperCase() + booking.status.slice(1).toLowerCase()}
          </div>
        </div>

        <p className="text-sm text-gray-500 dark:text-zinc-400 mb-5 line-clamp-2 leading-relaxed">
          {booking.description || 'No description provided.'}
        </p>

        <div className="space-y-2.5 border-t border-gray-50 dark:border-zinc-800/60 pt-4">
          <div className="flex items-center text-sm text-gray-600 dark:text-zinc-400">
            <UserCircleIcon className="mr-2.5 text-gray-400 dark:text-zinc-500 w-4 h-4 shrink-0" />
            <p className="truncate"><span className="font-medium text-gray-400 dark:text-zinc-500">Client:</span> <span className="text-gray-800 dark:text-zinc-200 font-semibold">{booking.clientName}</span></p>
          </div>
          
          {booking.educatorName && booking.educatorName !== 'N/A' && (
            <div className="flex items-center text-sm text-gray-600 dark:text-zinc-400">
              <UserCircleIcon className="mr-2.5 text-gray-400 dark:text-zinc-500 w-4 h-4 shrink-0" />
              <p className="truncate"><span className="font-medium text-gray-400 dark:text-zinc-500">Trainer:</span> <span className="text-gray-800 dark:text-zinc-200 font-medium">{booking.educatorName}</span></p>
            </div>
          )}
          
          <div className="flex items-center text-sm text-gray-600 dark:text-zinc-400">
            <CalendarDaysIcon className="mr-2.5 text-gray-400 dark:text-zinc-500 w-4 h-4 shrink-0" />
            <p className="truncate"><span className="font-medium text-gray-400 dark:text-zinc-500">Date:</span> <span className="text-gray-800 dark:text-zinc-200">{booking.date}</span></p>
          </div>
          
          <div className="flex items-center text-sm text-gray-600 dark:text-zinc-400">
            <ClockIcon className="mr-2.5 text-gray-400 dark:text-zinc-500 w-4 h-4 shrink-0" />
            <p className="truncate"><span className="font-medium text-gray-400 dark:text-zinc-500">Time:</span> <span className="text-gray-800 dark:text-zinc-200">{booking.time}</span></p>
          </div>
          
          <div className="flex items-center text-sm text-gray-600 dark:text-zinc-400">
            <MapPinIcon className="mr-2.5 text-gray-400 dark:text-zinc-500 w-4 h-4 shrink-0" />
            <p className="truncate"><span className="font-medium text-gray-400 dark:text-zinc-500">Location:</span> <span className="text-gray-800 dark:text-zinc-200">{booking.locationName}</span></p>
          </div>
          
          <div className="flex items-center text-sm text-gray-600 dark:text-zinc-400">
            <TagIcon className="mr-2.5 text-gray-400 dark:text-zinc-500 w-4 h-4 shrink-0" />
            <p className="truncate">
              <span className="font-medium text-gray-400 dark:text-zinc-500">Type:</span>{' '}
              <span className="inline-flex items-center px-2 py-0.5 mt-0.5 rounded-md text-xs font-semibold bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300">
                {booking.bookingType.replace('_', ' ')}
              </span>
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 mt-6 pt-4 border-t border-gray-50 dark:border-zinc-800/60 opacity-90 group-hover:opacity-100 transition-opacity">
        {(booking.balanceDue > 0 || booking.amountPaid > 0) && <p className={`text-sm font-semibold ${booking.balanceDue > 0 ? 'text-rose-700 dark:text-rose-300' : ''}`}>{booking.balanceDue > 0 ? `${money(booking.currency, booking.balanceDue)} due` : `${money(booking.currency, booking.amountPaid - booking.refundAmount)} paid`}</p>}
        {can.desk || can.coach ? booking.requested && <button type="button" onClick={onConfirm} className="rounded-lg bg-emerald-700 py-2 text-xs font-semibold text-white hover:bg-emerald-600">Confirm this request</button> : null}
        {(can.desk || can.coach) && booking.status === 'CONFIRMED' && new Date(booking.startTime).getTime() - 2 * 3_600_000 < Date.now() && (
          <div className="flex gap-2">
            <button
              onClick={() => onMarkAttendance(booking, 'ATTENDED')}
              className="flex-1 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 border border-emerald-200/60 dark:border-emerald-800/40"
            >
              <CheckCircleIcon className="w-3.5 h-3.5" /> Attended
            </button>
            <button
              onClick={() => onMarkAttendance(booking, 'NO_SHOW')}
              className="flex-1 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 border border-amber-200/60 dark:border-amber-800/40"
            >
              <XMarkIcon className="w-3.5 h-3.5" /> No-Show
            </button>
          </div>
        )}
        <div className="flex gap-2.5">
        {((can.takePayment && booking.balanceDue > 0) || (can.refund && booking.amountPaid > booking.refundAmount)) && <button type="button" onClick={onMoney} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold dark:border-zinc-700">Money</button>}
        {(can.desk || can.coach) && ['CONFIRMED', 'PENDING', 'WAITLISTED'].includes(booking.status) && <button type="button" onClick={onCancel} className="flex-1 py-2.5 rounded-xl bg-rose-50 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300">Cancel</button>}
        {can.desk && !booking.classScheduleId && booking.status !== 'CANCELLED' && <button
          onClick={() => onEdit(booking)}
          className="flex-1 py-2.5 bg-gray-50 hover:bg-gray-100 dark:bg-zinc-800/60 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-200 rounded-xl text-sm font-semibold transition-all duration-200 flex items-center justify-center gap-2 border border-gray-200/50 dark:border-zinc-700/50"
        >
          <PencilIcon className='w-4 h-4' />
          Edit
        </button>}
        {can.manage && <button
          onClick={() => onDelete(booking)}
          className="px-3 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-xl text-sm font-semibold transition-all duration-200 flex items-center justify-center border border-rose-100 dark:border-rose-900/30"
          aria-label="Delete booking"
        >
          <TrashIcon className='w-4 h-4' />
        </button>}
        </div>
      </div>
    </motion.div>
  );
};

interface BookingsClientProps {
  companyId: string;
  slug: string;
  currency?: string;
}

export default function BookingsClient({ companyId, slug, currency = 'KES' }: BookingsClientProps) {
  const [bookings, setBookings] = useState<BookingData[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'bookings' | 'schedules' | 'timetable'>('bookings');
  const [weekOffset, setWeekOffset] = useState(0);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingClass, setEditingClass] = useState<any>(null);
  const [register, setRegister] = useState('');
  const [can, setCan] = useState<any>({});
  const [options, setOptions] = useState<{ trainers: any[]; locations: any[] }>({ trainers: [], locations: [] });
  const [paying, setPaying] = useState<any>(null);
  const [confirming, setConfirming] = useState<any>(null);
  const [price, setPrice] = useState('');
  const [filter, setFilter] = useState('UPCOMING');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [currentBooking, setCurrentBooking] = useState<BookingData | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [bookingToDelete, setBookingToDelete] = useState<BookingData | null>(null);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/fitness-bookings?companyId=${companyId}`, { 
        credentials: 'include' 
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const json = await response.json();
      setBookings(json.data || []);
      setCan(json.meta?.abilities || {});
    } catch (err: any) {
      setError(err.message);
      toast.error(`Failed to load bookings: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  const fetchSchedules = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/admin/fitness-class-schedules?companyId=${companyId}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) setSchedules(json.data || []);
      }
    } catch {}
  }, [companyId]);

  useEffect(() => {
    fetchBookings();
    fetchSchedules();
    void Promise.all([api<any[]>('trainers', companyId), api<any>('locationsv2', companyId)]).then(([t, l]) => setOptions({ trainers: t.data.filter((x) => x.status === 'ACTIVE'), locations: Array.isArray(l.data) ? l.data : l.data?.data || [] }), () => {});
  }, [fetchBookings, fetchSchedules, companyId]);
  const refresh = () => { void fetchBookings(); void fetchSchedules(); };
  const act = async (id: string, body: any) => {
    try { const r = await api(`fitness-bookings/${id}`, companyId, body, 'PUT'); toast.success(r.message || 'Saved'); refresh(); } catch (err: any) { toast.error(err.message); }
  };
  const shownBookings = bookings.filter((b: any) => {
    const upcoming = new Date(b.endTime).getTime() > Date.now() && b.status !== 'CANCELLED';
    const q = search.trim().toLowerCase();
    return (filter === 'ALL' || (filter === 'UPCOMING' ? upcoming : filter === 'REQUESTS' ? b.requested && upcoming : filter === 'DUE' ? b.balanceDue > 0 : b.status === filter)) && (!q || `${b.title} ${b.clientName} ${b.educatorName}`.toLowerCase().includes(q));
  });

  const handleMarkAttendance = async (booking: BookingData, status: 'ATTENDED' | 'NO_SHOW') => {
    try {
      const res = await fetch(`${apiBaseUrl}/admin/fitness-bookings/${booking.id}?companyId=${companyId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || 'Failed to update attendance');
        return;
      }
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? { ...b, status: status as any } : b)));
      toast.success(`Marked as ${status}`);
    } catch {
      toast.error('Failed to update attendance');
    }
  };

  const openAddModal = () => {
    setCurrentBooking(null);
    setIsBookingModalOpen(true);
  };

  const openEditModal = (booking: BookingData) => {
    setCurrentBooking(booking);
    setIsBookingModalOpen(true);
  };

  const handleSaveBooking = (savedBooking: BookingData) => {
    if (currentBooking) {
      setBookings(prevBookings => prevBookings.map(b => b.id === savedBooking.id ? savedBooking : b));
      toast.success(`Booking updated successfully.`);
    } else {
      setBookings(prevBookings => [savedBooking, ...prevBookings]);
      toast.success(`Booking created successfully.`);
    }
    setIsBookingModalOpen(false);
  };

  const handleDeleteBookingClick = (booking: BookingData) => {
    setBookingToDelete(booking);
    setIsConfirmModalOpen(true);
  };

  const confirmDeleteBooking = async () => {
    if (!bookingToDelete) return;

    setIsConfirmModalOpen(false);
    const toastId = toast.loading(`Deleting booking...`);

    try {
      const response = await fetch(`${apiBaseUrl}/admin/fitness-bookings/${bookingToDelete.id}?companyId=${companyId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) || {};
        throw new Error(errorData.message || `Failed to complete deletion process.`);
      }

      toast.success((await response.json().catch(() => null))?.message || 'Booking removed.', { id: toastId });
      refresh();
    } catch (err: any) {
      toast.error(`Error deleting booking: ${err.message}`, { id: toastId });
    } finally {
      setBookingToDelete(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-zinc-950 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-50/40 via-transparent to-transparent dark:from-purple-950/10 dark:via-transparent dark:to-transparent px-4 sm:px-6 lg:px-8 py-8 text-gray-900 dark:text-zinc-100 font-sans transition-colors duration-300">
      
      {/* Container wrapper */}
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Top Header Row Panel */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-gray-200/60 dark:border-zinc-800/60">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white sm:text-4xl">
              Schedule & Bookings
            </h1>
            <p className="text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Classes, personal sessions, and who came.
            </p>
          </div>
          
          <div className="flex flex-wrap gap-2">
            {can.manage && <button
              onClick={() => setShowScheduleModal(true)}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 text-sm transition"
            >
              <PlusCircleIcon className="h-5 w-5 text-emerald-500" />
              <span>Add a class</span>
            </button>}
            {can.desk && <button
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 dark:from-blue-500 dark:to-purple-600 dark:hover:from-blue-600 dark:hover:to-purple-700 text-white shadow-md shadow-blue-500/10 dark:shadow-none transition-all duration-200 active:scale-[0.98] shrink-0"
            >
              <PlusCircleIcon className="h-5 w-5" />
              <span>Book a personal session</span>
            </button>}
          </div>
        </div>

        <div className="flex gap-2 border-b border-gray-200/60 dark:border-zinc-800/60 pb-3">
          <button
            onClick={() => setActiveTab('bookings')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'bookings' ? 'bg-blue-600 text-white' : 'text-gray-600 dark:text-zinc-400'
            }`}
          >
            Bookings ({bookings.length})
          </button>
          <button
            onClick={() => setActiveTab('schedules')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'schedules' ? 'bg-blue-600 text-white' : 'text-gray-600 dark:text-zinc-400'
            }`}
          >
            Classes ({schedules.length})
          </button>
          <button
            onClick={() => setActiveTab('timetable')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'timetable' ? 'bg-blue-600 text-white' : 'text-gray-600 dark:text-zinc-400'
            }`}
          >
            Weekly Timetable
          </button>
        </div>

        {activeTab === 'timetable' ? (
          (() => {
            const now = new Date();
            const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const weekday = startOfWeek.getDay();
            const diffToMon = weekday === 0 ? -6 : 1 - weekday;
            startOfWeek.setDate(startOfWeek.getDate() + diffToMon + weekOffset * 7);
            const weekDays = Array.from({ length: 7 }, (_, i) => {
              const d = new Date(startOfWeek);
              d.setDate(d.getDate() + i);
              // Days as the gym counts them. In UTC, early classes fell on the day before.
              const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              const daySchedules = schedules.filter((s) => s.startTime && new Date(s.startTime).toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' }) === iso);
              const dayBookings = bookings.filter((b: any) => b.date === iso && !b.classScheduleId && b.status !== 'CANCELLED');
              return { date: d, iso, daySchedules, dayBookings };
            });
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-700 dark:text-zinc-200">
                    Week of {day(weekDays[0].date)} – {day(weekDays[6].date)}
                  </h2>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setWeekOffset((w) => w - 1)} className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-xs font-semibold">Prev</button>
                    <button onClick={() => setWeekOffset(0)} className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-xs font-semibold">This Week</button>
                    <button onClick={() => setWeekOffset((w) => w + 1)} className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-xs font-semibold">Next</button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                  {weekDays.map((wd) => (
                    <div key={wd.iso} className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl p-3 min-h-[220px] flex flex-col gap-2">
                      <div className="pb-2 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-900 dark:text-white">{wd.date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                        <span className="text-[11px] text-gray-500 dark:text-zinc-400">{wd.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                      </div>
                      {wd.daySchedules.length === 0 && wd.dayBookings.length === 0 ? (
                        <p className="text-[11px] text-gray-400 dark:text-zinc-500 my-auto text-center">No sessions</p>
                      ) : (
                        <div className="space-y-2">
                          {wd.daySchedules.map((sch) => (
                            <button type="button" onClick={() => setRegister(sch.id)} key={sch.id} className="w-full text-left p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/40 text-[11px]">
                              <p className="font-bold text-emerald-900 dark:text-emerald-200 truncate">{sch.title}</p>
                              <p className="text-emerald-700 dark:text-emerald-400">{new Date(sch.startTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' })}, {sch.bookedCount} of {sch.maxCapacity}</p>
                            </button>
                          ))}
                          {wd.dayBookings.map((bk) => (
                            <div key={bk.id} className="p-2 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200/70 dark:border-zinc-700/60 text-[11px]">
                              <p className="font-semibold text-gray-900 dark:text-zinc-100 truncate">{bk.title}</p>
                              <p className="text-gray-500 dark:text-zinc-400 truncate">{bk.time} · {bk.status}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()
        ) : activeTab === 'schedules' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {schedules.length === 0 ? (
              <div className="col-span-full text-center py-16 border border-dashed border-gray-200 dark:border-zinc-800 rounded-2xl text-sm text-gray-500 dark:text-zinc-400">
                No class capacity slots scheduled yet.
              </div>
            ) : (
              schedules.map((sch) => (
                <div key={sch.id} className={`bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm space-y-3 ${new Date(sch.endTime) < new Date() ? 'opacity-70' : ''}`}>
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="font-bold text-gray-900 dark:text-white">{sch.title}</h3>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${sch.isFull ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'}`}>
                      {sch.bookedCount}/{sch.maxCapacity} spots
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-zinc-400">
                    {when(sch.startTime)}{sch.educator?.user?.name ? `, ${sch.educator.user.name}` : ', no trainer yet'}{sch.location?.name ? `, ${sch.location.name}` : ''}
                  </p>
                  <div className="flex justify-between text-xs text-gray-600 dark:text-zinc-300 pt-2 border-t border-gray-100 dark:border-zinc-800">
                    <span>Waitlist: {sch.waitlistCount}</span>
                    <span>{sch.price > 0 ? money(currency, sch.price) : 'Members only'}</span>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setRegister(sch.id)} className="flex-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200">Register</button>
                    {can.manage && new Date(sch.endTime) > new Date() && <button type="button" onClick={() => setEditingClass(sch)} className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-100">Change</button>}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
        <>
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-full sm:w-64"><span className={LABEL}>Search</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Member, class or trainer" className={INPUT} /></label>
          <label><span className={LABEL}>Show</span><select value={filter} onChange={(e) => setFilter(e.target.value)} className={INPUT}><option value="UPCOMING">Coming up</option><option value="REQUESTS">Requests to confirm</option><option value="DUE">Not fully paid</option><option value="WAITLISTED">Waiting list</option><option value="ATTENDED">Came</option><option value="NO_SHOW">Missed</option><option value="CANCELLED">Cancelled</option><option value="ALL">Everything</option></select></label>
        </div>

        {/* Dynamic View Engine */}
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-24 text-center space-y-4"
            >
              <div className="relative w-12 h-12">
                <div className="absolute inset-0 border-4 border-blue-500/20 dark:border-purple-500/20 rounded-full"></div>
                <div className="absolute inset-0 border-4 border-blue-600 dark:border-purple-500 rounded-full border-t-transparent animate-spin"></div>
              </div>
              <p className="text-sm font-medium text-gray-500 dark:text-zinc-400 tracking-wide">Loading bookings…</p>
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="bg-rose-50 dark:bg-rose-950/10 text-rose-700 dark:text-rose-400 p-5 rounded-2xl text-center border border-rose-100 dark:border-rose-900/20 max-w-md mx-auto flex flex-col items-center gap-3"
            >
              <ExclamationTriangleIcon className="w-8 h-8 text-rose-500" />
              <div>
                <p className="font-bold">Bookings could not be loaded</p>
                <p className="text-xs opacity-90 mt-1">{error}</p>
              </div>
            </motion.div>
          ) : shownBookings.length === 0 ? (
            <motion.div
              key="no-bookings"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-center py-20 border border-dashed border-gray-200 dark:border-zinc-800 rounded-3xl bg-white/40 dark:bg-zinc-900/10"
            >
              <CalendarDaysIcon className="w-12 h-12 mx-auto text-gray-300 dark:text-zinc-600 mb-3" />
              <p className="text-base font-semibold text-gray-700 dark:text-zinc-300">Nothing here</p>
              <p className="text-sm text-gray-400 dark:text-zinc-500 mt-0.5 mb-4">Change what is shown, or add a booking.</p>
              <button 
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-xl transition-colors"
              >
                Book a personal session
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="booking-list"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
            >
              {shownBookings.map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  onEdit={openEditModal}
                  onDelete={handleDeleteBookingClick}
                  onMarkAttendance={handleMarkAttendance}
                  can={can}
                  onConfirm={() => { setPrice(''); setConfirming(booking); }}
                  onCancel={() => { if (window.confirm(`Cancel ${booking.clientName}'s booking for ${booking.title}? They will be told.`)) void act(booking.id!, { status: 'CANCELLED' }); }}
                  onMoney={() => setPaying(booking)}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        </>
        )}
      </div>

      {(showScheduleModal || editingClass) && (
        <ClassForm companyId={companyId} cls={editingClass || undefined} trainers={options.trainers} locations={options.locations} currency={currency} onClose={() => { setShowScheduleModal(false); setEditingClass(null); }}
          onSaved={(message) => { toast.success(message); setShowScheduleModal(false); setEditingClass(null); refresh(); }} />
      )}
      {register && <ClassRegister companyId={companyId} scheduleId={register} onClose={() => setRegister('')} onChanged={refresh} />}
      {paying && <MoneyDialog companyId={companyId} path={`fitness-bookings/${paying.id}/payments`} title={`${paying.clientName}: ${paying.title}`} currency={paying.currency} due={paying.balanceDue} paid={paying.amountPaid - paying.refundAmount} canPay={can.takePayment} canRefund={can.refund} onClose={() => setPaying(null)} onDone={(message) => { toast.success(message); setPaying(null); refresh(); }} />}
      {confirming && (
        <Modal title={`Confirm ${confirming.clientName}`} onClose={() => setConfirming(null)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const b = confirming; setConfirming(null); void act(b.id, { status: 'CONFIRMED', ...(can.desk && price !== '' ? { price } : {}) }); }}>
            <p className="text-sm">{confirming.title}, {confirming.when}.{confirming.notes ? ` "${confirming.notes}"` : ''}</p>
            {can.desk && <label className="block"><span className={LABEL}>Price ({confirming.currency}), empty if nothing is due</span><input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={INPUT} /></label>}
            <button type="submit" className={`${PRIMARY} w-full`}>Confirm and tell them</button>
          </form>
        </Modal>
      )}

      {/* Modals Pipeline */}
      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onSave={handleSaveBooking}
        booking={currentBooking}
        companyId={companyId}
      />

      <ConfirmationModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={confirmDeleteBooking}
        title="Confirm Deletion"
        message={`Are you sure you want to delete the booking for "${bookingToDelete?.clientName || 'N/A'}"? One with payments or attendance is kept in the records.`}
        confirmText="Delete"
      />
    </div>
  );
}