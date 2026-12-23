"use client";

import React, { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/contexts/EditableContentContext';
import SlotPicker from '@/components/site/services/SlotPicker';
import { apiError, bookingRefused, newAttemptKey, UNSURE, formatDay, formatMoney, localDate, useStoreUrl } from '@/components/site/services/useServiceBooking';

interface BookingFormState {
  name: string;
  email: string;
  phone: string;
  serviceId: string;
  address: string;
  message: string;
}
const EMPTY: BookingFormState = { name: '', email: '', phone: '', serviceId: '', address: '', message: '' };

export default function BookingFormSection({ marketplaceListings }: { marketplaceListings?: any[] | null }) {
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const companyId = storeFormData?.id;

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#0d9488';
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#f97316';
  const services = ((marketplaceListings || storeFormData?.marketplaceListings || []) as any[]).filter((l) => l?.isAvailable !== false);

  const [form, setForm] = useState<BookingFormState>(EMPTY);
  const [slot, setSlot] = useState({ date: localDate(), time: '', staffId: '' });
  const [errors, setErrors] = useState<Partial<BookingFormState> & { time?: string }>({});
  const attempt = useRef(newAttemptKey());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [problem, setProblem] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [done, setDone] = useState<{ reference: string; status: string; token: string; when: string } | null>(null);

  // The form is taller than the screen, so bring the result into view.
  const showDone = useCallback((el: HTMLDivElement | null) => el?.scrollIntoView({ block: 'center' }), []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    if (name === 'serviceId') setSlot((s) => ({ ...s, time: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (!form.name.trim()) found.name = 'Enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) found.email = 'Enter a valid email address.';
    if (form.phone.replace(/\D/g, '').length < 9) found.phone = 'Enter a phone number we can reach you on.';
    if (!form.serviceId) found.serviceId = 'Choose a service.';
    if (!slot.time) found.time = 'Choose a time.';
    setErrors(found);
    setProblem('');
    if (Object.keys(found).length > 0) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/services/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          marketplaceListingId: form.serviceId,
          customerName: form.name.trim(),
          customerEmail: form.email.trim(),
          customerPhone: form.phone.trim(),
          bookingDate: slot.date,
          startTime: slot.time,
          assignedStaffId: slot.staffId || undefined,
          serviceLocationType: form.address.trim() ? 'CUSTOMER_LOCATION' : 'ON_SITE',
          serviceAddress: form.address.trim() || undefined,
          customerInstructions: form.message.trim() || undefined,
          channel: 'WEBSITE',
          idempotencyKey: attempt.current,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        if (bookingRefused(res.status, body)) attempt.current = newAttemptKey();
        if (res.status === 409) {
          setSlot((s) => ({ ...s, time: '' }));
          setRefreshKey((n) => n + 1);
        }
        throw new Error(bookingRefused(res.status, body) ? apiError(body, 'We could not send your booking. Please try again.') : UNSURE);
      }
      setDone({
        reference: body.data.bookingReference,
        status: body.data.status,
        token: body.trackingToken,
        when: `${formatDay(slot.date)}, ${slot.time}`,
      });
      attempt.current = newAttemptKey();
      setForm(EMPTY);
      setSlot({ date: localDate(), time: '', staffId: '' });
    } catch (error: any) {
      setProblem(error?.message || 'We could not send your booking. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Animation variants
  const sectionVariants = {
    hidden: { opacity: 0, y: 50 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.8,
        ease: "easeOut",
        when: "beforeChildren",
        staggerChildren: 0.1,
      },
    },
  };

  const inputVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
  };

  const buttonVariants = {
    hidden: { opacity: 0, scale: 0.9 },
    visible: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: "easeOut" } },
    hover: { scale: 1.02 },
    tap: { scale: 0.98 },
  };

  return (
    <section id="booking" className="bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-950 dark:to-gray-900 py-16 lg:py-24 px-4 relative overflow-hidden">
      {/* Background blobs */}
      <div
        className="absolute top-0 left-0 w-80 h-80 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob-alt animation-delay-0"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        className="absolute bottom-1/4 right-0 w-96 h-96 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob-alt animation-delay-2000"
        style={{ backgroundColor: secondaryColor }}
      />

      <motion.div
        className="max-w-4xl mx-auto text-center relative z-10 p-8 bg-white dark:bg-gray-800 rounded-3xl shadow-xl border border-gray-100 dark:border-gray-700"
        initial="hidden"
        whileInView="visible"
        variants={sectionVariants}
        viewport={{ once: true, amount: 0.3 }}
      >
        <EditableElement
          targetId="services.home.booking.title"
          componentKey="BookingFormSection"
          elementKey="title"
          label="Title"
          defaultValue="Book Your Service"
        >
          {(val) => {
            const text = typeof val === "string" ? val : "Book Your Service";
            return (
              <motion.h2 className="text-4xl sm:text-5xl lg:text-5xl font-extrabold mb-4 text-gray-900 dark:text-gray-100" variants={inputVariants}>
                {text.includes("Service") ? (
                  <>
                    {text.replace("Service", "").trim()}{" "}
                    <span className="bg-clip-text text-transparent" style={{ backgroundColor: `${primaryColor}` }}>Service</span>
                  </>
                ) : (
                  text
                )}
              </motion.h2>
            );
          }}
        </EditableElement>

        <EditableElement
          targetId="services.home.booking.subtitle"
          componentKey="BookingFormSection"
          elementKey="subtitle"
          label="Subtitle"
          defaultValue="Choose a service and a time that suits you. Times shown are free right now."
        >
          {(val) => (
            <motion.p className="text-lg text-gray-600 dark:text-gray-400 mb-12 max-w-xl mx-auto" variants={inputVariants}>
              {val}
            </motion.p>
          )}
        </EditableElement>

        {done && (
          <div role="status" ref={showDone} className="scroll-mt-32 rounded-2xl bg-green-50 p-6 text-left text-green-900 dark:bg-green-950 dark:text-green-100">
            <p className="text-lg font-bold">
              {done.status === 'CONFIRMED'
                ? 'Your booking is confirmed'
                : done.status === 'AWAITING_DEPOSIT'
                  ? 'Your booking needs a deposit'
                  : 'We have received your request'}
            </p>
            <p className="mt-1">{done.when}. Reference: {done.reference}</p>
            <Link href={storeUrl('/service-provider/trackorder', { token: done.token })} className="mt-3 inline-block font-semibold underline">
              {done.status === 'AWAITING_DEPOSIT' ? 'Pay the deposit' : 'View or change my booking'}
            </Link>
            <button type="button" onClick={() => setDone(null)} className="ml-6 mt-3 font-semibold underline">Book another service</button>
          </div>
        )}

        {done ? null : services.length === 0 ? (
          <p className="text-gray-700 dark:text-gray-300">
            Online booking opens soon.{' '}
            <Link href={storeUrl('/service-provider/contact')} className="font-semibold underline">Contact us</Link> to make an appointment.
          </p>
        ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-6 text-left">
          {/* Name */}
          <motion.div variants={inputVariants}>
            <label htmlFor="name" className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">Full Name</label>
            <input
              type="text"
              id="name"
              name="name"
              value={form.name}
              onChange={handleChange}
              required
              autoComplete="name"
              className={`w-full border ${errors.name ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} rounded-lg px-5 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2`}
            />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
          </motion.div>

          {/* Email */}
          <motion.div variants={inputVariants}>
            <label htmlFor="email" className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">Email Address</label>
            <input
              type="email"
              id="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              required
              autoComplete="email"
              className={`w-full border ${errors.email ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} rounded-lg px-5 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2`}
            />
            {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
          </motion.div>

          {/* Phone */}
          <motion.div variants={inputVariants}>
            <label htmlFor="phone" className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">Phone Number</label>
            <input
              type="tel"
              id="phone"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              required
              autoComplete="tel"
              placeholder="0712 345 678"
              className={`w-full border ${errors.phone ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} rounded-lg px-5 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2`}
            />
            {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
          </motion.div>

          {/* Service and time, from the live catalogue and diary */}
          <motion.div variants={inputVariants}>
            <label htmlFor="serviceId" className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">Service</label>
            <select
              id="serviceId"
              name="serviceId"
              value={form.serviceId}
              onChange={handleChange}
              className={`w-full border ${errors.serviceId ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} rounded-lg px-5 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2`}
            >
              <option value="">Choose a service</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatMoney(s.finalPrice || s.sellingPrice || 0, storeFormData?.currency)})
                </option>
              ))}
            </select>
            {errors.serviceId && <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.serviceId}</p>}
          </motion.div>

          {form.serviceId && (
            <div>
              <SlotPicker
                companyId={companyId}
                serviceId={form.serviceId}
                date={slot.date}
                time={slot.time}
                staffId={slot.staffId}
                allowStaff
                primaryColor={primaryColor}
                refreshKey={refreshKey}
                onChange={(next) => {
                  setSlot((s) => ({ ...s, ...next }));
                  setErrors((prev) => ({ ...prev, time: undefined }));
                }}
              />
              {errors.time && <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.time}</p>}
            </div>
          )}

          {/* Address */}
          <motion.div variants={inputVariants}>
            <label htmlFor="address" className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">
                Address, if we should come to you (optional)
                <MapPinIcon className="inline-block w-5 h-5 ml-2 text-gray-500 dark:text-gray-400" />
            </label>
            <input
              type="text"
              id="address"
              name="address"
              value={form.address}
              onChange={handleChange}
              placeholder="Estate, building, house number"
              className={`w-full border ${errors.address ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} rounded-lg px-5 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2`}
            />
            {errors.address && <p className="text-red-500 text-xs mt-1">{errors.address}</p>}
          </motion.div>

          {/* Message */}
          <motion.div variants={inputVariants}>
            <label htmlFor="message" className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">Anything we should know? (optional)</label>
            <textarea
              id="message"
              name="message"
              value={form.message}
              onChange={handleChange}
              maxLength={1000}
              rows={5}
              className={`w-full border ${errors.message ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} rounded-lg px-5 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2`}
            />
            {errors.message && <p className="text-red-500 text-xs mt-1">{errors.message}</p>}
          </motion.div>

          {/* Submit Button */}
          <motion.button
            type="submit"
            className="w-full py-3 rounded-lg text-lg font-semibold shadow-md transition-all duration-300 flex items-center justify-center"
            style={{ backgroundColor: primaryColor, color: 'white' }}
            variants={buttonVariants}
            whileHover="hover"
            whileTap="tap"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <svg className="animate-spin h-5 w-5 text-white mr-3" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            ) : (
              <EditableElement targetId="services.home.booking.buttonText" componentKey="BookingFormSection" elementKey="buttonText" label="Button Text" defaultValue="Book now" inline>
                {(val) => <span>{val}</span>}
              </EditableElement>
            )}
          </motion.button>

          {problem && <p role="alert" className="text-center text-red-600 dark:text-red-400 font-medium">{problem}</p>}
        </form>
        )}
      </motion.div>
    </section>
  );
}