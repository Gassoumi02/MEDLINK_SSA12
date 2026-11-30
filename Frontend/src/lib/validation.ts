/**
 * Field rules shared by the forms. Each validator returns the message to show, or undefined when the
 * value is fine. Messages say how to fix the value, not only that it is wrong.
 */
export type Validator = (value: string) => string | undefined;

export const PHONE_EXAMPLE = '+216 20 123 456';
export const PHONE_ERROR = `Enter a phone number like ${PHONE_EXAMPLE}`;

/**
 * A Tunisian number: 8 digits starting 2–9, with or without +216 / 00216, spaces, dots or dashes.
 * Returns it written the usual way ("+216 20 123 456"), or null when it isn't one.
 */
export function normalizeTunisianPhone(raw: string): string | null {
  const compact = raw.replace(/[\s.\-()]/g, '');
  const m = /^(?:\+216|00216)?([2-9]\d{7})$/.exec(compact);
  if (!m) return null;
  const d = m[1]!;
  return `+216 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
}

/** Optional: empty is fine, anything typed must be a Tunisian number. */
export const tunisianPhone: Validator = (v) => (v.trim() === '' || normalizeTunisianPhone(v) ? undefined : PHONE_ERROR);

/** A first or last name: required, at least 2 letters, no digits. */
export const personName =
  (what: 'first name' | 'last name'): Validator =>
  (v) => {
    const t = v.trim();
    if (!t) return `Enter your ${what}`;
    if (/\d/.test(t)) return `Use letters only in your ${what}`;
    if (t.replace(/[^\p{L}]/gu, '').length < 2) return `Enter your full ${what}, at least 2 letters`;
    return undefined;
  };

/** Optional place name: letters, spaces, apostrophes and dashes. */
export const cityName: Validator = (v) =>
  v.trim() === '' || /^[\p{L}][\p{L}\s'’.-]*$/u.test(v.trim()) ? undefined : 'Use letters only for the city, like Ariana';

/** A whole number within bounds, e.g. a quantity. */
export const wholeNumber =
  (min: number, max: number, what = 'quantity'): Validator =>
  (v) => {
    const t = v.trim();
    if (!t) return `Enter the ${what}, from ${min} to ${max}`;
    const n = Number(t);
    if (!Number.isInteger(n)) return `Enter a whole number for the ${what}, like 12`;
    if (n < min) return `Enter ${min} or more`;
    if (n > max) return `Enter ${max} or less, or declare the rest separately`;
    return undefined;
  };

export const required =
  (message: string): Validator =>
  (v) => (v.trim() ? undefined : message);

/** Hospital or pharmacy name, as on its official papers. */
export const organisationName =
  (what: 'hospital' | 'pharmacy'): Validator =>
  (v) => {
    const t = v.trim();
    if (!t) return `Enter the ${what}’s official name`;
    if (t.replace(/[^\p{L}]/gu, '').length < 3) return `Enter the full name, like ${what === 'hospital' ? 'Hôpital Charles Nicolle' : 'Pharmacie Ennasr'}`;
    if (t.length > 120) return 'Keep the name under 120 characters';
    return undefined;
  };

/** Official registration or licence number: 4 to 30 letters, digits, spaces, dashes, dots or slashes, with at least one digit. */
export const licenceNumber: Validator = (v) => {
  const t = v.trim();
  if (!t) return 'Enter the registration or licence number from your official papers';
  if (!/^[\p{L}\d][\p{L}\d .\-/]{3,29}$/u.test(t)) return 'Use 4 to 30 letters, digits, dashes or slashes, like MS-2019-0412';
  if (!/\d/.test(t)) return 'The number needs at least one digit, like MS-2019-0412';
  return undefined;
};

/** A street address: required, at least a few characters. */
export const streetAddress: Validator = (v) => {
  const t = v.trim();
  if (!t) return 'Enter the street address, like 1 Boulevard du 9 Avril';
  if (t.length < 5) return 'Add the street and number, like 1 Boulevard du 9 Avril';
  return undefined;
};

/** A required Tunisian phone number (sites must be reachable). */
export const requiredTunisianPhone: Validator = (v) => (v.trim() === '' ? `Enter a phone number the MediLink team can call, like ${PHONE_EXAMPLE}` : tunisianPhone(v));

/** Why an admin rejects a registration: the site reads it, so it must say what to fix. */
export const rejectionReason: Validator = (v) => {
  const t = v.trim();
  if (!t) return 'Say why, so the site knows what to fix';
  if (t.length < 10) return 'Add a little more detail, at least 10 characters';
  return undefined;
};
