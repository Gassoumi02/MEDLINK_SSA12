import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCompleteAppointment } from '@/api/appointments';
import type { Appointment, User } from '@/api/types';
import { formatTime } from '@/lib/format';
import { Badge, Button, Notice, Sheet, Stepper, SuccessCheck, Switch } from '@/ui';

type Outcome = NonNullable<Appointment['donation']> | 'completed-only';

function OutcomeView({ outcome, quantity, donor }: { outcome: Outcome; quantity: number; donor: User | undefined }) {
  const units = `${quantity} ${quantity === 1 ? 'unit' : 'units'}`;
  if (outcome === 'completed-only') {
    return (
      <div className="flex flex-col items-center py-4 text-center" data-testid="donation-outcome" data-recorded="none">
        <SuccessCheck />
        <p className="mt-5 text-title text-label">Appointment completed</p>
        <p className="mt-1 text-callout text-label-2">No donation was recorded.</p>
      </div>
    );
  }
  if (outcome.recorded) {
    return (
      <div className="flex flex-col items-center py-4 text-center" data-testid="donation-outcome" data-recorded="true">
        <SuccessCheck />
        <p className="mt-5 text-title text-label">{outcome.stockUpdated ? 'Donation recorded · stock updated' : 'Donation recorded · stock update pending'}</p>
        <p className="mt-1 max-w-[36ch] text-callout text-label-2">
          {outcome.stockUpdated
            ? `${units}${donor?.bloodGroup ? ` of ${donor.bloodGroup.replace('-', '−')}` : ''} added to your stock.`
            : 'The stock service is catching up. The units are added automatically as soon as it answers.'}
        </p>
        {outcome.note && <p className="mt-3 max-w-[40ch] text-footnote text-label-2" data-testid="donation-note">{outcome.note}</p>}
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
    </div>
  );
}

/** Complete an appointment: quantity + "record donation" (on by default), then the donation outcome. */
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
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="sm"
      dismissible={!complete.isPending}
      title={outcome ? 'Done' : 'Complete appointment'}
      hideTitle={!!outcome}
      description={!outcome && appointment ? `${name}, ${formatTime(appointment.slotStart)}` : undefined}
      footer={
        outcome ? (
          <Button size="lg" fullWidth variant="gray" onClick={onClose} data-autofocus>
            Done
          </Button>
        ) : (
          <Button size="lg" fullWidth tone="green" loading={complete.isPending} onClick={submit}>
            {record ? 'Complete and record donation' : 'Complete appointment'}
          </Button>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {outcome ? (
          <motion.div key="outcome" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <OutcomeView outcome={outcome} quantity={quantity} donor={donor} />
          </motion.div>
        ) : (
          <motion.div key="form" exit={{ opacity: 0 }} className="overflow-hidden rounded-card bg-surface-2">
            <Switch
              className="px-4 py-3.5"
              checked={record}
              onChange={setRecord}
              label="Record donation"
              hint={record ? 'Adds the units to your blood stock.' : 'Only the appointment is marked completed.'}
            />
            <AnimatePresence initial={false}>
              {record && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 hairline-t">
                    <span className="flex items-center gap-2 text-body text-label">
                      Quantity {donor?.bloodGroup && <Badge group={donor.bloodGroup} size="sm" />}
                    </span>
                    <Stepper label="Quantity" value={quantity} onChange={setQuantity} min={1} max={10} unit={quantity === 1 ? 'unit' : 'units'} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}
