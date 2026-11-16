'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Section from '@/components/site/Section/Section';
import { CheckCircleIcon, ShieldCheckIcon, BanknotesIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { useStore } from '@/contexts/StoreContext';
import { useStateContext } from '@/contexts/ContextProvider';

  function AutomotiveCheckoutInner() {
    const store = useStore();
    const params = useParams();
    const searchParams = useSearchParams();
    const slug = String(params?.slug || store?.slug || '');
    const vehicleId = searchParams?.get('vehicleId') || '';
    const { cart } = useStateContext();

    const [vehicle, setVehicle] = useState<any>(null);
    const [loadingVehicle, setLoadingVehicle] = useState(Boolean(vehicleId));
    const [customerName, setCustomerName] = useState('');
    const [customerEmail, setCustomerEmail] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [paymentMethod, setPaymentMethod] = useState<'MPESA_DEPOSIT' | 'PAYSTACK' | 'BANK_TRANSFER'>('MPESA_DEPOSIT');
    const [depositAmount, setDepositAmount] = useState('');
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [confirmation, setConfirmation] = useState<any>(null);

    const currency = (store as any)?.currency || 'KES';

    useEffect(() => {
      if (!vehicleId || !slug) {
        setLoadingVehicle(false);
        return;
      }
      let active = true;
      (async () => {
        try {
          const res = await fetch(`/api/site/${slug}/products/${vehicleId}`);
          if (res.ok) {
            const json = await res.json();
            const item = json?.data || json?.product || json;
            if (active && item) {
              setVehicle(item);
              const price = Number(item.finalPrice ?? item.sellingPrice ?? 0);
              if (price > 0) {
                setDepositAmount(String(Math.round(price * 0.1)));
              }
            }
          }
        } catch {
          // Fallback handled in UI
        } finally {
          if (active) setLoadingVehicle(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [vehicleId, slug]);

    const cartTotal = Array.isArray(cart)
      ? cart.reduce((sum: number, item: any) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0)
      : 0;

    const askingPrice = vehicle
      ? Number(vehicle.finalPrice ?? vehicle.sellingPrice ?? 0)
      : cartTotal;

    const handleReserve = async (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      if (!vehicleId) {
        setError('Please select a vehicle from the showroom to reserve.');
        return;
      }
      if (!customerName.trim() || !customerPhone.trim()) {
        setError('Please enter your full name and phone number.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch(`/api/site/${slug}/automotive/reserve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vehicleId,
            customerName: customerName.trim(),
            customerEmail: customerEmail.trim(),
            customerPhone: customerPhone.trim(),
            paymentMethod,
            depositAmount: Number(depositAmount || 0),
            notes: notes.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Reservation failed');
        }
        setConfirmation(json.data);
      } catch (err: any) {
        setError(err?.message || 'Could not complete reservation.');
      } finally {
        setSubmitting(false);
      }
    };

    if (!store) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <p className="text-xl">Dealership not found</p>
        </div>
      );
    }

    return (
                <div className="bg-slate-50 text-slate-900 min-h-screen">
                  <Section title="Vehicle Reservation & Checkout" background="none">
                    <div className="max-w-4xl mx-auto">
                      {confirmation ? (
                        <div className="bg-white rounded-2xl shadow-md border border-slate-200 p-8 text-center space-y-4">
                          <CheckCircleIcon className="w-16 h-16 text-emerald-600 mx-auto" />
                          <h2 className="text-2xl font-bold">Reservation Confirmed</h2>
                          <p className="text-slate-600">
                            Reference <span className="font-mono font-bold">{confirmation.reservationReference}</span> for{' '}
                            <span className="font-semibold">{confirmation.vehicleName}</span>.
                          </p>
                          <p className="text-sm text-slate-500">
                            Our dealership team has locked this vehicle and will contact you on {customerPhone} to finalize{' '}
                            {paymentMethod.replace('_', ' ')} settlement.
                          </p>
                          <div className="pt-4">
                            <Link
                              href="/automotive/listings"
                              className="inline-block px-6 py-3 bg-slate-900 text-white rounded-xl font-semibold text-sm hover:bg-blue-600 transition"
                            >
                              Back to Showroom
                            </Link>
                          </div>
                        </div>
                    ) : (
                    <form onSubmit={handleReserve} className="grid grid-cols-1 md:grid-cols-12 gap-8">
                      <div className="md:col-span-7 bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5">
                        <h2 className="text-lg font-bold flex items-center gap-2">
                          <ShieldCheckIcon className="w-5 h-5 text-blue-600" />
                          Buyer & Reservation Details
                        </h2>

                          {error && (
                            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                              {error}
                            </div>
                          )}

                                  <div className="space-y-4">
                                    <div>
                                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Full Name *</label>
                                      <input
                                        type="text"
                                        required
                                        value={customerName}
                                        onChange={(e) => setCustomerName(e.target.value)}
                                        placeholder="e.g. Jane Wanjiku"
                                        className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
                                      />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                      <div>
                                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Phone (M-Pesa / Call) *</label>
                                        <input
                                          type="tel"
                                          required
                                          value={customerPhone}
                                          onChange={(e) => setCustomerPhone(e.target.value)}
                                          placeholder="+254 7XX XXX XXX"
                                          className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Email</label>
                                        <input
                                          type="email"
                                          value={customerEmail}
                                          onChange={(e) => setCustomerEmail(e.target.value)}
                                          placeholder="you@example.com"
                                          className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
                                        />
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-2">Payment / Deposit Method</label>
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {[
                                          { id: 'MPESA_DEPOSIT', label: 'M-Pesa Deposit', icon: PhoneIcon },
                                          { id: 'PAYSTACK', label: 'Card / Paystack', icon: BanknotesIcon },
                                          { id: 'BANK_TRANSFER', label: 'Bank Transfer', icon: BanknotesIcon },
                                        ].map((opt) => (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setPaymentMethod(opt.id as any)}
                                            className={`p-3 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 transition ${paymentMethod === opt.id
                                                ? 'border-blue-600 bg-blue-50 text-blue-700'
                                                : 'border-slate-200 hover:bg-slate-50'
                                              }`}
                                          >
                                            <opt.icon className="w-4 h-4 shrink-0" />
                                            <span>{opt.label}</span>
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                                        Reservation Deposit ({currency})
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        value={depositAmount}
                                        onChange={(e) => setDepositAmount(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Notes / Trade-In Info</label>
                                      <textarea
                                        rows={3}
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        placeholder="Preferred inspection date, financing request, or trade-in vehicle details..."
                                        className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
                                      />
                                    </div>
                                  </div>
                                </div>

                                    <div className="md:col-span-5 bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5 h-fit">
                                      <h2 className="text-lg font-bold">Reservation Summary</h2>
                                      {loadingVehicle ? (
                                        <p className="text-sm text-slate-500">Loading vehicle details...</p>
                                      ) : vehicle ? (
                                        <div className="space-y-3 text-sm">
                                          <div className="font-bold text-base text-slate-900">{vehicle.name}</div>
                                          <div className="flex justify-between text-slate-600">
                                            <span>Asking Price</span>
                                            <span className="font-semibold">{currency} {askingPrice.toLocaleString()}</span>
                                          </div>
                                          <div className="flex justify-between text-slate-600">
                                            <span>Reservation Deposit</span>
                                            <span className="font-semibold text-blue-600">
                                              {currency} {Number(depositAmount || 0).toLocaleString()}
                                            </span>
                                          </div>
                                        </div>
                                      ) : (
                                      <div className="text-sm text-slate-500 space-y-2">
                                        <p>No specific vehicle selected.</p>
                                        <Link href="/automotive/listings" className="text-blue-600 font-semibold underline">
                                          Browse Showroom Inventory
                                        </Link>
                                      </div>
                )}

                                      <button
                                        type="submit"
                                        disabled={submitting || !vehicleId}
                                        className="w-full py-3.5 bg-slate-900 hover:bg-blue-600 disabled:opacity-50 text-white rounded-xl font-bold text-sm transition"
                                      >
                                        {submitting ? 'Confirming Reservation...' : 'Confirm Vehicle Reservation'}
                                      </button>
                                    </div>
            </form>
          )}
                            </div>
      </Section>
                      </div>
                      );
}

                      export default function CheckoutPage() {
  return (
                      <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading checkout...</div>}>
                        <AutomotiveCheckoutInner />
                      </Suspense>
                      );
}
