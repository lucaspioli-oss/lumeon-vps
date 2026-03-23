"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { MapContainer, TileLayer, Polygon, Popup, useMapEvents } from "react-leaflet";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { HexDisplayData } from "@/types/training";

// Fix Leaflet default icon issue in Next.js
import L from "leaflet";
L.Icon.Default.mergeOptions({
  iconUrl: undefined,
  iconRetinaUrl: undefined,
  shadowUrl: undefined,
});

// Color palette for hex owners
const USER_COLOR = "#8B5CF6"; // primary violet
const FRIEND_COLORS = [
  "#00E5FF", // cyan
  "#FF2E9F", // magenta
  "#10B981", // emerald
  "#F59E0B", // amber
  "#3B82F6", // blue
  "#EF4444", // red
  "#EC4899", // pink
  "#06B6D4", // teal
];

function getColorForOwner(
  ownerId: string,
  isCurrentUser: boolean,
  friendColorMap: Map<string, string>
): string {
  if (isCurrentUser) return USER_COLOR;
  if (friendColorMap.has(ownerId)) return friendColorMap.get(ownerId)!;
  const idx = friendColorMap.size % FRIEND_COLORS.length;
  const color = FRIEND_COLORS[idx];
  friendColorMap.set(ownerId, color);
  return color;
}

// Component that listens to map events and triggers hex loading
function MapEventHandler({
  onViewportChange,
}: {
  onViewportChange: (lat: number, lng: number, zoom: number) => void;
}) {
  const map = useMapEvents({
    moveend: () => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      onViewportChange(center.lat, center.lng, zoom);
    },
    zoomend: () => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      onViewportChange(center.lat, center.lng, zoom);
    },
  });
  return null;
}

export function TerritoryMap() {
  const [hexes, setHexes] = useState<HexDisplayData[]>([]);
  const [center, setCenter] = useState<[number, number]>([-23.55, -46.63]); // São Paulo default
  const [loading, setLoading] = useState(false);
  const friendColorMapRef = useRef(new Map<string, string>());
  const mapRef = useRef<LeafletMap | null>(null);
  const lastFetchRef = useRef<string>("");

  // Detect user location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const newCenter: [number, number] = [pos.coords.latitude, pos.coords.longitude];
          setCenter(newCenter);
          if (mapRef.current) {
            mapRef.current.setView(newCenter, 14);
          }
        },
        () => {
          // Use default (São Paulo)
        },
        { enableHighAccuracy: false, timeout: 5000 }
      );
    }
  }, []);

  const fetchHexes = useCallback(async (lat: number, lng: number, zoom: number) => {
    // Deduplicate rapid calls
    const key = `${lat.toFixed(3)},${lng.toFixed(3)},${zoom}`;
    if (key === lastFetchRef.current) return;
    lastFetchRef.current = key;

    setLoading(true);
    try {
      const res = await fetch(
        `/api/territory/hexes?lat=${lat}&lng=${lng}&zoom=${zoom}`
      );
      if (res.ok) {
        const data = await res.json();
        setHexes(data.hexes || []);
      }
    } catch (err) {
      console.error("Failed to fetch hexes:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleViewportChange = useCallback(
    (lat: number, lng: number, zoom: number) => {
      fetchHexes(lat, lng, zoom);
    },
    [fetchHexes]
  );

  // Initial load
  useEffect(() => {
    fetchHexes(center[0], center[1], 14);
  }, [center, fetchHexes]);

  return (
    <div className="relative w-full h-full">
      <MapContainer
        center={center}
        zoom={14}
        className="w-full h-full"
        zoomControl={false}
        attributionControl={false}
        ref={mapRef}
      >
        {/* Dark tiles */}
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          maxZoom={19}
        />

        {/* Map event listener */}
        <MapEventHandler onViewportChange={handleViewportChange} />

        {/* Hex polygons */}
        {hexes.map((hex) => {
          const color = getColorForOwner(
            hex.ownerId,
            hex.isCurrentUser,
            friendColorMapRef.current
          );
          return (
            <Polygon
              key={hex.h3Index}
              positions={hex.boundary}
              pathOptions={{
                color: color,
                fillColor: color,
                fillOpacity: hex.isCurrentUser ? 0.35 : 0.2,
                weight: 1,
                opacity: 0.6,
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-medium">{hex.ownerName || "Desconhecido"}</p>
                  <p className="text-zinc-500">
                    {new Date(hex.capturedAt).toLocaleDateString("pt-BR", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </p>
                </div>
              </Popup>
            </Polygon>
          );
        })}
      </MapContainer>

      {/* Loading indicator */}
      {loading && (
        <div className="absolute top-2 right-2 z-[1000] bg-surface-card/90 rounded-lg px-2 py-1 border border-zinc-800">
          <div className="w-4 h-4 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
        </div>
      )}
    </div>
  );
}
