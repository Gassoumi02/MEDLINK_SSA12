/** Tunisian towns with their centre, for the city fallback when the browser can't share a location. */
export const CITIES: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Tunis', lat: 36.8065, lng: 10.1815 },
  { name: 'Ariana', lat: 36.8625, lng: 10.1956 },
  { name: 'Ben Arous', lat: 36.7531, lng: 10.2189 },
  { name: 'Manouba', lat: 36.8101, lng: 10.0956 },
  { name: 'La Marsa', lat: 36.8782, lng: 10.3247 },
  { name: 'Le Bardo', lat: 36.8092, lng: 10.1406 },
  { name: 'Radès', lat: 36.7681, lng: 10.2753 },
  { name: 'Nabeul', lat: 36.4561, lng: 10.7376 },
  { name: 'Hammamet', lat: 36.4, lng: 10.6167 },
  { name: 'Bizerte', lat: 37.2744, lng: 9.8739 },
  { name: 'Zaghouan', lat: 36.4029, lng: 10.1429 },
  { name: 'Béja', lat: 36.7256, lng: 9.1817 },
  { name: 'Jendouba', lat: 36.5011, lng: 8.7802 },
  { name: 'Le Kef', lat: 36.1742, lng: 8.7049 },
  { name: 'Siliana', lat: 36.0849, lng: 9.3708 },
  { name: 'Sousse', lat: 35.8256, lng: 10.6084 },
  { name: 'Monastir', lat: 35.7643, lng: 10.8113 },
  { name: 'Mahdia', lat: 35.5047, lng: 11.0622 },
  { name: 'Kairouan', lat: 35.6781, lng: 10.0963 },
  { name: 'Kasserine', lat: 35.1676, lng: 8.8365 },
  { name: 'Sidi Bouzid', lat: 35.0382, lng: 9.4849 },
  { name: 'Sfax', lat: 34.7406, lng: 10.7603 },
  { name: 'Gafsa', lat: 34.425, lng: 8.7842 },
  { name: 'Tozeur', lat: 33.9197, lng: 8.1335 },
  { name: 'Kébili', lat: 33.7044, lng: 8.969 },
  { name: 'Gabès', lat: 33.8815, lng: 10.0982 },
  { name: 'Médenine', lat: 33.3549, lng: 10.5055 },
  { name: 'Djerba', lat: 33.8076, lng: 10.8451 },
  { name: 'Tataouine', lat: 32.9297, lng: 10.4518 },
];

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

/** The known town a typed name refers to ("sousse", "Rades", "le  kef"), if any. */
export function findCity(name: string) {
  const key = fold(name);
  if (!key) return undefined;
  return CITIES.find((c) => fold(c.name) === key);
}
