'use client';

import React, { useState } from 'react';
import { useStoreContext } from '@/contexts/StoreContext';
import { CARD, formatDate, formatMoney, MUTED, SECONDARY } from '@/components/site/fitness/ui';

/** What was paid and returned, with a receipt to print. */
export default function PaymentsView({ payments, member }: { payments: any[]; member: string }) {
  const store = (useStoreContext().storeFormData || {}) as any;
  const [receipt, setReceipt] = useState<any>(null);
  if (receipt) {
    return (
      <div className="space-y-6">
        <div className={`${CARD} max-w-xl space-y-3 print:border-0`}>
          <h2 className="text-2xl font-black">{receipt.type === 'REFUND' ? 'Refund' : 'Receipt'}</h2>
          <p className="font-bold">{store.name}</p>
          {store.address && <p className={MUTED}>{store.address}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <dt>Date</dt><dd>{formatDate(receipt.at)}</dd><dt>Member</dt><dd>{member}</dd><dt>For</dt><dd>{receipt.title}</dd><dt>Paid by</dt><dd>{receipt.method}</dd>
            {receipt.receipt && <><dt>Reference</dt><dd>{receipt.receipt}</dd></>}<dt>Amount</dt><dd className="font-black">{formatMoney(receipt.currency, receipt.amount)}</dd>
          </dl>
        </div>
        <div className="flex gap-3 print:hidden"><button type="button" onClick={() => window.print()} className={SECONDARY}>Print</button><button type="button" onClick={() => setReceipt(null)} className={SECONDARY}>Back</button></div>
      </div>
    );
  }
  return (
    <section aria-labelledby="my-payments">
      <h2 id="my-payments" className="mb-4 text-2xl font-black uppercase italic tracking-tight">Payments</h2>
      {payments.length === 0 ? <p className={MUTED}>No payments yet.</p> : (
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div><p className="font-bold">{p.title}</p><p className={MUTED}>{formatDate(p.at)}, {p.method}</p></div>
              <div className="flex items-center gap-4"><span className="font-black tabular-nums">{p.type === 'REFUND' ? 'Returned ' : ''}{formatMoney(p.currency, p.amount)}</span><button type="button" onClick={() => setReceipt(p)} className="font-bold underline underline-offset-4">Receipt</button></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
