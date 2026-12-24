'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatDate, useStoreHref } from '@/components/site/fitness/ui';
import { BoltIcon, CheckCircleIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { CalendarDaysIcon, ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';

interface WorkoutsViewProps {
  trainingPlans?: any[];
  slug?: string;
}

export default function WorkoutsView({ trainingPlans = [], slug = 'fitness' }: WorkoutsViewProps) {
  const href = useStoreHref(slug);
  const [selectedPlan, setSelectedPlan] = useState<any | null>(null);
  const [workoutLogs, setWorkoutLogs] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [showLogModal, setShowLogModal] = useState(false);
  const [logForm, setLogForm] = useState({
    trainingPlanId: '',
    workoutTitle: '',
    durationMin: '45',
    notes: '',
  });
  const [savingLog, setSavingLog] = useState(false);

  const fetchProgress = async () => {
    try {
      const res = await fetch(`/api/site/${slug}/fitness/progress`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setWorkoutLogs(json.data.workoutLogs || []);
          setAssessments(json.data.assessments || []);
        }
      }
    } catch {}
  };

  useEffect(() => {
    fetchProgress();
  }, [slug]);

  const handleLogWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLog(true);
    try {
      const res = await fetch(`/api/site/${slug}/fitness/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...logForm, trainingPlanId: logForm.trainingPlanId || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || 'Failed to log workout');
        return;
      }
      toast.success('Workout session logged!');
      setShowLogModal(false);
      setLogForm({ trainingPlanId: '', workoutTitle: '', durationMin: '45', notes: '' });
      await fetchProgress();
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="pb-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase italic text-gray-900 dark:text-white tracking-tight">Training Plans & Progress</h1>
          <p className="text-gray-500 dark:text-neutral-300 mt-2 font-medium">
            Personalized workout regimens, session completion logs, and trainer fitness assessments.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowLogModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 hover:bg-gray-800 text-white font-bold rounded-xl text-sm transition-all shadow-md"
          >
            <CheckCircleIcon className="w-4 h-4 text-emerald-400" /> Log Workout
          </button>
          <Link href={href('/fitness/trainers')}>
            <button className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm transition-all shadow-md">
              <PlusIcon className="w-4 h-4" /> Book Trainer
            </button>
          </Link>
        </div>
      </div>

      {/* Training Plans */}
      <div className="space-y-8">
        {trainingPlans.length === 0 ? (
          <div className="bg-white dark:bg-neutral-900 rounded-3xl p-12 text-center border border-gray-100 dark:border-neutral-800 shadow-sm">
            <BoltIcon className="w-16 h-16 text-emerald-500 mx-auto mb-4 opacity-80" />
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">No Training Plans Assigned Yet</h3>
            <p className="text-gray-500 dark:text-neutral-300 max-w-md mx-auto mb-6">
              Your personal trainer or coach will assign customized workout plans, daily splits, and exercise regimens to your profile.
            </p>
            <Link href={href('/fitness/trainers')}>
              <button className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-emerald-500/20">
                Browse Personal Trainers
              </button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trainingPlans.map((plan) => (
              <div
                key={plan.id}
                className="bg-white dark:bg-neutral-900 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-neutral-800 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300">
                    <BoltIcon className="w-6 h-6" />
                  </div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">
                      {plan.status || 'ACTIVE'}
                    </span>
                    <span className="text-xs text-gray-400 dark:text-neutral-400 font-medium">
                      {plan.weeksCount ? `${plan.weeksCount} Weeks` : 'Personal Plan'}
                    </span>
                  </div>
                  <h4 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{plan.title}</h4>
                  <p className="text-sm text-gray-500 dark:text-neutral-300 mb-4 line-clamp-3">
                    {plan.description || 'Customized training splits, sets, and progressions.'}
                  </p>
                </div>

                <div className="pt-4 border-t border-gray-100 dark:border-neutral-800 flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-neutral-300">
                  <span className="flex items-center gap-1">
                    <CalendarDaysIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                    {plan.difficulty || 'INTERMEDIATE'}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setLogForm({
                          trainingPlanId: plan.id,
                          workoutTitle: `${plan.title} Session`,
                          durationMin: '45',
                          notes: '',
                        });
                        setShowLogModal(true);
                      }}
                      className="text-gray-700 dark:text-neutral-200 font-bold hover:underline"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPlan(plan)}
                      className="text-emerald-600 dark:text-emerald-300 font-bold hover:underline"
                    >
                      View Plan →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Workout History & Trainer Assessments */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl p-6 border border-gray-100 dark:border-neutral-800 shadow-sm space-y-4">
            <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
              Completed Workouts ({workoutLogs.length})
            </h3>
            {workoutLogs.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-neutral-300">No workouts logged yet. Click &ldquo;Log Workout&rdquo; after a session.</p>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-neutral-800 max-h-80 overflow-y-auto">
                {workoutLogs.map((log) => (
                  <div key={log.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-gray-900 dark:text-white">{log.workoutTitle}</p>
                      <p className="text-xs text-gray-500 dark:text-neutral-300">
                        {formatDate(log.completedAt)} • {log.durationMin || 45} min
                        {log.notes ? ` • ${log.notes}` : ''}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-200">
                      Logged
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-neutral-900 rounded-3xl p-6 border border-gray-100 dark:border-neutral-800 shadow-sm space-y-4">
            <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ClipboardDocumentCheckIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
              Fitness Assessments ({assessments.length})
            </h3>
            {assessments.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-neutral-300">No trainer fitness assessments recorded yet.</p>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-neutral-800 max-h-80 overflow-y-auto">
                {assessments.map((a) => (
                  <div key={a.id} className="py-3 space-y-1">
                    <div className="flex justify-between text-xs text-gray-500 dark:text-neutral-300">
                      <span className="font-bold text-gray-800 dark:text-neutral-100">
                        {formatDate(a.assessedAt)}
                      </span>
                      <span>Coach: {a.trainer?.user?.name || 'Trainer'}</span>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-gray-700 dark:text-neutral-200 font-medium">
                      {a.weightKg != null && <span>Weight: {a.weightKg} kg</span>}
                      {a.bodyFatPct != null && <span>Body Fat: {a.bodyFatPct}%</span>}
                      {a.restingHr != null && <span>Resting HR: {a.restingHr} bpm</span>}
                    </div>
                    {a.goals && <p className="text-xs text-gray-600 dark:text-neutral-300">Goals: {a.goals}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Plan Detail Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto relative space-y-4">
            <button
              onClick={() => setSelectedPlan(null)}
              aria-label="Close" className="absolute top-4 right-4 text-gray-400 dark:text-neutral-400 hover:text-gray-700"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white">{selectedPlan.title}</h3>
            <p className="text-sm text-gray-600 dark:text-neutral-300">{selectedPlan.description || 'Structured workout schedule.'}</p>
            <div className="text-xs text-gray-500 dark:text-neutral-300 flex gap-4">
              <span>Duration: {selectedPlan.weeksCount || 4} weeks</span>
              <span>Level: {selectedPlan.difficulty || 'INTERMEDIATE'}</span>
              {selectedPlan.trainer?.user?.name && <span>Coach: {selectedPlan.trainer.user.name}</span>}
            </div>
            {Array.isArray(selectedPlan.scheduleJson) ? (
              <div className="space-y-3 pt-2">
                {selectedPlan.scheduleJson.map((day: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-xl bg-gray-50 dark:bg-neutral-950 border border-gray-100 dark:border-neutral-800">
                    <p className="font-bold text-sm text-gray-900 dark:text-white">{day.day || `Day ${idx + 1}`}</p>
                    <p className="text-xs text-gray-600 dark:text-neutral-300 mt-1">
                      {Array.isArray(day.exercises)
                        ? day.exercises.map((ex: any) => `${ex.name} (${ex.sets || 3}x${ex.reps || 10})`).join(', ')
                        : JSON.stringify(day)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400 dark:text-neutral-400 pt-2">No detailed exercise schedule attached yet.</p>
            )}
          </div>
        </div>
      )}

      {/* Log Workout Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleLogWorkout} className="bg-white dark:bg-neutral-900 rounded-3xl p-6 max-w-md w-full space-y-4 relative">
            <button
              type="button"
              onClick={() => setShowLogModal(false)}
              aria-label="Close" className="absolute top-4 right-4 text-gray-400 dark:text-neutral-400 hover:text-gray-700"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white">Log Completed Workout</h3>
            <input
              required
              placeholder="Workout Title (e.g. Upper Body Strength)"
              value={logForm.workoutTitle}
              onChange={(e) => setLogForm({ ...logForm, workoutTitle: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 text-sm"
            />
            <input
              type="number"
              min="1"
              placeholder="Duration (minutes)"
              value={logForm.durationMin}
              onChange={(e) => setLogForm({ ...logForm, durationMin: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 text-sm"
            />
            <textarea
              placeholder="Notes / weights / how you felt (optional)"
              value={logForm.notes}
              onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 text-sm"
              rows={2}
            />
            <button
              type="submit"
              disabled={savingLog}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
            >
              {savingLog ? 'Saving...' : 'Save Workout Log'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
