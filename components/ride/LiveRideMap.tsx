'use client';

import { useEffect, useRef } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { DriverLocation } from '@/lib/ride-link';

/**
 * The live map on a ride tracking link (LIVE_MAP_01): the vehicle's latest
 * driver-reported fix on a real street map (Leaflet + OpenStreetMap — no
 * API key, no per-view cost). Leaflet is loaded lazily inside the effect
 * and driven imperatively, so this module is safe to server-render: the
 * shell is a plain panel and the map appears on the client. The marker is
 * a styled dot, never Leaflet's default pin (its asset URLs break under
 * bundlers). When a fresh fix arrives (the page polls while the ride is
 * active), the marker moves and the map follows it.
 */
export default function LiveRideMap({ location }: { location: DriverLocation }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<{ map: Leaflet.Map; marker: Leaflet.Marker } | null>(null);
  const locRef = useRef(location);
  locRef.current = location;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !hostRef.current || stateRef.current) return;
      const { lat, lng } = locRef.current;
      const map = L.map(hostRef.current, { scrollWheelZoom: false }).setView([lat, lng], 14);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const marker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: 'tassy-live-dot',
          html: '<div style="width:18px;height:18px;border-radius:9999px;background:#C8932E;border:3px solid #F4EFE0;box-shadow:0 1px 6px rgba(0,0,0,.45)"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
      }).addTo(map);
      stateRef.current = { map, marker };
    })();
    return () => {
      cancelled = true;
      if (stateRef.current) {
        stateRef.current.map.remove();
        stateRef.current = null;
      }
    };
  }, []);

  // Follow fresh fixes: move the marker, keep the vehicle in view.
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    st.marker.setLatLng([location.lat, location.lng]);
    st.map.panTo([location.lat, location.lng]);
  }, [location]);

  return (
    <div className="mt-6">
      <div
        ref={hostRef}
        data-testid="ride-live-map"
        className="h-64 w-full overflow-hidden rounded-xl border border-line"
        style={{ background: '#0d1117' }}
        aria-label="Live map of your driver's vehicle"
      />
      <p className="mt-2 text-xs ink-mute">
        Live vehicle location, updated while the ride is underway. Last fix{' '}
        {new Date(location.at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })}.
      </p>
    </div>
  );
}
