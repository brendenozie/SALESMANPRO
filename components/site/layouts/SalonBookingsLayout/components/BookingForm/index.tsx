"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";

interface BookingFormProps {
  service: any;
  slug: string;
}

export default function BookingForm({ service, slug }: BookingFormProps) {
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [timeSlot, setTimeSlot] = useState("");
  const [staffId, setStaffId] = useState("");
  const [slots, setSlots] = useState<Array<{ startTime: string; endTime: string; available: boolean }>>([]);
  const [staffMembers, setStaffMembers] = useState<Array<{ id: string; name: string; jobTitle: string }>>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const companyId = service?.companyId;

  useEffect(() => {
    if (!companyId || !date) return;
    let active = true;
    setLoadingSlots(true);
    const params = new URLSearchParams({
      companyId,
      date,
      ...(service?.id ? { serviceId: service.id } : {}),
      ...(staffId ? { staffId } : {}),
    });
    fetch(`/api/services/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const nextSlots = Array.isArray(json?.slots) ? json.slots : [];
        setSlots(nextSlots);
        if (Array.isArray(json?.staffMembers)) {
          setStaffMembers(json.staffMembers);
        }
        const firstOpen = nextSlots.find((s: any) => s.available);
        setTimeSlot(firstOpen ? firstOpen.startTime : "");
      })
      .catch(() => {
        if (active) setSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [companyId, service?.id, date, staffId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!date || !timeSlot) {
      setError("Please select both date and an available time slot.");
      return;
    }

    const params = new URLSearchParams({
      listingId: service.id,
      name: service.name ?? "",
      price: service.finalPrice !== undefined ? String(service.finalPrice) : String(service.sellingPrice ?? "0.00"),
      date,
      timeSlot,
      ...(staffId ? { staffId } : {}),
    });

    const basePath = slug ? `/site/${slug}/bookings/checkout` : "/bookings/checkout";
    router.push(`${basePath}?${params.toString()}`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {staffMembers.length > 0 && (
        <div>
          <label className="block text-sm font-medium">Stylist / Therapist</label>
          <select
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            className="mt-1 w-full border rounded px-3 py-2"
          >
            <option value="">Any Available Specialist</option>
            {staffMembers.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} ({st.jobTitle})
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className="block text-sm font-medium">Date</label>
        <input
          type="date"
          required
          min={new Date().toISOString().split("T")[0]}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full border rounded px-3 py-2"
        />
      </div>
      <div>
        <label className="block text-sm font-medium">
          Time Slot {loadingSlots ? "(Checking availability...)" : ""}
        </label>
        {slots.length > 0 ? (
          <select
            required
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            className="mt-1 w-full border rounded px-3 py-2"
          >
            <option value="">Select an available slot</option>
            {slots.map((s) => (
              <option key={s.startTime} value={s.startTime} disabled={!s.available}>
                {s.startTime} – {s.endTime} {!s.available ? "(Booked)" : ""}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="time"
            required
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            className="mt-1 w-full border rounded px-3 py-2"
          />
        )}
      </div>
      <button
        type="submit"
        disabled={loadingSlots}
        className="w-full bg-indigo-600 text-white py-2 rounded hover:bg-indigo-700 transition disabled:opacity-50"
      >
        Confirm Booking
      </button>
    </form>
  );
}
