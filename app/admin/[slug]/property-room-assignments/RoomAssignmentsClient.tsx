"use client";

import React, { useState } from "react";
import { toast } from "react-hot-toast";
import { 
  ArrowsRightLeftIcon, 
  InboxArrowDownIcon,
  UserGroupIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  XMarkIcon
} from "@heroicons/react/24/outline";

const RoomAssignmentsClient = ({ initialUnassigned, initialRooms, companyId, canManage }: any) => {
  const [unassigned, setUnassigned] = useState(initialUnassigned);
  const [rooms, setRooms] = useState(initialRooms);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [transferSource, setTransferSource] = useState<any>(null); 
  const [searchTerm, setSearchTerm] = useState("");

  const [busy, setBusy] = useState(false);

  // The server decides whether a move is allowed. Reload the lists from it instead of guessing the result.
  const send = async (url: string, method: string, body: object) => {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, companyId }) });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.message || json?.error || "That did not work. Please try again.");
    const fresh = await fetch(`/api/admin/property/room-assignments?companyId=${companyId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (fresh?.data) { setUnassigned(fresh.data.unassigned); setRooms(fresh.data.rooms); }
  };

  const handleTransferOrAssign = async (targetRoom: any) => {
    if (busy) return;
    if (targetRoom.id === transferSource?.fromRoomId) { toast.error("Resident is already in this unit"); return; }
    const person = selectedStudent;
    const work = transferSource
      ? send("/api/admin/property/transfer", "PATCH", { allocationId: transferSource.allocationId, targetRoomId: targetRoom.id })
      : send("/api/admin/property/allocate", "POST", {
          roomId: targetRoom.id,
          ...(person.type === "STUDENT" ? { studentId: person.id } : person.type === "STAFF" ? { educatorId: person.id } : { consumerId: person.id }),
        });
    setBusy(true);
    await toast.promise(work, { loading: "Saving...", success: `Moved to ${targetRoom.roomNumber}`, error: (e: Error) => e.message }).then(() => { setTransferSource(null); setSelectedStudent(null); }).catch(() => {});
    setBusy(false);
  };

  const totalAvailableBeds = rooms.reduce((acc: number, r: any) => acc + Math.max(0, r.capacity - r.occupancy), 0);

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 p-6 lg:p-12 font-sans selection:bg-indigo-500/30">
      
      <div className="max-w-7xl mx-auto lg:h-[85vh] flex flex-col">
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1 w-10 bg-indigo-500 rounded-full" />
              <span className="text-indigo-400 text-[10px] font-black uppercase tracking-[0.2em]">Who lives where</span>
            </div>
            <h1 className="text-5xl font-black text-slate-900 dark:text-white tracking-tighter">
              Room <span className="text-slate-500">Assignments.</span>
            </h1>
          </div>
          
          <div className="flex gap-4">
              {/* Transfer Cancellation Button */}
              {transferSource && (
                <button 
                  onClick={() => setTransferSource(null)}
                  className="px-6 py-3 bg-amber-500/10 border border-amber-500/50 rounded-2xl flex items-center gap-2 backdrop-blur-md text-amber-500 hover:bg-amber-500 hover:text-white transition-all"
                >
                  <XMarkIcon className="h-4 w-4" />
                  <span className="text-xs font-black uppercase tracking-widest">Cancel Transfer</span>
                </button>
              )}

              <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center gap-4 backdrop-blur-md">
                <div className="relative flex items-center justify-center">
                  <div className="h-3 w-3 rounded-full bg-emerald-500 animate-ping absolute" />
                  <div className="h-2 w-2 rounded-full bg-emerald-500 relative" />
                </div>
                <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-widest">{totalAvailableBeds} spaces vacant</span>
              </div>
          </div>
        </header>

        <div className="flex-grow grid grid-cols-12 gap-8 overflow-hidden">
          {/* Left Side: Unassigned Residents */}
          <section className="col-span-12 lg:col-span-4 bg-slate-50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-[3rem] flex flex-col overflow-hidden backdrop-blur-sm">
            <div className="p-8 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400">
                  <InboxArrowDownIcon className="h-5 w-5" />
                </div>
                <h3 className="font-black text-slate-900 dark:text-white text-sm uppercase tracking-tight">Pending Residents</h3>
              </div>
              <span className="bg-indigo-600 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg shadow-indigo-500/20">
                {unassigned.length}
              </span>
            </div>

            <div className="px-8 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-black/20">
                <div className="relative group">
                  <MagnifyingGlassIcon className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-indigo-400 transition-colors" />
                  <input 
                    className="w-full bg-transparent border-none rounded-xl py-2 pl-10 pr-4 text-xs outline-none text-slate-900 dark:text-white placeholder:text-slate-500" 
                    placeholder="Filter by name, phone or number..." 
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
            </div>

            <div className="flex-grow overflow-y-auto p-6 space-y-4 custom-scrollbar">
              {unassigned.length === 0 && <p className="text-xs text-slate-500 text-center py-6">Everyone has a unit.</p>}
              {unassigned
                .filter((s: any) => s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.idNumber.toLowerCase().includes(searchTerm.toLowerCase()))
                .map((resident: any) => (
                <button 
                  key={resident.id}
                  disabled={!canManage || busy}
                  onClick={() => {
                    setSelectedStudent(resident);
                    setTransferSource(null); // Assignment mode cancels transfer mode
                  }}
                  className={`w-full text-left p-5 border rounded-[2rem] transition-all duration-300 relative overflow-hidden group ${
                    selectedStudent?.id === resident.id 
                    ? 'bg-indigo-600 border-indigo-400 shadow-xl shadow-indigo-500/20 scale-[1.02]' 
                    : 'bg-slate-100 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 hover:border-indigo-500/40'
                  }`}
                >
                  <div className="flex justify-between items-center relative z-10">
                    <div>
                      <p className={`text-sm font-black tracking-tight ${selectedStudent?.id === resident.id ? "text-white" : "text-slate-900 dark:text-white"}`}>{resident.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className={`text-[10px] font-bold uppercase ${selectedStudent?.id === resident.id ? 'text-indigo-100' : 'text-slate-500'}`}>
                          {resident.idNumber}
                        </p>
                        <span className={`text-[8px] px-1.5 py-0.5 rounded-md font-bold ${resident.type === 'STAFF' ? 'bg-amber-500/20 text-amber-500' : 'bg-blue-500/20 text-blue-400'}`}>
                          {resident.type === 'CONSUMER' ? 'Tenant' : resident.type === 'STAFF' ? 'Staff' : 'Student'}
                        </span>
                      </div>
                    </div>
                    <PlusCircleIcon className={`h-5 w-5 transition-transform duration-500 ${selectedStudent?.id === resident.id ? 'text-white' : 'text-slate-700'}`} />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Right Side: Room Grid */}
          <section className="col-span-12 lg:col-span-8 bg-slate-50 dark:bg-slate-900/10 border border-slate-200 dark:border-slate-800 rounded-[3rem] flex flex-col overflow-hidden">
            <div className="flex-grow overflow-y-auto p-10 grid grid-cols-1 md:grid-cols-2 gap-8 custom-scrollbar">
              {rooms.length === 0 && <p className="text-sm text-slate-500">No units yet. Add them under Units first.</p>}
              {rooms.map((room: any) => {
                const isFull = room.occupancy >= room.capacity;
                const isActiveAction = (selectedStudent || transferSource) && !isFull;

                return (
                  <div 
                    key={room.id} 
                    className={`group/room bg-white dark:bg-slate-900/60 border-[1px] rounded-[2.5rem] p-8 transition-all duration-500 relative ${
                      isActiveAction 
                      ? 'border-indigo-500/30 cursor-pointer hover:bg-indigo-500/5 hover:border-indigo-500 hover:shadow-2xl' 
                      : 'border-slate-200 dark:border-slate-800 shadow-inner'
                    }`}
                    onClick={() => isActiveAction && handleTransferOrAssign(room)}
                  >
                    <div className="flex justify-between items-start mb-8">
                      <div>
                        <h4 className="text-3xl font-black text-slate-900 dark:text-white italic tracking-tighter group-hover/room:text-indigo-400 transition-colors">
                          {room.roomNumber}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{room.wing}</span>
                          <span className="text-slate-700">•</span>
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Floor {room.floor}</span>
                        </div>
                      </div>
                      <div className={`p-3 rounded-2xl ${isFull ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        <UserGroupIcon className="h-6 w-6" />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {/* Active Residents */}
                      {room.residents.map((res: any, i: number) => (
                        <div 
                          key={i} 
                          onClick={(e) => {
                            if (!canManage || busy) return;
                            // While someone is waiting for a unit, a click anywhere on a card moves them in.
                            if (selectedStudent) return;
                            e.stopPropagation();
                            setTransferSource({
                              allocationId: res.allocationId,
                              studentName: res.name,
                              fromRoomId: room.id
                            });
                            setSelectedStudent(null); 
                            toast.success(`Moving ${res.name}. Select a new room.`, { icon: '🔄' });
                          }}
                          className={`group/resident p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                            transferSource?.allocationId === res.allocationId
                            ? 'bg-amber-500/20 border-amber-500 shadow-lg'
                            : 'border-indigo-500/10 bg-indigo-500/5 hover:border-amber-500/50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`h-2 w-2 rounded-full ${transferSource?.allocationId === res.allocationId ? 'bg-amber-400 animate-pulse' : 'bg-indigo-400'}`} />
                            <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight">{res.name}</span>
                          </div>
                          <ArrowsRightLeftIcon className="h-4 w-4 text-amber-500 opacity-0 group-hover/resident:opacity-100 transition-opacity" />
                        </div>
                      ))}

                      {/* Ghost Slots */}
                      {Array.from({ length: Math.max(0, room.capacity - room.occupancy) }).map((_, i) => (
                        <div key={i} className={`p-4 rounded-2xl border border-dashed flex items-center justify-between transition-colors ${isActiveAction ? 'border-indigo-500/40 bg-indigo-500/5' : 'border-slate-200 dark:border-slate-800'}`}>
                          <span className={`text-[10px] font-black uppercase tracking-widest italic ${isActiveAction ? 'text-indigo-600 dark:text-indigo-400 animate-pulse' : 'text-slate-500'}`}>
                            {transferSource ? "Transfer here" : selectedStudent ? "Move in here" : "Vacant"}
                          </span>
                          <PlusCircleIcon className={`h-5 w-5 ${isActiveAction ? 'text-indigo-500' : 'text-slate-800'}`} />
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};

export default RoomAssignmentsClient;