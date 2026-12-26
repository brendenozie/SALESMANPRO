'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useStoreContext } from '@/contexts/StoreContext';
import { garmentProgress } from '@/components/site/services/garmentProgress';
import {
  CalendarDaysIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  DocumentCheckIcon,
  DevicePhoneMobileIcon,
} from '@heroicons/react/24/outline';

interface LookupResult {
  companyId: string;
  companyName: string;
  booking: {
    id: string;
    bookingReference: string;
    status: string;
    vertical: string;
    bookingDate: string;
    startTime: string;
    endTime?: string | null;
    durationMinutes: number;
    customerName: string;
    serviceName: string;
    serviceLocationType?: string;
    returnVisit?: { method: string; date: string; startTime: string } | null;
    items?: { marketplaceListingId?: string | null; title: string; quantity: number; totalPrice: number }[];
    marketplaceListingId?: string | null;
    assignedStaffId?: string | null;
    depositRequired: boolean;
    depositAmount: number;
    depositPaid: boolean;
    totalPrice: number;
    amountPaid: number;
    balanceDue: number;
    payable: boolean;
    staffName?: string | null;
    serviceAddress?: string | null;
    cancellationReason?: string | null;
    timeline: { status: string; label: string; at: string }[];
    messages: { id: string; from: 'CUSTOMER' | 'BUSINESS'; name: string; text: string; at: string }[];
    review: { rating: number; comment: string } | null;
    canReview: boolean;
  } | null;
  jobCard: {
    id: string;
    jobNumber: string;
    stage: string;
    vertical: string;
    customerName: string;
    diagnosticFindings?: string | null;
    estimatedLaborCost: number;
    estimatedPartsCost: number;
    finalAmount: number;
    isApprovedByCustomer: boolean;
    serviceName: string;
    estimatedReadyDate?: string | null;
    servicePayload?: {
      rackLocation?: string;
      turnaroundTier?: string;
      garments?: { id?: string; type?: string; qty?: number; fabric?: string; color?: string; status?: string }[];
    } | null;
  } | null;
  policies: {
    allowCustomerReschedule: boolean;
    allowCustomerCancel: boolean;
    changeBlockedReason?: string | null;
  };
  token?: string;
}

const STATUS_TEXT: Record<string, string> = {
  REQUESTED: 'Request received',
  PENDING_APPROVAL: 'Waiting for approval',
  AWAITING_DEPOSIT: 'Waiting for payment',
  CONFIRMED: 'Confirmed',
  RESCHEDULE_REQUESTED: 'New time requested',
  CHECKED_IN: 'Checked in',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Declined',
  NO_SHOW: 'Missed',
  EXPIRED: 'Expired',
};
const plain = (code: string) => STATUS_TEXT[code] || code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ');

interface SlotOption {
  startTime: string;
  endTime: string;
  available: boolean;
}

export default function ServiceBookingTracker() {
  const store = useStoreContext().storeFormData;
  const searchParams = useSearchParams();

  const [reference, setReference] = useState(searchParams.get('ref') || '');
  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [trackingToken, setTrackingToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const extractError = (raw: unknown, fallback: string) => {
    if (typeof raw === 'string' && raw.trim()) return raw;
    if (raw && typeof raw === 'object' && 'message' in raw && typeof (raw as any).message === 'string') {
      return (raw as any).message;
    }
    return fallback;
  };
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);

  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [mpesaPaying, setMpesaPaying] = useState(false);
  const [mpesaStatusText, setMpesaStatusText] = useState<string | null>(null);

  const companyId = (store as any)?.id || '';
  const slug = (store as any)?.slug || '';

  const performLookup = useCallback(
    async (refVal: string, phoneVal: string) => {
      if (!refVal.trim() || !phoneVal.trim()) {
        setError('Please enter both your Booking / Job Reference and Phone Number.');
        return;
      }
      setLoading(true);
      setError(null);
      setSuccessMsg(null);
      try {
        const params = new URLSearchParams({
          ref: refVal.trim(),
          phone: phoneVal.trim(),
        });
        if (companyId) params.set('companyId', companyId);
        if (slug) params.set('slug', slug);

        const res = await fetch(`/api/services/bookings/public?${params.toString()}`);
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Booking not found');
        }
        setResult(json.data);
        if (json.data?.token) setTrackingToken(json.data.token);
        if (json.data?.booking?.bookingDate) {
          setNewDate(json.data.booking.bookingDate);
        }
        if (!mpesaPhone && phoneVal.trim()) {
          setMpesaPhone(phoneVal.trim());
        }
      } catch (err: any) {
        setResult(null);
        setError(err?.message || 'Unable to find booking');
      } finally {
        setLoading(false);
      }
    },
    [companyId, slug]
  );

  const performTokenLookup = useCallback(async (tokenVal: string) => {
    if (!tokenVal.trim()) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const params = new URLSearchParams({ token: tokenVal.trim() });
      if (companyId) params.set('companyId', companyId);
      if (slug) params.set('slug', slug);
      const res = await fetch(`/api/services/bookings/public?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(extractError(json.error, 'Booking not found'));
      }
      setResult(json.data);
      if (json.data?.booking?.bookingReference) setReference(json.data.booking.bookingReference);
      else if (json.data?.jobCard?.jobNumber) setReference(json.data.jobCard.jobNumber);
      if (json.data?.booking?.bookingDate) setNewDate(json.data.booking.bookingDate);
    } catch (err: any) {
      setResult(null);
      setError(err?.message || 'Unable to find booking');
    } finally {
      setLoading(false);
    }
  }, [companyId, slug]);

  useEffect(() => {
    const qToken = searchParams.get('token');
    if (qToken) {
      setTrackingToken(qToken);
      performTokenLookup(qToken);
      return;
    }
    const qRef = searchParams.get('ref');
    const qPhone = searchParams.get('phone');
    if (qRef && qPhone) {
      performLookup(qRef, qPhone);
    }
  }, [performLookup, performTokenLookup, searchParams]);

  const loadAvailability = async (dateStr: string) => {
    if (!dateStr || !result?.companyId) return;
    setSlotsLoading(true);
    setSelectedSlot('');
    try {
      const params = new URLSearchParams({
        companyId: result.companyId,
        date: dateStr,
      });
      if (result.booking?.marketplaceListingId) {
        params.set('serviceId', result.booking.marketplaceListingId);
      }
      const res = await fetch(`/api/services/availability?${params.toString()}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.slots)) {
        setSlots(json.slots.filter((s: SlotOption) => s.available));
      } else {
        setSlots([]);
      }
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  const handleAction = async (
    action: 'CANCEL' | 'RESCHEDULE' | 'APPROVE_QUOTE' | 'REJECT_QUOTE' | 'MESSAGE' | 'REVIEW',
    extra: Record<string, any> = {}
  ): Promise<boolean> => {
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/services/bookings/public', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: trackingToken || undefined,
          bookingReference: reference.trim() || undefined,
          phone: phone.trim() || undefined,
          companyId: result?.companyId || companyId || undefined,
          slug: slug || undefined,
          action,
          ...extra,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(extractError(json.error, `Failed to ${action.toLowerCase()}`));
      }
      setResult(json.data);
      setConfirmCancel(false);
      setRescheduleOpen(false);
      setSuccessMsg(
        action === 'CANCEL'
          ? 'Your booking has been cancelled.'
          : action === 'MESSAGE'
            ? 'Your message has been sent.'
          : action === 'REVIEW'
            ? 'Thank you for your review.'
          : action === 'RESCHEDULE'
            ? json.data?.booking?.status === 'RESCHEDULE_REQUESTED'
              ? 'We have asked the business to confirm the new time.'
              : 'Your booking has been moved.'
            : action === 'REJECT_QUOTE'
              ? 'Quote declined. Our team has been notified.'
              : 'Quote approved! Your booking is confirmed.'
      );
      return true;
    } catch (err: any) {
      setError(err?.message || 'Action failed');
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const booking = result?.booking;
  const jobCard = result?.jobCard;
  const totalEstimated =
    (jobCard?.finalAmount || 0) > 0
      ? jobCard!.finalAmount
      : (jobCard?.estimatedLaborCost || 0) + (jobCard?.estimatedPartsCost || 0);
  // The server's figure: total less everything received.
  const balanceDue = booking?.payable ? booking.balanceDue : 0;

  const handleMpesaBalancePay = async () => {
    if (!result?.companyId || !booking || balanceDue <= 0) return;
    const payPhone = (mpesaPhone || phone).trim();
    if (!payPhone) {
      setError('Enter your M-Pesa phone number to pay.');
      return;
    }

    setMpesaPaying(true);
    setError(null);
    setSuccessMsg(null);
    setMpesaStatusText('Sending M-Pesa STK Push to your phone...');

    try {
      const res = await fetch('/api/services/bookings/public', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: trackingToken || undefined,
          bookingReference: booking.bookingReference,
          phone: phone.trim() || undefined,
          companyId: result.companyId,
          action: 'INITIATE_BALANCE_MPESA',
          mpesaPhone: payPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.checkoutRequestId) {
        throw new Error(data.error || 'Failed to initiate M-Pesa prompt');
      }

      setMpesaStatusText('Enter your M-Pesa PIN on your phone to complete payment...');
      const checkoutId = data.checkoutRequestId;
      let attempts = 0;

      const pollTimer = setInterval(async () => {
        attempts += 1;
        try {
          const pollRes = await fetch('/api/services/bookings/public', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: trackingToken || undefined,
              bookingReference: booking.bookingReference,
              phone: phone.trim() || undefined,
              companyId: result.companyId,
              action: 'CHECK_BALANCE_MPESA',
              checkoutRequestId: checkoutId,
            }),
          });
          const pollData = await pollRes.json();
          const txn = pollData.transaction;

          if (txn?.status === 'COMPLETED') {
            clearInterval(pollTimer);
            const settleRes = await fetch('/api/services/bookings/public', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                token: trackingToken || undefined,
                bookingReference: booking.bookingReference,
                phone: phone.trim() || undefined,
                companyId: result.companyId,
                action: 'SETTLE_BALANCE',
                checkoutRequestId: checkoutId,
              }),
            });
            const settleJson = await settleRes.json();
            if (settleRes.ok && settleJson.success) {
              setResult(settleJson.data);
              setSuccessMsg(`Payment received! Receipt: ${txn.mpesaReceiptNumber || checkoutId}`);
            } else {
              setError(settleJson.error || 'Payment received but booking sync failed.');
            }
            setMpesaPaying(false);
            setMpesaStatusText(null);
          } else if (txn?.status === 'FAILED' || txn?.status === 'CANCELLED' || attempts >= 24) {
            clearInterval(pollTimer);
            setMpesaPaying(false);
            setMpesaStatusText(null);
            setError(txn?.resultDesc || 'M-Pesa payment was not completed.');
          }
        } catch {
          if (attempts >= 24) {
            clearInterval(pollTimer);
            setMpesaPaying(false);
            setMpesaStatusText(null);
            setError('Timed out waiting for M-Pesa confirmation.');
          }
        }
      }, 3000);
    } catch (err: any) {
      setMpesaPaying(false);
      setMpesaStatusText(null);
      setError(err?.message || 'Unable to initiate M-Pesa payment');
    }
  };
  const canModifyBooking =
    booking &&
    ['REQUESTED', 'PENDING_APPROVAL', 'CONFIRMED', 'AWAITING_DEPOSIT', 'RESCHEDULE_REQUESTED'].includes(
      booking.status
    );

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Track & Manage Your Booking</h1>
        <p className="text-sm text-slate-500 mt-1">
          Enter your booking reference (e.g. BK-123456) or job number and the phone number used when booking.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            performLookup(reference, phone);
          }}
          className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value.toUpperCase())}
            placeholder="Ref (e.g. BK-123456)"
            className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            required
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone Number (e.g. 0712345678)"
            className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 disabled:opacity-60"
          >
            {loading ? <ArrowPathIcon className="w-4 h-4 animate-spin" /> : <MagnifyingGlassIcon className="w-4 h-4" />}
            Find Booking
          </button>
        </form>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
            <CheckCircleIcon className="w-5 h-5 shrink-0" />
            {successMsg}
          </div>
        )}
      </div>

      {result && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6">
          {booking && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {booking.bookingReference}
                  </span>
                  <h2 className="text-xl font-bold text-slate-900">{(booking.items?.length || 0) > 1 ? `${booking.items!.reduce((n, i) => n + (i.marketplaceListingId ? i.quantity : 0), 0)} items` : booking.serviceName}</h2>
                  <p className="text-sm text-slate-500">Booked for {booking.customerName}</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {plain(booking.status)}
                </span>
              </div>

              {booking.vertical === 'DRYCLEANING_LAUNDRY' && (() => {
                const p = garmentProgress(booking, jobCard);
                return p.closed ? null : (
                  <ol className="flex flex-wrap gap-x-2 gap-y-3" aria-label="Order progress">
                    {p.steps.map((s, i) => (
                      <li key={s} aria-current={i === p.at ? 'step' : undefined} className={`flex-1 min-w-[5rem] border-t-4 pt-2 text-sm ${i <= p.at ? 'border-emerald-600' : 'border-slate-200'} ${i === p.at ? 'font-bold text-slate-900' : 'text-slate-600'}`}>{s}</li>
                    ))}
                  </ol>
                );
              })()}

              {booking.returnVisit && !['CANCELLED', 'REJECTED', 'EXPIRED', 'NO_SHOW', 'COMPLETED'].includes(booking.status) && (
                <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">{booking.returnVisit.method === 'DELIVER' ? 'We bring your clothes back on' : 'Pick up your clothes on'} <strong>{new Date(`${booking.returnVisit.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, {booking.returnVisit.startTime}</strong>. To change this, send us a message below.</p>
              )}

              {(booking.items?.length || 0) > 0 && (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 text-sm text-slate-900">
                  {booking.items!.map((item, i) => (
                    <li key={i} className="flex justify-between gap-4 py-2.5"><span>{item.quantity} x {item.title}</span><span className="font-semibold">KES {item.totalPrice.toLocaleString()}</span></li>
                  ))}
                </ul>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 rounded-xl p-4">
                <div className="flex items-center gap-2.5">
                  <CalendarDaysIcon className="w-5 h-5 text-slate-400" />
                  <div>
                    <div className="text-xs text-slate-500">Date</div>
                    <div className="text-sm font-semibold text-slate-900">{booking.bookingDate}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <ClockIcon className="w-5 h-5 text-slate-400" />
                  <div>
                    <div className="text-xs text-slate-500">Time Slot</div>
                    <div className="text-sm font-semibold text-slate-900">
                      {booking.startTime}
                      {booking.endTime ? ` - ${booking.endTime}` : ''}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Payment Summary</div>
                  <div className="text-sm font-semibold text-slate-900">
                    KES {booking.totalPrice.toLocaleString()}
                    {booking.amountPaid > 0 && ` (KES ${booking.amountPaid.toLocaleString()} received)`}
                  </div>
                  {balanceDue > 0 && (
                    <div className="text-xs text-amber-700 font-medium">
                      Remaining Balance: KES {balanceDue.toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              {balanceDue > 0 && !['CANCELLED', 'REJECTED', 'NO_SHOW', 'EXPIRED'].includes(booking.status) && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
                  <div>
                    <div className="text-sm font-semibold text-emerald-950">
                      Pay Remaining Balance via M-Pesa
                    </div>
                    <div className="text-xs text-emerald-700">
                      {mpesaStatusText || `Amount due: KES ${balanceDue.toLocaleString()}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="tel"
                      value={mpesaPhone}
                      onChange={(e) => setMpesaPhone(e.target.value)}
                      placeholder="07XXXXXXXX"
                      disabled={mpesaPaying}
                      className="w-36 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={mpesaPaying}
                      onClick={handleMpesaBalancePay}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <DevicePhoneMobileIcon className="w-4 h-4" />
                      {mpesaPaying ? 'Processing...' : `Pay KES ${balanceDue.toLocaleString()}`}
                    </button>
                  </div>
                </div>
              )}

              {canModifyBooking && (
                <div className="flex flex-wrap gap-3 pt-2">
                  {result.policies.allowCustomerReschedule && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => {
                        const nextOpen = !rescheduleOpen;
                        setRescheduleOpen(nextOpen);
                        if (nextOpen && newDate) loadAvailability(newDate);
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Reschedule Appointment
                    </button>
                  )}
                  {result.policies.allowCustomerCancel && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => (confirmCancel ? handleAction('CANCEL') : setConfirmCancel(true))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircleIcon className="w-4 h-4" />
                      {confirmCancel ? 'Yes, cancel it' : 'Cancel Booking'}
                    </button>
                  )}
                </div>
              )}

              {canModifyBooking && result.policies.changeBlockedReason && (
                <p className="text-sm text-slate-600">{result.policies.changeBlockedReason}</p>
              )}
              {booking.cancellationReason && <p className="text-sm text-slate-600">Reason: {booking.cancellationReason}</p>}

              {rescheduleOpen && canModifyBooking && (
                <div className="mt-4 p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">New Date</label>
                      <input
                        type="date"
                        value={newDate}
                        min={new Date().toISOString().split('T')[0]}
                        onChange={(e) => {
                          setNewDate(e.target.value);
                          loadAvailability(e.target.value);
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      />
                    </div>
                    {slotsLoading && <span className="text-xs text-slate-500">Loading available slots...</span>}
                  </div>

                  {!slotsLoading && slots.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-2">Available Times</div>
                      <div className="flex flex-wrap gap-2">
                        {slots.map((slot) => (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => setSelectedSlot(slot.startTime)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${selectedSlot === slot.startTime
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'
                              }`}
                          >
                            {slot.startTime}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!slotsLoading && slots.length === 0 && newDate && (
                    <p className="text-xs text-amber-700">No open slots on this date. Please choose another date.</p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRescheduleOpen(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={!selectedSlot || actionLoading}
                      onClick={() => handleAction('RESCHEDULE', { newDate, newStartTime: selectedSlot })}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Confirm New Time
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {booking && booking.timeline.length > 0 && (
            <section className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-bold text-slate-900">Progress</h3>
              <ol className="mt-3 space-y-2 text-sm text-slate-700">
                {booking.timeline.map((t, i) => (
                  <li key={i} className="flex justify-between gap-4">
                    <span className={i === booking.timeline.length - 1 ? 'font-semibold text-slate-900' : ''}>{t.label}</span>
                    <span className="text-slate-500">
                      {new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {booking?.canReview && (
            <section className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-bold text-slate-900">{booking.review ? 'Your review' : 'How did it go?'}</h3>
              {booking.review ? (
                <p className="mt-2 text-sm text-slate-700">{booking.review.rating} out of 5. {booking.review.comment}</p>
              ) : (
                <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (rating) handleAction('REVIEW', { rating, comment }); }}>
                  <div className="flex gap-1" role="radiogroup" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} out of 5`} onClick={() => setRating(n)} className={`h-11 w-11 text-2xl ${n <= rating ? 'text-amber-500' : 'text-slate-300'}`}>★</button>
                    ))}
                  </div>
                  <textarea aria-label="Comment" rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell others about your visit (optional)" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900" />
                  <button type="submit" disabled={!rating || actionLoading} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Send review</button>
                </form>
              )}
            </section>
          )}

          {booking && (
            <section className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-bold text-slate-900">Messages with {result.companyName}</h3>
              {booking.messages.length > 0 && (
                <ul className="mt-3 space-y-2 text-sm">
                  {booking.messages.map((m) => (
                    <li key={m.id} className={`rounded-xl p-3 text-slate-800 ${m.from === 'BUSINESS' ? 'bg-slate-100' : 'ml-8 bg-indigo-50'}`}>
                      <p className="whitespace-pre-line">{m.text}</p>
                      <p className="mt-1 text-xs text-slate-500">{m.from === 'BUSINESS' ? result.companyName : 'You'}</p>
                    </li>
                  ))}
                </ul>
              )}
              <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={async (e) => { e.preventDefault(); if (message.trim() && (await handleAction('MESSAGE', { message: message.trim() }))) setMessage(''); }}>
                <input aria-label="Your message" value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} placeholder="Ask a question about this booking" className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900" />
                <button type="submit" disabled={!message.trim() || actionLoading} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Send</button>
              </form>
            </section>
          )}

          {jobCard && (
            <div className="border-t border-slate-200 pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Work Order {jobCard.jobNumber}
                  </span>
                  <h3 className="text-base font-bold text-slate-900">{jobCard.serviceName}</h3>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  {plain(jobCard.stage)}
                </span>
              </div>

              {jobCard.diagnosticFindings && (
                <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl">
                  <span className="font-semibold text-slate-800">Diagnostics / Notes: </span>
                  {jobCard.diagnosticFindings}
                </p>
              )}

              {jobCard.vertical === 'DRYCLEANING_LAUNDRY' && (
                <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-900">
                      Garment Care Progress
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {jobCard.servicePayload?.rackLocation && (
                        <span className="px-2 py-0.5 rounded bg-white border border-cyan-200 font-semibold text-cyan-800">
                          Rack: {jobCard.servicePayload.rackLocation}
                        </span>
                      )}
                      {jobCard.estimatedReadyDate && (
                        <span className="text-cyan-800 font-medium">
                          Ready By: {new Date(jobCard.estimatedReadyDate).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                  {Array.isArray(jobCard.servicePayload?.garments) && jobCard.servicePayload.garments.length > 0 ? (
                    <div className="divide-y divide-cyan-100 bg-white rounded-lg border border-cyan-100">
                      {jobCard.servicePayload.garments.map((g, idx) => (
                        <div key={g.id || idx} className="px-3 py-2 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-900">{g.qty || 1}× {g.type}</span>
                            {(g.fabric || g.color) && (
                              <span className="text-slate-500 ml-1.5">
                                ({[g.fabric, g.color].filter(Boolean).join(', ')})
                              </span>
                            )}
                          </div>
                          <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-900 font-semibold text-[11px]">
                            {String(g.status || 'TAGGED').replace(/_/g, ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-cyan-800">Your garments are currently at stage: {jobCard.stage.replace(/_/g, ' ')}.</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 text-sm bg-slate-50 p-3 rounded-xl">
                <div>
                  <div className="text-xs text-slate-500">Labor</div>
                  <div className="font-semibold">KES {jobCard.estimatedLaborCost.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Parts / Materials</div>
                  <div className="font-semibold">KES {jobCard.estimatedPartsCost.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Total Quote</div>
                  <div className="font-bold text-slate-900">KES {totalEstimated.toLocaleString()}</div>
                </div>
              </div>

              {['ESTIMATED', 'AWAITING_APPROVAL', 'QUOTE_SENT'].includes(jobCard.stage) && !jobCard.isApprovedByCustomer && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <div className="text-sm text-emerald-900">
                    <span className="font-semibold block">Quote Ready for Approval</span>
                    <span className="text-xs text-emerald-700">
                      Approve this estimate so our team can proceed, or decline if you prefer not to continue.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleAction('REJECT_QUOTE')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 bg-white text-rose-700 text-sm font-semibold hover:bg-rose-50 disabled:opacity-60"
                    >
                      <XCircleIcon className="w-4 h-4" />
                      Decline Quote
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleAction('APPROVE_QUOTE')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <DocumentCheckIcon className="w-4 h-4" />
                      Approve Quote
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

