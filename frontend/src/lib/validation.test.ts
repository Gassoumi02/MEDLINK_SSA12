import { describe, expect, it } from 'vitest';
import { PHONE_ERROR, cityName, normalizeTunisianPhone, personName, required, tunisianPhone, wholeNumber } from './validation';

describe('Tunisian phone', () => {
  it.each([
    ['+216 20 123 456', '+216 20 123 456'],
    ['20123456', '+216 20 123 456'],
    ['0021698765432', '+216 98 765 432'],
    ['+216-71.000.000', '+216 71 000 000'],
    ['(+216) 55 555 555', '+216 55 555 555'],
  ])('accepts %s as %s', (raw, out) => {
    expect(normalizeTunisianPhone(raw)).toBe(out);
    expect(tunisianPhone(raw)).toBeUndefined();
  });

  it.each(['2012345', '201234567', '+33 6 12 34 56 78', '10 123 456', 'abc', '+216 20 12'])('rejects %s and says how to fix it', (raw) => {
    expect(normalizeTunisianPhone(raw)).toBeNull();
    expect(tunisianPhone(raw)).toBe('Enter a phone number like +216 20 123 456');
  });

  it('is optional', () => {
    expect(tunisianPhone('')).toBeUndefined();
    expect(tunisianPhone('   ')).toBeUndefined();
    expect(PHONE_ERROR).toBe('Enter a phone number like +216 20 123 456');
  });
});

describe('inline validation messages', () => {
  it('names', () => {
    const first = personName('first name');
    expect(first('')).toBe('Enter your first name');
    expect(first('A')).toBe('Enter your full first name, at least 2 letters');
    expect(first('Am1ra')).toBe('Use letters only in your first name');
    expect(first('Amira')).toBeUndefined();
    expect(first('Lé-Anne')).toBeUndefined();
    expect(personName('last name')('  ')).toBe('Enter your last name');
  });

  it('city', () => {
    expect(cityName('')).toBeUndefined();
    expect(cityName('Ben Arous')).toBeUndefined();
    expect(cityName('Radès')).toBeUndefined();
    expect(cityName('1001')).toBe('Use letters only for the city, like Ariana');
  });

  it('quantities', () => {
    const q = wholeNumber(1, 9999);
    expect(q('')).toBe('Enter the quantity, from 1 to 9999');
    expect(q('2.5')).toBe('Enter a whole number for the quantity, like 12');
    expect(q('0')).toBe('Enter 1 or more');
    expect(q('10000')).toBe('Enter 9999 or less, or declare the rest separately');
    expect(q('30')).toBeUndefined();
  });

  it('required', () => {
    expect(required('Enter the medicine name.')('')).toBe('Enter the medicine name.');
    expect(required('Enter the medicine name.')('Ibuprofen')).toBeUndefined();
  });
});
