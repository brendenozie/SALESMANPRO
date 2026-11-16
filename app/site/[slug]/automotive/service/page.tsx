'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { WrenchScrewdriverIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

export default function AutomotiveServiceBookingPage() {
  const { slug } = useParams() as { slug: string };
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    bookingDate: '',
    startTime: '09:00',
    serviceType: 'Routine Service & Oil Change',
    vehicleMake: '',
    vehicleModel: '',
    vehicleYear: '',
    vehiclePlate: '',
    mileage: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/site/${slug}/automotive/service-booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Could not schedule service');
      }
      setResult(json.data);
    } catch (err: any) {
      setError(err?.message || 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 text-slate-900">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <WrenchScrewdriverIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Book Vehicle Service & Maintenance</h1>
            <p className="text-sm text-slate-500">Schedule workshop inspection, diagnostics, or routine servicing.</p>
          </div>
        </div>

        {result ? (
          <div className="text-center py-8 space-y-4">
            <CheckCircleIcon className="w-14 h-14 text-emerald-600 mx-auto" />
            <h2 className="text-xl font-bold">Service Appointment Confirmed</h2>
            <p className="text-sm text-slate-600">
              Booking Ref: <span className="font-mono font-bold">{result.bookingReference}</span> • Job Card:{' '}
              <span className="font-mono font-bold">{result.jobNumber}</span>
            </p>
            <Link
              href="/automotive/profile"
              className="inline-block px-6 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold"
            >
              View in Customer Portal
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-sm">{error}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                required
                placeholder="Your Full Name *"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
              <input
                required
                placeholder="Phone Number *"
                value={form.customerPhone}
                onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                placeholder="Vehicle Make (e.g. Toyota)"
                value={form.vehicleMake}
                onChange={(e) => setForm({ ...form, vehicleMake: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
              <input
                placeholder="Model (e.g. Prado)"
                value={form.vehicleModel}
                onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
              <input
                placeholder="Registration Plate"
                value={form.vehiclePlate}
                onChange={(e) => setForm({ ...form, vehiclePlate: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <select
                value={form.serviceType}
                onChange={(e) => setForm({ ...form, serviceType: e.target.value })}
                className="border border-slate-300 rounded-lg px-3 py-2.5 text-sm bg-white"
              >
                <option>Routine Service & Oil Change</option>
                <option>Brake & Suspension Inspection</option>
                <option>Engine Diagnostics</option>
                <option>Pre-Purchase Inspection</option>
                <option>Bodywork & Detailing</option>
              </select>
              <input
                type="date"
                required
                value={form.bookingDate}
                onChange={(e) => setForm({ ...form, bookingDate: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
              />
            </div>

            <textarea
              rows={3}
              placeholder="Describe any symptoms, warning lights, or special requests..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-slate-900 hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition"
            >
              {submitting ? 'Scheduling...' : 'Confirm Service Appointment'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
