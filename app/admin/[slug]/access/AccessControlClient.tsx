"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldCheckIcon,
  LockClosedIcon,
  LockOpenIcon,
  ArrowPathIcon,
  PlusIcon,
  QrCodeIcon,
  UserGroupIcon,
  ClockIcon,
  SignalIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XCircleIcon,
  IdentificationIcon,
  ComputerDesktopIcon,
  BoltIcon,
  MagnifyingGlassIcon,
  BuildingOffice2Icon,
} from "@heroicons/react/24/outline";

interface AccessPoint {
  id: string;
  name: string;
  code: string;
  pointType: string;
  locationName?: string | null;
  isLockedDown: boolean;
  antiPassback: boolean;
  devices: Array<{
    id: string;
    direction: string;
    accessDevice: {
      id: string;
      name: string;
      serialNumber: string;
      isOnline: boolean;
      protocol: string;
      lastHeartbeatAt?: string | null;
    };
  }>;
}

interface AccessPolicy {
  id: string;
  name: string;
  description?: string | null;
  scheduleJson: any;
  allowHolidays: boolean;
  grants?: any[];
}

interface AccessEventItem {
  id: string;
  timestamp: string;
  direction: string;
  authMethod: string;
  decision: string;
  rejectionReason?: string | null;
  rawIdentifier?: string | null;
  subject?: {
    id: string;
    displayName: string;
    subjectType: string;
    photoUrl?: string | null;
  } | null;
  accessPoint?: {
    id: string;
    name: string;
    pointType: string;
  } | null;
  accessDevice?: {
    id: string;
    name: string;
    serialNumber: string;
  } | null;
}

interface Props {
  slug: string;
  companyId: string;
  companyName: string;
  initialPoints: AccessPoint[];
  initialPolicies: AccessPolicy[];
  initialEvents: AccessEventItem[];
  enrolledSubjects: any[];
}

export default function AccessControlClient({
  slug,
  companyId,
  companyName,
  initialPoints,
  initialPolicies,
  initialEvents,
  enrolledSubjects,
}: Props) {
  const [activeTab, setActiveTab] = useState<
    "stream" | "doors" | "schedules" | "visitors" | "simulator"
  >("stream");

  const [points, setPoints] = useState<AccessPoint[]>(initialPoints);
  const [policies, setPolicies] = useState<AccessPolicy[]>(initialPolicies);
  const [events, setEvents] = useState<AccessEventItem[]>(initialEvents);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // New Door Modal State
  const [showNewDoorModal, setShowNewDoorModal] = useState(false);
  const [newDoorName, setNewDoorName] = useState("");
  const [newDoorCode, setNewDoorCode] = useState("");
  const [newDoorType, setNewDoorType] = useState("DOOR_OFFICE");
  const [newDoorLocation, setNewDoorLocation] = useState("");
  const [isCreatingDoor, setIsCreatingDoor] = useState(false);

  // Visitor Form State
  const [visitorName, setVisitorName] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorPurpose, setVisitorPurpose] = useState("Client Meeting");
  const [visitorVehicle, setVisitorVehicle] = useState("");
  const [visitorValidHours, setVisitorValidHours] = useState(4);
  const [issuedPass, setIssuedPass] = useState<any | null>(null);
  const [isIssuingPass, setIsIssuingPass] = useState(false);

  // Simulator State
  const [simVendor, setSimVendor] = useState<"ZKTECO" | "HIKVISION">("ZKTECO");
  const [simPin, setSimPin] = useState("101");
  const [simModality, setSimModality] = useState("FACE");
  const [simSn, setSimSn] = useState("ZK-SPEEDFACE-DEMO-01");
  const [simResult, setSimResult] = useState<any | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);

  // Auto-refresh event stream every 8 seconds
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/access/events?companyId=${companyId}&limit=50`);
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setEvents(data.data);
        }
      } catch {
        /* ignore background poll errors */
      }
    }, 8000);
    return () => clearInterval(interval);
  }, [companyId]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/access/events?companyId=${companyId}&limit=50`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setEvents(data.data);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCreateDoor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDoorName || !newDoorCode) return;
    setIsCreatingDoor(true);
    try {
      const res = await fetch("/api/access/points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          name: newDoorName,
          code: newDoorCode,
          pointType: newDoorType,
          locationName: newDoorLocation,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setPoints([data.data, ...points]);
        setShowNewDoorModal(false);
        setNewDoorName("");
        setNewDoorCode("");
      } else {
        alert(data.error || "Failed to create access point");
      }
    } catch (err: any) {
      alert(err.message || "Network error");
    } finally {
      setIsCreatingDoor(false);
    }
  };

  const handleIssueVisitorPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName || !visitorPhone) return;
    setIsIssuingPass(true);
    try {
      const validFrom = new Date();
      const validTo = new Date(Date.now() + visitorValidHours * 3600000);

      const res = await fetch("/api/access/visitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          hostSubjectId: enrolledSubjects[0]?.id || "HOST_ADMIN",
          visitorName,
          visitorPhone,
          purpose: visitorPurpose,
          vehiclePlate: visitorVehicle,
          validFrom: validFrom.toISOString(),
          validTo: validTo.toISOString(),
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setIssuedPass(data.data);
      } else {
        alert(data.error || "Failed to issue visitor pass");
      }
    } catch (err: any) {
      alert(err.message || "Network error");
    } finally {
      setIsIssuingPass(false);
    }
  };

  const handleRunSimulator = async () => {
    setIsSimulating(true);
    setSimResult(null);
    try {
      if (simVendor === "ZKTECO") {
        // Send simulated ZKTeco ADMS ATTLOG POST request
        const now = new Date();
        const dateStr = now.toISOString().replace("T", " ").substring(0, 19);
        const verifyType = simModality === "FACE" ? "15" : simModality === "RFID" ? "4" : "1";
        const attlogPayload = `${simPin}\t${dateStr}\t${verifyType}\t0\t0\n`;

        const res = await fetch(`/api/access/adms?SN=${encodeURIComponent(simSn)}&table=ATTLOG`, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: attlogPayload,
        });
        const text = await res.text();
        setSimResult({
          status: res.status,
          response: text,
          vendor: "ZKTeco ADMS",
          payloadSent: attlogPayload,
        });
      } else {
        // Send simulated Hikvision ISAPI JSON webhook
        const payload = {
          AccessControllerEvent: {
            deviceSerialNo: simSn,
            employeeNoString: simPin,
            time: new Date().toISOString(),
            subEventType: simModality === "FACE" ? 75 : simModality === "RFID" ? 76 : 77,
            direction: 1,
          },
        };

        const res = await fetch("/api/access/events", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-device-sn": simSn,
          },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        setSimResult({
          status: res.status,
          response: json,
          vendor: "Hikvision ISAPI",
          payloadSent: payload,
        });
      }

      // Refresh events stream
      await handleManualRefresh();
    } catch (err: any) {
      setSimResult({ error: err.message });
    } finally {
      setIsSimulating(false);
    }
  };

  // Filtered Events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const name = ev.subject?.displayName || ev.rawIdentifier || "";
      const matchesSearch = name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "GRANTED" && ev.decision === "GRANTED") ||
        (statusFilter === "DENIED" && ev.decision !== "GRANTED");
      return matchesSearch && matchesStatus;
    });
  }, [events, searchTerm, statusFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = events.length;
    const granted = events.filter((e) => e.decision === "GRANTED").length;
    const denied = total - granted;
    const onlineDevices = points.reduce((acc, p) => {
      return acc + p.devices.filter((d) => d.accessDevice?.isOnline).length;
    }, 0);
    return { total, granted, denied, onlineDevices };
  }, [events, points]);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-lg">
              <ShieldCheckIcon className="w-6 h-6" />
            </span>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Identity & Physical Access Control
            </h1>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Centralized biometric attendance, physical entrance barriers, and visitor credentials for{" "}
            <span className="font-semibold text-gray-700 dark:text-gray-300">{companyName}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 transition"
          >
            <ArrowPathIcon className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowNewDoorModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition"
          >
            <PlusIcon className="w-4 h-4" />
            Add Access Point
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Total Activity Logs</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{stats.total}</p>
        </div>
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Access Granted</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.granted}
          </p>
        </div>
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">Rejected / Denied</p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{stats.denied}</p>
        </div>
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Active Terminals</p>
          <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
            {stats.onlineDevices} Online
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-800">
        <nav className="flex space-x-6 overflow-x-auto">
          {[
            { id: "stream", label: "Live Access Stream", icon: SignalIcon },
            { id: "doors", label: "Access Points & Doors", icon: BuildingOffice2Icon },
            { id: "schedules", label: "Weekly Schedules & Policies", icon: ClockIcon },
            { id: "visitors", label: "Visitor Passes & Dynamic QR", icon: QrCodeIcon },
            { id: "simulator", label: "Hardware Simulator", icon: ComputerDesktopIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 py-3 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
                  isActive
                    ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                    : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: LIVE ACCESS STREAM */}
      {activeTab === "stream" && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-sm">
          {/* Stream Filter Bar */}
          <div className="p-4 border-b border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row gap-3 justify-between items-center">
            <div className="relative w-full sm:w-72">
              <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search person or card..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              {["ALL", "GRANTED", "DENIED"].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                    statusFilter === st
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Events Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400 font-semibold border-b border-gray-200 dark:border-gray-800">
                <tr>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Modality</th>
                  <th className="py-3 px-4">Access Point</th>
                  <th className="py-3 px-4">Direction</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                {filteredEvents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-500">
                      No access events recorded yet. Connect a terminal or use the Hardware Simulator.
                    </td>
                  </tr>
                ) : (
                  filteredEvents.map((ev) => {
                    const isGranted = ev.decision === "GRANTED";
                    return (
                      <tr key={ev.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/40">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-xs uppercase">
                              {(ev.subject?.displayName || ev.rawIdentifier || "?")[0]}
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900 dark:text-white">
                                {ev.subject?.displayName || "Unregistered Identity"}
                              </p>
                              <p className="text-[10px] text-gray-500">
                                {ev.subject?.subjectType || `Identifier: ${ev.rawIdentifier}`}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-[10px] bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 px-2 py-0.5 rounded">
                            {ev.authMethod}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-gray-800 dark:text-gray-200">
                          {ev.accessPoint?.name || "Unassigned"}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          <span
                            className={
                              ev.direction === "ENTRY" ? "text-emerald-600" : "text-amber-600"
                            }
                          >
                            {ev.direction}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                          {new Date(ev.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="py-3 px-4">
                          {isGranted ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                              <CheckCircleIcon className="w-3.5 h-3.5" />
                              GRANTED
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400"
                              title={ev.rejectionReason || ev.decision}
                            >
                              <XCircleIcon className="w-3.5 h-3.5" />
                              {ev.decision}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ACCESS POINTS & DOORS */}
      {activeTab === "doors" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {points.map((pt) => {
            const hasOnlineDevice = pt.devices.some((d) => d.accessDevice?.isOnline);
            return (
              <div
                key={pt.id}
                className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white text-base">
                      {pt.name}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Code: <span className="font-mono">{pt.code}</span> • {pt.pointType}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                      hasOnlineDevice
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                        : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        hasOnlineDevice ? "bg-emerald-500 animate-pulse" : "bg-gray-400"
                      }`}
                    />
                    {hasOnlineDevice ? "ONLINE" : "OFFLINE"}
                  </span>
                </div>

                {/* Assigned Terminals */}
                <div className="space-y-1.5 border-t border-gray-100 dark:border-gray-800 pt-3">
                  <p className="text-[11px] font-semibold text-gray-500 uppercase">
                    Connected Terminals
                  </p>
                  {pt.devices.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No physical device mapped.</p>
                  ) : (
                    pt.devices.map((d) => (
                      <div
                        key={d.id}
                        className="text-xs flex items-center justify-between bg-gray-50 dark:bg-gray-800/60 p-2 rounded-lg"
                      >
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {d.accessDevice?.name}
                        </span>
                        <span className="font-mono text-[10px] text-gray-500">
                          {d.accessDevice?.serialNumber}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <button
                    onClick={() => alert(`Triggered 5-second unlock pulse on ${pt.name}`)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition"
                  >
                    <LockOpenIcon className="w-4 h-4" />
                    Unlock (5s)
                  </button>
                  <button
                    onClick={() =>
                      alert(
                        pt.isLockedDown
                          ? `Lifted lockdown on ${pt.name}`
                          : `Emergency Lockdown engaged for ${pt.name}`
                      )
                    }
                    className={`flex items-center justify-center gap-1 py-2 px-3 text-xs font-semibold rounded-lg transition ${
                      pt.isLockedDown
                        ? "bg-amber-600 text-white hover:bg-amber-700"
                        : "border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50"
                    }`}
                  >
                    <LockClosedIcon className="w-4 h-4" />
                    {pt.isLockedDown ? "Unlock" : "Lockdown"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: WEEKLY SCHEDULES & POLICIES */}
      {activeTab === "schedules" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6 shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-white text-base">
              Configured Access Policies & Schedules
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Time masks define exact allowed access windows. Punches outside these hours are
              automatically rejected as DENIED_OUTSIDE_SCHEDULE.
            </p>

            <div className="mt-5 space-y-4">
              {policies.map((pol) => {
                const sched = pol.scheduleJson || {};
                const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
                return (
                  <div
                    key={pol.id}
                    className="border border-gray-200 dark:border-gray-800 rounded-lg p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-900 dark:text-white text-sm">
                        {pol.name}
                      </span>
                      <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded font-mono">
                        {pol.grants?.length || 0} Grants Assigned
                      </span>
                    </div>

                    {/* Schedule Mask Visualizer */}
                    <div className="grid grid-cols-7 gap-2 text-center text-xs">
                      {days.map((d) => {
                        const intervals = sched[d] || [];
                        const hasHours = intervals.length > 0;
                        return (
                          <div
                            key={d}
                            className={`p-2 rounded-lg border ${
                              hasHours
                                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                                : "bg-gray-50 dark:bg-gray-800/40 border-gray-200 dark:border-gray-800 text-gray-400"
                            }`}
                          >
                            <p className="font-bold uppercase text-[10px]">{d}</p>
                            <p className="text-[10px] mt-1">
                              {hasHours
                                ? `${intervals[0].start}-${intervals[0].end}`
                                : "Closed"}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: VISITOR PASSES & DYNAMIC QR */}
      {activeTab === "visitors" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Issue Visitor Pass Form */}
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6 shadow-sm space-y-4">
            <h3 className="font-bold text-gray-900 dark:text-white text-base">
              Pre-Authorize Visitor / Guest Pass
            </h3>
            <p className="text-xs text-gray-500">
              Generates an encrypted dynamic QR code rotating every 60 seconds with an OTP backup.
            </p>

            <form onSubmit={handleIssueVisitorPass} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Visitor Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Mwangi"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+254 7..."
                    value={visitorPhone}
                    onChange={(e) => setVisitorPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Vehicle Plate (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="KDD 123A"
                    value={visitorVehicle}
                    onChange={(e) => setVisitorVehicle(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Purpose of Visit
                  </label>
                  <input
                    type="text"
                    value={visitorPurpose}
                    onChange={(e) => setVisitorPurpose(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Validity Duration
                  </label>
                  <select
                    value={visitorValidHours}
                    onChange={(e) => setVisitorValidHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  >
                    <option value={2}>2 Hours</option>
                    <option value={4}>4 Hours</option>
                    <option value={8}>8 Hours</option>
                    <option value={24}>24 Hours</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={isIssuingPass}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg transition"
              >
                {isIssuingPass ? "Generating Pass..." : "Issue Dynamic Visitor Pass"}
              </button>
            </form>
          </div>

          {/* Active Pass Card Preview */}
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6 shadow-sm flex flex-col justify-center items-center text-center">
            {issuedPass ? (
              <div className="space-y-4 max-w-sm w-full">
                <span className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 rounded-full inline-block">
                  <QrCodeIcon className="w-10 h-10" />
                </span>
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white text-lg">
                    {issuedPass.pass.visitorName}
                  </h4>
                  <p className="text-xs text-gray-500">
                    Phone: {issuedPass.pass.visitorPhone} • Vehicle:{" "}
                    {issuedPass.pass.vehiclePlate || "None"}
                  </p>
                </div>

                <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-left font-mono text-[10px] break-all space-y-1">
                  <p className="text-gray-400 uppercase">Rotating Token (60s Window):</p>
                  <p className="text-indigo-600 dark:text-indigo-400 font-semibold">
                    {issuedPass.dynamicQrToken}
                  </p>
                  <p className="text-gray-400 uppercase mt-2">Backup Gate Keypad PIN:</p>
                  <p className="text-emerald-600 dark:text-emerald-400 text-sm font-bold">
                    {issuedPass.pass.entryOtp}
                  </p>
                </div>

                <button
                  onClick={() =>
                    alert(`Pass dispatched via WhatsApp to ${issuedPass.pass.visitorPhone}`)
                  }
                  className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition"
                >
                  Send Pass to Visitor via WhatsApp
                </button>
              </div>
            ) : (
              <div className="text-gray-400 space-y-2">
                <QrCodeIcon className="w-12 h-12 mx-auto stroke-1" />
                <p className="text-xs">Fill the form to generate a dynamic visitor gate pass.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: HARDWARE SIMULATOR & TESTING */}
      {activeTab === "simulator" && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6 shadow-sm space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 rounded-lg">
                <BoltIcon className="w-5 h-5" />
              </span>
              <h3 className="font-bold text-gray-900 dark:text-white text-base">
                Interactive Biometric Hardware Simulator
              </h3>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Simulate live punch events from physical terminals into the ingestion pipeline
              without needing physical hardware on your desk.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Hardware Protocol
              </label>
              <select
                value={simVendor}
                onChange={(e) => setSimVendor(e.target.value as any)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              >
                <option value="ZKTECO">ZKTeco ADMS (HTTP PUSH /iclock/cdata)</option>
                <option value="HIKVISION">Hikvision MinMoe (ISAPI Webhook)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Hardware Token ID / PIN
              </label>
              <input
                type="text"
                value={simPin}
                onChange={(e) => setSimPin(e.target.value)}
                placeholder="e.g. 101"
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Verification Modality
              </label>
              <select
                value={simModality}
                onChange={(e) => setSimModality(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              >
                <option value="FACE">Facial Recognition</option>
                <option value="FINGERPRINT">Fingerprint Optical Scan</option>
                <option value="RFID">NFC / RFID Card Tap</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Device Serial Number
              </label>
              <input
                type="text"
                value={simSn}
                onChange={(e) => setSimSn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-mono"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleRunSimulator}
              disabled={isSimulating}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition shadow-sm"
            >
              <BoltIcon className="w-4 h-4" />
              {isSimulating ? "Emitting Punch..." : "Fire Test Biometric Punch"}
            </button>
          </div>

          {/* Simulator Response Diagnostics */}
          {simResult && (
            <div className="p-4 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700 font-mono text-xs space-y-2">
              <p className="font-bold text-gray-700 dark:text-gray-300">
                Simulator Telemetry Output ({simResult.vendor}):
              </p>
              <pre className="text-[11px] text-gray-800 dark:text-gray-200 bg-black/5 dark:bg-black/40 p-3 rounded overflow-x-auto">
                {JSON.stringify(simResult, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* New Door Modal */}
      {showNewDoorModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
              <h3 className="font-bold text-gray-900 dark:text-white text-base">
                Add Physical Access Point
              </h3>
              <button
                onClick={() => setShowNewDoorModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateDoor} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Point Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Main Warehouse Entrance"
                  value={newDoorName}
                  onChange={(e) => setNewDoorName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Unique Code
                </label>
                <input
                  type="text"
                  required
                  placeholder="AP-WH-01"
                  value={newDoorCode}
                  onChange={(e) => setNewDoorCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-mono uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Point Type
                  </label>
                  <select
                    value={newDoorType}
                    onChange={(e) => setNewDoorType(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  >
                    <option value="DOOR_OFFICE">Office Door</option>
                    <option value="DOOR_WAREHOUSE">Warehouse Door</option>
                    <option value="GATE_PEDESTRIAN">Pedestrian Gate</option>
                    <option value="GATE_VEHICLE_BARRIER">Vehicle Barrier</option>
                    <option value="TURNSTILE">Turnstile</option>
                    <option value="RESTRICTED_SAFE">Restricted Safe</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Location / Zone
                  </label>
                  <input
                    type="text"
                    placeholder="Store 1 / Campus A"
                    value={newDoorLocation}
                    onChange={(e) => setNewDoorLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setShowNewDoorModal(false)}
                  className="flex-1 py-2 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingDoor}
                  className="flex-1 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {isCreatingDoor ? "Saving..." : "Create Point"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

