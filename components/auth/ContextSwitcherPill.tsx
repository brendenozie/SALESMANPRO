"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowsRightLeftIcon } from "@heroicons/react/24/outline";

interface ContextOption {
  companyId: string;
  companySlug: string;
  companyName: string;
  roleKey: string;
  roleLabel: string;
  destinationPath: string;
}

export default function ContextSwitcherPill({
  currentCompanyId,
  currentRole,
}: {
  currentCompanyId?: string | null;
  currentRole?: string | null;
}) {
  const router = useRouter();
  const [contexts, setContexts] = useState<ContextOption[]>([]);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    fetch("/api/auth/switch-context")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success && Array.isArray(j.data?.contexts)) {
          setContexts(j.data.contexts);
        }
      })
      .catch(() => {});
  }, []);

  if (contexts.length <= 1) return null;

  const currentValue =
    contexts.find(
      (c) =>
        c.companyId === currentCompanyId &&
        c.roleKey.toUpperCase() === String(currentRole || "").toUpperCase()
    ) || contexts[0];

  const handleSwitch = async (encoded: string) => {
    const [targetCompanyId, targetRole] = encoded.split("::");
    if (!targetCompanyId) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/auth/switch-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: targetCompanyId, targetRole }),
      });
      const json = await res.json();
      if (json.success && json.data?.context?.destinationPath) {
        router.push(json.data.context.destinationPath);
        router.refresh();
      }
    } catch {
      // Ignore transient switch error
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
      <ArrowsRightLeftIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
      <select
        aria-label="Switch active role or institution"
        disabled={switching}
        value={`${currentValue?.companyId || ""}::${currentValue?.roleKey || ""}`}
        onChange={(e) => handleSwitch(e.target.value)}
        className="bg-transparent font-bold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[180px] truncate"
      >
        {contexts.map((c) => (
          <option
            key={`${c.companyId}-${c.roleKey}`}
            value={`${c.companyId}::${c.roleKey}`}
            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            {c.roleLabel} · {c.companyName}
          </option>
        ))}
      </select>
    </div>
  );
}
