import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LIMITS } from '@shared/limits';
import type { LocationShare } from './api';
import { pinState } from './staleness';

const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** OpenStreetMap with one pin per sharer; grey when stale; a circle when accuracy is poor (FR-085, FR-086). */
export default function MapView({
  shares,
  names,
  now,
}: {
  shares: LocationShare[];
  names: Record<string, string>;
  now: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current).setView([3.139, 101.687], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: ATTRIBUTION }).addTo(
      map.current,
    );
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    const points: L.LatLngExpression[] = [];
    for (const s of shares) {
      const { stale, label } = pinState(s.updated_at, now);
      const colour = stale ? '#94a3b8' : '#0284c7';
      if (s.accuracy_m > LIMITS.locationAccuracyCircleMeters) {
        L.circle([s.lat, s.lng], { radius: s.accuracy_m, color: colour, weight: 1, fillOpacity: 0.1 }).addTo(
          layer.current,
        );
      }
      L.circleMarker([s.lat, s.lng], { radius: 9, color: '#ffffff', weight: 2, fillColor: colour, fillOpacity: 1 })
        .bindTooltip(`${names[s.user_id] ?? ''}: ${label}`, { permanent: true, direction: 'top', offset: [0, -8] })
        .addTo(layer.current);
      points.push([s.lat, s.lng]);
    }
    if (points.length === 1) map.current.setView(points[0]!, 14);
    else if (points.length > 1) map.current.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
  }, [shares, names, now]);

  // The text list on the page carries the same data for screen readers.
  return <div ref={el} className="h-80 w-full rounded-lg border-2 border-border" aria-hidden />;
}
