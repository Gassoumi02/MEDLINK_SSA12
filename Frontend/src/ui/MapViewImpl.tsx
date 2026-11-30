import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AttributionControl, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { MapPin, MapViewProps } from './MapView';
import { config, OSM_TILES } from '@/config';
import { cn } from './cn';
import { useTheme } from './theme';

/**
 * Standard OpenStreetMap tiles by default. A keyed provider can be plugged in per theme with the runtime
 * `MAP_TILES_LIGHT` / `MAP_TILES_DARK` (env.js) or the build-time `VITE_MAP_TILES_*` variables.
 */
const TILES = { light: config.mapTilesLight, dark: config.mapTilesDark } as const;
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const pinColor: Record<NonNullable<MapPin['color']>, string> = {
  pink: 'var(--pink)',
  red: 'var(--red)',
  blue: 'var(--blue)',
  green: 'var(--green)',
  orange: 'var(--orange)',
  indigo: 'var(--indigo)',
};

function pinIcon(pin: MapPin) {
  const color = pinColor[pin.color ?? 'pink'];
  const html =
    pin.kind === 'dot'
      ? `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 0 6px color-mix(in srgb, ${color} 22%, transparent),0 2px 6px rgba(0,0,0,.25)"></span>`
      : `<svg width="34" height="44" viewBox="0 0 34 44" style="filter:drop-shadow(0 4px 6px rgba(0,0,0,.28))">
           <path d="M17 1C8.2 1 1 8 1 16.8 1 28.5 17 43 17 43s16-14.5 16-26.2C33 8 25.8 1 17 1z" fill="${color}" stroke="#fff" stroke-width="2"/>
           <path d="M17 9.5s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11z" fill="#fff"/>
         </svg>`;
  const size: [number, number] = pin.kind === 'dot' ? [18, 18] : [34, 44];
  return L.divIcon({
    className: 'ml-pin',
    html,
    iconSize: size,
    iconAnchor: pin.kind === 'dot' ? [9, 9] : [17, 43],
    tooltipAnchor: pin.kind === 'dot' ? [12, 0] : [16, -28],
  });
}

function FitBounds({ pins, padding }: { pins: MapPin[]; padding: number }) {
  const map = useMap();
  const key = pins.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|');
  useEffect(() => {
    if (pins.length === 0) return;
    if (pins.length === 1) {
      map.setView([pins[0]!.lat, pins[0]!.lng], Math.max(map.getZoom(), 14), { animate: false });
    } else {
      map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])), { padding: [padding, padding], maxZoom: 15 });
    }
    // Only refit when the pin positions change, not on every drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export default function MapViewImpl({ pins, height = 240, className, interactive = true, fitPadding = 48, onPinDrag, center, zoom = 12 }: MapViewProps) {
  const first = pins[0];
  const initial: [number, number] = center ?? (first ? [first.lat, first.lng] : [36.8065, 10.1815]);
  const icons = useMemo(() => pins.map(pinIcon), [pins]);
  const { resolved } = useTheme();
  // Only the stock OSM raster gets the calming filter; a custom provider is assumed to be styled already.
  const tone = TILES[resolved] === OSM_TILES ? `ml-map--osm-${resolved}` : undefined;
  return (
    <div className={cn(className, 'ml-map', tone)} style={{ height }}>
      <MapContainer
        center={initial}
        zoom={zoom}
        scrollWheelZoom={false}
        dragging={interactive}
        zoomControl={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        attributionControl={false}
        style={{ height: '100%', width: '100%', borderRadius: 'inherit' }}
      >
        <TileLayer key={resolved} url={TILES[resolved]} attribution={ATTRIBUTION} maxZoom={19} />
        <AttributionControl prefix={false} />
        {pins.map((p, i) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={icons[i]}
            draggable={!!p.draggable}
            keyboard={!!p.draggable}
            title={p.label}
            alt={p.label}
            eventHandlers={
              p.draggable
                ? {
                    dragend: (e) => {
                      const ll = (e.target as L.Marker).getLatLng();
                      onPinDrag?.(p.id, { lat: ll.lat, lng: ll.lng });
                    },
                  }
                : undefined
            }
          >
            {p.label && !p.draggable && <Tooltip direction="right">{p.label}</Tooltip>}
          </Marker>
        ))}
        <FitBounds pins={pins} padding={fitPadding} />
      </MapContainer>
    </div>
  );
}
