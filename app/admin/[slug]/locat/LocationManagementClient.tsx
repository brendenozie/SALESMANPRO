'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { LocationFormModal } from './LocationForm';
import { DeleteConfirmModal } from './DeleteForm';
import { PlusIcon } from '@heroicons/react/24/solid';
import {
  BuildingLibraryIcon,
  BuildingStorefrontIcon,
  ChevronDoubleDownIcon,
  ChevronDoubleUpIcon,
  GlobeAltIcon,
  MapIcon,
  PencilSquareIcon,
  PlusCircleIcon,
  SquaresPlusIcon,
  TrashIcon,
  ArrowRightIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export interface Location {
  id: string;
  name: string;
  slug: string;
  description?: string;
  city?: string;
  country?: string;
  status: 'active' | 'inactive' | 'draft';
  visible: boolean;
  parentId: string | null;
  children?: Location[];
  [key: string]: any;
}

interface LocationManagementClientProps {
  companyId: string;
  slug?: string;
}

// --- Helper Function to Build the Tree ---
const buildLocationTree = (locationsInput: Location[] | any): Location[] => {
  const locations = Array.isArray(locationsInput) ? locationsInput : [];

  const locationMap: { [key: string]: Location } = {};
  const tree: Location[] = [];

  locations.forEach((location) => {
    locationMap[location.id] = { ...location, children: [] };
  });

  locations.forEach((location) => {
    if (location.parentId && locationMap[location.parentId]) {
      locationMap[location.parentId].children?.push(locationMap[location.id]);
    } else {
      tree.push(locationMap[location.id]);
    }
  });

  return tree;
};

export default function LocationManagementClient({ companyId, slug = "ghuba" }: LocationManagementClientProps) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // State for modals and forms
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(null);
  const [parentForNewLocation, setParentForNewLocation] = useState<Location | null>(null);

  const locationTree = useMemo(() => buildLocationTree(locations), [locations]);

  const fetchLocations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/locations?companyId=${encodeURIComponent(companyId)}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });
      if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
      const data = await response.json();
      setLocations(data.data?.data || data.data || []);
    } catch (err: any) {
      setError(`Failed to fetch locations: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  const handleOpenCreateModal = (parent: Location | null = null) => {
    setSelectedLocation(null);
    setParentForNewLocation(parent);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (location: Location) => {
    setSelectedLocation(location);
    setParentForNewLocation(null);
    setIsFormModalOpen(true);
  };

  const handleOpenDeleteModal = (location: Location) => {
    setSelectedLocation(location);
    setIsDeleteModalOpen(true);
  };

  const handleCloseModals = () => {
    setIsFormModalOpen(false);
    setIsDeleteModalOpen(false);
    setSelectedLocation(null);
    setParentForNewLocation(null);
    setError(null);
  };

  const handleSuccess = () => {
    fetchLocations();
    handleCloseModals();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <DashboardHeader slug={slug} count={locations.length} onAddNew={() => handleOpenCreateModal()} />

        {error && (
          <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 rounded-md shadow my-4" role="alert">
            <p className="font-bold">An Error Occurred</p>
            <p>{error}</p>
          </div>
        )}

        <main className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          {loading ? (
            <div className="text-center py-12 text-slate-500 font-medium">Loading Geographic Hierarchy...</div>
          ) : locationTree.length === 0 ? (
            <EmptyState onAddNew={() => handleOpenCreateModal()} />
          ) : (
            <LocationTreeView
              nodes={locationTree}
              onEdit={handleOpenEditModal}
              onDelete={handleOpenDeleteModal}
              onAddChild={handleOpenCreateModal}
            />
          )}
        </main>
      </div>

      {isFormModalOpen && (
        <LocationFormModal
          isOpen={isFormModalOpen}
          onClose={handleCloseModals}
          onSuccess={handleSuccess}
          location={selectedLocation}
          parent={parentForNewLocation}
          allLocations={locations}
        />
      )}

      {isDeleteModalOpen && selectedLocation && (
        <DeleteConfirmModal
          isOpen={isDeleteModalOpen}
          onClose={handleCloseModals}
          onSuccess={handleSuccess}
          location={selectedLocation}
        />
      )}
    </div>
  );
}

function DashboardHeader({ count, onAddNew, slug }: { count: number; onAddNew: () => void; slug: string }) {
  return (
    <header className="space-y-4">
      {/* Super Admin Architectural Context Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 p-6 md:p-8 rounded-[2rem] text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-blue-200 text-xs font-bold uppercase tracking-wider mb-2">
            <SparklesIcon className="w-4 h-4 text-amber-300" />
            Super Admin Platform Geo-Taxonomy
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Master Geographic Hierarchy</h1>
          <p className="text-blue-200 text-sm mt-1 max-w-2xl font-medium">
            Define global territorial zones (Countries, Counties/Regions, Cities, Sub-Counties, Wards). These standardize delivery matrices, shipping fees, and marketplace search across all merchants.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/admin/${slug}/company-locations`}
            className="flex items-center gap-2 px-4 py-3 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-xl text-xs font-bold transition shadow-sm"
          >
            <BuildingStorefrontIcon className="w-4 h-4 text-amber-300" />
            <span>Store Outlets & POS Registers</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>

          <button
            onClick={onAddNew}
            className="flex items-center gap-2 px-5 py-3 bg-blue-500 hover:bg-blue-400 text-white font-bold rounded-xl shadow-lg transition-all"
          >
            <PlusIcon className="w-5 h-5 stroke-[3]" />
            Add Master Zone
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between px-2">
        <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">
          {count} Master Geographic Nodes Defined
        </p>
      </div>
    </header>
  );
}

function LocationTreeView({
  nodes,
  onEdit,
  onDelete,
  onAddChild,
}: {
  nodes: Location[];
  onEdit: (loc: Location) => void;
  onDelete: (loc: Location) => void;
  onAddChild: (parent: Location) => void;
}) {
  return (
    <div className="space-y-2">
      {nodes.map((node) => (
        <LocationNode key={node.id} node={node} onEdit={onEdit} onDelete={onDelete} onAddChild={onAddChild} />
      ))}
    </div>
  );
}

function LocationNode({
  node,
  onEdit,
  onDelete,
  onAddChild,
  level = 0,
}: {
  node: Location;
  onEdit: (loc: Location) => void;
  onDelete: (loc: Location) => void;
  onAddChild: (parent: Location) => void;
  level?: number;
}) {
  const [isExpanded, setIsExpanded] = useState(level < 1);

  const hasChildren = node.children && node.children.length > 0;
  const locationTypeIcon =
    level === 0 ? (
      <GlobeAltIcon className="w-6 h-6 text-blue-500" />
    ) : level === 1 ? (
      <MapIcon className="text-green-500 w-6 h-6" />
    ) : (
      <BuildingLibraryIcon className="text-purple-500 w-6 h-6" />
    );

  return (
    <div>
      <div className="flex items-center bg-slate-50 hover:bg-slate-100 rounded-lg p-2 transition-colors duration-150">
        <div style={{ paddingLeft: `${level * 24}px` }} className="flex-grow flex items-center gap-3">
          {hasChildren ? (
            <button onClick={() => setIsExpanded(!isExpanded)} className="p-1 rounded-full hover:bg-slate-200">
              {isExpanded ? <ChevronDoubleDownIcon className="w-6 h-6" /> : <ChevronDoubleUpIcon className="w-6 h-6" />}
            </button>
          ) : (
            <span className="w-6 h-6 inline-block"></span>
          )}
          {locationTypeIcon}
          <span className="font-medium text-slate-800">{node.name}</span>
          <span className="text-xs text-slate-400">({node.slug})</span>
          {node.status !== 'active' && (
            <span
              className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                node.status === 'inactive' ? 'bg-yellow-100 text-yellow-800' : 'bg-blue-100 text-blue-800'
              }`}
            >
              {node.status}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onAddChild(node)}
            title="Add Child"
            className="p-2 rounded-md text-slate-500 hover:bg-green-100 hover:text-green-600"
          >
            <PlusCircleIcon className="w-6 h-6" />
          </button>
          <button
            onClick={() => onEdit(node)}
            title="Edit"
            className="p-2 rounded-md text-slate-500 hover:bg-blue-100 hover:text-blue-600"
          >
            <PencilSquareIcon className="w-6 h-6" />
          </button>
          <button
            onClick={() => onDelete(node)}
            title="Delete"
            className="p-2 rounded-md text-slate-500 hover:bg-red-100 hover:text-red-600"
          >
            <TrashIcon className="w-6 h-6" />
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div className="mt-1 space-y-1">
          {node.children?.map((childNode) => (
            <LocationNode
              key={childNode.id}
              node={childNode}
              level={level + 1}
              onEdit={onEdit}
              onDelete={onDelete}
              onAddChild={onAddChild}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ onAddNew }: { onAddNew: () => void }) {
  return (
    <div className="text-center py-16 px-6 border-2 border-dashed border-slate-200 rounded-lg">
      <GlobeAltIcon className="w-10 h-10 mx-auto text-slate-300" />
      <h3 className="mt-4 text-xl font-semibold text-slate-800">No Locations Found</h3>
      <p className="mt-1 text-slate-500">Get started by creating your first top-level location (e.g., a continent or country).</p>
      <button
        onClick={onAddNew}
        className="mt-6 flex items-center gap-2 mx-auto px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-lg shadow-md hover:bg-blue-700"
      >
        <SquaresPlusIcon className="w-10 h-10" />
        Create First Location
      </button>
    </div>
  );
}