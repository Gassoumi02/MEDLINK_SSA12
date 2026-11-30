import { lazy, Suspense } from 'react';
import { Skeleton } from './Skeleton';
import { cn } from './cn';

export interface MapPin {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  /** Token colour. Defaults to pink (hospital / blood). */
  color?: 'pink' | 'red' | 'blue' | 'green' | 'orange' | 'indigo';
  /** `pin` = teardrop with a blood drop (sites), `dot` = pulsing dot (people). */
  kind?: 'pin' | 'dot';
  draggable?: boolean;
}

export interface MapViewProps {
  pins: MapPin[];
  height?: number | string;
  className?: string;
  interactive?: boolean;
  /** Padding in px used when fitting all pins in view. */
  fitPadding?: number;
  onPinDrag?: (id: string, pos: { lat: number; lng: number }) => void;
  center?: [number, number];
  zoom?: number;
}

const Impl = lazy(() => import('./MapViewImpl'));

/**
 * Map view (react-leaflet, OpenStreetMap tiles), loaded lazily so Leaflet stays out of the first bundle.
 * Fits all pins. The default OSM tiles are calmed per theme with a CSS filter on the tile pane only,
 * so markers keep their colour. `MAP_TILES_LIGHT` / `MAP_TILES_DARK` (runtime) or `VITE_MAP_TILES_*` swap the provider.
 */
export function MapView(props: MapViewProps) {
  const cls = cn('relative isolate overflow-hidden rounded-card bg-surface-2', props.className);
  return (
    <Suspense
      fallback={
        <div className={cls} style={{ height: props.height ?? 240 }}>
          <Skeleton className="h-full w-full" rounded="rounded-none" />
        </div>
      }
    >
      <Impl {...props} className={cls} />
    </Suspense>
  );
}
