import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LIMITS } from '@shared/limits';
import type { LocationShare } from './api';
import { PLACE_ICONS, type FamilyPlace } from './places';
import { pinState } from './staleness';

const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const KL: L.LatLngTuple = [3.139, 101.687];

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * OpenStreetMap with the family's saved places (DEC-25) and one pin per sharer; a sharer's
 * pin is grey when stale, with a circle when accuracy is poor (FR-085, FR-086). While
 * `onPick` is set, a tap on the map drops a new place there.
 */
export default function MapView({
  shares,
  names,
  now,
  places = [],
  focus,
  draft,
  onPick,
  onPlace,
}: {
  shares: LocationShare[];
  names: Record<string, string>;
  now: string;
  places?: FamilyPlace[];
  /** Centre on this point (a place picked from the list). */
  focus?: { lat: number; lng: number; at: number } | null;
  /** The place being added or moved. */
  draft?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  onPlace?: (place: FamilyPlace) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current).setView(KL, 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: ATTRIBUTION }).addTo(
      map.current,
    );
    layer.current = L.layerGroup().addTo(map.current);
    map.current.on('click', (e: L.LeafletMouseEvent) => pick.current?.(e.latlng.lat, e.latlng.lng));
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    el.current?.classList.toggle('cursor-crosshair', Boolean(onPick));
  }, [onPick]);

  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    const points: L.LatLngExpression[] = [];
    for (const p of places) {
      const icon = L.divIcon({
        className: '',
        html: `<span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:18px">${PLACE_ICONS[p.icon] ?? PLACE_ICONS.pin}</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      L.marker([p.lat, p.lng], { icon, title: p.name, keyboard: false })
        .bindTooltip(escape(p.name), { direction: 'top', offset: [0, -16] })
        .on('click', () => onPlace?.(p))
        .addTo(layer.current);
      points.push([p.lat, p.lng]);
    }
    for (const s of shares) {
      const { stale, label } = pinState(s.updated_at, now);
      const colour = stale ? '#94a3b8' : '#0284c7';
      if (s.accuracy_m > LIMITS.locationAccuracyCircleMeters) {
        L.circle([s.lat, s.lng], { radius: s.accuracy_m, color: colour, weight: 1, fillOpacity: 0.1 }).addTo(
          layer.current,
        );
      }
      L.circleMarker([s.lat, s.lng], { radius: 9, color: '#ffffff', weight: 2, fillColor: colour, fillOpacity: 1 })
        .bindTooltip(escape(`${names[s.user_id] ?? ''}: ${label}`), { permanent: true, direction: 'top', offset: [0, -8] })
        .addTo(layer.current);
      points.push([s.lat, s.lng]);
    }
    if (draft) {
      L.circleMarker([draft.lat, draft.lng], { radius: 11, color: '#e11d48', weight: 3, fillColor: '#fda4af', fillOpacity: 0.9 }).addTo(
        layer.current,
      );
    }
    // Fit everything once; later changes keep the member's own pan and zoom.
    if (!fitted.current && points.length > 0) {
      fitted.current = true;
      if (points.length === 1) map.current.setView(points[0]!, 14);
      else map.current.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    }
  }, [shares, names, now, places, draft, onPlace]);

  useEffect(() => {
    if (focus && map.current) map.current.setView([focus.lat, focus.lng], Math.max(map.current.getZoom(), 15));
  }, [focus]);

  // The lists on the page carry the same data for screen readers. `isolate` keeps
  // Leaflet's own layers (z-index 400+) under sheets and dialogs.
  return <div ref={el} className="isolate z-0 h-80 w-full rounded-lg border-2 border-border sm:h-96" aria-hidden />;
}
