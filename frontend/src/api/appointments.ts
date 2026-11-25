import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { http } from './http';
import { qk } from './keys';
import type { Appointment, AppointmentInput, Slot } from './types';

export const appointmentsApi = {
  book: (body: AppointmentInput) => http.post<Appointment>('/api/appointments', body),
  get: (id: number) => http.get<Appointment>(`/api/appointments/${id}`),
  byDonor: (donorId: number) => http.get<Appointment[]>(`/api/appointments/donor/${donorId}`),
  bySite: (siteId: number, date?: string) => http.get<Appointment[]>(`/api/appointments/site/${siteId}`, { date }),
  slots: (siteId: number, date: string) => http.get<Slot[]>(`/api/appointments/site/${siteId}/slots`, { date }),
  cancel: (id: number) => http.patch<Appointment>(`/api/appointments/${id}/cancel`),
  complete: (id: number, body?: { recordDonation: boolean; quantity?: number }) =>
    http.patch<Appointment>(`/api/appointments/${id}/complete`, body),
  noShow: (id: number) => http.patch<Appointment>(`/api/appointments/${id}/no-show`),
};

export const useDonorAppointments = (donorId: number | undefined) =>
  useQuery({
    queryKey: qk.donorAppointments(donorId ?? 0),
    queryFn: () => appointmentsApi.byDonor(donorId!),
    enabled: donorId != null,
  });

export const useSiteAppointments = (siteId: number | undefined, date?: string) =>
  useQuery({
    queryKey: qk.siteAppointments(siteId ?? 0, date),
    queryFn: () => appointmentsApi.bySite(siteId!, date),
    enabled: siteId != null,
  });

export const useSlots = (siteId: number | undefined, date: string | undefined) =>
  useQuery({
    queryKey: qk.slots(siteId ?? 0, date ?? ''),
    queryFn: () => appointmentsApi.slots(siteId!, date!),
    enabled: siteId != null && !!date,
  });

const invalidateAppointments = (qc: QueryClient) => qc.invalidateQueries({ queryKey: ['appointments'] });

export function useBookAppointment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: appointmentsApi.book, onSuccess: () => invalidateAppointments(qc) });
}

export function useCancelAppointment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: appointmentsApi.cancel, onSuccess: () => invalidateAppointments(qc) });
}

/** Hospital: completes the appointment and, by default, records the donation (which updates the stock). */
export function useCompleteAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, recordDonation = true, quantity = 1 }: { id: number; recordDonation?: boolean; quantity?: number }) =>
      appointmentsApi.complete(id, { recordDonation, quantity }),
    onSuccess: () => {
      invalidateAppointments(qc);
      qc.invalidateQueries({ queryKey: ['donations'] });
      qc.invalidateQueries({ queryKey: ['stocks'] });
    },
  });
}

export function useNoShowAppointment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: appointmentsApi.noShow, onSuccess: () => invalidateAppointments(qc) });
}
