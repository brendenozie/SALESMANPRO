"use client";

import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import {
  XMarkIcon,
  Cog6ToothIcon,
  BoltIcon,
  ShieldCheckIcon,
  BanknotesIcon,
  MapPinIcon,
  TruckIcon,
} from "@heroicons/react/24/outline";

interface StoreDeliverySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
}

export default function StoreDeliverySettingsModal({
  isOpen,
  onClose,
  companyId,
}: StoreDeliverySettingsModalProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    onDemandDeliveryEnabled: true,
    autoDispatchEnabled: false,
    biddingAllowed: true,
    defaultOfferedFee: 250,
    minRiderFee: 100,
    maxRiderFee: 3000,
    maxDeliveryRadiusKm: 25,
    allowedVehicleTypes: ["MOTORBIKE", "BICYCLE", "CAR", "VAN"],
    preferredDispatchMode: "SEQUENTIAL",
    responseTimeoutSeconds: 60,
  });

  useEffect(() => {
    if (!isOpen || !companyId) return;

    setLoading(true);
    fetch(`/api/admin/store-delivery-config?companyId=${companyId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.config) {
          setForm({
            onDemandDeliveryEnabled: data.config.onDemandDeliveryEnabled ?? true,
            autoDispatchEnabled: data.config.autoDispatchEnabled ?? false,
            biddingAllowed: data.config.biddingAllowed ?? true,
            defaultOfferedFee: data.config.defaultOfferedFee ?? 250,
            minRiderFee: data.config.minRiderFee ?? 100,
            maxRiderFee: data.config.maxRiderFee ?? 3000,
            maxDeliveryRadiusKm: data.config.maxDeliveryRadiusKm ?? 25,
            allowedVehicleTypes: data.config.allowedVehicleTypes || ["MOTORBIKE", "BICYCLE", "CAR", "VAN"],
            preferredDispatchMode: data.config.preferredDispatchMode || "SEQUENTIAL",
            responseTimeoutSeconds: data.config.responseTimeoutSeconds || 60,
          });
        }
      })
      .catch(() => {
        toast.error("Failed to load delivery settings");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [isOpen, companyId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      toast.loading("Saving delivery configuration...", { id: "save-config" });
      const res = await fetch("/api/admin/store-delivery-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          ...form,
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success("Delivery configuration updated successfully!", { id: "save-config" });
        onClose();
      } else {
        toast.error(data.message || "Failed to save configuration", { id: "save-config" });
      }
    } catch {
      toast.error("Network error saving configuration", { id: "save-config" });
    } finally {
      setSaving(false);
    }
  };

  const toggleVehicle = (type: string) => {
    setForm((prev) => {
      const exists = prev.allowedVehicleTypes.includes(type);
      return {
        ...prev,
        allowedVehicleTypes: exists
          ? prev.allowedVehicleTypes.filter((v) => v !== type)
          : [...prev.allowedVehicleTypes, type],
      };
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Cog6ToothIcon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-lg text-white">Logistics & Ghuba Rider Settings</h3>
              <p className="text-xs text-slate-400">Configure on-demand courier dispatch parameters</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <XMarkIcon className="w-6 h-6" />
          </button>
        </div>

        {/* Form Body */}
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs font-bold">
            Loading configuration...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-6 text-xs max-h-[80vh] overflow-y-auto">
            {/* Primary Automation Toggles */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Dispatch Automation & Mode
              </h4>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="font-bold text-slate-900 block">Enable On-Demand Ghuba Rider Network</span>
                    <span className="text-slate-500 text-[11px]">
                      Allows store staff to broadcast orders to nearby independent Ghuba couriers.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.onDemandDeliveryEnabled}
                    onChange={(e) => setForm({ ...form, onDemandDeliveryEnabled: e.target.checked })}
                    className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </label>

                <div className="border-t border-slate-200/60 pt-3">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                        <BoltIcon className="w-3.5 h-3.5 text-emerald-600" />
                        Auto-Dispatch on Paid Orders
                      </span>
                      <span className="text-slate-500 text-[11px]">
                        Automatically pings nearby Ghuba riders as soon as an order is paid and ready for pickup.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.autoDispatchEnabled}
                      onChange={(e) => setForm({ ...form, autoDispatchEnabled: e.target.checked })}
                      className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="border-t border-slate-200/60 pt-3">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="font-bold text-slate-900 block">Allow Courier Bidding & Counter-Offers</span>
                      <span className="text-slate-500 text-[11px]">
                        Permits couriers to submit proposed delivery fees if weather or distance requires it.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.biddingAllowed}
                      onChange={(e) => setForm({ ...form, biddingAllowed: e.target.checked })}
                      className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Pricing Parameters */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Delivery Pricing & Fee Limits
              </h4>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Default Offered Fee (KES)
                  </label>
                  <input
                    type="number"
                    min={50}
                    value={form.defaultOfferedFee}
                    onChange={(e) => setForm({ ...form, defaultOfferedFee: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Standard starting offer</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Max Delivery Radius (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.maxDeliveryRadiusKm}
                    onChange={(e) => setForm({ ...form, maxDeliveryRadiusKm: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Search boundary</span>
                </div>
              </div>
            </div>

            {/* Allowed Vehicle Types */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Eligible Courier Vehicles
              </h4>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "MOTORBIKE", label: "Motorbike / Boda Boda" },
                  { id: "BICYCLE", label: "Bicycle / Eco Courier" },
                  { id: "CAR", label: "Car / Sedan" },
                  { id: "VAN", label: "Delivery Van" },
                ].map((v) => (
                  <button
                    type="button"
                    key={v.id}
                    onClick={() => toggleVehicle(v.id)}
                    className={`p-3 rounded-xl border text-left font-bold transition flex items-center justify-between ${
                      form.allowedVehicleTypes.includes(v.id)
                        ? "bg-indigo-50 border-indigo-300 text-indigo-950"
                        : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    <span>{v.label}</span>
                    <span className="text-xs">{form.allowedVehicleTypes.includes(v.id) ? "✓" : ""}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider transition shadow-lg shadow-indigo-600/20 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

