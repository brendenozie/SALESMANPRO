"use client";

import React, { useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface AddRoomModalProps {
  blockId: string;
  schoolId?: string;
  onClose: () => void;
  onSuccess: (newRoom: any) => void;
  /** Set to change a unit instead of adding one. */
  room?: any;
}

const AddRoomModal = ({ blockId, schoolId, onClose, onSuccess, room }: AddRoomModalProps) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    roomNumber: room?.roomNumber || "",
    capacity: room?.capacity ?? 1,
    type: room?.type || "ONE_BEDROOM_APARTMENT", // Matches HostelRoomType Enum
    floor: room?.floor ?? 1,
    rentPerMonth: room?.rentPerMonth ?? "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(room ? `/api/admin/property/rooms/${room.id}` : "/api/admin/property/rooms", {
        method: room ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, blockId, companyId: schoolId }),
      });
      const result = await res.json();
      if (res.ok) {
        onSuccess({ occupancy: 0, isAvailable: true, ...room, ...result.data });
        onClose();
      } else {
        toast.error(result.message || "The unit could not be saved");
      }
    } catch (error) {
      toast.error("No connection. Please try again");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-lg rounded-[2.5rem] p-6 sm:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button onClick={onClose} className="absolute top-6 right-6 text-slate-500 hover:text-white">
          <XMarkIcon className="h-6 w-6" />
        </button>

        <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2">{room ? "Edit" : "New"} <span className="text-purple-500">Unit.</span></h2>
        <p className="text-xs text-slate-500 mb-8">Registering unit for Block ID: {blockId.slice(-6)}</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Room Number</label>
              <input 
                required
                className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:border-purple-500 outline-none"
                placeholder="A-101"
                value={formData.roomNumber}
                onChange={(e) => setFormData({...formData, roomNumber: e.target.value})}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Room Type</label>
              <select 
                className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:border-purple-500 outline-none appearance-none"
                value={formData.type}
                onChange={(e) => setFormData({...formData, type: e.target.value})}
              >
                <option value="SINGLE">Single</option>
                <option value="DOUBLE">Double</option>
                <option value="TRIPLE">Triple</option>
                <option value="QUAD">Quad</option>
                <option value="DORMITORY">Dormitory</option>
                <option value="HOSTEL">Hostel</option>
                <option value="SUITE">Suite</option>
                <option value="ONE_BEDROOM_APARTMENT">1-Bedroom Apt</option>
                <option value="TWO_BEDROOM_APARTMENT">2-Bedroom Apt</option>
                <option value="THREE_BEDROOM_APARTMENT">3-Bedroom Apt</option>
                <option value="FOUR_BEDROOM_APARTMENT">4-Bedroom Apt</option>
                <option value="FIVE_BEDROOM_APARTMENT">5-Bedroom Apt</option>
                <option value="SIX_BEDROOM_APARTMENT">6-Bedroom Apt</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Capacity</label>
              <input 
                type="number"
                className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:border-purple-500 outline-none"
                value={formData.capacity}
                onChange={(e) => setFormData({...formData, capacity: parseInt(e.target.value)})}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Floor</label>
              <input 
                type="number"
                className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:border-purple-500 outline-none"
                value={formData.floor}
                onChange={(e) => setFormData({...formData, floor: parseInt(e.target.value)})}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Monthly Rent</label>
            <input
              type="number"
              min={0}
              required
              className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:border-purple-500 outline-none"
              placeholder="Shown on the website when you list the unit"
              value={formData.rentPerMonth}
              onChange={(e) => setFormData({...formData, rentPerMonth: e.target.value})}
            />
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-purple-600 hover:bg-purple-500 text-white rounded-2xl text-sm font-black transition-all shadow-lg shadow-purple-900/20 disabled:opacity-50"
          >
            {loading ? "SAVING..." : room ? "SAVE UNIT" : "CREATE UNIT"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddRoomModal;