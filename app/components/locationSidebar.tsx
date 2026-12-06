"use client";

import { useEffect, useRef, useState } from "react";
import type L from "leaflet";
import "leaflet/dist/leaflet.css";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";

type LocationSidebarProps = {
  lat: number;
  lng: number;
  locationLabel: string;
  defaultCollapsed?: boolean;
};

export default function LocationSidebar({
  lat,
  lng,
  locationLabel,
  defaultCollapsed = false,
}: LocationSidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Initialize Leaflet map once on mount
  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!mapContainerRef.current || mapInstanceRef.current) return;

      const leaflet = (await import("leaflet")).default;
      if (cancelled || !mapContainerRef.current) return;

      const map = leaflet.map(mapContainerRef.current, {
        center: [lat, lng],
        zoom: 17,
        zoomControl: true,
        attributionControl: false,
        dragging: false,
        boxZoom: false,
        keyboard: false,
        scrollWheelZoom: "center",
        doubleClickZoom: "center",
        touchZoom: "center",
      });

      leaflet
        .tileLayer("/api/map-tiles/{z}/{x}/{y}", {
          maxZoom: 20,
          minZoom: 12,
        })
        .addTo(map);

      const pinIcon = leaflet.divIcon({
        className: "custom-location-pin",
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#ef4444;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = leaflet.marker([lat, lng], { icon: pinIcon }).addTo(map);

      mapInstanceRef.current = map;
      markerRef.current = marker;
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
    // Initialize map once; coordinate updates are handled in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update map center and pin whenever coordinates change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    marker.setLatLng([lat, lng]);
    map.setView([lat, lng], 17, { animate: true });
  }, [lat, lng]);

  // Recalculate map container dimensions when reopened
  useEffect(() => {
    if (!isCollapsed && mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
      const timer = setTimeout(() => {
        const map = mapInstanceRef.current;
        if (!map) return;
        map.invalidateSize();
        map.setView([lat, lng], map.getZoom(), { animate: false });
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [isCollapsed, lat, lng]);

  return (
    <aside
      className="fixed top-[168px] left-6 z-40 pointer-events-none"
      aria-label="Location map sidebar"
    >
      {/* Collapsed toggle pill */}
      <button
        type="button"
        onClick={() => setIsCollapsed(false)}
        className={`absolute top-0 left-0 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white/60 hover:bg-white/95 text-slate-900 border border-white/50 shadow-lg backdrop-blur-md origin-top-left transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
          isCollapsed
            ? "visible opacity-60 hover:opacity-100 scale-100 pointer-events-auto"
            : "invisible opacity-0 scale-90 pointer-events-none"
        }`}
        aria-expanded={!isCollapsed}
        title="Show location map"
      >
        <MapRoundedIcon fontSize="small" className="text-blue-600" />
        <span className="text-xs font-semibold">Map</span>
      </button>

      {/* Keep map card mounted so Leaflet never detaches from its DOM node */}
      <div
        className={`w-64 sm:w-72 rounded-2xl bg-white/95 border border-white/70 shadow-2xl backdrop-blur-md overflow-hidden origin-top-left transition-all duration-380 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isCollapsed
            ? "invisible opacity-0 scale-95 pointer-events-none"
            : "visible opacity-100 scale-100 pointer-events-auto"
        }`}
        aria-hidden={isCollapsed}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200/70">
          <div className="flex items-center gap-1.5 text-slate-800">
            <MapRoundedIcon fontSize="small" className="text-blue-600" />
            <span className="text-xs font-semibold tracking-tight">
              Location Map
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
            aria-expanded={!isCollapsed}
            aria-label="Collapse map sidebar"
            title="Collapse map"
          >
            <ChevronLeftRoundedIcon fontSize="small" />
          </button>
        </div>

        {/* CARTO Map Container */}
        <div
          ref={mapContainerRef}
          className="w-full h-48 bg-slate-200 relative z-0"
        />

        {/* Intersection / Location Subtitle */}
        <div className="px-3.5 py-2.5 bg-white border-t border-slate-200/70">
          <p className="text-xs font-semibold text-slate-900 leading-snug">
            {locationLabel}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </p>
        </div>
      </div>
    </aside>
  );
}
