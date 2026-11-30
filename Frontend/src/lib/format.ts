import { addDays, differenceInCalendarDays, format, formatDistanceToNowStrict, isToday, isTomorrow, parseISO } from 'date-fns';

/** "yyyy-MM-dd" for a local Date. */
export const toLocalDate = (d: Date) => format(d, 'yyyy-MM-dd');

/** The next `count` days starting today, as "yyyy-MM-dd". */
export const nextDays = (count = 7, from = new Date()) => Array.from({ length: count }, (_, i) => toLocalDate(addDays(from, i)));

/**
 * Appointment times are Africa/Tunis wall-clock strings without an offset ("2026-11-24T08:00:00").
 * parseISO reads them as local time, and we format them back the same way, so the clock time shown is
 * exactly the one the service sent.
 */
export const parseLocal = (s: string) => parseISO(s);

export const formatTime = (localDateTime: string) => format(parseLocal(localDateTime), 'HH:mm');

export function formatDayLong(dateOrString: Date | string) {
  const d = typeof dateOrString === 'string' ? parseLocal(dateOrString) : dateOrString;
  if (isToday(d)) return 'Today';
  if (isTomorrow(d)) return 'Tomorrow';
  return format(d, 'EEEE d MMMM');
}

export const formatDate = (dateOrString: Date | string, pattern = 'd MMM yyyy') =>
  format(typeof dateOrString === 'string' ? parseLocal(dateOrString) : dateOrString, pattern);

/** "4 min ago", "2 h ago", "Yesterday", "3 Nov". */
export function timeAgo(instant: string, now = new Date()) {
  const d = parseISO(instant);
  const mins = (now.getTime() - d.getTime()) / 60000;
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${Math.floor(mins)} min ago`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)} h ago`;
  const days = differenceInCalendarDays(now, d);
  if (days === 1) return 'Yesterday';
  if (days < 7) return formatDistanceToNowStrict(d, { addSuffix: true });
  return format(d, 'd MMM');
}

export const formatKm = (km: number) => (km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);

export const daysUntil = (localDate: string, now = new Date()) => differenceInCalendarDays(parseLocal(localDate), now);

/** For running text: "today", "tomorrow", "Thu 26 Nov". */
export function dayPhrase(dateOrString: Date | string) {
  const d = typeof dateOrString === 'string' ? parseLocal(dateOrString) : dateOrString;
  if (isToday(d)) return 'today';
  if (isTomorrow(d)) return 'tomorrow';
  return format(d, 'EEE d MMM');
}
