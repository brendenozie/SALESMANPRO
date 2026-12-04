"use client";

import React, { useEffect, useState } from "react";

export interface POSPackageCreditSelection {
  customerPackageId: string;
  entitlementId: string;
  voucherCode: string;
  packageName: string;
  entitlementTitle: string;
  offsetAmount: number;
}

interface POSPackageCreditPanelProps {
  companyId: string;
  customer?: {
    id?: string;
    consumerId?: string;
    name?: string;
    phone?: string;
    email?: string;
  } | null;
  cart: Array<{
    id?: string | null;
    productId?: string | null;
    finalPrice?: number | null;
    price?: number | null;
    unitPrice?: number | null;
  }>;
  subtotal: number;
  currencySymbol?: string;
  selectedCredit: POSPackageCreditSelection | null;
  onSelectCredit: (credit: POSPackageCreditSelection | null) => void;
}

export async function redeemPOSPackageCredit(
  companyId: string,
  credit: POSPackageCreditSelection,
  orderRef?: string
) {
  if (!companyId || !credit?.customerPackageId || !credit?.entitlementId) return;
  await fetch(`/api/admin/store-packages/entitlements?companyId=${encodeURIComponent(companyId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      companyId,
      customerPackageId: credit.customerPackageId,
      entitlementId: credit.entitlementId,
      unitsUsed: 1,
      notes: `Redeemed at POS${orderRef ? ` (${orderRef})` : ""}`,
      idempotencyKey: `pos-redeem:${orderRef || Date.now()}:${credit.entitlementId}`,
    }),
  });
}

export default function POSPackageCreditPanel({
  companyId,
  customer,
  cart,
  subtotal,
  currencySymbol = "KES",
  selectedCredit,
  onSelectCredit,
}: POSPackageCreditPanelProps) {
  const [search, setSearch] = useState("");
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    const q = (search || customer?.phone || customer?.email || customer?.name || "").trim();
    if (!q) {
      setPackages([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/store-packages/entitlements?companyId=${encodeURIComponent(companyId)}&search=${encodeURIComponent(q)}`
        );
        const json = await res.json();
        if (!cancelled && res.ok && Array.isArray(json?.data)) {
          const now = new Date();
          const active = json.data
            .filter(
              (cp: any) =>
                ["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status) &&
                (!cp.expiresAt || new Date(cp.expiresAt) > now)
            )
            .map((cp: any) => ({
              ...cp,
              entitlements: (cp.entitlements || []).filter(
                (e: any) => e.status === "ACTIVE" && e.remainingUnits > 0
              ),
            }))
            .filter((cp: any) => cp.entitlements.length > 0);
          setPackages(active);
        }
      } catch {
        if (!cancelled) setPackages([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [companyId, search, customer?.phone, customer?.email, customer?.name]);

  return (
    <div className="pt-2 border-t border-gray-200/60 dark:border-gray-700/50 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wider text-purple-600 dark:text-purple-400 uppercase">
          Prepaid Package / Voucher
        </span>
        {selectedCredit && (
          <button
            type="button"
            onClick={() => {
              onSelectCredit(null);
              setSearch("");
            }}
            className="text-[11px] font-semibold text-rose-600 hover:underline"
          >
            Remove
          </button>
        )}
      </div>

      {selectedCredit ? (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
              {selectedCredit.voucherCode} · {selectedCredit.entitlementTitle}
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
              {selectedCredit.packageName}
            </div>
          </div>
          <span className="font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
            -{currencySymbol} {selectedCredit.offsetAmount.toLocaleString()}
          </span>
        </div>
      ) : (
        <div className="space-y-1.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Enter voucher (PKG-...) or search package..."
            className="w-full px-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-900 text-xs outline-none"
          />
          {loading && <p className="text-[11px] text-gray-400">Checking customer packages...</p>}
          {!loading && packages.length > 0 && (
            <div className="max-h-28 overflow-y-auto space-y-1">
              {packages.slice(0, 5).flatMap((cp: any) =>
                (cp.entitlements || []).map((ent: any) => {
                  const matchedItem = cart.find(
                    (c) => c.id === ent.targetId || c.productId === ent.targetId
                  );
                  const defaultOffset = matchedItem
                    ? Number(matchedItem.finalPrice || matchedItem.price || matchedItem.unitPrice || subtotal)
                    : Number(ent.unitValue || 0) > 0
                      ? Math.min(subtotal, Number(ent.unitValue))
                      : subtotal;
                  return (
                    <button
                      key={`pos-pkg-${cp.id}-${ent.id}`}
                      type="button"
                      onClick={() =>
                        onSelectCredit({
                          customerPackageId: cp.id,
                          entitlementId: ent.id,
                          voucherCode: cp.voucherCode,
                          packageName: cp.packageName,
                          entitlementTitle: ent.title,
                          offsetAmount: Math.max(0, defaultOffset),
                        })
                      }
                      className="w-full text-left px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-900 hover:border-purple-400 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] font-bold text-purple-600 mr-1.5">
                          {cp.voucherCode}
                        </span>
                        <span className="font-semibold truncate">{ent.title}</span>
                        <span className="text-[10px] text-gray-500 ml-1">
                          ({ent.remainingUnits}/{ent.totalUnits} left)
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-600 shrink-0">Apply</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
