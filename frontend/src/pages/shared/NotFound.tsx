import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { BrandMark } from '@/ui';

/** 404: outside any role shell, so it brings its own brand header, landmark and h1. */
export function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · MediLink';
  }, []);
  return (
    <div className="min-h-dvh bg-bg">
      <header className="material hairline-b sticky top-0 z-10 flex h-14 items-center px-4 sm:px-8">
        <Link to="/" aria-label="MediLink home" className="rounded-control">
          <BrandMark />
        </Link>
      </header>
      <main className="mx-auto flex max-w-md flex-col items-center px-4 pt-20 text-center sm:pt-28">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-fill text-label-2" aria-hidden>
          <Compass size={26} />
        </span>
        <h1 className="text-title text-label">This page doesn’t exist</h1>
        <p className="mt-1.5 text-callout text-label-2">The link may be old or mistyped.</p>
        <Link
          to="/"
          className="mt-6 inline-flex h-11 items-center rounded-control px-5 text-[15px] font-semibold text-white transition-[filter] duration-150 hover:brightness-110 active:brightness-95"
          style={{ background: 'var(--blue-fill)' }}
        >
          Go to my home
        </Link>
      </main>
    </div>
  );
}
