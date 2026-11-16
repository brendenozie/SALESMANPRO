// app/site/[slug]/automotive/listings/ProductCarGrid.tsx
'use client';
import React from 'react';
import CarCard from './ProductCarCard';

  export default function CarGrid({
    cars,
    currency = 'KES',
  }: {
    cars: any[];
    currency?: string;
  }) {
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
      <div id="inventory" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {cars.map((c) => (
          <CarCard key={c.id} car={c} currency={currency} />
        ))}
      </div>
    );
  }
