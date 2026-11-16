'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import { CheckCircleIcon, SparklesIcon, XMarkIcon } from '@heroicons/react/24/solid';

interface Plan {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  interval: string;
  durationDays: number;
  hasGymAccess: boolean;
  hasClassAccess: boolean;
  hasDigitalAccess: boolean;
  features: string[];
}

export default function MembershipPlansSection() {
  const params = useParams();
  const slug = (params?.slug as string) || 'fitness';
  const { data: session } = useSession();

  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [paymentOption, setPaymentOption] = useState<'mpesa' | 'paystack' | 'stripe'>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/site/${slug}/fitness/memberships`)
      .then((r) => r.json())
      .then((json) => {
        if (active && json.success) {
          setPlans(json.data || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    if (!session?.user) {
      toast.error('Please sign in first to purchase a membership');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/site/${slug}/fitness/memberships`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlan.id,
          paymentOption,
          mpesaPhone: paymentOption === 'mpesa' ? mpesaPhone : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || 'Purchase failed');
        return;
      }
      toast.success(json.message || 'Membership order submitted');
      setSelectedPlan(null);
    } catch {
      toast.error('Network error while processing membership');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || plans.length === 0) {
    return null;
  }

  return (
    <section id="membership-plans" className="py-16 px-4 sm:px-8 max-w-7xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-3">
          <SparklesIcon className="w-4 h-4" /> Membership Plans
        </span>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Choose Your Fitness Membership
        </h2>
        <p className="text-slate-600 dark:text-slate-400 mt-3 text-sm sm:text-base">
          Flexible plans for gym floor access, group classes, and digital coaching programs.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between"
          >
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{plan.name}</h3>
              {plan.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">{plan.description}</p>
              )}
              <div className="mt-6 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {plan.price.toLocaleString()}
                </span>
                <span className="text-xs uppercase font-semibold text-slate-500">
                  / {plan.interval} ({plan.durationDays} days)
                </span>
              </div>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {plan.hasGymAccess && (
                  <li className="flex items-center gap-2">
                    <CheckCircleIcon className="w-5 h-5 text-emerald-500 shrink-0" />
                    Full Gym & Equipment Access
                  </li>
                )}
                {plan.hasClassAccess && (
                  <li className="flex items-center gap-2">
                    <CheckCircleIcon className="w-5 h-5 text-emerald-500 shrink-0" />
                    Group Fitness Classes Included
                  </li>
                )}
                {plan.hasDigitalAccess && (
                  <li className="flex items-center gap-2">
                    <CheckCircleIcon className="w-5 h-5 text-emerald-500 shrink-0" />
                    Digital Workout & Course Library
                  </li>
                )}
                {(plan.features || []).map((feat, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <CheckCircleIcon className="w-5 h-5 text-emerald-500 shrink-0" />
                    {feat}
                  </li>
                ))}
              </ul>
            </div>

            <button
              onClick={() => setSelectedPlan(plan)}
              className="mt-8 w-full py-3 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition shadow-lg shadow-emerald-500/20"
            >
              Join {plan.name}
            </button>
          </div>
        ))}
      </div>

      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handlePurchase}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setSelectedPlan(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Join {selectedPlan.name}
            </h3>
            <p className="text-sm text-slate-500">
              Total: <strong className="text-emerald-600">{selectedPlan.price.toLocaleString()}</strong> ({selectedPlan.durationDays} days)
            </p>

            <div>
              <label className="text-xs font-semibold text-slate-500 block mb-1">Payment Method</label>
              <select
                value={paymentOption}
                onChange={(e) => setPaymentOption(e.target.value as any)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="mpesa">M-Pesa</option>
                <option value="paystack">Paystack</option>
                <option value="stripe">Card (Stripe)</option>
              </select>
            </div>

            {paymentOption === 'mpesa' && (
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">M-Pesa Phone Number</label>
                <input
                  required
                  type="tel"
                  placeholder="e.g. 254712345678"
                  value={mpesaPhone}
                  onChange={(e) => setMpesaPhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
            >
              {submitting ? 'Processing...' : 'Complete Membership Purchase'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
