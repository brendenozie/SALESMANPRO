import React, { useEffect, useState } from "react";
import { localFetch } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function OperationsPage() {
  const { notify, refreshSyncStatus } = useRuntime();
  const [bookings, setBookings] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);

  const [cust, setCust] = useState("");
  const [service, setService] = useState("");
  const [price, setPrice] = useState("");

  const [studentName, setStudentName] = useState("");
  const [term, setTerm] = useState("Term 1");
  const [feeAmt, setFeeAmt] = useState("");

  const load = async () => {
    try {
      const [b, a, f] = await Promise.all([
        localFetch<{ bookings: any[] }>("/api/local/bookings"),
        localFetch<{ records: any[] }>("/api/local/staff/attendance"),
        localFetch<{ fees: any[] }>("/api/local/school/fees"),
      ]);
      setBookings(b.bookings || []);
      setAttendance(a.records || []);
      setFees(f.fees || []);
    } catch (err: any) {
      notify(`Load error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cust.trim() || !service.trim()) return;
    await localFetch("/api/local/bookings", {
      method: "POST",
      body: JSON.stringify({ customerName: cust, serviceName: service, price: parseFloat(price || "0") || 0 }),
    });
    setCust("");
    setService("");
    setPrice("");
    notify("Booking created offline", "success");
    await load();
    await refreshSyncStatus();
  };

  const clock = async (eventType: "CHECK_IN" | "CHECK_OUT") => {
    await localFetch("/api/local/staff/attendance", { method: "POST", body: JSON.stringify({ eventType }) });
    notify(`Recorded ${eventType} offline`, "success");
    await load();
    await refreshSyncStatus();
  };

  const addFee = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(feeAmt);
    if (!studentName.trim() || !num || num <= 0) return;
    const res = await localFetch<{ fee: { receiptNumber: string } }>("/api/local/school/fees", {
      method: "POST",
      body: JSON.stringify({ studentId: `STU_${Date.now()}`, studentName, term, amount: num }),
    });
    setStudentName("");
    setFeeAmt("");
    notify(`School fee receipt ${res.fee.receiptNumber} saved offline`, "success");
    await load();
    await refreshSyncStatus();
  };

  return (
    <div className="space-y-6">
      {/* Staff Clock-in/out */}
      <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-black text-white">Staff Attendance (Desktop & Biometric LAN)</h1>
          <p className="text-xs text-slate-400">{attendance.length} recent attendance events stored locally</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => clock("CHECK_IN")} className="px-4 py-2 rounded-xl bg-emerald-500 text-black text-xs font-bold">Staff Clock-In</button>
          <button onClick={() => clock("CHECK_OUT")} className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold">Staff Clock-Out</button>
        </div>
      </div>

      {/* Service Bookings */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">Service Bookings</h2>
          <form onSubmit={addBooking} className="flex flex-wrap gap-2">
            <input value={cust} onChange={(e) => setCust(e.target.value)} placeholder="Client Name" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white" />
            <input value={service} onChange={(e) => setService(e.target.value)} placeholder="Service" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white" />
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white w-24" />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold">Book Offline</button>
          </form>
        </div>
        <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
              <tr><th className="p-3">Client</th><th className="p-3">Service</th><th className="p-3">Price</th><th className="p-3">Status</th><th className="p-3">Sync</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td className="p-3 font-bold text-white">{b.customerName}</td>
                  <td className="p-3 text-slate-300">{b.serviceName}</td>
                  <td className="p-3 text-amber-400 font-bold">{Number(b.price).toFixed(2)}</td>
                  <td className="p-3 text-emerald-400">{b.status}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400">{b.syncStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* School Fees */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">School Fee Cash Receipting</h2>
          <form onSubmit={addFee} className="flex flex-wrap gap-2">
            <input value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="Student Full Name" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white" />
            <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Term" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white w-28" />
            <input type="number" value={feeAmt} onChange={(e) => setFeeAmt(e.target.value)} placeholder="Amount" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white w-28" />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-emerald-500 text-black text-xs font-bold">Issue Receipt</button>
          </form>
        </div>
        <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
              <tr><th className="p-3">Receipt #</th><th className="p-3">Student</th><th className="p-3">Term</th><th className="p-3">Amount</th><th className="p-3">Sync</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {fees.map((f) => (
                <tr key={f.id}>
                  <td className="p-3 font-mono font-bold text-white">{f.receiptNumber}</td>
                  <td className="p-3 text-slate-200">{f.studentName}</td>
                  <td className="p-3 text-slate-400">{f.term}</td>
                  <td className="p-3 text-emerald-400 font-bold">{Number(f.amount).toFixed(2)}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400">{f.syncStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
