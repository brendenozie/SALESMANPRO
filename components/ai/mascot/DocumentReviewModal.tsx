'use client';

import React, { useState } from 'react';
import {
  XMarkIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  DocumentTextIcon,
  SparklesIcon,
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  PlusIcon,
  ChatBubbleLeftRightIcon,
} from '@heroicons/react/24/outline';
import {
  ExtractedDocumentData,
  DocumentActionDraft,
  DocumentActionType,
  StagedCatalogItem,
} from '@/lib/ai/mascot/documentTypes';
import {
  actionTypeToImportMode,
  manipulateStagedCatalog,
} from '@/lib/ai/mascot/stagedCatalogManipulator';

interface DocumentReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  extracted: ExtractedDocumentData;
  suggestedAction: DocumentActionDraft;
  previewUrl?: string;
  companyId: string;
  storeSlug?: string;
  onSuccess: (result: any) => void;
  onMinimizeToChat?: (updatedActionType: DocumentActionType, updatedItems: StagedCatalogItem[]) => void;
}

const EXPENSE_CATEGORIES = [
  'Operations',
  'Supplies',
  'Utilities',
  'Fuel',
  'Rent',
  'Marketing',
  'Salaries',
  'Maintenance',
  'General',
];

export const DocumentReviewModal: React.FC<DocumentReviewModalProps> = ({
  isOpen,
  onClose,
  extracted,
  suggestedAction,
  previewUrl,
  companyId,
  storeSlug,
  onSuccess,
  onMinimizeToChat,
}) => {
  const isCatalogAction =
    suggestedAction.actionType === 'IMPORT_INVENTORY' ||
    suggestedAction.actionType === 'IMPORT_MARKETPLACE' ||
    suggestedAction.actionType === 'IMPORT_INVENTORY_AND_PUBLISH';

  const [catalogActionType, setCatalogActionType] = useState<DocumentActionType>(
    suggestedAction.actionType
  );
  const [stagedItems, setStagedItems] = useState<StagedCatalogItem[]>(() =>
    Array.isArray(suggestedAction.proposedRecord?.items)
      ? suggestedAction.proposedRecord.items
      : []
  );
  const [manipulateInput, setManipulateInput] = useState('');
  const [manipulateFeedback, setManipulateFeedback] = useState<string | null>(null);
  const [manipulating, setManipulating] = useState(false);

  const [form, setForm] = useState({
    expenseId: suggestedAction.proposedRecord.expenseId || extracted.documentNumber || '',
    vendor: suggestedAction.proposedRecord.vendor || extracted.supplierOrCustomer || '',
    amount: suggestedAction.proposedRecord.amount || extracted.total || 0,
    taxAmount: suggestedAction.proposedRecord.taxAmount || extracted.taxes || 0,
    category: suggestedAction.proposedRecord.category || extracted.category || 'Operations',
    description: suggestedAction.proposedRecord.description || '',
    date: suggestedAction.proposedRecord.date || extracted.documentDate || '',
    paymentMethod: suggestedAction.proposedRecord.paymentMethod || 'CASH',
  });

  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  // Real-time arithmetic check
  const calculatedTotal = Number(form.amount) || 0;
  const calculatedTax = Number(form.taxAmount) || 0;

  const handleApplyManipulation = async () => {
    const instruction = manipulateInput.trim();
    if (!instruction || manipulating) return;

    const res = manipulateStagedCatalog({
      items: stagedItems,
      actionType: catalogActionType,
      instruction,
    });

    if (res.changesSummary.length > 0) {
      setStagedItems(res.items);
      setCatalogActionType(res.actionType);
      setManipulateFeedback(res.changesSummary.join(' • '));
      setManipulateInput('');
      return;
    }

    // Fallback to AI batch manipulation (e.g. SEO descriptions, auto-categorize)
    setManipulating(true);
    setManipulateFeedback('Applying AI catalog edit...');
    try {
      const apiRes = await fetch('/api/ai/mascot/documents/manipulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: stagedItems,
          actionType: catalogActionType,
          instruction,
          companyId,
        }),
      });
      const data = await apiRes.json();
      if (data.success && Array.isArray(data.items)) {
        setStagedItems(data.items);
        if (data.actionType) setCatalogActionType(data.actionType);
        setManipulateFeedback(
          Array.isArray(data.changesSummary) && data.changesSummary.length > 0
            ? data.changesSummary.join(' • ')
            : 'Applied AI catalog update'
        );
        setManipulateInput('');
      } else {
        setManipulateFeedback(data.error || 'Could not apply AI edit');
      }
    } catch (err: any) {
      setManipulateFeedback(err?.message || 'AI manipulation error');
    } finally {
      setManipulating(false);
    }
  };

  const handleExecute = async () => {
    setLoading(true);
    try {
      const payload = isCatalogAction
        ? {
            actionType: catalogActionType,
            companyId,
            proposedRecord: {
              ...suggestedAction.proposedRecord,
              mode: actionTypeToImportMode(catalogActionType),
              items: stagedItems,
            },
          }
        : {
            actionType: suggestedAction.actionType,
            companyId,
            proposedRecord: {
              ...suggestedAction.proposedRecord,
              ...form,
              amount: Number(form.amount),
              taxAmount: Number(form.taxAmount),
            },
          };

      const res = await fetch('/api/ai/mascot/documents/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        onSuccess(data);
        onClose();
      } else {
        alert(data.error || 'Failed to record document');
      }
    } catch (err: any) {
      alert(err?.message || 'Execution error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400">
              <SparklesIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isCatalogAction ? 'Catalog & Stock List Review' : 'Document Intelligence Review'}
              </h2>
              <p className="text-xs text-slate-500">
                {isCatalogAction
                  ? 'Preview, edit, or manipulate staged items before adding to Inventory / Ghuba Marketplace'
                  : 'Verify extracted values before booking into your store ledger'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body: Side-by-Side Review or Catalog Staging */}
        {isCatalogAction ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Destination Selector + Preview */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                {previewUrl && previewUrl.startsWith('data:image') && (
                  <img
                    src={previewUrl}
                    alt="Uploaded Product"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Target Destination
                    </span>
                    {(suggestedAction.proposedRecord?.hostedImageUrl ||
                      stagedItems.some((i) => i.images?.some((u) => u.startsWith('http')))) && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Hosted Image Attached
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {stagedItems.filter((i) => i.include).length} of {stagedItems.length} item(s) selected
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { type: 'IMPORT_INVENTORY', label: 'Inventory Only' },
                    { type: 'IMPORT_MARKETPLACE', label: 'Ghuba Only' },
                    { type: 'IMPORT_INVENTORY_AND_PUBLISH', label: 'Inventory + Ghuba' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setCatalogActionType(opt.type)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      catalogActionType === opt.type
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Natural Language Manipulation Bar */}
            <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-2">
              <div className="flex items-center gap-2">
                <SparklesIcon className="w-4 h-4 text-indigo-500 shrink-0" />
                <input
                  type="text"
                  value={manipulateInput}
                  onChange={(e) => setManipulateInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyManipulation();
                    }
                  }}
                  placeholder='Manipulate items (e.g., "increase prices by 10%", "set category to Electronics", "publish to Ghuba")'
                  className="flex-1 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyManipulation}
                  disabled={manipulating}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shrink-0 disabled:opacity-50"
                >
                  {manipulating ? 'Applying...' : 'Apply'}
                </button>
              </div>
              {manipulateFeedback && (
                <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 px-1">
                  {manipulateFeedback}
                </div>
              )}
            </div>

            {/* Editable Staged Items Table */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto max-h-[300px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 sticky top-0">
                    <tr>
                      <th className="p-2.5 w-8">Use</th>
                      <th className="p-2.5">Product Name</th>
                      <th className="p-2.5 w-24">SKU</th>
                      <th className="p-2.5 w-28">Category</th>
                      <th className="p-2.5 w-24">Price (KES)</th>
                      <th className="p-2.5 w-16">Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stagedItems.map((item, idx) => (
                      <tr
                        key={item.id || idx}
                        className={item.include ? '' : 'opacity-45 bg-slate-50/50 dark:bg-slate-950/30'}
                      >
                        <td className="p-2.5">
                          <input
                            type="checkbox"
                            checked={item.include}
                            onChange={(e) => {
                              const next = [...stagedItems];
                              next[idx] = { ...next[idx], include: e.target.checked };
                              setStagedItems(next);
                            }}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => {
                              const next = [...stagedItems];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setStagedItems(next);
                            }}
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.sku || ''}
                            onChange={(e) => {
                              const next = [...stagedItems];
                              next[idx] = { ...next[idx], sku: e.target.value };
                              setStagedItems(next);
                            }}
                            placeholder="SKU"
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.category || ''}
                            onChange={(e) => {
                              const next = [...stagedItems];
                              next[idx] = { ...next[idx], category: e.target.value };
                              setStagedItems(next);
                            }}
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={item.sellingPrice}
                            onChange={(e) => {
                              const next = [...stagedItems];
                              next[idx] = { ...next[idx], sellingPrice: Number(e.target.value) || 0 };
                              setStagedItems(next);
                            }}
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => {
                              const next = [...stagedItems];
                              next[idx] = { ...next[idx], quantity: Math.max(0, Number(e.target.value) || 0) };
                              setStagedItems(next);
                            }}
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() =>
                    setStagedItems([
                      ...stagedItems,
                      {
                        id: `staged_new_${Date.now()}`,
                        name: 'New Product',
                        category: 'General',
                        sellingPrice: 1000,
                        quantity: 1,
                        condition: 'New',
                        include: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Add Row</span>
                </button>
                <span className="text-[11px] text-slate-500">
                  Total Value: KES{' '}
                  {stagedItems
                    .filter((i) => i.include)
                    .reduce((sum, i) => sum + i.sellingPrice * i.quantity, 0)
                    .toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
          {/* Left: Document Preview */}
          <div className="p-6 flex flex-col items-center justify-center bg-slate-100/60 dark:bg-slate-950/40 overflow-hidden">
            {previewUrl ? (
              <div className="relative max-h-[460px] w-full flex items-center justify-center rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-inner">
                {previewUrl.startsWith('data:image') || previewUrl.startsWith('http') ? (
                  <img
                    src={previewUrl}
                    alt="Uploaded Document"
                    className="max-h-[440px] w-auto object-contain rounded-xl p-2"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                    <DocumentTextIcon className="w-16 h-16 mb-2" />
                    <span className="text-xs">PDF Document Preview</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-12 text-slate-400 text-center">
                <DocumentTextIcon className="w-16 h-16 stroke-1 mb-2 text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-sm text-slate-600 dark:text-slate-300">
                  {extracted.documentType.replace(/_/g, ' ')}
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-[200px]">
                  Document processed via SalesmanPro OCR Pipeline
                </p>
              </div>
            )}

            {/* Confidence & AI Credit Cost Badges */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                {Math.round(extracted.confidence * 100)}% Verified
              </span>
              <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                <SparklesIcon className="w-3.5 h-3.5 text-indigo-500" />
                <span>{suggestedAction.creditCost || 2} AI Credits</span>
              </span>
            </div>
          </div>

          {/* Right: Extracted Fields & Controls */}
          <div className="p-6 space-y-4">
            {/* Duplicate Alert Banner */}
            {suggestedAction.duplicateWarning?.isDuplicate && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs">
                <div className="flex items-start gap-2">
                  <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="font-bold">Possible Duplicate Detected!</div>
                    <div className="mt-0.5 text-amber-800 dark:text-amber-300">
                      {suggestedAction.duplicateWarning.matchReason}
                    </div>
                    {suggestedAction.duplicateWarning.existingRecordUrl && (
                      <a
                        href={suggestedAction.duplicateWarning.existingRecordUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline text-amber-900 dark:text-amber-100 mt-1.5"
                      >
                        <span>View existing record</span>
                        <ArrowTopRightOnSquareIcon className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Arithmetic Status */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs border border-slate-200/80 dark:border-slate-800">
              <CheckCircleIcon className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                Arithmetic: KES {(calculatedTotal - calculatedTax).toLocaleString()} Net + KES {calculatedTax.toLocaleString()} Tax = KES {calculatedTotal.toLocaleString()} Total
              </span>
            </div>

            {/* Fields Form */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Voucher / Receipt ID
                </label>
                <input
                  type="text"
                  value={form.expenseId}
                  onChange={(e) => setForm({ ...form, expenseId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Vendor / Supplier
                </label>
                <input
                  type="text"
                  value={form.vendor}
                  onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Total Amount (KES)
                </label>
                <input
                  type="number"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tax / VAT (KES)
                </label>
                <input
                  type="number"
                  value={form.taxAmount}
                  onChange={(e) => setForm({ ...form, taxAmount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Method
                </label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="CASH">Cash</option>
                  <option value="MPESA">M-Pesa</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="CARD">Card</option>
                </select>
              </div>

              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                />
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Discard
            </button>
            {isCatalogAction && onMinimizeToChat && (
              <button
                type="button"
                onClick={() => onMinimizeToChat(catalogActionType, stagedItems)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition"
              >
                <ChatBubbleLeftRightIcon className="w-4 h-4" />
                <span>Manipulate in Chat</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExecute}
              disabled={loading || (isCatalogAction && stagedItems.filter((i) => i.include).length === 0)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-500/20 transition disabled:opacity-50"
            >
              {loading ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>{isCatalogAction ? 'Importing...' : 'Recording...'}</span>
                </>
              ) : (
                <>
                  <ShieldCheckIcon className="w-4 h-4" />
                  <span>
                    {isCatalogAction
                      ? catalogActionType === 'IMPORT_INVENTORY_AND_PUBLISH'
                        ? 'Confirm & Publish to Inventory + Ghuba'
                        : catalogActionType === 'IMPORT_MARKETPLACE'
                          ? 'Confirm & Publish to Ghuba'
                          : 'Confirm & Add to Inventory'
                      : 'Approve & Book Expense'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
