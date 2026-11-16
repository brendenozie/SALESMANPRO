'use client';

import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

interface MapListing {
  id: string;
  name?: string;
  title?: string;
  locationName?: string;
  latitude?: number | null;
  longitude?: number | null;
  finalPrice?: number;
  sellingPrice?: number;
  currency?: string;
  listingTransactionType?: string;
}

export default function PropertyMapView({
  listings,
  basePath = 'realestate',
  slug,
}: {
  listings: MapListing[];
  basePath?: string;
  slug?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);

  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!containerRef.current) return;
      const L = (await import('leaflet')).default;
      if (!isMounted || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const geoListings = listings.filter(
        (l) => typeof l.latitude === 'number' && typeof l.longitude === 'number' && !isNaN(l.latitude) && !isNaN(l.longitude)
      );

      const center: [number, number] =
        geoListings.length > 0
          ? [geoListings[0].latitude as number, geoListings[0].longitude as number]
          : [-1.2921, 36.8219]; // Nairobi default

      const map = L.map(containerRef.current).setView(center, geoListings.length > 0 ? 12 : 11);
      mapRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const bounds: [number, number][] = [];

      geoListings.forEach((item) => {
        const lat = item.latitude as number;
        const lng = item.longitude as number;
        bounds.push([lat, lng]);

        const price = Number(item.finalPrice ?? item.sellingPrice ?? 0).toLocaleString();
        const title = item.name || item.title || 'Property Listing';
        const href = slug ? `/site/${slug}/${basePath}/listings/${item.id}` : `listings/${item.id}`;

        const marker = L.circleMarker([lat, lng], {
          radius: 9,
          fillColor: '#4f46e5',
          color: '#ffffff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.9,
        }).addTo(map);

        marker.bindPopup(
          `<div style="min-width:160px;font-family:sans-serif;">
            <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${title}</div>
            <div style="color:#4f46e5;font-weight:800;font-size:13px;margin-bottom:4px;">${item.currency || 'KES'} ${price}</div>
            <div style="color:#64748b;font-size:11px;margin-bottom:6px;">${item.locationName || ''}</div>
            <a href="${href}" style="color:#4f46e5;font-weight:700;font-size:12px;text-decoration:underline;">View Property &rarr;</a>
          </div>`
        );
      });

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [30, 30] });
      }
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [listings, basePath, slug]);

  const mappableCount = listings.filter(
    (l) => typeof l.latitude === 'number' && typeof l.longitude === 'number'
  ).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Showing {mappableCount} of {listings.length} properties with GPS coordinates on map</span>
      </div>
      <div
        ref={containerRef}
        className="w-full h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden z-0"
      />
    </div>
  );
}
