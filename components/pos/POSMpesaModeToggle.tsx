"use client";

import { normalizeMpesaCode, type TillEntry } from "@/lib/pos/posMpesaTender";

interface Props {
  /** The typed payment, or null while the POS sends the prompt itself. */
  value: TillEntry | null;
  onChange: (value: TillEntry | null) => void;
  total: number;
  currencySymbol: string;
  disabled?: boolean;
}

const fieldClass =
  "w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-mono text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500";

/** Lets the cashier choose between sending an M-Pesa prompt and recording a direct till payment. */
export default function POSMpesaModeToggle({ value, onChange, total, currencySymbol, disabled }: Props) {
  const modes = [
    { label: "Send prompt", active: !value, select: () => onChange(null) },
    { label: "Paid to till", active: Boolean(value), select: () => onChange(value ?? { code: "", amount: "" }) },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="How the customer pays by M-Pesa">
        {modes.map((mode) => (
          <button
            key={mode.label}
            type="button"
            aria-pressed={mode.active}
            disabled={disabled}
            onClick={mode.select}
            className={`py-2 rounded-xl border text-xs font-bold transition disabled:opacity-50 ${
              mode.active
                ? "bg-emerald-600 border-emerald-600 text-white"
                : "border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {value && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              M-Pesa code
              <input
                value={value.code}
                onChange={(e) => onChange({ ...value, code: normalizeMpesaCode(e.target.value) })}
                placeholder="QX76HJ92LK"
                maxLength={10}
                autoComplete="off"
                className={`${fieldClass} mt-1 uppercase`}
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              Amount received ({currencySymbol})
              <input
                type="number"
                min="0"
                step="0.01"
                value={value.amount}
                onChange={(e) => onChange({ ...value, amount: e.target.value })}
                placeholder={total.toFixed(2)}
                className={`${fieldClass} mt-1`}
              />
            </label>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Check the store&apos;s own M-Pesa message or statement first, not the customer&apos;s phone.
          </p>
        </div>
      )}
    </div>
  );
}
