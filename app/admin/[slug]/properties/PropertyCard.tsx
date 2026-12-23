// app/admin/[slug]/properties/PropertyCard.tsx
'use client';

import React from 'react';
import Link from 'next/link';
import {
  PencilSquareIcon,
  TrashIcon,
  EyeIcon,
  MapPinIcon,
  HomeModernIcon,
  TruckIcon,
  BookOpenIcon,
  CurrencyDollarIcon,
  PhotoIcon,
  TagIcon
} from '@heroicons/react/24/outline';
import Image from 'next/image';

import { MarketListingForm } from '@/types/typings';
import { countBedrooms, getPropertyStage, isRental, PROPERTY_STAGES, STAGE_LABELS, type PropertyStage } from '@/lib/properties/propertyStatus';

// Helper Functions (Extracted from original page.tsx)
const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(price);
};

// Image Loader
const loader = ({ src, width, quality }: { src: string; width: number; quality?: number }) => `${src}?w=${width}&q=${quality || 75}`;

const STAGE_CLASSES: Record<PropertyStage, string> = {
  AVAILABLE: 'bg-green-100 text-green-800 ring-green-600/20 dark:bg-green-950 dark:text-green-300',
  UNDER_OFFER: 'bg-yellow-100 text-yellow-800 ring-yellow-600/20 dark:bg-yellow-950 dark:text-yellow-300',
  SOLD: 'bg-red-100 text-red-800 ring-red-600/20 dark:bg-red-950 dark:text-red-300',
  RENTED: 'bg-red-100 text-red-800 ring-red-600/20 dark:bg-red-950 dark:text-red-300',
  DRAFT: 'bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-slate-100 ring-gray-600/20',
  ARCHIVED: 'bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-slate-100 ring-gray-600/20',
};

export interface PropertyAgent { id: string; name: string; email: string }

const getProductTypeIcon = (category: MarketListingForm['category']) => {
    switch (category) {
        case 'property': return <HomeModernIcon className="h-5 w-5 text-indigo-600" />;
        case 'vehicle': return <TruckIcon className="h-5 w-5 text-emerald-600" />;
        case 'book': return <BookOpenIcon className="h-5 w-5 text-rose-600" />;
        default: return <TagIcon className="h-5 w-5 text-gray-500 dark:text-slate-400" />;
    }
};

interface PropertyCardProps {
  property: MarketListingForm;
  companyId: string; 
  onEdit: (property: MarketListingForm) => void;
  onDelete: (property: MarketListingForm) => void;
  onUpdate: (id: string, change: Record<string, unknown>) => void;
  agents: PropertyAgent[];
  canManage: boolean;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({ property, companyId, onEdit, onDelete, onUpdate, agents, canManage }) => {
  const stage = getPropertyStage(property);
  const isProperty = !["vehicle", "book"].includes(String(property.category || "").toLowerCase());
  const agent = agents.find((a) => a.email && a.email.toLowerCase() === property.email?.toLowerCase());
  const field = "w-full rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-semibold text-gray-800 dark:text-slate-100";
  
  const statusClasses = STAGE_CLASSES[stage];
  const typeIcon = getProductTypeIcon(property.category);
  const imageUrl = property.images && property.images.length > 0 ? (property.images[0].url || property.images[0]) : 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=400&q=80';

  // Fallback for Next/Image loader if needed, but using a simple img tag for maximum compatibility with dynamic URLs
  const ImageComponent = property.images && property.images.length > 0 ? 
    <Image 
      src={imageUrl || 'http://unsplash.it/400/300?random'} 
      alt={property.name} 
      loader={loader}
      fill 
      sizes="(max-width: 640px) 100vw, 33vw"
      className="object-cover transition-transform duration-500 group-hover:scale-105"
      onError={(e) => {
        e.currentTarget.style.display = 'none';
        e.currentTarget.closest('.image-container')?.querySelector('.placeholder-icon')?.classList.remove('hidden');
      }}
    /> 
    : 
    <div className="placeholder-icon absolute inset-0 flex items-center justify-center bg-gray-100 dark:bg-slate-800 text-gray-400">
        <PhotoIcon className="h-10 w-10" />
    </div>;

  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1 relative group overflow-hidden">
      
      {/* Image Container */}
      <div className="image-container relative h-48 w-full overflow-hidden border-b border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-950">
        {ImageComponent}
        {/* Price Tag */}
        <span className="absolute bottom-3 left-3 px-4 py-1.5 text-lg font-extrabold text-white bg-teal-600 rounded-full shadow-lg z-10 flex items-center">
            <CurrencyDollarIcon className='h-5 w-5 mr-1' />
            {formatPrice(property.finalPrice || 0)}
        </span>
      </div>

      {/* Content */}
      <div className="p-5 space-y-3">
        
        {/* Title & Status */}
        <div className="flex justify-between items-start space-x-2">
            <h3 className="text-xl font-bold text-gray-900 dark:text-white truncate pr-4">{property.name}</h3>
            <span className={`flex-shrink-0 px-3 py-1 text-xs leading-5 font-bold rounded-full shadow-sm ring-1 ring-inset ${statusClasses}`}>
                {STAGE_LABELS[stage]}
            </span>
        </div>

        {/* Location & Category */}
        <div className='flex justify-between items-center text-sm text-gray-600 dark:text-slate-400 pt-1'>
            <span className="flex items-center truncate max-w-[60%]">
                <MapPinIcon className="h-4 w-4 text-indigo-400 mr-2 flex-shrink-0" /> 
                {property.locationName || 'N/A'}
            </span>
            <span className="flex items-center font-medium text-gray-800 dark:text-slate-100">
                {typeIcon} 
                <span className='ml-1.5'>{isRental(property) ? 'For rent' : 'For sale'}</span>
            </span>
        </div>

        {/* Key Details based on Category */}
        <div className="pt-3 border-t border-gray-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-center text-sm">
            {isProperty && (
                <>
                    <DetailBadge icon={<HomeModernIcon className='h-4 w-4' />} label={`${countBedrooms(property.bedrooms) ?? '-'} Beds`} />
                    <DetailBadge icon={<HomeModernIcon className='h-4 w-4' />} label={`${property.bathrooms || '-'} Baths`} />
                    <DetailBadge icon={<HomeModernIcon className='h-4 w-4' />} label={`${property.area || '-'} sq ft`} />
                </>
            )}
            {property.category === 'vehicle' && (
                <>
                    <DetailBadge icon={<TruckIcon className='h-4 w-4' />} label={property.make ?? 'N/A'} />
                    <DetailBadge icon={<TruckIcon className='h-4 w-4' />} label={property.model ?? 'N/A'} />
                    <DetailBadge icon={<TruckIcon className='h-4 w-4' />} label={`${property.mileage ?? 'N/A'} mi`} />
                </>
            )}
            {property.category === 'book' && (
                <>
                    <DetailBadge icon={<BookOpenIcon className='h-4 w-4' />} label={property.author ? 'Author' : 'N/A'} />
                    <DetailBadge icon={<BookOpenIcon className='h-4 w-4' />} label={property.publisher ? 'Publisher' : 'N/A'} />
                    <DetailBadge icon={<BookOpenIcon className='h-4 w-4' />} label={property.isbn ? 'ISBN' : 'N/A'} />
                </>
            )}
            {!isProperty && property.category !== 'vehicle' && property.category !== 'book' && (
                <DetailBadge icon={<TagIcon className='h-4 w-4' />} label={`Agent: ${property.contactName}`} className="col-span-3"/>
            )}
        </div>
      </div>

      {canManage && (
        <div className="grid grid-cols-2 gap-2 px-5 pb-4">
          <select aria-label="Status" value={stage} onChange={(e) => onUpdate(property.id, { status: e.target.value })} className={field}>
            {PROPERTY_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
          <select aria-label="For sale or rent" value={isRental(property) ? 'RENT' : 'SALE'} onChange={(e) => onUpdate(property.id, { listingTransactionType: e.target.value })} className={field}>
            <option value="SALE">For sale</option>
            <option value="RENT">For rent</option>
          </select>
          <select aria-label="Agent" value={agent?.id || ''} onChange={(e) => e.target.value && onUpdate(property.id, { agentId: e.target.value })} className={field}>
            <option value="">{property.contactName || 'No agent'}</option>
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-slate-300">
            <input type="checkbox" checked={Boolean(property.isFeatured)} onChange={(e) => onUpdate(property.id, { isFeatured: e.target.checked })} />
            Featured on the website
          </label>
        </div>
      )}

      {/* Actions Footer */}
      <div className="flex justify-around p-3 bg-gray-50 dark:bg-slate-950 border-t border-gray-100 dark:border-slate-800">
        <Link
            href={`/admin/${companyId}/properties/${property.id}`}
            className="text-indigo-600 hover:text-indigo-800 p-2 rounded-full hover:bg-indigo-50 transition-all duration-200 flex items-center text-sm font-medium"
            title="View Details"
        >
            <EyeIcon className="h-5 w-5" />
        </Link>
        {canManage && (<>
        <button
          onClick={() => onEdit(property)}
          className="text-blue-600 hover:text-blue-800 p-2 rounded-full hover:bg-blue-50 transition-all duration-200 flex items-center text-sm font-medium"
          title="Edit Listing"
        >
          <PencilSquareIcon className="h-5 w-5" />
        </button>
        <button
          onClick={() => onDelete(property)}
          className="text-red-600 hover:text-red-800 p-2 rounded-full hover:bg-red-50 transition-all duration-200 flex items-center text-sm font-medium"
          title="Delete Listing"
        >
          <TrashIcon className="h-5 w-5" />
        </button>
        </>)}
      </div>
    </div>
  );
};

// Simple utility component for a cleaner card layout
const DetailBadge: React.FC<{ icon: React.ReactNode, label: string, className?: string }> = ({ icon, label, className }) => (
    <div className={`flex flex-col items-center p-2 rounded-lg bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-slate-800 ${className}`}>
        <div className='flex items-center text-gray-500 dark:text-slate-400'>
            {icon}
        </div>
        <p className="text-xs font-semibold text-gray-700 dark:text-slate-300 mt-1 truncate w-full px-1">{label}</p>
    </div>
);