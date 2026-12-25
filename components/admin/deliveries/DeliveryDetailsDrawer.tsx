"use client";

import React, { useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  XMarkIcon,
  TruckIcon,
  MapPinIcon,
  PhoneIcon,
  PrinterIcon,
  ChatBubbleLeftRightIcon,
  ShieldCheckIcon,
  ClockIcon,
  CheckCircleIcon,
  CubeIcon,
  ArrowTopRightOnSquareIcon,
  KeyIcon,
  ClipboardDocumentCheckIcon,
  DocumentMagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import DeliveryRouteMap from "./DeliveryRouteMap";
import { money, statusLabel } from "@/lib/logistics/shipmentView";

/** Only steps the server accepts from here. */
const NEXT_STEPS: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["ON_HOLD", "CANCELLED"], SCHEDULED: ["CANCELLED"], DRIVER_ASSIGNED: ["PICKED_UP", "CANCELLED"], ASSIGNED: ["INPROGRESS", "CANCELLED"],
  DRIVER_EN_ROUTE_TO_PICKUP: ["PICKED_UP"], ARRIVED_AT_PICKUP: ["PICKED_UP"], PICKED_UP: ["INPROGRESS", "OUT_FOR_DELIVERY"], INPROGRESS: ["OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY"], OUT_FOR_DELIVERY: ["DELIVERED", "FAILED_DELIVERY"], FAILED_DELIVERY: ["RESCHEDULED", "RETURNED", "CANCELLED"], ON_HOLD: ["CONFIRMED", "CANCELLED"],
};

interface DeliveryDetailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  delivery: any | null;
  onQuickStatusChange?: (id: string, newStatus: string) => void;
  onRefresh?: () => void;
  currency?: string;
  canManage?: boolean;
}

export default function DeliveryDetailsDrawer({
  isOpen,
  onClose,
  delivery,
  onQuickStatusChange,
  onRefresh,
  currency = "KES",
  canManage = true,
}: DeliveryDetailsDrawerProps) {
  const [inputPin, setInputPin] = useState("");
  const [recipientInput, setRecipientInput] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [enlargedImage, setEnlargedImage] = useState<string | null>(null);
  const [isSendingAlert, setIsSendingAlert] = useState(false);

  const handleSendDispatchAlert = async () => {
    setIsSendingAlert(true);
    try {
      const res = await fetch(`/api/admin/deliveries/${delivery.id}/notify-customer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (data.success) {
        toast.success("SMS & WhatsApp dispatch notification sent to customer!");
      } else {
        toast.error(data.message || "Failed to send dispatch notification");
      }
    } catch {
      toast.error("Network error sending dispatch notification");
    } finally {
      setIsSendingAlert(false);
    }
  };

  if (!isOpen || !delivery) return null;

  const cleanPhone = (phone?: string) => {
    if (!phone) return "";
    let cleaned = phone.replace(/[^0-9]/g, "");
    if (cleaned.startsWith("0")) {
      cleaned = "254" + cleaned.slice(1);
    }
    return cleaned;
  };

  const recipientPhone = delivery.customerContact || delivery.CustomerOrders?.[0]?.phone || "";
  const cleanedRecipientPhone = cleanPhone(recipientPhone);
  const riderPhone = delivery.rider?.phone || "";

  const handoverPin: string | null = delivery.handoverOtp || null;

  const whatsappPinUrl = cleanedRecipientPhone && handoverPin
    ? `https://wa.me/${cleanedRecipientPhone}?text=${encodeURIComponent(
        `Hello ${delivery.customerName || "Customer"}, your delivery #${delivery.trackingNumber} is being prepared. Your secure Handover PIN is: *${handoverPin}*. Please provide this 4-digit code to your courier upon arrival to confirm package receipt.`
      )}`
    : "";

  const googleMapsUrl = delivery.deliveryAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(delivery.deliveryAddress)}`
    : "";

  const handlePrintWaybill = () => {
    window.print();
  };

  const handleVerifyHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputPin && !overrideReason) {
      toast.error("Please enter the 4-digit Handover PIN");
      return;
    }

    setIsVerifying(true);
    try {
      toast.loading("Verifying handover and releasing delivery...", { id: "verify-handover" });
      const res = await fetch(`/api/admin/deliveries/${delivery.id}/verify-handover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          otpCode: inputPin || undefined,
          recipientName: recipientInput || delivery.customerName,
          overrideReason: showOverride ? overrideReason : undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success("Handover confirmed! Order marked as DELIVERED.", { id: "verify-handover" });
        if (onQuickStatusChange) {
          onQuickStatusChange(delivery.id, "DELIVERED");
        }
        if (onRefresh) {
          onRefresh();
        }
      } else {
        toast.error(data.message || "Handover verification failed", { id: "verify-handover" });
      }
    } catch {
      toast.error("Network error during handover verification", { id: "verify-handover" });
    } finally {
      setIsVerifying(false);
    }
  };

  const proof = delivery.proof;
  const isDelivered = delivery.status === "DELIVERED" || delivery.status === "COMPLETED";

  return (
    <>
      {/* DRAWER MODAL */}
      <div className="fixed inset-0 z-50 overflow-hidden bg-slate-950/60 backdrop-blur-sm flex justify-end">
        <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-300">
          {/* Header */}
          <div className="p-6 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-widest text-indigo-400">
                  Dispatch Waybill & Security
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                    isDelivered
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                      : delivery.status === "INPROGRESS"
                      ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                      : "bg-amber-500/20 text-amber-300 border-amber-500/30"
                  }`}
                >
                  {statusLabel(delivery.status)}
                </span>
              </div>
              <h2 className="text-2xl font-black mt-1 tracking-tight font-mono">
                #{delivery.trackingNumber}
              </h2>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            >
              <XMarkIcon className="w-6 h-6" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-6 space-y-6 flex-1">
            {/* Quick Actions Bar */}
            <div className="grid grid-cols-2 gap-3">
              {whatsappPinUrl && (
                <a
                  href={whatsappPinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition"
                >
                  <KeyIcon className="w-4 h-4" />
                  Send PIN via WhatsApp
                </a>
              )}

              {recipientPhone && (
                <a
                  href={`tel:${recipientPhone}`}
                  className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  <PhoneIcon className="w-4 h-4" />
                  Call Customer
                </a>
              )}

              <button
                onClick={handlePrintWaybill}
                className="col-span-2 sm:col-span-1 px-4 py-3 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition"
              >
                <PrinterIcon className="w-4 h-4" />
                Print Waybill
              </button>

              <button
                onClick={handleSendDispatchAlert}
                disabled={isSendingAlert}
                className="col-span-2 sm:col-span-1 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-md shadow-emerald-600/30 disabled:opacity-50"
              >
                <ChatBubbleLeftRightIcon className="w-4 h-4" />
                {isSendingAlert ? "Sending Alert..." : "⚡ Send SMS/WhatsApp Alert"}
              </button>
            </div>

            {/* HANDOVER SECURITY & OTP PIN CARD */}
            <div className="p-5 rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white shadow-xl space-y-4 border border-indigo-500/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-300 text-xs font-black uppercase tracking-wider">
                  <ShieldCheckIcon className="w-5 h-5 text-emerald-400" />
                  Recipient Delivery Handover PIN
                </div>
                {isDelivered && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">
                    ✓ Verified Handover
                  </span>
                )}
              </div>

              <div className="bg-white/10 rounded-2xl p-4 flex items-center justify-between border border-white/10">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-300 block">
                    Security Handover Code
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    {!handoverPin && <span className="text-sm">{canManage ? "No PIN was issued for this delivery." : "Ask the recipient for it."}</span>}
                    {(handoverPin || "").split("").map((digit: string, idx: number) => (
                      <span
                        key={idx}
                        className="w-10 h-12 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center font-mono font-black text-xl text-emerald-300 shadow-inner"
                      >
                        {digit}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[11px] text-slate-300 max-w-[180px] leading-relaxed">
                    Customer provides this 4-digit PIN to courier at drop-off to unlock delivery release.
                  </p>
                </div>
              </div>

              {/* Verified Proof Display or Manual Verification Form */}
              {isDelivered ? (
                <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-500/30 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold">
                    <ClipboardDocumentCheckIcon className="w-4 h-4" />
                    Proof of Delivery (POD) Captured
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 pt-1">
                    <p>Recipient: <strong className="text-white">{proof?.recipientName || delivery.customerName}</strong></p>
                    <p>Phone: <strong className="text-white">{proof?.recipientPhone || recipientPhone}</strong></p>
                    <p>Verification: <strong className="text-emerald-400">{proof?.notes === "VERIFIED_HANDOVER" ? "PIN confirmed" : "Recorded by staff"}</strong></p>
                    <p>Timestamp: <strong className="text-white">{proof?.createdAt ? new Date(proof.createdAt).toLocaleTimeString() : "Confirmed"}</strong></p>
                  </div>

                  {/* Photo or Signature preview if captured */}
                  {(proof?.imageUrl || proof?.signatureUrl) && (
                    <div className="pt-2 flex items-center gap-3">
                      {proof?.imageUrl && (
                        <div>
                          <p className="text-[10px] text-slate-400 mb-1">Doorstep Photo:</p>
                          <img
                            src={proof.imageUrl}
                            alt="Handover Photo"
                            onClick={() => setEnlargedImage(proof.imageUrl)}
                            className="w-20 h-20 rounded-xl object-cover border border-white/20 cursor-pointer hover:opacity-80 transition"
                          />
                        </div>
                      )}
                      {proof?.signatureUrl && (
                        <div>
                          <p className="text-[10px] text-slate-400 mb-1">Recipient Signature:</p>
                          <img
                            src={proof.signatureUrl}
                            alt="Signature"
                            onClick={() => setEnlargedImage(proof.signatureUrl)}
                            className="w-28 h-20 rounded-xl bg-white dark:bg-slate-900 p-1 object-contain border border-white/20 cursor-pointer hover:opacity-80 transition"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleVerifyHandover} className="space-y-3 pt-1">
                  <p className="text-xs font-bold text-slate-200">
                    Direct Handover Verification
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="Enter 4-digit PIN"
                      value={inputPin}
                      onChange={(e) => setInputPin(e.target.value)}
                      className="px-4 py-2.5 rounded-xl bg-white/20 border border-white/30 text-white font-mono font-bold text-sm focus:outline-none focus:border-emerald-400 w-40 text-center tracking-widest placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={isVerifying}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                    >
                      {isVerifying ? "Verifying..." : "Verify & Complete Delivery"}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOverride(!showOverride)}
                      className="hover:underline text-indigo-300"
                    >
                      {showOverride ? "Hide Admin Override" : "Admin Override (without PIN)"}
                    </button>
                  </div>

                  {showOverride && (
                    <div className="p-3 rounded-xl bg-white/10 border border-white/20 space-y-2 text-xs">
                      <label className="text-[10px] font-bold text-amber-300 uppercase block">
                        Reason for Overriding PIN Requirement
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Recipient confirmed handover by call"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/20 text-white text-xs focus:outline-none"
                      />
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Quick Status Changer */}
            {onQuickStatusChange && canManage && (NEXT_STEPS[delivery.status] || []).length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Quick Advance Status
                </p>
                <div className="flex flex-wrap gap-2">
                  {(NEXT_STEPS[delivery.status] || []).map((st) => (
                    <button
                      key={st}
                      onClick={() => onQuickStatusChange(delivery.id, st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                        delivery.status === st
                          ? "bg-slate-900 text-white shadow-sm"
                          : "bg-white text-slate-600 border hover:bg-slate-100"
                      }`}
                    >
                      {statusLabel(st)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Route & Drop-off Details */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Route & Drop-off
              </h4>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 mt-0.5">
                    <MapPinIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Pickup Hub</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {delivery.pickupAddress || "Central Store Hub"}
                    </p>
                  </div>
                </div>

                <div className="flex items-start justify-between border-t border-slate-200/60 dark:border-slate-700 pt-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 mt-0.5">
                      <TruckIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Destination</span>
                      <p className="text-xs font-black text-slate-900 dark:text-slate-100">
                        {delivery.deliveryAddress}
                      </p>
                    </div>
                  </div>

                  {googleMapsUrl && (
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-white dark:bg-slate-900 border text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 text-xs font-bold flex items-center gap-1 shadow-sm"
                      title="Open in Maps"
                    >
                      <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                      Maps
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Live GPS Route Telematics Map */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Route
              </h4>
              <DeliveryRouteMap
                pickupCoords={
                  delivery.latlngPickup
                    ? {
                        lat: Number(delivery.latlngPickup.split(",")[0]),
                        lng: Number(delivery.latlngPickup.split(",")[1]),
                      }
                    : null
                }
                dropoffCoords={
                  delivery.latlngDelivery
                    ? {
                        lat: Number(delivery.latlngDelivery.split(",")[0]),
                        lng: Number(delivery.latlngDelivery.split(",")[1]),
                      }
                    : delivery.CustomerOrders?.[0]?.shippingAddress?.lat && delivery.CustomerOrders?.[0]?.shippingAddress?.lng
                    ? {
                        lat: Number(delivery.CustomerOrders[0].shippingAddress.lat),
                        lng: Number(delivery.CustomerOrders[0].shippingAddress.lng),
                      }
                    : null
                }
                riderCoords={
                  delivery.latestTracking?.lat && delivery.latestTracking?.lng && delivery.latestTracking.lat !== 0
                    ? {
                        lat: Number(delivery.latestTracking.lat),
                        lng: Number(delivery.latestTracking.lng),
                      }
                    : null
                }
                pickupAddress={delivery.pickupAddress}
                dropoffAddress={delivery.deliveryAddress}
                riderName={delivery.riderName || delivery.rider?.name}
                knownOnly
                riderSeenAt={delivery.latestTracking?.recordedAt}
              />
            </div>

            {/* Recipient & Driver Details */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Recipient
                </span>
                <p className="font-black text-xs text-slate-900 dark:text-slate-100">{delivery.customerName || "Customer"}</p>
                <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">{delivery.customerContact || "No contact"}</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Assigned Courier
                </span>
                <p className="font-black text-xs text-slate-900 dark:text-slate-100">
                  {delivery.riderName || delivery.rider?.name || "Unassigned"}
                </p>
                {riderPhone && (
                  <a
                    href={`tel:${riderPhone}`}
                    className="text-xs text-indigo-600 dark:text-indigo-300 font-bold hover:underline block mt-0.5"
                  >
                    {riderPhone}
                  </a>
                )}
              </div>
            </div>

            {/* Parcel Details */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Parcel & Fee Summary
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border">
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Weight</p>
                  <p className="font-black text-slate-900 dark:text-slate-100 mt-0.5">{delivery.weightKg || 1} kg</p>
                </div>
                <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border">
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Package Value</p>
                  <p className="font-black text-slate-900 dark:text-slate-100 mt-0.5">
                    {money(delivery.packageValue, currency)}
                  </p>
                </div>
                <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border">
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Delivery Fee</p>
                  <p className="font-black text-emerald-600 dark:text-emerald-300 mt-0.5">
                    {money(delivery.deliveryFee, currency)}
                  </p>
                </div>
              </div>
              {delivery.packageDescription && (
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium italic pt-1">
                  Items: {delivery.packageDescription}
                </p>
              )}
            </div>

            {/* Linked Orders */}
            {delivery.CustomerOrders && delivery.CustomerOrders.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Linked Customer Orders ({delivery.CustomerOrders.length})
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 overflow-hidden text-xs">
                  {delivery.CustomerOrders.map((o: any) => (
                    <div key={o.id} className="p-3 bg-white dark:bg-slate-900 flex items-center justify-between">
                      <div>
                        <p className="font-black text-slate-900 dark:text-slate-100">Order #{o.id.slice(-6).toUpperCase()}</p>
                        <p className="text-slate-500 dark:text-slate-300">{o.name} • {o.phone}</p>
                      </div>
                      <span className="font-black text-slate-900 dark:text-slate-100">
                        {money(o.totalFinalPrice, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 font-mono">
              Created: {delivery.createdAt ? new Date(delivery.createdAt).toLocaleString() : "Recently"}
            </span>
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-100 font-bold text-xs"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* ENLARGED IMAGE LIGHTBOX */}
      {enlargedImage && (
        <div
          onClick={() => setEnlargedImage(null)}
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={enlargedImage}
            alt="Proof of Delivery Enlarge"
            className="max-w-2xl max-h-[85vh] rounded-3xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* PRINT-ONLY WAYBILL TEMPLATE (HIDDEN ON SCREEN, VISIBLE ON WINDOW.PRINT) */}
      <div className="hidden print:block fixed inset-0 bg-white dark:bg-slate-900 p-8 font-sans text-black z-[9999]">
        <style dangerouslySetInnerHTML={{
          __html: `
            @media print {
              body * { visibility: hidden; }
              #printable-waybill, #printable-waybill * { visibility: visible; }
              #printable-waybill { position: absolute; left: 0; top: 0; width: 100%; }
            }
          `
        }} />

        <div id="printable-waybill" className="max-w-2xl mx-auto border-2 border-black p-6 space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between border-b-2 border-black pb-4">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tight">SALESMANPRO LOGISTICS</h1>
              <p className="text-xs font-bold uppercase">Official Shipping Manifest / Dispatch Waybill</p>
            </div>
            <div className="text-right font-mono">
              <p className="text-xs font-bold">TRACKING NUMBER</p>
              <p className="text-xl font-black">{delivery.trackingNumber}</p>
            </div>
          </div>

          {/* Handover Security Notice */}
          <div className="p-3 bg-slate-100 border border-black flex items-center justify-between text-xs">
            <div>
              <span className="font-black uppercase">RECIPIENT SECURITY HANDOVER PIN:</span>
              <span className="ml-2 font-mono font-black text-base">{handoverPin}</span>
            </div>
            <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-300">
              Rider must verify this PIN at handover
            </span>
          </div>

          {/* Sender & Receiver */}
          <div className="grid grid-cols-2 gap-4 border-b-2 border-black pb-4 text-xs">
            <div className="space-y-1">
              <p className="font-bold uppercase text-slate-500 dark:text-slate-300">From (Store / Sender):</p>
              <p className="font-black text-sm">Store Central Dispatch</p>
              <p>{delivery.pickupAddress || "Store Warehouse"}</p>
            </div>
            <div className="space-y-1">
              <p className="font-bold uppercase text-slate-500 dark:text-slate-300">To (Consignee / Customer):</p>
              <p className="font-black text-sm">{delivery.customerName || "Customer"}</p>
              <p>{delivery.deliveryAddress}</p>
              <p className="font-bold">Tel: {delivery.customerContact || "—"}</p>
            </div>
          </div>

          {/* Package Details */}
          <div className="border-b-2 border-black pb-4 text-xs space-y-2">
            <p className="font-bold uppercase text-slate-500 dark:text-slate-300">Package Description & Value:</p>
            <p className="font-semibold">{delivery.packageDescription || "Parcel Delivery"}</p>
            <div className="flex justify-between font-bold pt-2">
              <span>Weight: {delivery.weightKg || 1} kg</span>
              <span>Declared Value: {money(delivery.packageValue, currency)}</span>
              <span>Delivery Fee: {money(delivery.deliveryFee, currency)}</span>
            </div>
          </div>

          {/* Handover & Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-4 text-xs">
            <div className="space-y-4">
              <p className="font-bold">Assigned Rider / Driver:</p>
              <p className="font-bold text-sm">{delivery.riderName || "Courier Staff"}</p>
              <div className="border-b border-black h-8"></div>
              <p className="text-[10px] text-slate-500 dark:text-slate-300">Rider Signature & Date</p>
            </div>

            <div className="space-y-4">
              <p className="font-bold">Customer Handover Acknowledgment:</p>
              <p className="text-[10px]">I confirm receipt of the above package in good condition.</p>
              <div className="border-b border-black h-8"></div>
              <p className="text-[10px] text-slate-500 dark:text-slate-300">Customer Signature & Recipient Name</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
