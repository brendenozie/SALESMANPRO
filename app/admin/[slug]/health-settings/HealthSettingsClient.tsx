"use client";

import React, { useState } from "react";
import { Cog6ToothIcon, CheckCircleIcon, ExclamationCircleIcon } from "@heroicons/react/24/outline";

interface HealthSettings {
  clinicName: string;
  clinicAddress: string;
  clinicEmail: string;
  contactPhone: string;
  openingHours: string;
  notificationsEnabled: boolean;
  mpesaShortcode: string;
}

interface Props {
  companyId: string;
  slug: string;
  initialSettings: HealthSettings;
}

export default function HealthSettingsClient({
  companyId,
  slug,
  initialSettings,
}: Props) {
  const [form, setForm] = useState<HealthSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);

    try {
      let parsedOpeningHours: any = form.openingHours;
      if (form.openingHours.trim().startsWith("{") || form.openingHours.trim().startsWith("[")) {
        try {
          parsedOpeningHours = JSON.parse(form.openingHours);
        } catch {
          parsedOpeningHours = form.openingHours;
        }
      }

      const res = await fetch(
        `/api/admin/health-settings?companyId=${encodeURIComponent(companyId)}&adminSlug=${encodeURIComponent(slug)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId,
            clinicName: form.clinicName,
            clinicAddress: form.clinicAddress,
            clinicEmail: form.clinicEmail,
            contactPhone: form.contactPhone,
            openingHours: parsedOpeningHours,
            notificationsEnabled: form.notificationsEnabled,
            paymentSettings: {
              mpesaShortcode: form.mpesaShortcode,
            },
          }),
        },
      );

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error || "Failed to save clinic settings");
      }

      setStatusMessage({
        type: "success",
        text: "Clinic settings updated successfully.",
      });
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: err.message || "Error saving settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 md:p-10">
      <div className="max-w-3xl mx-auto bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 md:p-8 border border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-200 dark:border-gray-700">
          <Cog6ToothIcon className="w-8 h-8 text-teal-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Clinic Settings & Configuration
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Manage facility contact details, operating hours, and payment configuration.
            </p>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`mb-6 p-4 rounded-xl flex items-center gap-2 text-sm font-medium ${
              statusMessage.type === "success"
                ? "bg-green-50 text-green-800 border border-green-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {statusMessage.type === "success" ? (
              <CheckCircleIcon className="w-5 h-5 text-green-600 shrink-0" />
            ) : (
              <ExclamationCircleIcon className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">
              Clinic Name
            </label>
            <input
              type="text"
              required
              value={form.clinicName}
              onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">
                Official Email
              </label>
              <input
                type="email"
                value={form.clinicEmail}
                onChange={(e) => setForm({ ...form, clinicEmail: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">
                Contact Phone
              </label>
              <input
                type="tel"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">
              Physical Address
            </label>
            <input
              type="text"
              value={form.clinicAddress}
              onChange={(e) => setForm({ ...form, clinicAddress: e.target.value })}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">
              Operating Hours
            </label>
            <textarea
              rows={3}
              value={form.openingHours}
              onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
              placeholder="Mon - Fri: 8:00 AM - 6:00 PM, Sat: 9:00 AM - 2:00 PM"
              className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">
                M-Pesa Paybill / Till Shortcode
              </label>
              <input
                type="text"
                value={form.mpesaShortcode}
                onChange={(e) => setForm({ ...form, mpesaShortcode: e.target.value })}
                placeholder="e.g. 174379"
                className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-3 pt-5">
              <input
                id="notificationsEnabled"
                type="checkbox"
                checked={form.notificationsEnabled}
                onChange={(e) =>
                  setForm({ ...form, notificationsEnabled: e.target.checked })
                }
                className="h-5 w-5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <label
                htmlFor="notificationsEnabled"
                className="text-sm font-medium text-gray-700 dark:text-gray-200"
              >
                Enable Appointment & Clinic Notifications
              </label>
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold rounded-xl shadow transition"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
