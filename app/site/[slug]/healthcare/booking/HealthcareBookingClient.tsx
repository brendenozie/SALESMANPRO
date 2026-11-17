"use client";

import React, { useEffect, useState } from "react";
import { CalendarDaysIcon, CheckCircleIcon, ClockIcon, UserIcon } from "@heroicons/react/24/outline";

interface ServiceOption {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration: string;
}

interface DoctorOption {
  id: string;
  name: string;
  specialty: string;
}

interface Props {
  slug: string;
  clinicName: string;
  initialServices: ServiceOption[];
  initialDoctors: DoctorOption[];
  defaultService?: string;
  defaultDoctorId?: string;
}

export default function HealthcareBookingClient({
  slug,
  clinicName,
  initialServices,
  initialDoctors,
  defaultService = "",
  defaultDoctorId = "",
}: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState(defaultService || initialServices[0]?.name || "");
  const [doctorId, setDoctorId] = useState(defaultDoctorId || initialDoctors[0]?.id || "");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [timeSlot, setTimeSlot] = useState("");
  const [availableSlots, setAvailableSlots] = useState<string[]>([
    "08:30",
    "09:00",
    "09:30",
    "10:00",
    "10:30",
    "11:00",
    "14:00",
    "14:30",
    "15:00",
    "15:30",
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    id: string;
    service: string;
    date: string;
  } | null>(null);

  useEffect(() => {
    if (!date) return;
    let active = true;
    const params = new URLSearchParams({ date });
    if (doctorId) params.set("doctorId", doctorId);

    fetch(`/api/site/${encodeURIComponent(slug)}/healthcare/booking?${params.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const slots = json?.data?.availableSlots;
        if (Array.isArray(slots)) {
          setAvailableSlots(slots);
          if (!slots.includes(timeSlot)) {
            setTimeSlot(slots[0] || "");
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [slug, date, doctorId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/healthcare/booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          service,
          doctorId: doctorId || undefined,
          date,
          timeSlot,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error || "Unable to book appointment");
      }

      setConfirmation({
        id: json.data.appointment.id,
        service: json.data.appointment.service,
        date: `${date} at ${timeSlot}`,
      });
    } catch (err: any) {
      setError(err.message || "Failed to submit appointment request.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-gray-50">
        <div className="max-w-lg w-full bg-white rounded-2xl shadow-lg p-8 text-center border border-teal-100">
          <CheckCircleIcon className="w-16 h-16 text-teal-600 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Appointment Request Received
          </h1>
          <p className="text-gray-600 mb-6">
            Thank you for choosing <strong>{clinicName}</strong>. Your request for{" "}
            <strong>{confirmation.service}</strong> on <strong>{confirmation.date}</strong>{" "}
            is pending clinic confirmation.
          </p>
          <p className="text-xs text-gray-400 mb-6">Reference: {confirmation.id}</p>
          <button
            onClick={() => setConfirmation(null)}
            className="px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition"
          >
            Book Another Appointment
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-lg p-6 md:p-10 border border-gray-100">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-gray-900">
            Book an Appointment at <span className="text-teal-600">{clinicName}</span>
          </h1>
          <p className="text-gray-500 mt-2">
            Select your preferred service, clinician, and available time slot.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Healthcare Service
              </label>
              {initialServices.length > 0 ? (
                <select
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  required
                  className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
                >
                  {initialServices.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.duration}) - ${s.price}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  placeholder="e.g., General Consultation"
                  required
                  className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Preferred Doctor (Optional)
              </label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
              >
                <option value="">Any Available Clinician</option>
                {initialDoctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} — {d.specialty}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-1">
                <CalendarDaysIcon className="w-4 h-4 text-teal-600" /> Preferred Date
              </label>
              <input
                type="date"
                required
                min={new Date().toISOString().split("T")[0]}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-1">
                <ClockIcon className="w-4 h-4 text-teal-600" /> Available Time Slot
              </label>
              <select
                required
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
              >
                {availableSlots.length === 0 ? (
                  <option value="">No slots available on this date</option>
                ) : (
                  availableSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <UserIcon className="w-5 h-5 text-teal-600" /> Patient Contact Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="patient@example.com"
                  className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 700 000 000"
                  className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-gray-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !timeSlot}
            className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition"
          >
            {submitting ? "Submitting Request..." : "Request Appointment"}
          </button>
        </form>
      </div>
    </div>
  );
}
