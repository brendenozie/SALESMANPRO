'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import toast, { Toaster } from 'react-hot-toast';
import { CheckCircleIcon, CreditCardIcon, DevicePhoneMobileIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';

export default function PropertyCheckoutClient({ basePath = 'realestate' }: { basePath?: string }) {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = String(params?.slug || '');
  const bookingId = searchParams.get('bookingId');
  const feeId = searchParams.get('feeId');
  const paystackRef = searchParams.get('reference') || searchParams.get('trxref');

  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refused, setRefused] = useState<{ status: number; message: string } | null>(null);
  const [provider, setProvider] = useState<'MPESA' | 'PAYSTACK'>('MPESA');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [processing, setProcessing] = useState(false);
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);

  const loadCheckout = useCallback(async () => {
    if (!slug || (!bookingId && !feeId)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = bookingId ? `bookingId=${encodeURIComponent(bookingId)}` : `feeId=${encodeURIComponent(feeId!)}`;
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/property-checkout?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setRefused({ status: res.status, message: json.message || 'Unable to load payment details' });
        return;
      }
      setItem(json.data);
      if (json.data.methods && !json.data.methods.MPESA && json.data.methods.PAYSTACK) setProvider('PAYSTACK');
      if (json.data.paymentStatus === 'PAID') setPaid(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load checkout');
    } finally {
      setLoading(false);
    }
  }, [slug, bookingId, feeId]);

  useEffect(() => {
    loadCheckout();
  }, [loadCheckout]);

  const checked = useRef<string | null>(null);
  const verifyPayment = useCallback(
    async (reference: string) => {
      if (!item) return;
      const toastId = toast.loading('Checking your payment...');
      try {
        const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/property-checkout`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: item.kind,
            targetId: item.id,
            reference,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Payment not yet confirmed');
        }
        setPaid(true);
        toast.success(json.message || 'We have received your payment', { id: toastId });
        await loadCheckout();
      } catch (err: any) {
        toast.error(err.message, { id: toastId });
      }
    },
    [item, slug, loadCheckout]
  );

  useEffect(() => {
    if (paystackRef && item && !paid && checked.current !== paystackRef) {
      // Once: the check changes `item`, which would start it again.
      checked.current = paystackRef;
      verifyPayment(paystackRef);
    }
  }, [paystackRef, item, paid, verifyPayment]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setProcessing(true);
    const toastId = toast.loading(`Initiating ${provider} payment...`);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/property-checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: item.kind,
          targetId: item.id,
          provider,
          phoneNumber,
          email,
          callbackUrl: (() => {
            // Without a reference left over from an earlier attempt.
            const url = new URL(window.location.href);
            url.searchParams.delete('reference');
            url.searchParams.delete('trxref');
            return url.toString();
          })(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Payment initiation failed');
      }

      if (provider === 'PAYSTACK' && json.data.authorizationUrl) {
        toast.success('Redirecting to Paystack...', { id: toastId });
        window.location.href = json.data.authorizationUrl;
        return;
      }

      if (provider === 'MPESA' && json.data.checkoutRequestId) {
        setPendingRef(json.data.checkoutRequestId);
        toast.success(json.data.customerMessage || 'STK Push sent! Enter your M-Pesa PIN.', { id: toastId });
      }
    } catch (err: any) {
      toast.error(err.message || 'Payment failed', { id: toastId });
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{refused?.status === 401 ? 'Sign in to pay your rent' : refused ? 'This payment cannot be opened' : 'Nothing to pay'}</h1>
        <p className="text-slate-500 max-w-md">
          {refused?.status === 401 ? 'This invoice belongs to a tenant account. Sign in with the email your property manager has for you.' : refused?.message || 'Choose a stay or rent invoice in your portal to pay it.'}
        </p>
        {refused?.status === 401 && (
          <button
            onClick={() => { window.location.href = `https://auth.salesmanpro.store/signin?callbackUrl=${encodeURIComponent(window.location.href)}`; }}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
          >
            Sign In
          </button>
        )}
        <button
          onClick={() => router.push(`/${basePath}/profile`)}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm"
        >
          Go to My Portal
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4 font-sans">
      <Toaster position="top-right" />
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              {item.kind === 'BOOKING' ? 'Stay & Booking Payment' : 'Rent Invoice Payment'}
            </span>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-1">{item.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{item.description} · Ref: {item.reference}</p>
          </div>
          <ShieldCheckIcon className="w-8 h-8 text-emerald-600 shrink-0" />
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Amount Due</span>
          <span className="text-2xl font-black text-slate-900 dark:text-white">
            {item.currency} {Number(item.amountDue).toLocaleString()}
          </span>
        </div>

        {paid ? (
          <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
            <CheckCircleIcon className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="text-lg font-bold text-emerald-900 dark:text-emerald-200">Payment Confirmed</h2>
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              Your payment has been verified and recorded.
            </p>
            <button
              onClick={() => router.push(`/${basePath}/profile`)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
            >
              Return to Portal
            </button>
          </div>
        ) : (
          <form onSubmit={handlePay} className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={item.methods?.MPESA === false}
                onClick={() => setProvider('MPESA')}
                className={`disabled:opacity-40 disabled:cursor-not-allowed p-3.5 rounded-xl border text-left flex items-center gap-2.5 font-bold text-sm ${
                  provider === 'MPESA'
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <DevicePhoneMobileIcon className="w-5 h-5" /> M-Pesa STK Push
              </button>
              <button
                type="button"
                disabled={item.methods?.PAYSTACK === false}
                onClick={() => setProvider('PAYSTACK')}
                className={`disabled:opacity-40 disabled:cursor-not-allowed p-3.5 rounded-xl border text-left flex items-center gap-2.5 font-bold text-sm ${
                  provider === 'PAYSTACK'
                    ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <CreditCardIcon className="w-5 h-5" /> Card / Paystack
              </button>
            </div>

            {provider === 'MPESA' ? (
              <div>
                <label className="text-xs font-bold block mb-1.5">M-Pesa Phone Number (e.g. 0712345678)</label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="254712345678"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="text-xs font-bold block mb-1.5">Receipt Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={processing || (item.methods && !item.methods[provider])}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm"
            >
              {processing ? 'Processing...' : `Pay ${item.currency} ${Number(item.amountDue).toLocaleString()}`}
            </button>

            {item.methods && !item.methods.MPESA && !item.methods.PAYSTACK && (
              <p className="text-sm text-slate-600 dark:text-slate-300">Online payment is not set up here yet. Please pay the office.</p>
            )}

            {pendingRef && (
              <button
                type="button"
                onClick={() => verifyPayment(pendingRef)}
                className="w-full py-2.5 rounded-xl border border-emerald-600 text-emerald-700 font-bold text-sm"
              >
                I Have Entered My M-Pesa PIN — Verify Payment
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
