'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Section from '@/components/site/Section/Section';
import { useSearchParams } from 'next/navigation';
import SchoolAdmissionForm from '@/components/site/SchoolAdmissionForm';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  EnvelopeIcon,
  MapPinIcon,
  PhoneIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';

export default function TenantContactForm() {
  // The context wraps the store. Reading the wrapper left the form with no store to send to.
  const store = useStoreContext().storeFormData;
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });
  // Only a school takes applications for a place. Every other business keeps the plain form.
  const isSchool = Boolean((store as any)?.isSchool);
  const [applying, setApplying] = useState(useSearchParams()?.get('apply') === '1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store?.id && !store?.slug) {
      setStatus('error');
      setFeedback('The page is still loading. Please try again in a moment.');
      return;
    }
    setIsSubmitting(true);
    setStatus('idle');
    setFeedback('');

    try {
      const res = await fetch('/api/admin/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: store.id || store.slug,
          clientName: form.name.trim(),
          clientEmail: form.email.trim(),
          clientPhone: form.phone.trim() || undefined,
          message: form.message.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        throw new Error(data?.message || data?.error || 'Failed to send message. Please try again.');
      }

      setStatus('success');
      setFeedback('Message sent successfully! Our team will get back to you shortly.');
      setForm({ name: '', email: '', phone: '', message: '' });
    } catch (error: any) {
      setStatus('error');
      setFeedback(error?.message || 'Failed to send message. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!store) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-xl text-gray-800 dark:text-gray-200">Store not found</p>
      </div>
    );
  }

  const address =
    store.address ||
    (Array.isArray(store.addresses) && store.addresses[0]?.address) ||
    '';
  const email = store.contactEmail || '';
  const phone = store.contactPhone || '';
  const primaryColor = store.themeSettings?.primaryColor || '#2563eb';

  return (
    <div className="bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200 min-h-screen py-16 px-4">
      <Section title={`Contact ${store.name || 'Us'}`}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-5xl mx-auto grid md:grid-cols-2 gap-10 p-6 sm:p-10 bg-white dark:bg-gray-800 rounded-2xl shadow-lg"
        >
          <div className="space-y-6">
            <h2 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
              We&apos;d love to hear from you
            </h2>
            <p className="text-base text-gray-600 dark:text-gray-400">
              {store.description ||
                `Have a question for ${store.name || 'our team'}? Send us a message and we will respond promptly.`}
            </p>

            <div className="space-y-4 pt-2">
              {address && (
                <div className="flex items-start space-x-3">
                  <MapPinIcon className="w-6 h-6 flex-shrink-0 mt-0.5" style={{ color: primaryColor }} />
                  <span className="text-base">{address}</span>
                </div>
              )}
              {email && (
                <div className="flex items-center space-x-3">
                  <EnvelopeIcon className="w-6 h-6 flex-shrink-0" style={{ color: primaryColor }} />
                  <a href={`mailto:${email}`} className="text-base hover:underline break-all">
                    {email}
                  </a>
                </div>
              )}
              {phone && (
                <div className="flex items-center space-x-3">
                  <PhoneIcon className="w-6 h-6 flex-shrink-0" style={{ color: primaryColor }} />
                  <a href={`tel:${phone}`} className="text-base hover:underline">
                    {phone}
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-900 p-6 sm:p-8 rounded-xl border border-gray-200 dark:border-gray-700">
            {isSchool && (
              <div role="tablist" aria-label="What would you like to do?" className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-gray-200 dark:bg-gray-800 p-1 text-sm font-semibold">
                {[[true, 'Apply for a place'], [false, 'Ask a question']].map(([value, label]) => (
                  <button
                    key={String(label)} type="button" role="tab" aria-selected={applying === value} onClick={() => setApplying(Boolean(value))}
                    className={`rounded-md px-3 py-2 transition ${applying === value ? 'bg-white dark:bg-gray-950 text-gray-900 dark:text-white shadow-sm' : 'text-gray-600 dark:text-gray-400'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {isSchool && applying ? (
              <SchoolAdmissionForm companyId={String(store.id || store.slug)} primaryColor={primaryColor} />
            ) : (
              <>
            <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-5">Send us a message</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="contact-name" className="block text-sm font-medium mb-1">
                  Full Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>

              <div>
                <label htmlFor="contact-email" className="block text-sm font-medium mb-1">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>

              <div>
                <label htmlFor="contact-phone" className="block text-sm font-medium mb-1">
                  Phone Number (optional)
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-sm font-medium mb-1">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  value={form.message}
                  onChange={handleChange}
                  rows={4}
                  required
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>

              {status !== 'idle' && (
                <div
                  className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
                    status === 'success'
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                  }`}
                >
                  {status === 'success' ? (
                    <CheckCircleIcon className="w-5 h-5 flex-shrink-0" />
                  ) : (
                    <ExclamationCircleIcon className="w-5 h-5 flex-shrink-0" />
                  )}
                  <span>{feedback}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-lg font-semibold text-white transition-opacity disabled:opacity-60"
                style={{ backgroundColor: primaryColor }}
              >
                {isSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
              </>
            )}
          </div>
        </motion.div>
      </Section>
    </div>
  );
}
