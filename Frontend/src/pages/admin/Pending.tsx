import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgeCheck, Building2, Check, FileText, Mail, MapPin, Phone, UserRound } from 'lucide-react';
import { usePendingSites, useVerifySite } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { User } from '@/api/types';
import { timeAgo } from '@/lib/format';
import { rejectionReason } from '@/lib/validation';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FieldRow,
  FormSection,
  LargeTitle,
  MapView,
  Page,
  Pill,
  Sheet,
  SkeletonList,
  SubmitBar,
  TextArea,
  toast,
  touchAll,
  useField,
} from '@/ui';

const kind = (u: User) => (u.role === 'PHARMACY' ? 'Pharmacy' : 'Hospital');
const siteName = (u: User) => u.siteName ?? `${u.firstName} ${u.lastName}`;

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="mt-[3px] shrink-0 text-label-2" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-footnote text-label-2">{label}</dt>
        <dd className="break-words text-body text-label [overflow-wrap:anywhere]">{children}</dd>
      </div>
    </div>
  );
}

function SiteCard({ u, onApprove, onReject }: { u: User; onApprove: (u: User) => void; onReject: (u: User) => void }) {
  const name = siteName(u);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.18 } }}
      data-testid="pending-site"
      aria-label={name}
      className="overflow-hidden rounded-card bg-surface"
    >
      <div className="grid md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={u.role === 'PHARMACY' ? 'green' : 'blue'}>{kind(u)}</Pill>
            <span className="text-footnote text-label-2">Sent {timeAgo(u.createdAt)}</span>
          </div>
          <h2 className="mt-2 text-title text-label">{name}</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Fact icon={<FileText size={15} />} label={u.role === 'PHARMACY' ? 'Licence number' : 'Registration number'}>
              <span className="font-medium">{u.licenseNumber ?? 'Not given'}</span>
            </Fact>
            <Fact icon={<MapPin size={15} />} label="Address">
              {[u.address, u.city].filter(Boolean).join(', ') || 'Not given'}
            </Fact>
            <Fact icon={<UserRound size={15} />} label="Contact">
              {u.firstName} {u.lastName}
            </Fact>
            <Fact icon={<Phone size={15} />} label="Phone">
              {u.phone ? (
                <a className="tabular text-[var(--blue-ink)] hover:underline" href={`tel:${u.phone.replace(/\s/g, '')}`}>
                  {u.phone}
                </a>
              ) : (
                'Not given'
              )}
            </Fact>
            <Fact icon={<Mail size={15} />} label="Email">
              <a className="text-[var(--blue-ink)] hover:underline" href={`mailto:${u.email}`}>
                {u.email}
              </a>
            </Fact>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button tone="accent" icon={<Check size={16} strokeWidth={2.6} />} onClick={() => onApprove(u)} aria-label={`Approve ${name}`}>
              Approve
            </Button>
            <Button variant="destructive" onClick={() => onReject(u)} aria-label={`Reject ${name}`}>
              Reject
            </Button>
          </div>
        </div>
        <div className="min-h-[180px] p-2 md:p-2 md:pl-0">
          {u.latitude != null && u.longitude != null ? (
            <MapView
              height="100%"
              className="h-[180px] md:h-full"
              interactive={false}
              pins={[{ id: `site-${u.id}`, lat: u.latitude, lng: u.longitude, label: name, color: u.role === 'PHARMACY' ? 'green' : 'pink' }]}
            />
          ) : (
            <div className="flex h-full items-center justify-center rounded-card bg-surface-2 text-footnote text-label-2">No map position</div>
          )}
        </div>
      </div>
    </motion.li>
  );
}

function RejectSheet({ site, onClose }: { site: User | null; onClose: () => void }) {
  const verify = useVerifySite();
  const [reason, setReason] = useState('');
  const field = useField(reason, rejectionReason);
  const id = useId();
  const name = site ? siteName(site) : '';

  const close = () => {
    setReason('');
    field.reset();
    onClose();
  };
  const submit = () => {
    if (!site) return;
    if (!touchAll([{ ...field, id }])) return;
    const s = site;
    verify.mutate({ id: s.id, decision: 'reject', reason: reason.trim() }, { onSuccess: () => toast.success('Rejected') });
    close();
  };

  return (
    <Sheet
      open={!!site}
      onClose={close}
      title={`Reject ${name}?`}
      description={`The ${site ? kind(site).toLowerCase() : 'site'} sees this reason on its screen and can contact MediLink to fix it.`}
      grouped
      footer={
        <SubmitBar
          variant="destructive"
          reason={field.message ? 'Write why, at least 10 characters, to reject.' : undefined}
          summary={field.message ? undefined : `Rejects ${name}. Their account stays closed.`}
          onClick={submit}
        >
          Reject registration
        </SubmitBar>
      }
    >
      <FormSection title="Reason" as="h3" footer="Say which detail didn’t match, so they know what to correct.">
        <FieldRow>
          <TextArea
            id={id}
            label="Reason for the site"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            maxLength={500}
            showCount
            placeholder="The registration number isn’t in the Ministry of Health register."
            {...field.props}
          />
        </FieldRow>
      </FormSection>
    </Sheet>
  );
}

/** Admin: hospitals and pharmacies waiting for verification. Approve (confirmed) or reject (with a reason). */
export function AdminPending() {
  const pending = usePendingSites();
  const verify = useVerifySite();
  const [approving, setApproving] = useState<User | null>(null);
  const [rejecting, setRejecting] = useState<User | null>(null);
  const list = [...(pending.data ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const approve = () => {
    if (!approving) return;
    const u = approving;
    setApproving(null);
    verify.mutate({ id: u.id, decision: 'approve' }, { onSuccess: () => toast.success(`${kind(u)} approved`) });
  };

  const count = pending.data?.length ?? 0;

  return (
    <Page title="Pending sites">
      <LargeTitle
        title="Pending sites"
        subtitle={
          pending.data
            ? count === 0
              ? 'Nothing to verify'
              : `${count} ${count === 1 ? 'registration' : 'registrations'} to verify, oldest first`
            : 'Hospitals and pharmacies waiting for verification'
        }
      />

      {pending.isLoading ? (
        <SkeletonList rows={3} label="Loading pending sites" />
      ) : pending.isError ? (
        <ErrorState message={errorText(pending.error)} onRetry={() => pending.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<BadgeCheck size={24} />}
          title="No site waiting"
          message="New hospital and pharmacy registrations appear here. Check each licence number against the official register before you approve."
        />
      ) : (
        <>
          <p className="mb-4 flex items-start gap-2 px-1 text-footnote text-label-2">
            <Building2 size={14} className="mt-[2px] shrink-0" aria-hidden />
            Check the number against the Ministry of Health register for hospitals, or the Order of Pharmacists for pharmacies, then call the contact if anything is unclear.
          </p>
          <ul aria-label="Pending sites" className="space-y-4">
            <AnimatePresence initial={false}>
              {list.map((u) => (
                <SiteCard key={u.id} u={u} onApprove={setApproving} onReject={setRejecting} />
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}

      <ConfirmDialog
        open={!!approving}
        title={approving ? `Approve ${siteName(approving)}?` : 'Approve?'}
        message={
          approving
            ? `It becomes an active ${kind(approving).toLowerCase()}: it gets the ${kind(approving).toLowerCase()} role and can ${
                approving.role === 'PHARMACY' ? 'declare stock and surplus' : 'publish blood needs to donors'
              }.`
            : undefined
        }
        confirmLabel="Approve"
        cancelLabel="Cancel"
        onConfirm={approve}
        onCancel={() => setApproving(null)}
      />
      <RejectSheet site={rejecting} onClose={() => setRejecting(null)} />
    </Page>
  );
}
