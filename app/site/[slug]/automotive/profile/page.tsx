'use client';
import { useParams as _useDownloadsParams } from "next/navigation";
import _CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";

import React, { useState, useEffect } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
    UserCircleIcon,
    ArrowRightOnRectangleIcon,
ChatBubbleLeftRightIcon,
  CalendarDaysIcon,
  DocumentTextIcon,
  ShoppingBagIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

  function AutomotiveCustomerPortal() {
    const { data: session, status } = useSession();
    const { slug } = useParams() as { slug: string };

    const [activeTab, setActiveTab] = useState<'inquiries' | 'showings' | 'quotations' | 'orders' | 'service'>('inquiries');
    const [inquiries, setInquiries] = useState<any[]>([]);
    const [showings, setShowings] = useState<any[]>([]);
    const [quotations, setQuotations] = useState<any[]>([]);
    const [orders, setOrders] = useState<any[]>([]);
    const [serviceBookings, setServiceBookings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      if (status === 'authenticated' && session?.user) {
        (async () => {
          try {
            setLoading(true);
            const res = await fetch(`${apiBaseUrl}/site/${slug}/me/automotive`);
            if (res.ok) {
              const data = await res.json();
              setInquiries(data.inquiries || []);
              setShowings(data.showings || []);
              setQuotations(data.quotations || []);
              setOrders(data.orders || []);
              setServiceBookings(data.serviceBookings || []);
            }
          } finally {
            setLoading(false);
          }
        })();
      } else if (status === 'unauthenticated') {
        setLoading(false);
      }
    }, [status, session, slug]);

    if (status === 'loading' || loading) {
      return (
          <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <div className="animate-pulse text-lg text-slate-500">Loading your garage & activity...</div>
          </div>
          );
  }

          if (status === 'unauthenticated') {
    return (
                <section className="flex items-center justify-center min-h-screen bg-slate-50 px-4">
                  <div className="text-center max-w-md bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
                    <UserCircleIcon className="w-16 h-16 mx-auto text-slate-400 mb-4" />
                    <h2 className="text-2xl font-bold text-slate-900 mb-2">Sign in to Your Automotive Portal</h2>
                    <p className="text-sm text-slate-500 mb-6">
                      Track your vehicle enquiries, test drives, quotations, reservations, and service appointments.
                    </p>
                    <Link
                      href="/auth/signin"
                      className="inline-block px-6 py-3 bg-slate-900 hover:bg-blue-600 text-white font-semibold rounded-xl text-sm transition"
                    >
                      Sign In
                    </Link>
                  </div>
                </section>
                );
  }

                const tabs = [
                {id: 'inquiries', label: `Enquiries (${inquiries.length})`, icon: ChatBubbleLeftRightIcon },
                {id: 'showings', label: `Test Drives (${showings.length})`, icon: CalendarDaysIcon },
                {id: 'quotations', label: `Quotations (${quotations.length})`, icon: DocumentTextIcon },
                {id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBagIcon },
                {id: 'service', label: `Service (${serviceBookings.length})`, icon: WrenchScrewdriverIcon },
                ] as const;

                return (
                        <div className="min-h-screen bg-slate-50 text-slate-900 py-10 px-4">
                          <div className="max-w-5xl mx-auto space-y-6">
                            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div>
                                <h1 className="text-2xl font-bold">{session?.user?.name || 'Customer Portal'}</h1>
                                <p className="text-sm text-slate-500">{session?.user?.email}</p>
                              </div>
                                <div className="flex items-center gap-3">
                                  <Link
                                    href="/automotive/listings"
                                    className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-blue-600 transition"
                                  >
                                    Browse Vehicles
                                  </Link>
                                  <button
                                    onClick={() => signOut()}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50"
                                  >
                                    <ArrowRightOnRectangleIcon className="w-4 h-4" />
                                    Sign Out
                                  </button>
                                </div>
                            </div>

                              <div className="flex flex-wrap gap-2">
                                {tabs.map((t) => (
                                  <button
                                    key={t.id}
                                    onClick={() => setActiveTab(t.id)}
                                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${activeTab === t.id
                                        ? 'bg-slate-900 text-white shadow-sm'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                      }`}
                                  >
                                    <t.icon className="w-4 h-4" />
                                    {t.label}
                                  </button>
                                ))}
                              </div>

                                        <div className="bg-white rounded-2xl border border-slate-200 p-6">
                                          {activeTab === 'inquiries' && (
                                            <div className="space-y-3">
                                              {inquiries.length === 0 ? (
                                                <p className="text-sm text-slate-500">No vehicle enquiries or reservations submitted yet.</p>
                                              ) : (
                                                inquiries.map((inq) => (
                  <div key={inq.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex justify-between gap-4">
                    <div>
                      <div className="font-semibold text-slate-900">{inq.propertyName || 'Vehicle Enquiry'}</div>
                      <p className="text-sm text-slate-600 mt-1">{inq.message}</p>
                    </div>
                    <span className="h-fit px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
                      {inq.status}
                    </span>
                  </div>
                                          ))
              )}
                                        </div>
          )}

                                              {activeTab === 'showings' && (
                                                <div className="space-y-3">
                                                  {showings.length === 0 ? (
                                                    <p className="text-sm text-slate-500">No test drives or viewings scheduled.</p>
                                                  ) : (
                                                    showings.map((s) => (
                                                      <div key={s.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex justify-between gap-4">
                                                        <div>
                                                          <div className="font-semibold">{s.propertyName || 'Vehicle Viewing'}</div>
                                                          <div className="text-xs text-slate-500 mt-1">
                                                            {s.dateTime ? new Date(s.dateTime).toLocaleString() : ''}
                                                          </div>
                                                        </div>
                                                        <span className="h-fit px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                                                          {s.status}
                                                        </span>
                                                      </div>
                                            ))
              )}
                                          </div>
          )}

                                                  {activeTab === 'quotations' && (
                                                    <div className="space-y-3">
                                                      {quotations.length === 0 ? (
                                                        <p className="text-sm text-slate-500">No quotations issued yet.</p>
                                                      ) : (
                                                        quotations.map((q) => (
                                                          <div key={q.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex justify-between gap-4">
                                                            <div>
                                                              <div className="font-mono font-bold">{q.quotationNumber}</div>
                                                              <div className="text-sm text-slate-600">
                                                                Total: {q.currency || 'KES'} {Number(q.totalAmount || 0).toLocaleString()}
                                                              </div>
                                                            </div>
                                                            <span className="h-fit px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                                                              {q.status}
                                                            </span>
                                                          </div>
                                                        ))
                                                      )}
                                                    </div>
                                                  )}

                                                    {activeTab === 'orders' && (
                                                      <div className="space-y-3">
                                                        {orders.length === 0 ? (
                                                          <p className="text-sm text-slate-500">No vehicle orders or payments recorded yet.</p>
                                                        ) : (
                                                          orders.map((o) => (
                  <div key={o.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex justify-between gap-4">
                    <div>
                      <div className="font-mono font-bold">{o.orderNumber || o.id}</div>
                      <div className="text-sm text-slate-600">
                        Amount: KES {Number(o.totalFinalPrice || 0).toLocaleString()} • Payment: {o.paymentStatus}
                      </div>
                    </div>
                    <span className="h-fit px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-800">
                      {o.status}
                    </span>
                  </div>
                                                    ))
              )}
                                                  </div>
          )}

                                                      {activeTab === 'service' && (
                                                        <div className="space-y-3">
                                                          {serviceBookings.length === 0 ? (
                                                            <p className="text-sm text-slate-500">No service appointments booked yet.</p>
                                                          ) : (
                                                            serviceBookings.map((b) => (
                                                              <div key={b.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex justify-between gap-4">
                                                                <div>
                                                                  <div className="font-mono font-bold">{b.bookingReference || b.id}</div>
                                                                  <div className="text-sm text-slate-600">
                                                                    {b.bookingDate ? new Date(b.bookingDate).toLocaleDateString() : ''} at {b.startTime}
                                                                  </div>
                                                          {b.notes && <p className="text-xs text-slate-500 mt-1">{b.notes}</p>}
                                                        </div>
                                                        <span className="h-fit px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700">
                                                          {b.status}
                                                        </span>
                                                      </div>
                                                  ))
              )}
                                                </div>
          )}
                                          </div>
                                        </div>
                                      </div>
                                      );
}


export default function ProfileWithDownloadsWrapper(props: any) {
  const _params = _useDownloadsParams();
  const _slug = String((_params as any)?.slug || "");
  return (
    <>
      <AutomotiveCustomerPortal {...props} />
      {_slug && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <_CustomerDownloadsPanel slug={_slug} />
        </div>
      )}
    </>
  );
}
