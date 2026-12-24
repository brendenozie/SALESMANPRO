'use client';

import React, { useState } from 'react';
import DealershipForm from './forms';
import { CARD, FIELD, formatPrice, LABEL, PAGE, WIDTH } from './ui';
import { useDealership } from './hooks';

export const monthlyPayment = (amount: number, yearlyRate: number, months: number) => {
  const rate = yearlyRate / 100 / 12;
  if (!(amount > 0) || !(months > 0)) return 0;
  return rate > 0 ? (amount * rate) / (1 - Math.pow(1 + rate, -months)) : amount / months;
};

/** An estimate the visitor makes with their own figures. The dealership quotes no rate here. */
export function LoanCalculator() {
  const { currency } = useDealership();
  const [loan, setLoan] = useState({ price: '2000000', deposit: '400000', rate: '14', months: '48' });
  const bind = (key: keyof typeof loan) => ({ value: loan[key], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setLoan({ ...loan, [key]: e.target.value }) });
  const amount = Math.max(0, Number(loan.price) - Number(loan.deposit));
  const monthly = monthlyPayment(amount, Number(loan.rate), Number(loan.months));
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={LABEL}>Vehicle price ({currency})<input type="number" inputMode="numeric" min={0} className={FIELD} {...bind('price')} /></label>
      <label className={LABEL}>Deposit ({currency})<input type="number" inputMode="numeric" min={0} className={FIELD} {...bind('deposit')} /></label>
      <label className={LABEL}>Interest a year (%)<input type="number" inputMode="decimal" min={0} max={100} step="0.1" className={FIELD} {...bind('rate')} /></label>
      <label className={LABEL}>Repay over<select className={FIELD} {...bind('months')}>{[12, 24, 36, 48, 60, 72].map((m) => <option key={m} value={m}>{m} months</option>)}</select></label>
      <p role="status" className="rounded-xl bg-slate-100 p-4 text-sm dark:bg-slate-800 sm:col-span-2"><span className="block text-2xl font-extrabold">{monthly ? formatPrice(monthly, currency) : '–'} a month</span>Borrowing {formatPrice(amount, currency)}. An estimate from your own figures: lenders set the rate and may add fees.</p>
    </div>
  );
}

export default function FinancingPage() {
  return (
    <div className={PAGE}>
      <div className={`${WIDTH} py-10`}>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Financing</h1>
        <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
          <section className={`${CARD} p-5 sm:p-8`}><h2 className="mb-5 text-xl font-bold">Work out a monthly payment</h2><LoanCalculator /></section>
          <section className={`${CARD} p-5 sm:p-8`}><h2 className="mb-3 text-xl font-bold">Ask us about financing</h2><DealershipForm kind="FINANCING" /></section>
        </div>
      </div>
    </div>
  );
}
