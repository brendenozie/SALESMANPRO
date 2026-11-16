'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Section from '@/components/site/Section/Section';
import NewsletterSection from '@/components/site/NewsletterSection/NewsletterSection';
import { CheckCircleIcon, ExclamationTriangleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

  export default function TravelCheckoutPage() {
    const { slug } = useParams() as { slug: string };
    const searchParams = useSearchParams();
    const bookingId = searchParams.get('bookingId');
    const reference = searchParams.get('reference') || searchParams.get('trxref');

    const [status, setStatus] = useState<'verifying' | 'confirmed' | 'error' | 'idle'>(
      bookingId && reference ? 'verifying' : 'idle',
    );
    const [booking, setBooking] = useState<any>(null);
    const [message, setMessage] = useState<string>('');

    useEffect(() => {
      if (!bookingId || !reference || !slug) return;

      let cancelled = false;
      (async () => {
        try {
          const res = await fetch(`/api/site/${slug}/travel/bookings/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bookingId, reference }),
          });
          const data = await res.json();
          if (cancelled) return;

          if (!res.ok || !data.success) {
            setStatus('error');
            setMessage(data.message || 'Payment verification failed');
          } else {
            setStatus('confirmed');
            setBooking(data.data);
            setMessage(data.message || 'Booking confirmed!');
          }
        } catch (err: any) {
          if (!cancelled) {
            setStatus('error');
            setMessage(err.message || 'Unable to verify payment');
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [bookingId, reference, slug]);

    return (
      <div className="bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200 min-h-screen">
                <Section title="Travel Checkout & Confirmation" background="none">
                  <div className="max-w-2xl mx-auto bg-white dark:bg-gray-800 rounded-2xl shadow-md p-8 text-center">
                    {status === 'verifying' && (
                      <div className="py-10 space-y-4">
                        <ArrowPathIcon className="w-12 h-12 mx-auto text-indigo-600 animate-spin" />
                        <h2 className="text-2xl font-bold">Verifying Your Payment...</h2>
                        <p className="text-sm text-gray-500">Please wait while we confirm your transaction with the payment provider.</p>
                      </div>
                    )}

          {status === 'confirmed' && booking && (
            <div className="py-6 space-y-4">
              <CheckCircleIcon className="w-16 h-16 mx-auto text-emerald-500" />
              <h2 className="text-3xl font-black text-slate-900 dark:text-white">Booking Confirmed!</h2>
              <p className="text-slate-600 dark:text-slate-300">{message}</p>
              <div className="mt-6 bg-slate-50 dark:bg-slate-900/50 rounded-xl p-5 text-left space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Booking Reference:</span>
                  <span className="font-bold">{booking.bookingRef || booking.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Package:</span>
                  <span className="font-bold">{booking.title}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount Paid:</span>
                  <span className="font-bold text-emerald-600">
                    {booking.currency || 'KES'} {Number(booking.amountPaid ?? 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Balance Due:</span>
                  <span className="font-bold">
                    {booking.currency || 'KES'} {Number(booking.balanceDue ?? 0).toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="pt-6 flex justify-center gap-4">
                <Link
                  href="/travel/profile"
                  className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors"
                >
                  View My Trips
                </Link>
                <Link
                  href="/travel/listings"
                  className="px-6 py-3 border border-slate-200 font-bold rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Explore More Tours
                </Link>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="py-8 space-y-4">
              <ExclamationTriangleIcon className="w-14 h-14 mx-auto text-rose-500" />
              <h2 className="text-2xl font-bold text-rose-600">Verification Issue</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
              <Link
                href="/travel/profile"
                className="inline-block mt-4 px-6 py-3 bg-slate-900 text-white font-bold rounded-xl"
              >
                Check My Trips
              </Link>
            </div>
          )}

          {status === 'idle' && (
            <div className="py-8 space-y-4">
              <h2 className="text-2xl font-bold">Ready to Book a Journey?</h2>
              <p className="text-sm text-slate-500">
                Select any tour package and departure date to complete your reservation securely.
              </p>
              <Link
                href="/travel/listings"
                className="inline-block mt-2 px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700"
              >
                Browse Tour Packages
              </Link>
            </div>
          )}
        </div>
      </Section>
      <NewsletterSection />
    </div>
                  );
}
