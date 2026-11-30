import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCompleteAppointment } from '@/api/appointments';
import type { Appointment, User } from '@/api/types';
import { groupLabel } from '@/lib/bloodCompat';
import { dayPhrase, formatTime } from '@/lib/format';
import { Avatar, Badge, Button, FieldRow, FormSection, Notice, Sheet, Stepper, SubmitBar, SuccessCheck, Switch } from '@/ui';

type Outcome = NonNullable<Appointment['donation']> | 'completed-only';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const unitsOf = (q: number) => `${q} ${q === 1 ? 'unit' : 'units'}`;

function Receipt({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="mt-6 w-full overflow-hidden rounded-card bg-[var(--section-cell,var(--surface))] text-left [&>*+*]:hairline-t" data-testid="outcome-receipt">
      {rows.map(([k, v]) => (
        <div key={k} className="flex min-h-[44px] items-center justify-between gap-4 px-4 py-2.5">
          <dt className="text-body text-label">{k}</dt>
          <dd className="min-w-0 truncate text-right text-body text-label-2">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function OutcomeView({ outcome, quantity, donor, name }: { outcome: Outcome; quantity: number; donor: User | undefined; name: string }) {
  const group = donor?.bloodGroup ? ` of ${groupLabel(donor.bloodGroup)}` : '';
  if (outcome === 'completed-only') {
    return (
      <div className="flex flex-col items-center py-2 text-center" data-testid="donation-outcome" data-recorded="none">
        <SuccessCheck size={72} />
        <p className="mt-5 text-title text-label">Appointment completed</p>
        <p className="mt-1 text-callout text-label-2">No donation was recorded.</p>
        <Receipt rows={[['Donor', name], ['Appointment', 'Completed'], ['Stock', 'Unchanged']]} />
      </div>
    );
  }
  if (outcome.recorded) {
    return (
      <div className="flex flex-col items-center py-2 text-center" data-testid="donation-outcome" data-recorded="true">
        <SuccessCheck size={72} />
        <p className="mt-5 text-title text-label">{outcome.stockUpdated ? 'Donation recorded · stock updated' : 'Donation recorded · stock update pending'}</p>
        <p className="mt-1 max-w-[36ch] text-callout text-label-2">
          {outcome.stockUpdated
            ? `${unitsOf(quantity)}${group} added to your stock.`
            : 'The stock service is catching up. The units are added automatically as soon as it answers.'}
        </p>
        {outcome.note && <p className="mt-3 max-w-[40ch] text-footnote text-label-2" data-testid="donation-note">{outcome.note}</p>}
        <Receipt
          rows={[
            ['Donor', name],
            ['Recorded', `${unitsOf(quantity)}${group}`],
            ['Stock', outcome.stockUpdated ? 'Updated' : 'Pending'],
          ]}
        />
      </div>
    );
  }
  return (
    <div className="py-2" data-testid="donation-outcome" data-recorded="false">
      <p className="text-title text-label">Appointment completed</p>
      <Notice tone="orange" title="Donation not recorded" className="mt-4">
        {/* The service's own words: it knows whether it refused, or was simply unavailable. */}
        {outcome.reason ?? 'The donation service gave no reason.'}
      </Notice>
      {outcome.note && <p className="mt-3 px-1 text-footnote text-label-2" data-testid="donation-note">{outcome.note}</p>}
      <Receipt rows={[['Donor', name], ['Appointment', 'Completed'], ['Donation', 'Not recorded']]} />
    </div>
  );
}

/** Complete an appointment: who, "record donation" (on by default) with the quantity, then a clear outcome. */
export function CompleteSheet({ appointment, donor, onClose }: { appointment: Appointment | null; donor: User | undefined; onClose: () => void }) {
  const complete = useCompleteAppointment();
  const [record, setRecord] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [outcome, setOutcome] = useState<Outcome>();
  const open = !!appointment;

  useEffect(() => {
    if (!open) return;
    setRecord(true);
    setQuantity(1);
    setOutcome(undefined);
    complete.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointment?.id]);

  const submit = () => {
    if (!appointment) return;
    complete.mutate(
      { id: appointment.id, recordDonation: record, quantity },
      { onSuccess: (a) => setOutcome(record ? (a.donation ?? 'completed-only') : 'completed-only') },
    );
  };

  const name = donor ? `${donor.firstName} ${donor.lastName}` : appointment ? `Donor ${appointment.donorId}` : '';
  const group = donor?.bloodGroup ? ` of ${groupLabel(donor.bloodGroup)}` : '';
  const summary = record
    ? `Records ${unitsOf(quantity)}${group} from ${name} and adds ${quantity === 1 ? 'it' : 'them'} to your stock.`
    : 'Marks the appointment completed. No donation is recorded.';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="sm"
      grouped
      dismissible={!complete.isPending}
      title={outcome ? 'Done' : 'Complete appointment'}
      hideTitle={!!outcome}
      description={!outcome && appointment ? 'Check who gave, then record the donation.' : undefined}
      footer={
        outcome ? (
          <Button size="lg" fullWidth variant="gray" onClick={onClose} data-autofocus>
            Done
          </Button>
        ) : (
          <SubmitBar tone="green" loading={complete.isPending} onClick={submit} summary={summary}>
            {record ? 'Complete and record donation' : 'Complete appointment'}
          </SubmitBar>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {outcome ? (
          <motion.div key="outcome" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <OutcomeView outcome={outcome} quantity={quantity} donor={donor} name={name} />
          </motion.div>
        ) : (
          <motion.div key="form" exit={{ opacity: 0 }}>
            <FormSection title="Donor">
              <div className="flex items-center gap-3 px-4 py-3" data-testid="complete-donor">
                <Avatar name={name} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-medium text-label">{name}</p>
                  <p className="tabular truncate text-footnote text-label-2">
                    {appointment && `${cap(dayPhrase(appointment.slotStart))}, ${formatTime(appointment.slotStart)} – ${formatTime(appointment.slotEnd)}`}
                  </p>
                  {donor?.phone && <p className="tabular truncate text-footnote text-label-2">{donor.phone}</p>}
                </div>
                {donor?.bloodGroup && <Badge group={donor.bloodGroup} />}
              </div>
            </FormSection>
            <FormSection
              title="Donation"
              footer={record ? 'Recording adds the units to your blood stock and starts the donor’s rest period before the next donation.' : 'Turn it off when the donor came but could not give, for example after the health check.'}
            >
              <FieldRow>
                <Switch
                  checked={record}
                  onChange={setRecord}
                  label="Record donation"
                  hint={record ? 'The units go into your blood stock.' : 'Only the appointment is marked completed.'}
                />
              </FieldRow>
              <AnimatePresence initial={false}>
                {record && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <FieldRow label="Quantity" hint="1 unit is one bag of about 450 ml.">
                      <Stepper label="Quantity" value={quantity} onChange={setQuantity} min={1} max={10} unit={quantity === 1 ? 'unit' : 'units'} />
                    </FieldRow>
                  </motion.div>
                )}
              </AnimatePresence>
            </FormSection>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}
