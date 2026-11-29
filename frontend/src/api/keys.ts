/** Query keys, one tree per service, so invalidation stays predictable. */
export const qk = {
  me: ['users', 'me'] as const,
  user: (id: number) => ['users', id] as const,
  users: (role?: string) => ['users', 'list', role ?? 'all'] as const,
  site: (id: number) => ['users', 'site', id] as const,
  pending: ['users', 'pending'] as const,

  request: (id: string) => ['requests', id] as const,
  urgentRequests: ['requests', 'urgent'] as const,
  siteRequests: (siteId: number) => ['requests', 'site', siteId] as const,

  alerts: (donorId: number) => ['matching', 'alerts', donorId] as const,
  match: (requestId: string) => ['matching', 'result', requestId] as const,

  appointment: (id: number) => ['appointments', id] as const,
  donorAppointments: (donorId: number) => ['appointments', 'donor', donorId] as const,
  siteAppointments: (siteId: number, date?: string) => ['appointments', 'site', siteId, date ?? 'all'] as const,
  slots: (siteId: number, date: string) => ['appointments', 'slots', siteId, date] as const,

  eligibility: (donorId: number) => ['donations', 'eligibility', donorId] as const,
  donorDonations: (donorId: number) => ['donations', 'donor', donorId] as const,
  siteDonations: (siteId: number) => ['donations', 'site', siteId] as const,
  donationStats: (siteId: number) => ['donations', 'stats', siteId] as const,

  siteStock: (siteId: number) => ['stocks', 'site', siteId] as const,
  surplus: (type?: string, bloodGroup?: string) => ['stocks', 'surplus', type ?? 'all', bloodGroup ?? 'all'] as const,

  platformHealth: ['platform', 'health'] as const,
};
