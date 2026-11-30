import { useState, type ReactNode } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { Button, MapView } from '@/ui';

export interface Position {
  lat: number;
  lng: number;
}

/** Tunis centre, used when the person has no position yet. */
export const DEFAULT_POSITION: Position = { lat: 36.8065, lng: 10.1815 };

/** "36.8065° N, 10.1815° E" */
export const formatPosition = (p: Position) =>
  `${Math.abs(p.lat).toFixed(4)}° ${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lng).toFixed(4)}° ${p.lng >= 0 ? 'E' : 'W'}`;

/** Map with a draggable pin, plus "Use my location" (browser geolocation). Problems show inline, with what to do instead. */
export function LocationPicker({
  value,
  onChange,
  height = 260,
  actions,
  fallbackHint = 'Drag the pin to where you live.',
  pinHint = 'Drag the pin to where you live. Hospitals only see how far you are from them.',
}: {
  value: Position;
  onChange: (p: Position) => void;
  height?: number;
  /** Extra buttons shown to the right of "Use my location". */
  actions?: ReactNode;
  /** What to do when the browser can't share the location. */
  fallbackHint?: string;
  /** The line under the map. */
  pinHint?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [located, setLocated] = useState(false);

  const locate = () => {
    setProblem(undefined);
    if (!('geolocation' in navigator)) {
      setProblem(`This browser can’t share your location. ${fallbackHint}`);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLocated(true);
        onChange({ lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) });
      },
      () => {
        setLocating(false);
        setProblem(`Location access was refused. ${fallbackHint}`);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div>
      <MapView
        height={height}
        pins={[{ id: 'home', lat: value.lat, lng: value.lng, label: 'Your home', color: 'blue', draggable: true }]}
        onPinDrag={(_, p) => {
          setLocated(false);
          onChange({ lat: Number(p.lat.toFixed(5)), lng: Number(p.lng.toFixed(5)) });
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="md" variant="tinted" icon={<LocateFixed size={16} />} loading={locating} onClick={locate}>
          Use my location
        </Button>
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </div>
      <p className="mt-3 flex items-center gap-1.5 px-1 text-footnote text-label" data-testid="pin-position">
        <MapPin size={14} className="shrink-0 text-[var(--blue-ink)]" aria-hidden />
        <span className="tabular">
          {located ? 'Found you at ' : 'Pin at '}
          {formatPosition(value)}
        </span>
      </p>
      {problem ? (
        <p className="mt-1.5 px-1 text-footnote text-[var(--orange-ink)]" role="alert">
          {problem}
        </p>
      ) : (
        <p className="mt-1.5 px-1 text-footnote text-label-2">{pinHint}</p>
      )}
    </div>
  );
}
