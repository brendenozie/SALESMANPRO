// app/site/[slug]/automotive/listings/ProductCarCard.tsx
'use client';
import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { BeakerIcon, CalendarIcon, CogIcon, MapPinIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { WrenchIcon } from '@heroicons/react/24/solid';

const loader = ({ src }: { src: string }) => src;

  export default function CarCard({
    car,
    currency = 'KES',
    isCompared = false,
    onToggleCompare,
  }: {
    car: any;
    currency?: string;
    isCompared?: boolean;
    onToggleCompare?: (car: any) => void;
  }) {
    const [hover, setHover] = useState(false);

    const img =
      Array.isArray(car.images) && car.images[0]
        ? car.images[0]
        : '/assets/placeholder.png';

    const isReserved = car.status === 'RESERVED' || car.fulfillmentStatus === 'RESERVED';
    const isSold = car.status === 'SOLD' || car.isAvailable === false;
    const ownershipLabel =
      typeof car.previousOwners === 'number'
        ? car.previousOwners === 0
          ? 'Brand New'
          : car.previousOwners === 1
            ? '1 Owner'
            : `${car.previousOwners} Owners`
        : car.condition || 'Verified';

    return (
      <div
        className="group bg-white rounded-2xl overflow-hidden border border-gray-100 hover:shadow-xl transition-all duration-300 flex flex-col h-full"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-gray-100">
          <Image
            src={img}
            loader={loader}
            alt={`${car.make} ${car.model}`}
            fill
            style={{ objectFit: 'cover' }}
            className={`transition-transform duration-700 ease-out ${hover ? 'scale-105' : 'scale-100'}`}
          />

          <div className="absolute top-0 inset-x-0 h-20 bg-gradient-to-b from-black/50 to-transparent p-4 flex justify-between items-start">
            <div className="flex flex-wrap gap-1.5">
              {isSold && (
                <span className="bg-red-600 text-white text-[10px] font-bold px-2.5 py-1 rounded uppercase tracking-wide">
                  Sold
                </span>
              )}
              {!isSold && isReserved && (
                <span className="bg-amber-500 text-white text-[10px] font-bold px-2.5 py-1 rounded uppercase tracking-wide">
                  Reserved
                </span>
              )}
              {Array.isArray(car.badges) &&
                car.badges.map((b: string, i: number) => (
                  <span
                    key={i}
                    className="bg-black/50 backdrop-blur-md text-white text-[10px] font-bold px-2 py-1 rounded border border-white/20 uppercase tracking-wide"
                  >
                    {b}
                  </span>
                ))}
            </div>
          </div>

          <div
            className={`absolute bottom-0 inset-x-0 bg-white/95 backdrop-blur-sm p-3 translate-y-full transition-transform duration-300 ${hover ? 'translate-y-0' : ''
              } flex justify-between text-xs font-medium text-gray-600`}
          >
            <div className="text-center">
              <span className="block text-gray-400 uppercase text-[10px]">Body</span>
              <span className="text-slate-900">{car.type || 'Vehicle'}</span>
            </div>
            <div className="text-center">
              <span className="block text-gray-400 uppercase text-[10px]">Drive</span>
              <span className="text-slate-900">{car.drivetrain || '—'}</span>
            </div>
            <div className="text-center">
              <span className="block text-gray-400 uppercase text-[10px]">Condition</span>
              <span className="text-slate-900">{car.condition || 'Used'}</span>
            </div>
          </div>
        </div>

        <div className="p-5 flex-1 flex flex-col">
          <div className="mb-4">
            <div className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
              {car.year || '—'} • {car.type || 'Vehicle'}
            </div>
            <h3 className="text-xl font-bold text-slate-900 group-hover:text-blue-700 transition-colors truncate">
              {car.make} {car.model}
            </h3>
            <div className="flex items-center gap-1 text-slate-500 text-sm mt-1">
              <MapPinIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">{car.location || 'Showroom'}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-y-3 gap-x-4 mb-6 py-4 border-t border-b border-gray-100">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <CogIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{car.mileage ? `${Number(car.mileage).toLocaleString()} km` : '— km'}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <WrenchIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{car.transmission || 'Automatic'}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <BeakerIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{car.fuel || 'Petrol'}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              {car.financingAvailable ? (
                <>
                  <ShieldCheckIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-emerald-700 font-medium">Financing</span>
                </>
              ) : (
                <>
                  <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{ownershipLabel}</span>
                </>
              )}
            </div>
          </div>

          <div className="mt-auto flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-400 font-medium uppercase">Asking Price</p>
              <p className="text-xl font-bold text-slate-900">
                {currency} {Number(car.price || 0).toLocaleString()}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onToggleCompare && (
                <button
                  type="button"
                  onClick={() => onToggleCompare(car)}
                  className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors ${isCompared
                      ? 'bg-blue-50 border-blue-600 text-blue-700'
                      : 'border-gray-200 text-slate-600 hover:bg-gray-50'
                    }`}
                >
                  {isCompared ? 'Compared' : 'Compare'}
                </button>
              )}
              <Link
                href={`/automotive/listings/${car.id}`}
                className="px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
              >
                View Details
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }
