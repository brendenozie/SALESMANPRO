"use client";

import React, { useState, useEffect } from 'react';
import {
  ShoppingCartIcon,
  CheckCircleIcon,
  TagIcon,
  DevicePhoneMobileIcon,
  SparklesIcon,
  BuildingStorefrontIcon,
  SunIcon,
  MoonIcon,
} from '@heroicons/react/24/outline';
import { CFDPayload, CFDQueueTicket } from '@/lib/pos/useCustomerFacingDisplay';

export default function CustomerFacingDisplayPage() {
  const [data, setData] = useState<CFDPayload | null>(null);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [slideIndex, setSlideIndex] = useState(0);
  const [darkMode, setDarkMode] = useState(true);
  const [publicQueue, setPublicQueue] = useState<{
    storeName?: string;
    nowServing: CFDQueueTicket[];
    waiting: CFDQueueTicket[];
  }>({ nowServing: [], waiting: [] });

  // Promotional Slides when cart is empty / idle
  const promoSlides = [
    {
      title: 'Welcome to our store!',
      subtitle: 'Experience fast, friendly & contactless checkout.',
      bg: 'from-indigo-600 via-indigo-700 to-slate-900 dark:from-indigo-950 dark:via-indigo-950 dark:to-slate-950',
      badge: 'Welcome',
    },
    {
      title: 'Pay with M-Pesa or Card',
      subtitle: 'Instant STK push prompt directly to your mobile phone.',
      bg: 'from-emerald-600 via-teal-700 to-slate-900 dark:from-emerald-950 dark:via-teal-950 dark:to-slate-950',
      badge: 'Payment Options',
    },
    {
      title: 'Ask About Special Member Offers',
      subtitle: 'Earn reward points on every qualifying purchase today.',
      bg: 'from-amber-600 via-orange-700 to-slate-900 dark:from-amber-950 dark:via-slate-900 dark:to-black',
      badge: 'Store Perks',
    },
  ];

  // Rotate promo slides every 7 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % promoSlides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [promoSlides.length]);

  // Live Digital Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // BroadcastChannel Listener
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const channel = new BroadcastChannel('salesmanpro_pos_cfd_channel');
    channel.onmessage = (event: MessageEvent<CFDPayload>) => {
      if (event.data) {
        if (event.data.type === 'QUEUE_SYNC' && event.data.queue) {
          setPublicQueue((prev) => ({
            storeName: event.data.storeName || prev.storeName,
            nowServing: event.data.queue!.nowServing,
            waiting: event.data.queue!.waiting,
          }));
          return;
        }
        setData(event.data);
        if (event.data.queue) {
          setPublicQueue((prev) => ({
            storeName: event.data.storeName || prev.storeName,
            nowServing: event.data.queue!.nowServing,
            waiting: event.data.queue!.waiting,
          }));
        }
      }
    };

    return () => {
      channel.close();
    };
  }, []);

  // Poll PII-safe public queue when ?companyId= or ?slug= is present (or received from POS)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const companyIdParam = params.get('companyId') || data?.companyId;
    const slugParam = params.get('slug');
    if (!companyIdParam && !slugParam) return;

    const query = companyIdParam
      ? `companyId=${encodeURIComponent(companyIdParam)}`
      : `slug=${encodeURIComponent(slugParam!)}`;

    const fetchQueue = async () => {
      try {
        const res = await fetch(`/api/services/queue/public?${query}`, { cache: 'no-store' });
        const json = await res.json();
        if (json?.success) {
          setPublicQueue({
            storeName: json.storeName,
            nowServing: json.nowServing || [],
            waiting: json.waiting || [],
          });
        }
      } catch {
        // Silent retry on next interval
      }
    };

    fetchQueue();
    const timer = setInterval(fetchQueue, 10000);
    return () => clearInterval(timer);
  }, [data?.companyId]);

  const hasItems = data && data.items && data.items.length > 0;
  const isPaymentPending = data?.type === 'PAYMENT_PENDING';
  const isPaymentSuccess = data?.type === 'PAYMENT_SUCCESS';
  const hasQueue = publicQueue.nowServing.length > 0 || publicQueue.waiting.length > 0;

  return (
    <div className={`${darkMode ? 'dark' : ''} min-h-screen font-sans select-none overflow-hidden`}>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col transition-colors duration-200">

        {/* TOP HEADER */}
        <header className="h-20 bg-white/80 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between backdrop-blur-md shrink-0 shadow-sm">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30 text-white shrink-0">
              <BuildingStorefrontIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div>
              <h1 className="text-lg sm:text-2xl font-black tracking-tight truncate max-w-[200px] sm:max-w-none">
                {data?.storeName || publicQueue.storeName || 'SalesmanPro POS'}
              </h1>
              <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                Terminal: <span className="text-indigo-600 dark:text-indigo-400">{data?.terminalId || 'T01'}</span> | Cashier:{' '}
                <span className="text-slate-700 dark:text-slate-200">{data?.cashierName || 'Staff'}</span>
              </p>
            </div>
          </div>

          {/* Digital Clock, Theme Toggle & Status */}
          <div className="flex items-center gap-4 sm:gap-6">
            <div className="hidden sm:block text-right">
              <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold block">Local Time</span>
              <span className="text-xl sm:text-2xl font-mono font-bold text-slate-700 dark:text-slate-200">{currentTime}</span>
            </div>

            {/* Theme Toggle Button */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              title="Toggle Theme"
            >
              {darkMode ? <SunIcon className="w-4 h-4 text-amber-400" /> : <MoonIcon className="w-4 h-4 text-indigo-600" />}
            </button>

            <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shadow-lg shadow-emerald-500/50" />
          </div>
        </header>

        {/* MAIN SCREEN BODY */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* PAYMENT SUCCESS CELEBRATION */}
          {isPaymentSuccess ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 bg-gradient-to-b from-emerald-500/10 via-slate-50 dark:via-slate-950 to-slate-50 dark:to-slate-950 text-center animate-in zoom-in-95 duration-200">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center mb-6 shadow-2xl shadow-emerald-500/30 animate-bounce">
                <CheckCircleIcon className="w-14 h-14 sm:w-16 sm:h-16 text-emerald-500 dark:text-emerald-400" />
              </div>
              <h2 className="text-3xl sm:text-5xl font-black tracking-tight mb-3">
                Payment Confirmed!
              </h2>
              <p className="text-base sm:text-xl text-slate-600 dark:text-slate-300 max-w-md mb-8">
                Thank you for shopping with us! Your receipt is printing below.
              </p>
              <div className="p-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-left w-full max-w-sm shadow-xl">
                <div className="flex justify-between py-1 text-sm text-slate-500 dark:text-slate-400">
                  <span>Amount Paid:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {data?.currencySymbol} {data?.total?.toFixed(2)}
                  </span>
                </div>
                {data?.changeDue && data.changeDue > 0 ? (
                  <div className="flex justify-between py-2 text-lg font-bold text-emerald-600 dark:text-emerald-400 border-t border-slate-100 dark:border-slate-800 mt-2">
                    <span>Change Due:</span>
                    <span>
                      {data?.currencySymbol} {data.changeDue.toFixed(2)}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          ) : !hasItems && hasQueue ? (
            /* LIVE PII-SAFE LOBBY QUEUE DISPLAY */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-10 bg-slate-100 dark:bg-slate-950 overflow-hidden">
              <div className="lg:col-span-6 flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-emerald-500/30 p-6 sm:p-8 shadow-xl">
                <div className="flex items-center justify-between mb-6">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-black uppercase tracking-widest">
                    Now Serving / Called
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    {publicQueue.nowServing.length} Active
                  </span>
                </div>
                <div className="flex-1 space-y-4 overflow-y-auto">
                  {publicQueue.nowServing.length > 0 ? (
                    publicQueue.nowServing.map((t, idx) => (
                      <div
                        key={`${t.ticketNumber}-${idx}`}
                        className="flex items-center justify-between p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30"
                      >
                        <div>
                          <div className="text-3xl sm:text-4xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                            {t.ticketNumber}
                          </div>
                          <div className="text-sm font-semibold text-slate-600 dark:text-slate-300 mt-1">
                            {t.serviceName}
                          </div>
                        </div>
                        <span className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-black uppercase tracking-wider">
                          {t.status === 'CALLED' ? 'Proceed Now' : 'In Service'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                      Waiting for next customer call...
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl">
                <div className="flex items-center justify-between mb-6">
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-black uppercase tracking-widest">
                    Up Next / Waiting
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    {publicQueue.waiting.length} Waiting
                  </span>
                </div>
                <div className="flex-1 space-y-3 overflow-y-auto">
                  {publicQueue.waiting.length > 0 ? (
                    publicQueue.waiting.map((t, idx) => (
                      <div
                        key={`${t.ticketNumber}-${idx}`}
                        className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-4">
                          <span className="text-xl sm:text-2xl font-black font-mono text-slate-800 dark:text-white">
                            {t.ticketNumber}
                          </span>
                          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                            {t.serviceName}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          ~{t.estimatedWaitMinutes ?? 15}m wait
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                      No customers waiting in queue.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : !hasItems ? (
            /* IDLE / PROMOTIONAL SLIDESHOW */
            <div
              className={`flex-1 flex flex-col justify-center items-center p-6 sm:p-16 text-center transition-all duration-700 bg-gradient-to-br ${promoSlides[slideIndex].bg} text-white`}
            >
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-bold uppercase tracking-wider mb-6 shadow-lg">
                <SparklesIcon className="w-4 h-4 text-amber-300" />
                {promoSlides[slideIndex].badge}
              </div>
              <h2 className="text-3xl sm:text-6xl font-black tracking-tight max-w-3xl leading-tight mb-4">
                {promoSlides[slideIndex].title}
              </h2>
              <p className="text-base sm:text-2xl text-slate-100 max-w-2xl font-normal leading-relaxed mb-12 opacity-90">
                {promoSlides[slideIndex].subtitle}
              </p>

              <div className="flex items-center gap-3">
                {promoSlides.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-2.5 rounded-full transition-all duration-300 ${idx === slideIndex ? 'w-10 bg-white' : 'w-2.5 bg-white/30'
                      }`}
                  />
                ))}
              </div>
            </div>
          ) : (
            /* ACTIVE CART CHECKOUT DISPLAY (RESPONSIVE SPLIT OR STACK) */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">

              {/* LEFT: LIVE ITEMIZED CART */}
              <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <ShoppingCartIcon className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight">Your Items</h2>
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 px-3 py-1 rounded-full">
                    {data?.items.reduce((s, it) => s + it.quantity, 0)} Units
                  </span>
                </div>

                {/* Items List */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
                  {data?.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 shadow-sm transition hover:border-slate-300 dark:hover:border-slate-700"
                    >
                      <div className="flex-1 pr-3 min-w-0">
                        <h3 className="text-sm sm:text-lg font-bold truncate">{item.name}</h3>
                        {item.variantText ? (
                          <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-0.5">{item.variantText}</p>
                        ) : null}
                        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {data?.currencySymbol} {item.unitPrice.toFixed(2)} each
                        </p>
                      </div>

                      <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                        <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono font-bold text-xs sm:text-sm">
                          x{item.quantity}
                        </span>
                        <span className="text-base sm:text-xl font-black font-mono min-w-[80px] sm:min-w-[100px] text-right">
                          {data?.currencySymbol} {item.subtotal.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* RIGHT: TOTAL & PAYMENT PROMPT */}
              <div className="lg:col-span-5 flex flex-col bg-white dark:bg-slate-900/30 p-5 sm:p-8 justify-between overflow-y-auto">
                <div className="space-y-6">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-400">
                    Order Summary
                  </h3>

                  <div className="space-y-3">
                    <div className="flex justify-between text-base sm:text-lg text-slate-600 dark:text-slate-300">
                      <span>Subtotal</span>
                      <span className="font-mono font-bold">
                        {data?.currencySymbol} {data?.subtotal.toFixed(2)}
                      </span>
                    </div>

                    {data && data.discount > 0 && (
                      <div className="flex justify-between text-base sm:text-lg text-emerald-600 dark:text-emerald-400">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <TagIcon className="w-5 h-5" /> Store Discount
                        </span>
                        <span className="font-mono font-bold">
                          - {data?.currencySymbol} {data?.discount.toFixed(2)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between text-base sm:text-lg text-slate-500 dark:text-slate-400">
                      <span>Tax (VAT Included)</span>
                      <span className="font-mono font-bold">
                        {data?.currencySymbol} {data?.tax.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* GRAND TOTAL */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-indigo-50 dark:bg-indigo-950/40 border-2 border-indigo-500/40 shadow-xl shadow-indigo-500/5">
                    <span className="text-[10px] sm:text-xs uppercase tracking-widest text-indigo-600 dark:text-indigo-300 font-extrabold block mb-1">
                      Total Payable
                    </span>
                    <div className="text-3xl sm:text-5xl font-black tracking-tight font-mono text-indigo-950 dark:text-white">
                      {data?.currencySymbol} {data?.total.toFixed(2)}
                    </div>
                  </div>

                  {/* M-PESA CHECKOUT INSTRUCTIONS */}
                  {isPaymentPending ? (
                    <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-zinc-900 border border-emerald-200 dark:border-zinc-800 space-y-3 animate-in fade-in">
                      <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                        <DevicePhoneMobileIcon className="w-6 h-6 animate-pulse shrink-0" />
                        <span>M-Pesa STK Push Active</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Please unlock your mobile device and enter your PIN to authorize the payment.
                      </p>
                      <div className="pt-2 border-t border-emerald-200 dark:border-zinc-800 flex justify-between text-xs font-mono">
                        <span className="text-slate-500">Paybill / Till:</span>
                        <span className="font-bold">{data?.mpesaPaybill || '522522'}</span>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* FOOTER */}
                <div className="pt-6 mt-6 border-t border-slate-200 dark:border-slate-800 text-center shrink-0">
                  <p className="text-xs text-slate-400 font-medium">
                    Thank you for shopping at {data?.storeName || 'SalesmanPro'}!
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}