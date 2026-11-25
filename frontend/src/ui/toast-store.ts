/** Tiny global toast store, usable from anywhere (React Query caches, event handlers, tests). */
export type ToastKind = 'error' | 'success' | 'info';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  duration: number;
}

type Listener = (toasts: ToastItem[]) => void;

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

const emit = () => listeners.forEach((l) => l(items));

function dismiss(id: number) {
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.delete(id);
  items = items.filter((i) => i.id !== id);
  emit();
}

function show(kind: ToastKind, message: string, duration = 4000) {
  // The same message twice in a row only refreshes the timer.
  const existing = items.find((i) => i.message === message && i.kind === kind);
  if (existing) {
    const t = timers.get(existing.id);
    if (t) clearTimeout(t);
    timers.set(existing.id, setTimeout(() => dismiss(existing.id), duration));
    return existing.id;
  }
  const id = nextId++;
  items = [...items.slice(-2), { id, kind, message, duration }];
  timers.set(id, setTimeout(() => dismiss(id), duration));
  emit();
  return id;
}

export const toast = {
  error: (message: string, duration?: number) => show('error', message, duration),
  success: (message: string, duration?: number) => show('success', message, duration),
  info: (message: string, duration?: number) => show('info', message, duration),
  dismiss,
  /** Test helper. */
  clear: () => {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    items = [];
    emit();
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    listener(items);
    return () => {
      listeners.delete(listener);
    };
  },
};
