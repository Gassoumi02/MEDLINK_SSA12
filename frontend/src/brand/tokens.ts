/**
 * First-impression tokens (DESIGN-FIRST-IMPRESSION.md). These screens are always plum, whatever the app theme,
 * so they are fixed values rather than theme variables. Shared by the welcome page and the pulse map engine.
 */
export const brand = {
  venous: '#2A0714',
  venous2: '#3E0B1E',
  arterial: '#D3003F',
  arterialGlow: '#FF375F',
  oxygen: '#0A84FF',
  oxygenLight: '#64D2FF',
  onPlum: '#FFF4F6',
  onPlum2: 'rgba(255,240,243,.74)',
  focusOnPlum: '0 0 0 4px rgba(255,55,95,.35)',
} as const;
