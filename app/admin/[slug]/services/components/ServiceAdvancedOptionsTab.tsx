// components/admin/components/ServiceAdvancedOptionsTab.tsx
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { MarketListingForm } from '@/types/typings';

interface BackbarConsumableItem {
    productId: string;
    productName?: string;
    quantity: number;
}

interface ServiceAdvancedOptionsTabProps {
    MarketListingForm: MarketListingForm;
    setMarketListingForm?: React.Dispatch<React.SetStateAction<MarketListingForm>>;
    companyId?: string;
    handleChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
    handleArrayFieldChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>, fieldName: keyof MarketListingForm) => void;
    errors: Partial<MarketListingForm & { [key: string]: string }>;
    fieldVariants: any; // Framer motion variants for individual fields
    tabContentVariants: any; // Framer motion variants for the tab section
    primaryColor: string;
}

const ServiceAdvancedOptionsTab: React.FC<ServiceAdvancedOptionsTabProps> = ({
    MarketListingForm,
    setMarketListingForm,
    companyId,
    handleChange,
    handleArrayFieldChange,
    errors,
    fieldVariants,
    tabContentVariants,
    primaryColor,
}) => {
    const [inventoryProducts, setInventoryProducts] = useState<Array<{ id: string; name: string }>>([]);
    const [selectedProdId, setSelectedProdId] = useState('');
    const [consumableQty, setConsumableQty] = useState('1');

    useEffect(() => {
        if (!companyId) return;
        let active = true;
        fetch(`/api/admin/pos-marketplace-listings?companyId=${encodeURIComponent(companyId)}&itemType=PRODUCT&limit=100`)
            .then((r) => r.json())
            .then((json) => {
                if (!active) return;
                const rows = Array.isArray(json?.data)
                    ? json.data
                    : Array.isArray(json?.listings)
                    ? json.listings
                    : [];
                setInventoryProducts(
                    rows
                        .map((p: any) => ({
                            id: p.productId || p.id,
                            name: p.name || 'Product',
                        }))
                        .filter((p: any) => Boolean(p.id))
                );
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [companyId]);

    const categoryAttrs: Record<string, any> =
        (MarketListingForm as any).categoryAttributes && typeof (MarketListingForm as any).categoryAttributes === 'object'
            ? (MarketListingForm as any).categoryAttributes
            : {};
    const backbarConsumables: BackbarConsumableItem[] = Array.isArray(categoryAttrs.backbarConsumables)
        ? categoryAttrs.backbarConsumables
        : [];

    const updateConsumables = (next: BackbarConsumableItem[]) => {
        if (!setMarketListingForm) return;
        setMarketListingForm((prev: any) => ({
            ...prev,
            categoryAttributes: {
                ...(prev.categoryAttributes && typeof prev.categoryAttributes === 'object' ? prev.categoryAttributes : {}),
                backbarConsumables: next,
            },
        }));
    };
    return (
        <motion.section
            key="advanced" // Unique key for AnimatePresence
            variants={tabContentVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="space-y-6"
        >
            <h4 className="text-2xl font-bold mb-4 text-gray-900 dark:text-gray-100">Advanced Options</h4>

            {/* SEO Tags */}
            <motion.label className="block" variants={fieldVariants}>
                <span className="text-gray-700 dark:text-gray-300 font-medium text-sm">SEO Tags (comma-separated)</span>
                <textarea
                    name="tags"
                    value={MarketListingForm.tags.join(', ') || ''}
                    onChange={(e) => handleArrayFieldChange(e, 'tags')}
                    rows={2}
                    className={`mt-1 block w-full rounded-lg border border-gray-300 dark:border-gray-600 p-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2`}
                    style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                    placeholder="e.g., cleaning, home, office, professional"
                />
            </motion.label>

            {/* Listing Status */}
            <motion.label className="block" variants={fieldVariants}>
                <span className="text-gray-700 dark:text-gray-300 font-medium text-sm">Listing Status</span>
                <select
                    name="status"
                    value={MarketListingForm.status}
                    onChange={handleChange}
                    className={`mt-1 block w-full rounded-lg border border-gray-300 dark:border-gray-600 p-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 appearance-none pr-8`}
                    style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                >
                    <option value="PENDING">Pending</option>
                    <option value="ACTIVE">Active</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="ARCHIVED">Archived</option>
                </select>
            </motion.label>

            {/* Show on Ghuba Marketplace */}
            <motion.label className="flex items-center space-x-2 cursor-pointer mt-4" variants={fieldVariants}>
                <input
                    type="checkbox"
                    name="showOnGhuba"
                    checked={MarketListingForm.showOnGhuba || false}
                    onChange={handleChange}
                    className="form-checkbox h-5 w-5 text-current rounded"
                    style={{ color: primaryColor }}
                />
                <span className="text-gray-700 dark:text-gray-300 font-medium">Show on Ghuba Marketplace?</span>
            </motion.label>
            <p className="text-xs text-gray-500 dark:text-gray-400">
                Leave this off to show the service only on your own website. No marketplace plan is needed for that.
            </p>

            {/* Provider Rating */}
            <motion.label className="block" variants={fieldVariants}>
                <span className="text-gray-700 dark:text-gray-300 font-medium text-sm">Provider Rating (Optional, 1-5)</span>
                <input
                    type="number"
                    name="providerRating"
                    step="0.1"
                    min="1"
                    max="5"
                    value={MarketListingForm.providerRating || ''}
                    onChange={handleChange}
                    className={`mt-1 block w-full rounded-lg border border-gray-300 dark:border-gray-600 p-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2`}
                    style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                    placeholder="e.g., 4.5"
                />
            </motion.label>

            {/* Backbar / Consumables Auto-Deduction Picker */}
            {setMarketListingForm && (
                <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3 bg-gray-50/70 dark:bg-gray-800/40">
                    <div>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                            Backbar / Consumables Auto-Deduction
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            Select inventory products automatically deducted when this treatment is marked completed.
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <select
                            aria-label="Select backbar consumable product"
                            value={selectedProdId}
                            onChange={(e) => setSelectedProdId(e.target.value)}
                            className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 p-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                        >
                            <option value="">Select inventory product...</option>
                            {inventoryProducts.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={consumableQty}
                            onChange={(e) => setConsumableQty(e.target.value)}
                            className="w-24 rounded-lg border border-gray-300 dark:border-gray-600 p-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                            placeholder="Qty"
                        />
                        <button
                            type="button"
                            onClick={() => {
                                if (!selectedProdId) return;
                                const qty = Math.max(1, Number(consumableQty) || 1);
                                const prod = inventoryProducts.find((p) => p.id === selectedProdId);
                                const filtered = backbarConsumables.filter((c) => c.productId !== selectedProdId);
                                updateConsumables([
                                    ...filtered,
                                    { productId: selectedProdId, productName: prod?.name || 'Product', quantity: qty },
                                ]);
                                setSelectedProdId('');
                                setConsumableQty('1');
                            }}
                            className="px-3 py-2 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: primaryColor }}
                        >
                            Add
                        </button>
                    </div>
                    {backbarConsumables.length > 0 && (
                        <div className="space-y-1.5">
                            {backbarConsumables.map((c) => (
                                <div
                                    key={c.productId}
                                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs"
                                >
                                    <span className="font-medium text-gray-800 dark:text-gray-200">
                                        {c.productName || c.productId} × {c.quantity}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            updateConsumables(backbarConsumables.filter((x) => x.productId !== c.productId))
                                        }
                                        className="text-rose-600 hover:underline font-semibold"
                                    >
                                        Remove
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </motion.section>
    );
};

export default ServiceAdvancedOptionsTab;
