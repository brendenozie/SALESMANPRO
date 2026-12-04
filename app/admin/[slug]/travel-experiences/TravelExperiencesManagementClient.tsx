// app/admin/[slug]/travel-experiences/TravelExperiencesManagementClient.tsx
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BuildingOfficeIcon,
  PlusCircleIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
  MapPinIcon,
  TagIcon,
  PhotoIcon,
  XMarkIcon,
  HomeModernIcon, 
  TruckIcon, 
  BookOpenIcon,
} from '@heroicons/react/24/outline';

import AddToProductMarketModal from "@/components/AddToProductMarketModal";
import { IStoreCategory, ILocation, MarketListingForm } from '@/types/typings';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface TravelExperiencesManagementClientProps {
  slug: string;
  companyId: string;
}

export default function TravelExperiencesManagementClient({ slug, companyId }: TravelExperiencesManagementClientProps) {
  const [travelExperiences, setTravelExperiences] = useState<MarketListingForm[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterType, setFilterType] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<IStoreCategory[] | undefined>();
  const [locations, setLocations] = useState<ILocation[] | undefined>();

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedTravelExperiences, setSelectedTravelExperiences] = useState<MarketListingForm | null>(null);
  const [showAddToMarketProductModal, setShowAddToMarketProductModal] = useState(false);

  // --- Data Fetching for Categories ---
  const fetchCategories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/get-store-categories?companyId=${companyId}`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to fetch categories.");
      }
      const resJson = (await res.json()).data.results;
      const data = resJson;

      if (!data) {
        throw new Error('Invalid response structure for categories');
      }

      const storeCategories = data.map((sc: any) => ({
        id: sc.id,
        companyId: sc.companyId,
        categoryId: sc.categoryId,
        displayName: sc.displayName,
        icon: sc.icon || sc.category?.icon,
        sortOrder: sc.sortOrder,
        visible: sc.visible,
        items: Array.isArray(sc.items)
          ? sc.items.map((sub: any) => ({
              id: sub.id, name: sub.name, slug: sub.slug, sortOrder: sub.sortOrder, visible: sub.visible,
            }))
          : Array.isArray(sc.category?.subcategories)
            ? sc.category.subcategories.map((sub: any) => ({
                id: sub._id?.$oid || sub.id, name: sub.name, slug: sub.slug, sortOrder: sub.sortOrder, visible: sub.visible,
              }))
            : [],
        allBrands: sc.allBrands || [],
        category: {
          id: sc.category?.id, name: sc.category?.name, slug: sc.category?.slug,
          description: sc.category?.description, longDescription: sc.category?.longDescription,
          seoTitle: sc.category?.seoTitle, seoDescription: sc.category?.seoDescription,
          metaKeywords: sc.category?.metaKeywords, sortOrder: sc.category?.sortOrder,
          visible: sc.category?.visible, isFeatured: sc.category?.isFeatured,
          showInHomepage: sc.category?.showInHomepage, attributes: sc.category?.attributes,
          subcategories: Array.isArray(sc.category?.subcategories)
            ? sc.category.subcategories.map((sub: any) => ({
                id: sub._id?.$oid || sub.id, name: sub.name, slug: sub.slug, sortOrder: sub.sortOrder, visible: sub.visible,
              }))
            : [],
          icon: sc.category?.icon, image: sc.category?.image,
        },
      }));
      setCategories(storeCategories);
    } catch (err: any) {
      setError(err.message || "Network error fetching categories.");
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // --- Data Fetching for Locations ---
  const fetchLocations = useCallback(async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/admin/locationsv2?companyId=${companyId}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const errorData = (await response.json()).data;
        throw new Error(errorData.error || `HTTP error! Status: ${response.status}`);
      }
      const data = (await response.json()).data.data;
      setLocations(data || []);
    } catch (err: any) {
      // Handled quietly or surfaced if critical
    }
  }, [companyId]);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  // --- Data Fetching for Market Listings ---
  const fetchTravelExperiences = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/my-market-place?companyId=${companyId}`, { credentials: 'include' });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! Status: ${response.status}`);
      }
      const json = (await response.json()).data;
      const marketListings = json.results as MarketListingForm[];
      setTravelExperiences(marketListings);
    } catch (err: any) {
      setError(err.message || "Failed to load travel experiences.");
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchTravelExperiences();
  }, [fetchTravelExperiences]);

  // --- Deletion Handler ---
  const handleDeleteTravelExperiences = useCallback(async (travelExperiencesId: string) => {
    try {
      setTravelExperiences(prev => prev.filter(p => p.id !== travelExperiencesId));
      setIsDeleteModalOpen(false);
      setSelectedTravelExperiences(null);
    } catch (err: any) {
      setError(err.message || 'Error deleting item.');
    }
  }, []);

  // --- Modal Triggers ---
  const handleAddClick = () => {
    setSelectedTravelExperiences(null);
    setShowAddToMarketProductModal(true);
  };

  const handleEditClick = (item: MarketListingForm) => {
    setSelectedTravelExperiences(item);
    setShowAddToMarketProductModal(true);
  };

  const handleDeleteConfirmClick = (item: MarketListingForm) => {
    setSelectedTravelExperiences(item);
    setIsDeleteModalOpen(true);
  };

  const handleCloseModals = () => {
    setShowAddToMarketProductModal(false);
    setIsDeleteModalOpen(false);
    setSelectedTravelExperiences(null);
    setError(null);
  };

  // --- Filtering & Memoization ---
  const filteredTravelExperiences = useMemo(() => {
    return travelExperiences.filter(prop => {
      const matchesSearch = prop.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (prop.locationName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
        (prop.contactName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
        (prop.category?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

      const matchesStatus = filterStatus === 'All' || prop.status === filterStatus;
      const matchesType = filterType === 'All' || prop.type === filterType;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [travelExperiences, searchTerm, filterStatus, filterType]);

  const uniqueStatuses = useMemo(() => Array.from(new Set(travelExperiences.map(p => p.status))).filter(Boolean) as string[], [travelExperiences]);
  const uniqueTypes = useMemo(() => Array.from(new Set(travelExperiences.map(p => p.type))).filter(Boolean) as string[], [travelExperiences]);

  // --- Utility Formatters ---
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(price);
  };

  const getStatusBadgeClass = (status: MarketListingForm['status']) => {
    switch (status) {
      case 'Available': return 'bg-green-100 text-green-800 ring-green-600/20';
      case 'Under_Offer': return 'bg-yellow-100 text-yellow-800 ring-yellow-600/20';
      case 'Sold': return 'bg-red-100 text-red-800 ring-red-600/20';
      case 'Draft': return 'bg-gray-100 text-gray-800 ring-gray-600/20';
      default: return 'bg-gray-100 text-gray-800 ring-gray-600/20';
    }
  };

  const getProductTypeIcon = (productCategory: MarketListingForm['category']) => {
    switch (productCategory) {
      case 'travelExperiences': return <HomeModernIcon className="h-4 w-4 mr-1 text-indigo-500" />;
      case 'book': return <BookOpenIcon className="h-4 w-4 mr-1 text-rose-500" />;
      default: return <TagIcon className="h-4 w-4 mr-1 text-gray-400" />;
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-zinc-950 min-h-screen font-sans text-slate-800 dark:text-zinc-100 transition-colors">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <BuildingOfficeIcon className="h-9 w-9 text-indigo-600 dark:text-indigo-400 mr-3 drop-shadow-sm" />
            Travel Experiences Listings
          </h1>
          <p className="text-base text-slate-600 dark:text-zinc-400 mt-2 max-w-2xl">
            Effortlessly manage your diverse portfolio, add new entries, and update specifications.
          </p>
        </div>
        <button
          onClick={handleAddClick}
          className="inline-flex items-center px-7 py-3.5 border border-transparent text-lg font-semibold rounded-full shadow-lg text-white bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-700 hover:to-purple-800 focus:outline-none focus:ring-3 focus:ring-indigo-500 transition-all duration-300 ease-in-out transform hover:-translate-y-1 hover:scale-105 group"
        >
          <PlusCircleIcon className="-ml-1 mr-3 h-7 w-7 group-hover:rotate-90 transition-transform duration-300" aria-hidden="true" />
          Add New Listing
        </button>
      </div>

      {/* Loading and Error Indicators */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-12 bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-slate-200 dark:border-zinc-800">
          <svg className="animate-spin h-10 w-10 text-indigo-500 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="text-lg font-medium text-indigo-700 dark:text-indigo-400">Loading your listings...</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-900/60 text-red-800 dark:text-red-300 px-6 py-4 rounded-2xl relative shadow-sm flex items-center justify-between">
          <div className="flex items-center">
            <XMarkIcon className="h-7 w-7 text-red-600 mr-3" />
            <div>
              <strong className="font-bold text-lg">Error Occurred</strong>
              <span className="block sm:inline ml-2 text-md">{error}</span>
            </div>
          </div>
          <button onClick={() => setError(null)} className="text-red-600 hover:text-red-900 focus:outline-none p-2 rounded-full hover:bg-red-100 transition-colors">
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Search and Filters Section */}
      {!isLoading && !error && (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-slate-200 dark:border-zinc-800 p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
            <div className="relative col-span-full lg:col-span-2">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <MagnifyingGlassIcon className="h-5 w-5 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search by name, location, agent, or category..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full pl-12 pr-4 py-3 border border-slate-300 dark:border-zinc-700 rounded-xl leading-6 bg-slate-50 dark:bg-zinc-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm shadow-sm"
              />
            </div>
            <div>
              <label htmlFor="filterStatus" className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1.5">Filter by Status</label>
              <select
                id="filterStatus"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="block w-full py-2.5 px-3 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-900 dark:text-white rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              >
                <option value="All">All Statuses</option>
                {uniqueStatuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="filterType" className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1.5">Filter by Type</label>
              <select
                id="filterType"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="block w-full py-2.5 px-3 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-900 dark:text-white rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              >
                <option value="All">All Types</option>
                {uniqueTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/40 p-1">
            {filteredTravelExperiences.length === 0 ? (
              <div className="text-center text-slate-500 dark:text-zinc-400 py-16 bg-white dark:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-800">
                <BuildingOfficeIcon className="mx-auto h-14 w-14 text-slate-300 dark:text-zinc-700 mb-3" />
                <h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">No listings found</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">Try adjusting your filters or add a new entry.</p>
                <button
                  onClick={handleAddClick}
                  className="mt-5 inline-flex items-center px-5 py-2.5 border border-transparent text-sm font-medium rounded-full shadow-sm text-white bg-indigo-600 hover:bg-indigo-700"
                >
                  <PlusCircleIcon className="-ml-1 mr-2 h-5 w-5" />
                  Add First Listing
                </button>
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 dark:divide-zinc-800">
                <thead className="bg-slate-100 dark:bg-zinc-800/80">
                  <tr>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">Listing</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">Details</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">Price</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">Status</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">Agent</th>
                    <th scope="col" className="relative px-6 py-3.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800">
                  {filteredTravelExperiences.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/50 transition-colors duration-200">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white">
                        <div className="flex items-center">
                          {item.images && item.images.length > 0 ? (
                            <div className="flex-shrink-0 h-14 w-14 mr-4 rounded-lg overflow-hidden shadow-sm border border-slate-200 dark:border-zinc-700">
                              <img className="h-full w-full object-cover" src={item.images[0]} alt={item.name} />
                            </div>
                          ) : (
                            <div className="flex-shrink-0 h-14 w-14 mr-4 bg-slate-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center text-slate-400">
                              <PhotoIcon className="h-7 w-7" />
                            </div>
                          )}
                          <div>
                            <div className="text-base font-semibold text-slate-900 dark:text-white leading-snug">{item.name}</div>
                            <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center mt-1">
                              <MapPinIcon className="h-3.5 w-3.5 mr-1 text-slate-400" /> {item.locationName || 'N/A'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-zinc-300">
                        <div className="space-y-1">
                          <div className="flex items-center font-medium">
                            {getProductTypeIcon(item.category)} {item.type}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base font-bold text-teal-700 dark:text-teal-400">
                        {formatPrice(item.finalPrice ?? 0)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full shadow-sm ring-1 ring-inset ${getStatusBadgeClass(item.status)}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-zinc-300">
                        {item.contactName || 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => handleEditClick(item)}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 p-2 rounded-full hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-all"
                            title="Edit"
                          >
                            <PencilSquareIcon className="h-5 w-5" />
                          </button>
                          <button
                            onClick={() => handleDeleteConfirmClick(item)}
                            className="text-red-600 dark:text-red-400 hover:text-red-800 p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-950/40 transition-all"
                            title="Delete"
                          >
                            <TrashIcon className="h-5 w-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Marketplace Modal */}
      {showAddToMarketProductModal && (
        <AddToProductMarketModal
          showRequestProductModal={showAddToMarketProductModal}
          setShowRequestProductModal={setShowAddToMarketProductModal}
          categories={categories ?? []}
          companyId={companyId?.toString() ?? ''}
          locations={locations ?? []}
          marketListItem={selectedTravelExperiences}
          refreshInventory={fetchTravelExperiences}
        />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && selectedTravelExperiences && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm overflow-y-auto h-full w-full z-50 flex justify-center items-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 sm:p-8 rounded-2xl shadow-2xl max-w-md mx-auto w-full">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Confirm Deletion</h3>
              <button onClick={handleCloseModals} className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-zinc-300 mb-6 leading-relaxed">
              Are you sure you want to permanently delete <span className="font-semibold text-red-600 dark:text-red-400">"{selectedTravelExperiences.name}"</span>? This action cannot be undone.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={handleCloseModals}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteTravelExperiences(selectedTravelExperiences.id)}
                className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700"
              >
                Delete Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}