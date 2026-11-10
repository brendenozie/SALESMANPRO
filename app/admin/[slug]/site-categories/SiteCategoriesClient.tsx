'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { 
  RectangleGroupIcon, 
  PlusIcon, 
  GlobeAltIcon, 
  PhotoIcon,
  ChevronDownIcon,
  PencilSquareIcon,
  MagnifyingGlassIcon,
  BuildingStorefrontIcon,
  SparklesIcon,
  ArrowTopRightOnSquareIcon
} from '@heroicons/react/24/outline';
import CategoryFormModal from './CategoryFormModal';
import toast, { Toaster } from 'react-hot-toast';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface SiteCategoriesClientProps {
  initialData: any[];
  slug?: string;
  isSuperAdmin?: boolean;
}

export default function SiteCategoriesClient({ initialData, slug, isSuperAdmin }: SiteCategoriesClientProps) {
  const [categories, setCategories] = useState<any[]>(initialData || []);
  const [expandedCat, setExpandedCat] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedForEdit, setSelectedForEdit] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalCategories = categories.length;
    const activeCategories = categories.filter(c => c.status === 'active' || !c.status).length;
    const totalVariants = categories.reduce((sum, c) => sum + (c.variants?.length || 0), 0);
    const totalStores = categories.reduce((sum, c) => sum + (c._count?.companies || 0), 0);
    return { totalCategories, activeCategories, totalVariants, totalStores };
  }, [categories]);

  // Filtered categories
  const filteredCategories = useMemo(() => {
    return categories.filter(cat => {
      const matchesSearch = 
        cat.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        cat.variants?.some((v: any) => v.name?.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const isActive = cat.status === 'active' || !cat.status;
      const matchesStatus = 
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && isActive) ||
        (statusFilter === "INACTIVE" && !isActive);

      return matchesSearch && matchesStatus;
    });
  }, [categories, searchTerm, statusFilter]);

  // Refresh data from API
  const fetchCategories = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/site-categories`);
      if (res.ok) {
        const result = await res.json();
        setCategories(result.data || []);
      }
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSave = async (payload: any) => {
    const toastId = toast.loading("Saving category...");
    try {
      const res = await fetch(
        `${apiBaseUrl}${selectedForEdit ? `/admin/site-categories/${selectedForEdit.id}` : '/admin/site-categories'}`, 
        {
          method: selectedForEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, id: selectedForEdit?.id }),
        }
      );
  
      if (res.ok) {
        await fetchCategories();
        setIsModalOpen(false);
        setSelectedForEdit(null);
        toast.success("Saved successfully!", { id: toastId });
      } else {
        toast.error("Failed to save category", { id: toastId });
      }
    } catch (error) {
      console.error("Failed to save:", error);
      toast.error("An error occurred", { id: toastId });
    }
  };

  const handleEdit = (cat: any) => {
    setSelectedForEdit(cat);
    setIsModalOpen(true);
  };

  const toggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    try {
      const res = await fetch(`${apiBaseUrl}/admin/site-categories/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      if (res.ok) {
        setCategories(prev => prev.map(cat => 
          cat.id === id ? { ...cat, status: newStatus } : cat
        ));
        toast.success(`Category set to ${newStatus}`);
      } else {
        // Optimistic update fallback
        setCategories(prev => prev.map(cat => 
          cat.id === id ? { ...cat, status: newStatus } : cat
        ));
      }
    } catch (error) {
      console.error("Status toggle failed:", error);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8">
      <Toaster position="top-right" />

      {/* Super Admin Notice Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 p-6 md:p-8 rounded-[2.5rem] text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md text-indigo-200 text-xs font-bold uppercase tracking-wider mb-3">
              <SparklesIcon className="w-4 h-4 text-amber-300" />
              Master Platform Business Verticals
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              Site Industries & Layout Templates
            </h1>
            <p className="text-indigo-200 text-sm mt-1 max-w-2xl font-medium">
              Manage the 46+ commercial sectors and visual store templates available across the SalesmanPro / Ghuba multi-tenant platform.
            </p>
          </div>

          <button 
            onClick={() => {
              setSelectedForEdit(null);
              setIsModalOpen(true);
            }}
            className="self-start md:self-auto bg-white text-indigo-900 px-6 py-3.5 rounded-2xl font-black flex items-center gap-2 hover:bg-indigo-50 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg"
          >
            <PlusIcon className="h-5 w-5 stroke-[3]" /> Add Industry
          </button>
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Industries</p>
          <p className="text-2xl md:text-3xl font-black text-slate-800 mt-1">{metrics.totalCategories}</p>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Verticals</p>
          <p className="text-2xl md:text-3xl font-black text-emerald-600 mt-1">{metrics.activeCategories}</p>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Layout Variants</p>
          <p className="text-2xl md:text-3xl font-black text-indigo-600 mt-1">{metrics.totalVariants}</p>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Stores Assigned</p>
          <p className="text-2xl md:text-3xl font-black text-amber-600 mt-1">{metrics.totalStores}</p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-center bg-white p-4 rounded-3xl border border-slate-100 shadow-sm">
        <div className="relative w-full md:w-96">
          <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search industries (e.g. Agrovet, Fashion, Gaming)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200/80 rounded-2xl outline-none text-sm font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-2 self-stretch md:self-auto">
          {(["ALL", "ACTIVE", "INACTIVE"] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setStatusFilter(filter)}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase transition-all ${
                statusFilter === filter
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {/* Category List */}
      <div className="grid gap-4">
        {filteredCategories.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-[2.5rem] border border-slate-100 text-slate-400">
            No industries match your search criteria.
          </div>
        ) : (
          filteredCategories.map((cat) => {
            const isExpanded = expandedCat === cat.id;
            const isActive = cat.status === 'active' || !cat.status;

            return (
              <div 
                key={cat.id} 
                className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden transition-all duration-200 hover:border-indigo-100"
              >
                <div 
                  onClick={() => setExpandedCat(isExpanded ? null : cat.id)}
                  className="p-5 md:p-6 flex items-center justify-between cursor-pointer hover:bg-slate-50/50 transition-colors"
                >
                  <div className="flex items-center gap-4 md:gap-5">
                    {/* Industry Icon with Status Indicator */}
                    <div className="relative">
                      <span className={`text-3xl md:text-4xl p-3 md:p-4 rounded-2xl block transition-opacity ${!isActive ? 'opacity-40 grayscale' : 'bg-indigo-50'}`}>
                        {cat.icon || '🏪'}
                      </span>
                      <button 
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          toggleStatus(cat.id, cat.status || 'active'); 
                        }}
                        className={`absolute -top-1 -right-1 h-5 w-5 rounded-full border-2 border-white shadow-sm flex items-center justify-center transition-colors ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
                        title={isActive ? 'Active (Click to disable)' : 'Inactive (Click to activate)'}
                      >
                        <div className="h-1.5 w-1.5 bg-white rounded-full" />
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg md:text-xl font-bold text-slate-900">{cat.name}</h3>
                        {cat._count?.companies ? (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full flex items-center gap-1">
                            <BuildingStorefrontIcon className="w-3 h-3" />
                            {cat._count.companies} {cat._count.companies === 1 ? 'store' : 'stores'}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mt-0.5">
                        {cat.variants?.length || 0} Layout {cat.variants?.length === 1 ? 'Variant' : 'Variants'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        handleEdit(cat); 
                      }}
                      className="p-2 hover:bg-indigo-50 rounded-xl text-slate-400 hover:text-indigo-600 border border-slate-100 transition shadow-sm"
                      title="Edit Category & Variants"
                    >
                      <PencilSquareIcon className="h-5 w-5" />
                    </button>
                    <ChevronDownIcon className={`h-5 w-5 text-slate-400 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-5 md:px-6 pb-6 pt-2 bg-slate-50/40 border-t border-slate-100">
                    <div className="grid gap-3 mt-4">
                      {cat.variants?.map((variant: any) => (
                        <div 
                          key={variant.id || variant.name} 
                          className="bg-white p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm group hover:border-indigo-200 transition"
                        >
                          <div className="flex items-center gap-4">
                            <div className="h-12 w-12 rounded-xl bg-indigo-50 flex items-center justify-center overflow-hidden border border-indigo-100 flex-shrink-0">
                              {variant.desktopPreviewImage || variant.previewImage ? (
                                <img 
                                  src={variant.desktopPreviewImage || variant.previewImage} 
                                  alt={variant.name}
                                  className="object-cover h-full w-full group-hover:scale-110 transition-transform" 
                                />
                              ) : (
                                <PhotoIcon className="h-6 w-6 text-indigo-300" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800 text-sm md:text-base">{variant.name}</span>
                                <span className="text-[10px] font-black uppercase px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full border border-indigo-100">
                                  {variant.tag || 'Standard'}
                                </span>
                              </div>
                              {variant.description && (
                                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{variant.description}</p>
                              )}
                            </div>
                          </div>

                          {variant.link && (
                            <a 
                              href={variant.link} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="text-xs text-indigo-600 font-bold hover:underline flex items-center gap-1.5 self-start md:self-auto px-3 py-1.5 rounded-lg bg-indigo-50/60"
                            >
                              <span>Demo Live</span>
                              <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      ))}

                      <button 
                        onClick={() => handleEdit(cat)}
                        className="mt-2 w-full py-3.5 border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 font-bold hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50/30 transition-all flex items-center justify-center gap-2 text-sm"
                      >
                        <PlusIcon className="h-4 w-4" /> Add Variant to {cat.name}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <CategoryFormModal 
        isOpen={isModalOpen} 
        onClose={() => {
          setIsModalOpen(false);
          setSelectedForEdit(null);
        }}
        onSave={handleSave}
        initialData={selectedForEdit}
      />
    </div>
  );
}
