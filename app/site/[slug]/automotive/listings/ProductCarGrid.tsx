// app/site/[slug]/automotive/listings/ProductCarGrid.tsx
'use client';
import React, { useState } from 'react';
import CarCard from './ProductCarCard';
import { ScaleIcon, XMarkIcon } from '@heroicons/react/24/outline';

        export default function CarGrid({
          cars,
          currency = 'KES',
}: {
          cars: any[];
        currency?: string;
}) {
  const [compareList, setCompareList] = useState<any[]>([]);
        const [showCompareModal, setShowCompareModal] = useState(false);

  const toggleCompare = (car: any) => {
          setCompareList((prev) => {
            const exists = prev.some((c) => c.id === car.id);
            if (exists) return prev.filter((c) => c.id !== car.id);
            if (prev.length >= 3) return [...prev.slice(1), car];
            return [...prev, car];
          });
  };

        if (!cars || cars.length === 0) {
    return (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-gray-300">
          <div className="bg-gray-100 p-4 rounded-full mb-4">
            <svg className="w-8 h-8 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-gray-900">No vehicles found</h3>
          <p className="text-gray-500 mt-1">Try adjusting your search terms or clearing active filters.</p>
        </div>
        );
  }

        return (
        <>
          <div id="inventory" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {cars.map((c) => (
          <CarCard
            key={c.id}
            car={c}
            currency={currency}
            isCompared={compareList.some((item) => item.id === c.id)}
            onToggleCompare={toggleCompare}
          />
            ))}
          </div>

          {compareList.length > 0 && (
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-slate-700 max-w-[95vw]">
              <ScaleIcon className="w-5 h-5 text-blue-400 shrink-0" />
              <span className="text-sm font-medium truncate">
                {compareList.length} {compareList.length === 1 ? 'vehicle' : 'vehicles'} selected
              </span>
              <button
                type="button"
                disabled={compareList.length < 2}
                onClick={() => setShowCompareModal(true)}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-xs font-bold uppercase tracking-wider"
              >
                Compare ({compareList.length}/3)
              </button>
              <button
                type="button"
                onClick={() => setCompareList([])}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Clear comparison"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          )}

          {showCompareModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-auto p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-slate-900">Vehicle Comparison</h3>
                  <button
                    type="button"
                    onClick={() => setShowCompareModal(false)}
                    className="p-2 rounded-full hover:bg-slate-100"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b">
                        <th className="py-3 px-4 text-slate-500 font-semibold">Attribute</th>
                        {compareList.map((v) => (
                          <th key={v.id} className="py-3 px-4 font-bold text-slate-900 min-w-[180px]">
                            {v.make} {v.model}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {[
                        ['Price', (v: any) => `${currency} ${Number(v.price || 0).toLocaleString()}`],
                        ['Year', (v: any) => v.year || '—'],
                        ['Body Type', (v: any) => v.type || '—'],
                        ['Mileage', (v: any) => (v.mileage ? `${Number(v.mileage).toLocaleString()} km` : '—')],
                        ['Fuel Type', (v: any) => v.fuel || '—'],
                        ['Transmission', (v: any) => v.transmission || '—'],
                        ['Drivetrain', (v: any) => v.drivetrain || '—'],
                        ['Condition', (v: any) => v.condition || 'Used'],
                        ['Availability', (v: any) => (v.isAvailable === false ? 'Sold' : v.fulfillmentStatus || 'Available')],
                      ].map(([label, getter]: any) => (
                        <tr key={label}>
                          <td className="py-3 px-4 font-medium text-slate-500">{label}</td>
                          {compareList.map((v) => (
                            <td key={v.id} className="py-3 px-4 font-semibold text-slate-900">
                              {getter(v)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
        );
}
