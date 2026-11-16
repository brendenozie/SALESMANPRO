"use client";

import React, { useState } from "react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { CalendarDaysIcon, XMarkIcon } from "@heroicons/react/24/outline";

interface Props {
  slug: string;
  companyName: string;
  trainers: any[];
  locations: { id: string; name: string }[];
}

export default function TrainersDirectoryClient({ slug, companyName, trainers, locations }: Props) {
  const { data: session } = useSession();
  const [selectedTrainer, setSelectedTrainer] = useState<any | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [locationId, setLocationId] = useState(locations[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrainer) return;
    if (!session?.user) {
      toast.error("Please sign in to book a personal training session");
      return;
    }

    const start = new Date(`${date}T${time}:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    setSubmitting(true);
    try {
      const res = await fetch(`/api/site/${slug}/fitness/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `1-on-1 PT with ${selectedTrainer.user?.name || "Trainer"}`,
          bookingType: "PERSONAL_TRAINING",
          educatorId: selectedTrainer.id,
          locationId: locationId || undefined,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Booking failed");
        return;
      }
      toast.success("Personal training session booked!");
      setSelectedTrainer(null);
      setNotes("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 py-14 px-4 sm:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white">
            {companyName} Coaches & Personal Trainers
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-3">
            Book 1-on-1 personal training sessions with certified coaches tailored to your fitness goals.
          </p>
        </div>

        {trainers.length === 0 ? (
          <div className="text-center py-16 text-gray-500">No trainers listed yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trainers.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-4 mb-4">
                    <img
                      src={t.photoUrl || t.user?.image || "https://placehold.co/96x96/10b981/ffffff?text=PT"}
                      alt={t.user?.name || "Trainer"}
                      className="w-16 h-16 rounded-full object-cover border-2 border-emerald-500"
                    />
                    <div>
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                        {t.user?.name || "Certified Trainer"}
                      </h3>
                      <p className="text-xs font-semibold text-emerald-600">{t.specialty || "Personal Training"}</p>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-3">
                    {t.bio || "Experienced fitness coach focused on strength, conditioning, and sustainable progress."}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedTrainer(t)}
                  className="mt-6 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
                >
                  <CalendarDaysIcon className="w-4 h-4" /> Book 1-on-1 Session
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedTrainer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleBook}
            className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setSelectedTrainer(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Book Session with {selectedTrainer.user?.name || "Trainer"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-500 block mb-1">Date</label>
                <input
                  required
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 block mb-1">Start Time</label>
                <input
                  required
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-sm"
                />
              </div>
            </div>
            {locations.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-gray-500 block mb-1">Branch</label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-sm"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <textarea
              placeholder="Fitness goals or session notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-sm"
              rows={2}
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
            >
              {submitting ? "Booking..." : "Confirm 1-Hour Session"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
