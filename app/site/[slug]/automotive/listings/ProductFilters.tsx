// app/site/[slug]/automotive/listings/ProductFilters.tsx
'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FunnelIcon, MagnifyingGlassCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';

  interface FilterOptions {
    makes?: string[];
    bodyTypes?: string[];
    fuelTypes?: string[];
    transmissions?: string[];
    conditions?: string[];
  }

  export default function Filters({
    current,
    filterOptions = {},
  }: {
    slug?: string;
    current: any;
    parentCategory?: any;
    subcategories?: any[];
    filterOptions?: FilterOptions;
  }) {
    const router = useRouter();
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [search, setSearch] = useState(current?.search ?? '');
    const [sort, setSort] = useState(current?.sort ?? 'newest');
    const [minPrice, setMinPrice] = useState(current?.minPrice ?? '');
    const [maxPrice, setMaxPrice] = useState(current?.maxPrice ?? '');
    const [make, setMake] = useState(current?.make ?? '');
    const [vehicleType, setVehicleType] = useState(current?.vehicleType ?? '');
    const [fuelType, setFuelType] = useState(current?.fuelType ?? '');
    const [transmission, setTransmission] = useState(current?.transmission ?? '');
    const [condition, setCondition] = useState(current?.condition ?? '');
    const [minYear, setMinYear] = useState(current?.minYear ?? '');
    const [maxYear, setMaxYear] = useState(current?.maxYear ?? '');

    useEffect(() => {
      setSearch(current?.search ?? '');
      setSort(current?.sort ?? 'newest');
      setMinPrice(current?.minPrice ?? '');
      setMaxPrice(current?.maxPrice ?? '');
      setMake(current?.make ?? '');
      setVehicleType(current?.vehicleType ?? '');
      setFuelType(current?.fuelType ?? '');
      setTransmission(current?.transmission ?? '');
      setCondition(current?.condition ?? '');
      setMinYear(current?.minYear ?? '');
      setMaxYear(current?.maxYear ?? '');
    }, [current]);

      const apply = (overrides: Record<string, string | number | undefined> = {}) => {
        const state: Record<string, string | number | undefined> = {
          page: overrides.page ?? 1,
          search,
          category: current?.category,
          sort,
          minPrice,
          maxPrice,
          make,
          vehicleType,
          fuelType,
          transmission,
          condition,
          minYear,
          maxYear,
          ...overrides,
        };

        const q = new URLSearchParams();
        Object.entries(state).forEach(([k, v]) => {
          if (v !== undefined && v !== null && String(v).trim() !== '') {
            q.set(k, String(v));
          }
        });
        router.push(`/automotive/listings?${q.toString()}`);
      };

      const clearAll = () => {
        setSearch('');
        setMinPrice('');
        setMaxPrice('');
        setMake('');
        setVehicleType('');
        setFuelType('');
        setTransmission('');
        setCondition('');
        setMinYear('');
        setMaxYear('');
        setSort('newest');
        router.push('/automotive/listings');
      };

      const hasActiveFilters = Boolean(
        search || minPrice || maxPrice || make || vehicleType || fuelType || transmission || condition || minYear || maxYear
      );

      return (
          <div className="w-full space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  apply({ page: 1, search });
                }}
                className="relative flex-1"
              >
                <MagnifyingGlassCircleIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-full shadow-sm text-sm"
                  placeholder="Search make, model, trim, or VIN..."
                />
              </form>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Min Price"
                    className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                  />
                  <input
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Max Price"
                    className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                  />

                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value);
                      apply({ sort: e.target.value, page: 1 });
                    }}
                    className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="newest">Newest</option>
                    <option value="priceAsc">Price: Low to High</option>
                    <option value="priceDesc">Price: High to Low</option>
                    <option value="yearDesc">Year: Newest First</option>
                    <option value="mileage">Mileage: Low to High</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium"
                  >
                    <FunnelIcon className="w-4 h-4" />
                    <span>More Filters</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => apply({ page: 1 })}
                    className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-blue-600 text-sm font-medium transition-colors"
                  >
                    Apply
                  </button>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAll}
                      className="flex items-center gap-1 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg"
                    >
                      <XMarkIcon className="w-4 h-4" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {showAdvanced && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 p-4 bg-white rounded-xl border border-gray-200 shadow-sm">
                  <select
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Makes</option>
                    {(filterOptions.makes || []).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Body Types</option>
                    {(filterOptions.bodyTypes || ['SUV', 'Sedan', 'Hatchback', 'Pickup', 'Van', 'Coupe']).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>

                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Fuel Types</option>
                    {(filterOptions.fuelTypes || ['Petrol', 'Diesel', 'Hybrid', 'Electric']).map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>

                  <select
                    value={transmission}
                    onChange={(e) => setTransmission(e.target.value)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Transmissions</option>
                    {(filterOptions.transmissions || ['Automatic', 'Manual']).map((tr) => (
                      <option key={tr} value={tr}>
                        {tr}
                      </option>
                    ))}
                  </select>

                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Any Condition</option>
                    {(filterOptions.conditions || ['New', 'Used', 'Certified Pre-Owned']).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <div className="flex gap-1.5">
                    <input
                      value={minYear}
                      onChange={(e) => setMinYear(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                      placeholder="Min Yr"
                      className="w-1/2 border border-gray-200 rounded-lg px-2.5 py-2 text-sm"
                    />
                    <input
                      value={maxYear}
                      onChange={(e) => setMaxYear(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                      placeholder="Max Yr"
                      className="w-1/2 border border-gray-200 rounded-lg px-2.5 py-2 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
            );
}
