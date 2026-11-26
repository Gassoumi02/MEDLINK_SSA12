import { useCallback, useMemo, useState } from 'react';
import type { Validator } from '@/lib/validation';

/**
 * Validation timing for one text field: the error appears when the person leaves the field (or tries to
 * submit), then follows every keystroke while they correct it. The success tick shows as soon as an
 * edited value is valid ("reward early, punish late").
 */
export function useField(value: string, validate: Validator) {
  const [touched, setTouched] = useState(false);
  const [initial] = useState(value);
  const message = validate(value);
  const dirty = value !== initial;
  const touch = useCallback(() => setTouched(true), []);
  const reset = useCallback(() => setTouched(false), []);
  const props = useMemo(
    () => ({
      error: touched ? message : undefined,
      valid: !message && value.trim() !== '' && (touched || dirty),
      onBlur: touch,
    }),
    [touched, message, value, dirty, touch],
  );
  return { message, valid: !message, touched, touch, reset, props };
}

/** Marks every field touched and returns whether all are valid; focuses the first invalid input by id. */
export function touchAll(fields: Array<{ message: string | undefined; touch: () => void; id?: string }>): boolean {
  fields.forEach((f) => f.touch());
  const firstBad = fields.find((f) => f.message);
  if (firstBad?.id) document.getElementById(firstBad.id)?.focus();
  return !firstBad;
}
