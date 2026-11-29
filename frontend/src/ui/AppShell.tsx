import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, Menu, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { BrandMark } from './Brand';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { cn } from './cn';
import { spring } from './motion';
import { useTheme, type ThemePreference } from './theme';
import { useIsDesktop, useMediaQuery } from './useMediaQuery';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Match the path exactly (for index routes). */
  end?: boolean;
  /** Small count bubble, e.g. unread alerts. */
  badge?: number;
}

export interface ShellUser {
  name: string;
  detail?: string;
  roleLabel?: string;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?';

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: 'linear-gradient(180deg, color-mix(in srgb, var(--label-2) 80%, white), var(--label-2))',
      }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/** Light / Dark / Auto, persisted in localStorage (guarded by try/catch). */
export function ThemeToggle({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme();
  return (
    <SegmentedControl<ThemePreference>
      ariaLabel="Appearance"
      size="sm"
      className={cn('w-full', className)}
      value={preference}
      onChange={setPreference}
      segments={[
        { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun size={14} />Light</span> },
        { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon size={14} />Dark</span> },
        { value: 'auto', label: <span className="inline-flex items-center gap-1.5"><Monitor size={14} />Auto</span> },
      ]}
    />
  );
}

function UserMenuPanel({ user, onLogout }: { user: ShellUser; onLogout: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Avatar name={user.name} size={44} />
        <div className="min-w-0">
          <p className="truncate text-headline text-label">{user.name}</p>
          {user.detail && <p className="truncate text-footnote text-label-2">{user.detail}</p>}
        </div>
      </div>
      <div>
        <p className="mb-1.5 px-1 text-footnote font-medium text-label-2">Appearance</p>
        <ThemeToggle />
      </div>
      <Button variant="destructive" fullWidth icon={<LogOut size={16} />} onClick={onLogout}>
        Sign out
      </Button>
    </div>
  );
}

function SidebarNav({ nav, onNavigate }: { nav: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {nav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group relative flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 text-[14px] font-medium transition-colors duration-150',
              isActive ? 'text-label' : 'text-label hover:bg-[var(--fill)]',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span layoutId="sidebar-active" transition={spring} className="absolute inset-0 rounded-[8px] bg-[var(--fill-strong)]" />
              )}
              <item.icon size={18} strokeWidth={2} className="relative" style={{ color: isActive ? 'var(--accent)' : 'var(--blue)' }} aria-hidden />
              <span className="relative flex-1">{item.label}</span>
              {!!item.badge && (
                <span className="tabular relative rounded-full bg-[var(--accent-fill)] px-1.5 text-[11px] font-semibold leading-[18px] text-white">{item.badge}</span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function Sidebar({ nav, user, onLogout, onNavigate }: { nav: NavItem[]; user: ShellUser; onLogout: () => void; onNavigate?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <div className="flex h-full flex-col px-3 pb-3 pt-5">
      <div className="mb-6 px-2.5">
        <BrandMark />
        {user.roleLabel && <p className="mt-0.5 pl-[30px] text-caption text-label-2">{user.roleLabel}</p>}
      </div>
      <SidebarNav nav={nav} onNavigate={onNavigate} />
      <div ref={ref} className="relative mt-auto">
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, transition: { duration: 0.12 } }}
              transition={spring}
              role="dialog"
              aria-label="Account"
              className="absolute bottom-full left-0 right-0 mb-2 rounded-[16px] bg-surface p-4 shadow-float"
            >
              <UserMenuPanel user={user} onLogout={onLogout} />
            </motion.div>
          )}
        </AnimatePresence>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
          className="flex w-full items-center gap-2.5 rounded-[10px] p-2 text-left transition-colors hover:bg-[var(--fill)]"
        >
          <Avatar name={user.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold text-label">{user.name}</span>
            {user.detail && <span className="block truncate text-caption text-label-2">{user.detail}</span>}
          </span>
        </button>
      </div>
    </div>
  );
}

function TabBar({ nav }: { nav: NavItem[] }) {
  return (
    <nav aria-label="Main" className="material hairline-t safe-bottom fixed inset-x-0 bottom-0 z-40 sm:hidden">
      <div className="flex h-[50px] items-stretch">
        {nav.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn('relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium', isActive ? 'text-[var(--accent-ink)]' : 'text-label-2')
            }
          >
            {({ isActive }) => (
              <>
                <motion.span animate={{ scale: isActive ? 1.06 : 1 }} transition={spring} className="relative">
                  <item.icon size={24} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden />
                  {!!item.badge && (
                    <span className="tabular absolute -right-2 -top-1 min-w-[16px] rounded-full bg-[var(--red-fill)] px-1 text-center text-[10px] font-semibold leading-4 text-white">
                      {item.badge}
                    </span>
                  )}
                </motion.span>
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/**
 * The app frame: translucent 260 px sidebar on desktop, collapsible drawer on tablet,
 * iOS tab bar + compact top bar on phone. The user menu holds the theme toggle and sign out.
 */
export function AppShell({ nav, user, onLogout, children }: { nav: NavItem[]; user: ShellUser; onLogout: () => void; children: ReactNode }) {
  const desktop = useIsDesktop();
  const phone = !useMediaQuery('(min-width: 640px)');
  const [drawer, setDrawer] = useState(false);
  const [accountSheet, setAccountSheet] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="min-h-dvh">
      {desktop && (
        <aside className="material hairline-r fixed inset-y-0 left-0 z-30 w-[260px]">
          <Sidebar nav={nav} user={user} onLogout={onLogout} />
        </aside>
      )}

      {!desktop && (
        <header className="material hairline-b sticky top-0 z-30 flex h-[52px] items-center gap-2 px-4">
          {!phone && (
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawer(true)}
              className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-full text-[var(--blue-ink)] hover:bg-[var(--fill)]"
            >
              <Menu size={22} />
            </button>
          )}
          <BrandMark />
          <button
            type="button"
            aria-label="Account and appearance"
            onClick={() => setAccountSheet(true)}
            className="ml-auto rounded-full transition-opacity hover:opacity-80"
          >
            <Avatar name={user.name} size={30} />
          </button>
        </header>
      )}

      <AnimatePresence>
        {!desktop && drawer && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-[var(--scrim)]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawer(false)}
              aria-hidden
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={spring}
              className="fixed inset-y-0 left-0 z-50 w-[260px] bg-surface shadow-float"
            >
              <Sidebar nav={nav} user={user} onLogout={onLogout} onNavigate={() => setDrawer(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className={cn('relative', desktop && 'pl-[260px]')}>
        <div className="mx-auto w-full max-w-content px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pb-16 lg:px-10 lg:pt-8">
          {children}
        </div>
      </main>

      {phone && <TabBar nav={nav} />}

      <Sheet open={accountSheet} onClose={() => setAccountSheet(false)} title="Account" size="sm">
        <UserMenuPanel user={user} onLogout={onLogout} />
      </Sheet>
    </div>
  );
}
