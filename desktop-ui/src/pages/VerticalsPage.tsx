import React, { useEffect, useState } from "react";
import { localFetch } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function VerticalsPage() {
  const { notify, refreshSyncStatus } = useRuntime();
  const [visits, setVisits] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [checkins, setCheckins] = useState<any[]>([]);
  const [comms, setComms] = useState<any[]>([]);

  const [patient, setPatient] = useState("");
  const [diag, setDiag] = useState("");
  const [rx, setRx] = useState("");
  const [fee, setFee] = useState("");

  const [tableCode, setTableCode] = useState("T-01");
  const [guests, setGuests] = useState("2");

  const [chkCode, setChkCode] = useState("");
  const [chkName, setChkName] = useState("");

  const [commCh, setCommCh] = useState("WHATSAPP");
  const [commRec, setCommRec] = useState("");
  const [commBody, setCommBody] = useState("");

  const load = async () => {
    try {
      const [v, t, c, m] = await Promise.all([
        localFetch<{ visits: any[] }>("/api/local/clinic/visits"),
        localFetch<{ sessions: any[] }>("/api/local/restaurant/sessions"),
        localFetch<{ checkins: any[] }>("/api/local/checkins"),
        localFetch<{ comms: any[] }>("/api/local/comms/queue"),
      ]);
      setVisits(v.visits || []);
      setSessions(t.sessions || []);
      setCheckins(c.checkins || []);
      setComms(m.comms || []);
    } catch (err: any) {
      notify(`Verticals error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient.trim()) return;
    await localFetch("/api/local/clinic/visits", {
      method: "POST",
      body: JSON.stringify({ patientId: `PAT_${Date.now()}`, patientName: patient, diagnosis: diag, prescription: rx, consultationFee: parseFloat(fee || "0") || 0 }),
    });
    setPatient("");
    setDiag("");
    setRx("");
    setFee("");
    notify("Clinic visit encrypted & saved in SQLCipher", "success");
    await load();
    await refreshSyncStatus();
  };

  const openTable = async () => {
    await localFetch("/api/local/restaurant/sessions", {
      method: "POST",
      body: JSON.stringify({ tableCode, guestCount: parseInt(guests || "2", 10), subtotal: 0 }),
    });
    notify(`Table ${tableCode} opened offline`, "success");
    await load();
    await refreshSyncStatus();
  };

  const doCheckIn = async () => {
    if (!chkCode.trim()) return;
    await localFetch("/api/local/checkins", {
      method: "POST",
      body: JSON.stringify({ vertical: "FITNESS", subjectCode: chkCode, subjectName: chkName || "Member" }),
    });
    setChkCode("");
    setChkName("");
    notify(`Checked in ${chkCode} offline`, "success");
    await load();
    await refreshSyncStatus();
  };

  const queueComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commRec.trim() || !commBody.trim()) return;
    await localFetch("/api/local/comms/queue", {
      method: "POST",
      body: JSON.stringify({ channel: commCh, recipient: commRec, body: commBody }),
    });
    setCommBody("");
    notify(`${commCh} queued offline with TTL`, "success");
    await load();
    await refreshSyncStatus();
  };

  return (
    <div className="space-y-6">
      {/* Clinic PHI */}
      <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-3">
        <h2 className="text-base font-bold text-white">Clinic Consultations (AES-256 PHI Encrypted)</h2>
        <form onSubmit={addVisit} className="flex flex-wrap gap-2">
          <input value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="Patient Name" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          <input value={diag} onChange={(e) => setDiag(e.target.value)} placeholder="Diagnosis" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          <input value={rx} onChange={(e) => setRx(e.target.value)} placeholder="Prescription" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          <input type="number" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Fee" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white w-24" />
          <button type="submit" className="px-3.5 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold">Save Visit</button>
        </form>
        <div className="text-xs text-slate-400">{visits.length} encrypted visit(s) stored locally</div>
      </div>

      {/* Restaurant Tables & Check-In */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-3">
          <h2 className="text-base font-bold text-white">Restaurant Table Sessions ({sessions.length})</h2>
          <div className="flex gap-2">
            <input value={tableCode} onChange={(e) => setTableCode(e.target.value)} placeholder="Table" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white w-24" />
            <input type="number" value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="Guests" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white w-20" />
            <button onClick={openTable} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white">Open Table</button>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-3">
          <h2 className="text-base font-bold text-white">Fitness / Event Check-In ({checkins.length})</h2>
          <div className="flex gap-2">
            <input value={chkCode} onChange={(e) => setChkCode(e.target.value)} placeholder="Member / Ticket Code" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white flex-1" />
            <input value={chkName} onChange={(e) => setChkName(e.target.value)} placeholder="Name" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white w-28" />
            <button onClick={doCheckIn} className="px-3.5 py-2 rounded-xl bg-emerald-500 text-black text-xs font-bold">Check-In</button>
          </div>
        </div>
      </div>

      {/* Outbound Comms / eTIMS Queue */}
      <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-3">
        <h2 className="text-base font-bold text-white">Outbound SMS / WhatsApp / Email / KRA eTIMS Queue ({comms.length})</h2>
        <form onSubmit={queueComm} className="flex flex-wrap gap-2">
          <select value={commCh} onChange={(e) => setCommCh(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">
            <option value="WHATSAPP">WhatsApp</option>
            <option value="SMS">SMS</option>
            <option value="EMAIL">Email</option>
            <option value="ETIMS">KRA eTIMS</option>
          </select>
          <input value={commRec} onChange={(e) => setCommRec(e.target.value)} placeholder="Recipient / Ref" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          <input value={commBody} onChange={(e) => setCommBody(e.target.value)} placeholder="Message / Fiscal Payload" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white flex-1" />
          <button type="submit" className="px-3.5 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold">Queue Offline</button>
        </form>
      </div>
    </div>
  );
}
