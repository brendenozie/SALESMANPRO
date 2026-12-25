"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  MapPinIcon,
  SparklesIcon,
  UserCircleIcon,
  CubeIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import toast, { Toaster } from "react-hot-toast";
import { motion } from "framer-motion";
import ShipmentPanel from "@/components/admin/deliveries/ShipmentPanel";
import type { ShipmentRow } from "@/lib/logistics/shipmentList";
import { money, statusTone } from "@/lib/logistics/shipmentView";

// ======================================================
// TYPES
// ======================================================

type Order = {
  id: string;
  orderId: string;
  customerName: string;
  customerPhone?: string;
  productName: string;
  quantity: number;
  totalFinalPrice: number;
  deliveryAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
  pickupAddress?: string;
};

type Rider = {
  id: string;
  userId?: string;
  name: string;
};

type Cluster = {
  area: string;
  orders: Order[];
};

type DeliveryPayload = {
  riderId?: string;
  orderIds: string[];
  pickupAddress: string;
  deliveryAddress: string;
  packageDescription: string;
  packageValue: number;
  deliveryFee: number;
  companyId: string;
};

interface DispatchCenterClientProps {
  companyId: string;
  isLogistics?: boolean;
  canManage?: boolean;
  currencyCode?: string;
}

// ======================================================
// CONFIG & HELPERS
// ======================================================

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "";

const areaFromAddress = (address: string) => {
  if (!address) return "Unknown Zone";
  return address.split(",")[0].trim();
};


// ======================================================
// COMPONENT
// ======================================================

export default function DispatchCenterClient({ companyId, isLogistics = false, canManage = true, currencyCode = "KES" }: DispatchCenterClientProps) {
  const currency = (n: number) => money(Math.round(n), currencyCode);
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [openShipment, setOpenShipment] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [slaBreaches, setSlaBreaches] = useState<any[]>([]);
  const [checkingSla, setCheckingSla] = useState(false);
  const [selected, setSelected] = useState<Order[]>([]);
  const [selectedRider, setSelectedRider] = useState("");
  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [search, setSearch] = useState("");

  // ======================================================
  // FETCH DATA
  // ======================================================

  const runSlaCheck = async (autoLog = false) => {
    try {
      setCheckingSla(true);
      const res = await fetch("/api/admin/deliveries/sla-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, autoLogIncidents: autoLog }),
      });
      if (res.ok) {
        const json = await res.json();
        setSlaBreaches(json.breaches || []);
      }
    } catch {
      // non-blocking
    } finally {
      setCheckingSla(false);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);

      const [oRes, rRes, vRes] = await Promise.all([
        fetch(`/api/admin/deliveries/orders?companyId=${companyId}`),
        fetch(`/api/admin/transport/store-drivers?companyId=${companyId}`),
        fetch(`/api/admin/transport/vehicles?companyId=${companyId}&status=ACTIVE`),
      ]);

      const oData = await oRes.json();
      const rData = await rRes.json();
      const vData = await vRes.json().catch(() => ({}));

      if (isLogistics) {
        const sRes = await fetch("/api/admin/shipments?bucket=awaiting_assignment", { cache: "no-store" });
        const sData = await sRes.json().catch(() => ({}));
        setShipments(sData?.rows || []);
      }
      setOrders(oData?.data?.items || []);
      setRiders(rData?.data || []);
      setVehicles(vData?.data || []);
    } catch (err) {
      toast.error("Failed to sync dispatch data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (companyId) {
      fetchData();
      runSlaCheck(false);
    }
  }, [companyId]);

  // ======================================================
  // CLUSTERS
  // ======================================================

  const clusters = useMemo(() => {
    const grouped: Record<string, Order[]> = {};

    orders
      .filter(
        (o) =>
          o.customerName?.toLowerCase().includes(search.toLowerCase()) ||
          o.deliveryAddress?.toLowerCase().includes(search.toLowerCase())
      )
      .forEach((order) => {
        const zone = areaFromAddress(order.deliveryAddress);
        if (!grouped[zone]) grouped[zone] = [];
        grouped[zone].push(order);
      });

    return Object.entries(grouped).map(([area, orders]) => ({
      area,
      orders,
    }));
  }, [orders, search]);

  // ======================================================
  // SELECTION
  // ======================================================

  const toggleOrder = (order: Order) => {
    const exists = selected.find((x) => x.id === order.id);

    if (exists) {
      setSelected((prev) => prev.filter((x) => x.id !== order.id));
    } else {
      setSelected((prev) => [...prev, order]);
    }
  };

  const selectCluster = (cluster: Cluster) => {
    const ids = new Set(selected.map((x) => x.id));
    const merged = [...selected];

    cluster.orders.forEach((o) => {
      if (!ids.has(o.id)) merged.push(o);
    });

    setSelected(merged);
  };

  // ======================================================
  // SUMMARY
  // ======================================================

  const summary = useMemo(() => {
    const total = selected.reduce(
      (sum, x) => sum + Number(x.totalFinalPrice || 0),
      0
    );

    const fee = selected.length * 120;

    return {
      stops: selected.length,
      total,
      fee,
    };
  }, [selected]);

  // ======================================================
  // DISPATCH
  // ======================================================

  const dispatchRoute = async () => {
    if (!selected.length) return toast.error("Select at least one order");

    try {
      setDispatching(true);

      const payload: DeliveryPayload = {
        riderId: selectedRider || undefined,
        orderIds: selected.map((x) => x.orderId),
        pickupAddress: selected[0]?.pickupAddress || "Main Hub",
        deliveryAddress: `${selected.length} Stops`,
        packageDescription: selected
          .map((x) => x.productName)
          .slice(0, 8)
          .join(", "),
        packageValue: summary.total,
        deliveryFee: summary.fee,
        companyId,
      };

      const res = await fetch(`/api/admin/deliveries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const createdJson = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(createdJson.message || "Dispatch failed");

      // If a vehicle is selected, also run capacity-checked route planning
      const createdDeliveryId = createdJson?.data?.id || createdJson?.delivery?.id;
      if (selectedVehicleId && createdDeliveryId) {
        const planRes = await fetch("/api/admin/deliveries/route-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId,
            vehicleId: selectedVehicleId,
            deliveryIds: [createdDeliveryId],
          }),
        });
        const planJson = await planRes.json().catch(() => ({}));
        if (!planRes.ok) {
          toast.error(planJson.error || "Dispatch created, but route capacity check failed");
        } else {
          toast.success(
            `Route planned (${planJson.plan?.capacityUsedPercent ?? 0}% vehicle capacity used)`
          );
        }
      } else {
        toast.success("Dispatch created successfully");
      }

      setSelected([]);
      fetchData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create dispatch");
    } finally {
      setDispatching(false);
    }
  };

  // ======================================================
  // UI
  // ======================================================

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-10 font-sans transition-colors">
      <Toaster position="bottom-center" />

      {/* Header */}
      <div className="flex flex-col lg:flex-row gap-6 lg:items-end lg:justify-between mb-10">
        <div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
            Dispatch
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
            {isLogistics ? "Give each shipment a driver and a vehicle." : "Group orders into a trip and give it a rider."}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full lg:w-auto">
          <button
            type="button"
            disabled={checkingSla}
            onClick={() => runSlaCheck(true)}
            className="px-4 py-3.5 rounded-2xl bg-amber-500/10 border border-amber-300 text-amber-800 dark:border-amber-500/30 dark:text-amber-300 text-xs font-black uppercase tracking-wider hover:bg-amber-500/20 transition-all disabled:opacity-50"
          >
            {checkingSla ? "Scanning SLA..." : `Check SLA (${slaBreaches.length})`}
          </button>
          <div className="relative w-full lg:w-96">
            <MagnifyingGlassIcon className="h-5 w-5 absolute left-4 top-4 text-slate-400" />
            <input
              placeholder="Search address or customer..."
              className="w-full pl-12 pr-4 py-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {slaBreaches.length > 0 && (
        <div className="mb-8 p-5 rounded-3xl bg-rose-50 border border-rose-200 text-rose-900 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200 space-y-2">
          <p className="text-xs font-black uppercase tracking-widest text-rose-600">
            Active SLA Breach Alerts ({slaBreaches.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {slaBreaches.slice(0, 6).map((b) => (
              <span
                key={b.deliveryId}
                className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 dark:bg-slate-900 dark:border-rose-500/30 text-xs font-bold"
              >
                {b.trackingNumber} — {b.breachType.replace(/_/g, " ")} ({b.minutesOverdue}m overdue)
              </span>
            ))}
          </div>
        </div>
      )}

      {isLogistics && !loading && (
        <section className="mb-8 overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-200 p-5 text-lg font-black dark:border-slate-800">Shipments waiting for a driver ({shipments.length})</h2>
          {shipments.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-600 dark:text-slate-300">Every shipment has a driver.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {shipments
                .filter((s) => !search || [s.trackingNumber, s.customerName, s.deliveryAddress, s.pickupAddress].some((v) => v?.toLowerCase().includes(search.toLowerCase())))
                .map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setOpenShipment(s.id)} className="flex w-full flex-wrap items-center justify-between gap-3 p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm font-bold">{s.trackingNumber}</span><span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusTone(s.status)}`}>{s.statusLabel}</span></span>
                        <span className="mt-1 block truncate text-sm text-slate-600 dark:text-slate-300">{s.pickupAddress} → {s.deliveryAddress}</span>
                      </span>
                      <span className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">{s.status === "REQUESTED" ? (s.total === null ? "Send price" : "Review") : s.status === "QUOTED" || s.status === "PENDING_PAYMENT" ? "Open" : "Assign"}</span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </section>
      )}
      <ShipmentPanel shipmentId={openShipment} currency={currencyCode} canManage={canManage} onClose={() => setOpenShipment(null)} onChanged={fetchData} />

      {loading ? (
        <div className="p-20 flex flex-col items-center">
          <ArrowPathIcon className="h-12 w-12 animate-spin text-indigo-600" />
          <p className="mt-4 font-bold text-slate-500">
            Loading dispatch planner...
          </p>
        </div>
      ) : isLogistics && orders.length === 0 ? null : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
          {/* LEFT PANEL */}
          <div className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-black text-xl text-slate-900 dark:text-white">
                Delivery Zones
              </h2>

              <span className="text-xs font-bold text-slate-400 uppercase">
                {orders.length} Orders
              </span>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-6 space-y-6">
              {clusters.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No unassigned orders awaiting dispatch.
                </div>
              ) : clusters.map((cluster) => (
                <div
                  key={cluster.area}
                  className="rounded-3xl border border-slate-100 dark:border-slate-800 overflow-hidden"
                >
                  <div className="p-5 bg-slate-50 dark:bg-slate-800/70 flex justify-between items-center">
                    <div>
                      <h3 className="font-black text-slate-900 dark:text-white text-lg flex items-center gap-2">
                        <MapPinIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                        {cluster.area}
                      </h3>
                      <p className="text-xs font-bold text-slate-400 uppercase mt-1">
                        {cluster.orders.length} Stops Nearby
                      </p>
                    </div>

                    <button
                      onClick={() => selectCluster(cluster)}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black uppercase hover:bg-indigo-700"
                    >
                      Select Cluster
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {cluster.orders.map((order) => {
                      const active = selected.find((x) => x.id === order.id);

                      return (
                        <motion.button
                          whileHover={{ scale: 1.01 }}
                          key={order.id}
                          onClick={() => toggleOrder(order)}
                          className={`w-full text-left p-5 transition ${
                            active
                              ? "bg-indigo-50 dark:bg-indigo-500/15"
                              : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          <div className="flex justify-between gap-4">
                            <div>
                              <h4 className="font-black text-slate-900 dark:text-white">
                                {order.customerName}
                              </h4>
                              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                                {order.deliveryAddress}
                              </p>

                              <div className="flex gap-4 mt-3 text-xs font-bold text-slate-400 uppercase">
                                <span>{order.productName}</span>
                                <span>Qty {order.quantity}</span>
                              </div>
                            </div>

                            <div className="text-right">
                              <p className="font-black text-indigo-700 dark:text-indigo-300">
                                {currency(order.totalFinalPrice)}
                              </p>

                              {active && (
                                <CheckCircleIcon className="h-6 w-6 text-green-500 ml-auto mt-3" />
                              )}
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT PANEL */}
          <div className="xl:col-span-5 space-y-8">
            {/* Summary */}
            <div className="bg-gradient-to-br from-indigo-700 to-indigo-900 text-white rounded-3xl p-8 shadow-xl">
              <div className="flex items-center gap-3 mb-6">
                <SparklesIcon className="h-7 w-7" />
                <h2 className="font-black text-2xl">Route Builder</h2>
              </div>

              <div className="space-y-5">
                <div className="flex justify-between">
                  <span className="opacity-80">Stops</span>
                  <span className="font-black">{summary.stops}</span>
                </div>

                <div className="flex justify-between">
                  <span className="opacity-80">Package Value</span>
                  <span className="font-black">
                    {currency(summary.total)}
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="opacity-80">Delivery Fee</span>
                  <span className="font-black">
                    {currency(summary.fee)}
                  </span>
                </div>
              </div>
            </div>

            {/* Rider */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800">
              <h3 className="font-black text-slate-900 dark:text-white text-lg mb-4 flex items-center gap-2">
                <UserCircleIcon className="h-6 w-6 text-indigo-600" />
                Assign Rider
              </h3>

              <select
                value={selectedRider}
                onChange={(e) => setSelectedRider(e.target.value)}
                className="w-full p-4 rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white font-semibold"
              >
                <option value="">Auto Assign Later</option>

                {riders.map((r) => (
                  <option key={r.id || r.userId} value={r.userId || r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mt-4 mb-2">
                Assign Fleet Vehicle (Capacity Check)
              </label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full p-4 rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white font-semibold"
              >
                <option value="">No Vehicle Capacity Constraint</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration} — {v.make} {v.model} ({v.capacity} kg cap)
                  </option>
                ))}
              </select>
            </div>

            {/* Selected Stops */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800">
              <h3 className="font-black text-slate-900 dark:text-white text-lg mb-4 flex items-center gap-2">
                <CubeIcon className="h-6 w-6 text-indigo-600" />
                Selected Stops
              </h3>

              <div className="space-y-3 max-h-64 overflow-y-auto">
                {selected.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-100 dark:bg-slate-800 dark:border-slate-700"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">
                      {s.customerName}
                    </p>
                    <p className="text-sm text-slate-500">
                      {s.deliveryAddress}
                    </p>
                  </div>
                ))}

                {!selected.length && (
                  <p className="text-slate-400 text-sm">
                    No stops selected yet.
                  </p>
                )}
              </div>
            </div>

            {/* Action */}
            <button
              disabled={dispatching}
              onClick={dispatchRoute}
              className="w-full py-5 rounded-3xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest shadow-xl"
            >
              {dispatching ? "Creating Route..." : "Dispatch Route"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}