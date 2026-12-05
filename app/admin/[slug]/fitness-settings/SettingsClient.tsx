// app/settings/SettingsClient.tsx
"use client";

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { GeneralSettings } from '@/constant/Data';
import { motion } from 'framer-motion';
import {
  BuildingLibraryIcon,
  CloudIcon,
  Cog6ToothIcon,
  GlobeAltIcon,
  SpeakerWaveIcon,
} from '@heroicons/react/24/outline';

interface SettingsClientProps {
  initialSettings: GeneralSettings & {
    monthlyMembershipGoal?: number;
    monthlyRevenueGoal?: number;
  };
  companyId?: string;
  slug?: string;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

const sectionVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } },
};

const formFieldVariants = {
  hidden: { opacity: 0, x: -10 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.3 } },
};

export default function SettingsClient({ initialSettings, companyId, slug }: SettingsClientProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [currentSettings, setCurrentSettings] = useState<
    GeneralSettings & { monthlyMembershipGoal?: number; monthlyRevenueGoal?: number }
  >(initialSettings);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCurrentSettings({
      ...currentSettings,
      [e.target.name]: e.target.value,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch(`/api/admin/fitness-settings?companyId=${companyId || slug}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentSettings),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('Settings saved successfully!');
      } else {
        toast.error(data.message || 'Failed to save settings');
      }
    } catch (err: any) {
      toast.error(`Error saving settings: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 p-6 md:p-8 text-slate-900 dark:text-gray-100 font-sans">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center gap-3">
          <Cog6ToothIcon className="text-indigo-600 dark:text-indigo-400 w-7 h-7" />
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Fitness & Wellness Settings</h1>
        </div>

        <motion.div
          className="space-y-8"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Section 1: General Information */}
          <motion.div
            className="bg-white dark:bg-zinc-900 p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 dark:border-zinc-800"
            variants={sectionVariants}
          >
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100 dark:border-zinc-800">
              <BuildingLibraryIcon className="text-indigo-600 dark:text-indigo-400 w-6 h-6" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">General Information</h3>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
              <motion.div variants={formFieldVariants}>
                <label htmlFor="gymName" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Gym Name
                </label>
                <input
                  type="text"
                  id="gymName"
                  name="gymName"
                  value={currentSettings.gymName}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-colors"
                />
              </motion.div>
              <motion.div variants={formFieldVariants}>
                <label htmlFor="contactEmail" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  id="contactEmail"
                  name="contactEmail"
                  value={currentSettings.contactEmail}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-colors"
                />
              </motion.div>
              <motion.div variants={formFieldVariants}>
                <label htmlFor="contactPhone" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Contact Phone
                </label>
                <input
                  type="tel"
                  id="contactPhone"
                  name="contactPhone"
                  value={currentSettings.contactPhone}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-colors"
                />
              </motion.div>
              <motion.div variants={formFieldVariants}>
                <label htmlFor="address" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  id="address"
                  name="address"
                  value={currentSettings.address}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-colors"
                />
              </motion.div>
            </form>
          </motion.div>

          {/* Section 2: Localization */}
          <motion.div
            className="bg-white dark:bg-zinc-900 p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 dark:border-zinc-800"
            variants={sectionVariants}
          >
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100 dark:border-zinc-800">
              <GlobeAltIcon className="text-indigo-600 dark:text-indigo-400 w-6 h-6" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Localization</h3>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
              <motion.div variants={formFieldVariants}>
                <label htmlFor="currency" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  id="currency"
                  name="currency"
                  value={currentSettings.currency}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-colors"
                />
              </motion.div>
              <motion.div variants={formFieldVariants}>
                <label htmlFor="timezone" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Timezone
                </label>
                <input
                  type="text"
                  id="timezone"
                  name="timezone"
                  value={currentSettings.timezone}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-colors"
                />
              </motion.div>
            </form>
          </motion.div>

          {/* Section 3: Business Goals */}
          <motion.div
            className="bg-white dark:bg-zinc-900 p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 dark:border-zinc-800"
            variants={sectionVariants}
          >
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100 dark:border-zinc-800">
              <Cog6ToothIcon className="text-emerald-600 dark:text-emerald-400 w-6 h-6" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Monthly Business Targets</h3>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
              <div>
                <label htmlFor="monthlyMembershipGoal" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Monthly New Membership Target
                </label>
                <input
                  type="number"
                  min={1}
                  id="monthlyMembershipGoal"
                  name="monthlyMembershipGoal"
                  value={currentSettings.monthlyMembershipGoal ?? 50}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label htmlFor="monthlyRevenueGoal" className="block text-sm font-medium text-slate-600 dark:text-gray-400 mb-1">
                  Monthly Revenue Target ($)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  id="monthlyRevenueGoal"
                  name="monthlyRevenueGoal"
                  value={currentSettings.monthlyRevenueGoal ?? 0}
                  onChange={handleChange}
                  className="block w-full p-3 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </form>
          </motion.div>

          {/* Save Button */}
          <motion.button
            type="submit"
            onClick={handleSave}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            disabled={isSaving}
            className="w-full inline-flex justify-center py-3.5 px-4 shadow-sm text-base font-bold rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <span className="flex items-center gap-2">
                <SpeakerWaveIcon className="animate-pulse w-5 h-5" />
                Saving...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <CloudIcon className="w-5 h-5" />
                Save Changes
              </span>
            )}
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}