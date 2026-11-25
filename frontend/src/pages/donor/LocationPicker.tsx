import { useState, type ReactNode } from 'react';
import { LocateFixed } from 'lucide-react';
import { Button, MapView, toast } from '@/ui';

export interface Position {
  lat: number;
  lng: number;
}

/** Tunis centre, used when the person has no position yet. */
export const DEFAULT_POSITION: Position = { lat: 36.8065, lng: 10.1815 };

/** Map with a draggable pin, plus "Use my location" (browser geolocation). */
export function LocationPicker({
  value,
  onChange,
  height = 260,
  actions,
}: {
  value: Position;
  onChange: (p: Position) => void;
  height?: number;
  /** Extra buttons shown to the right of "Use my location". */
  actions?: ReactNode;
}) {
  const [locating, setLocating] = useState(false);

  const locate = () => {
    if (!('geolocation' in navigator)) {
      toast.error('This browser can’t share your location. Drag the pin instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({ lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) });
      },
      () => {
        setLocating(false);
        toast.error('Location access was refused. Drag the pin to your home instead.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div>
      <MapView
        height={height}
        pins={[{ id: 'home', lat: value.lat, lng: value.lng, label: 'Your home', color: 'blue', draggable: true }]}
        onPinDrag={(_, p) => onChange({ lat: Number(p.lat.toFixed(5)), lng: Number(p.lng.toFixed(5)) })}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="md" variant="tinted" icon={<LocateFixed size={16} />} loading={locating} onClick={locate}>
          Use my location
        </Button>
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </div>
      <p className="mt-3 px-1 text-footnote text-label-2">Drag the pin to where you live. Hospitals only see how far you are from them.</p>
    </div>
  );
}
