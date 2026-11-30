import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Search, UserX, X } from 'lucide-react';
import { useDeactivateUser, useUsers } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { Role, User } from '@/api/types';
import { formatDate } from '@/lib/format';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LargeTitle,
  Page,
  Pill,
  SegmentedControl,
  SkeletonList,
  itemVariants,
  listVariants,
  toast,
} from '@/ui';
import { useSiteMe } from '../shared/useSiteMe';

type RoleFilter = 'ALL' | Role;

/** Rows shown at first, and added by each "Show more". */
const PAGE = 25;

const roleMeta: Record<Role, { label: string; tone: 'red' | 'blue' | 'green' | 'indigo' }> = {
  DONOR: { label: 'Donor', tone: 'red' },
  HOSPITAL: { label: 'Hospital', tone: 'blue' },
  PHARMACY: { label: 'Pharmacy', tone: 'green' },
  ADMIN: { label: 'Admin', tone: 'indigo' },
};

const ROLE_FILTERS: Array<{ value: RoleFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'DONOR', label: 'Donors' },
  { value: 'HOSPITAL', label: 'Hospitals' },
  { value: 'PHARMACY', label: 'Pharmacies' },
  { value: 'ADMIN', label: 'Admins' },
];

const displayName = (u: User) => u.siteName ?? `${u.firstName} ${u.lastName}`;

function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full sm:max-w-[320px]">
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-label-2" aria-hidden />
      <input
        type="search"
        aria-label="Search users"
        placeholder="Search users"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-[10px] bg-fill pl-9 pr-9 text-body text-label placeholder:text-label-2 focus:shadow-focus [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--label-3)] text-[var(--surface)]"
        >
          <X size={12} strokeWidth={3} />
        </button>
      )}
    </div>
  );
}

function Detail({ u }: { u: User }) {
  if (u.role === 'DONOR' && u.bloodGroup) return <Badge group={u.bloodGroup} size="sm" />;
  if (u.siteName) return <span className="truncate text-label-2">{`${u.firstName} ${u.lastName}`}</span>;
  return <span className="text-label-3">—</span>;
}

function UserRowPhone({ u, isMe, onDeactivate }: { u: User; isMe: boolean; onDeactivate: (u: User) => void }) {
  return (
    <motion.li variants={itemVariants} data-testid="user-row" className="flex items-center gap-3 px-4 py-3 [&:not(:last-child)]:hairline-b">
      <Avatar name={displayName(u)} size={36} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <span className="truncate text-body font-medium text-label">{displayName(u)}</span>
          {u.role === 'DONOR' && u.bloodGroup && <Badge group={u.bloodGroup} size="sm" />}
        </p>
        <p className="truncate text-footnote text-label-2">
          {roleMeta[u.role].label}, {u.email}
        </p>
      </div>
      {isMe ? (
        <Pill tone="gray">You</Pill>
      ) : (
        <button
          type="button"
          onClick={() => onDeactivate(u)}
          aria-label={`Deactivate ${displayName(u)}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--red-ink)] transition-colors hover:bg-[var(--red-tint)]"
        >
          <UserX size={18} />
        </button>
      )}
    </motion.li>
  );
}

function UsersTable({ users, meId, onDeactivate }: { users: User[]; meId: number; onDeactivate: (u: User) => void }) {
  return (
    <table className="w-full table-fixed text-left">
      <caption className="sr-only">Users</caption>
      <thead>
        <tr className="text-footnote text-label-2 hairline-b">
          <th scope="col" className="w-[34%] py-2.5 pl-5 pr-3 font-medium">Name</th>
          <th scope="col" className="w-[12%] px-3 py-2.5 font-medium">Role</th>
          <th scope="col" className="w-[18%] px-3 py-2.5 font-medium">Details</th>
          <th scope="col" className="w-[12%] px-3 py-2.5 font-medium">City</th>
          <th scope="col" className="w-[12%] px-3 py-2.5 font-medium">Joined</th>
          <th scope="col" className="w-[12%] py-2.5 pl-3 pr-5 font-medium">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <motion.tbody variants={listVariants} initial="initial" animate="animate">
        {users.map((u) => (
          <motion.tr key={u.id} variants={itemVariants} data-testid="user-row" className="text-body [&:not(:last-child)]:hairline-b">
            <td className="py-2.5 pl-5 pr-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={displayName(u)} size={32} />
                <div className="min-w-0">
                  <p className="truncate font-medium text-label">{displayName(u)}</p>
                  <p className="truncate text-footnote text-label-2">{u.email}</p>
                </div>
              </div>
            </td>
            <td className="px-3 py-2.5">
              <Pill tone={roleMeta[u.role].tone}>{roleMeta[u.role].label}</Pill>
            </td>
            <td className="truncate px-3 py-2.5">
              <Detail u={u} />
            </td>
            <td className="truncate px-3 py-2.5 text-label-2">{u.city ?? '—'}</td>
            <td className="tabular truncate px-3 py-2.5 text-label-2">{formatDate(u.createdAt, 'd MMM yyyy')}</td>
            <td className="py-2.5 pl-3 pr-5 text-right">
              {u.id === meId ? (
                <Pill tone="gray">You</Pill>
              ) : (
                <button
                  type="button"
                  onClick={() => onDeactivate(u)}
                  aria-label={`Deactivate ${displayName(u)}`}
                  className="rounded-[8px] px-2 py-1 text-footnote font-medium text-[var(--red-ink)] transition-colors hover:bg-[var(--red-tint)] active:opacity-70"
                >
                  Deactivate
                </button>
              )}
            </td>
          </motion.tr>
        ))}
      </motion.tbody>
    </table>
  );
}

export function AdminUsers() {
  const me = useSiteMe();
  const [role, setRole] = useState<RoleFilter>('ALL');
  const [query, setQuery] = useState('');
  const users = useUsers(role === 'ALL' ? undefined : role);
  const deactivate = useDeactivateUser();
  const [pending, setPending] = useState<User | null>(null);
  const [limit, setLimit] = useState(PAGE);
  // A new filter or search starts again from the first page.
  useEffect(() => setLimit(PAGE), [role, query]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [...(users.data ?? [])].sort((a, b) => a.id - b.id);
    if (!q) return all;
    return all.filter((u) =>
      [u.firstName, u.lastName, u.email, u.siteName, u.city, u.phone, u.bloodGroup].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [users.data, query]);

  const confirm = () => {
    if (!pending) return;
    const name = displayName(pending);
    deactivate.mutate(pending.id, {
      onSuccess: () => {
        toast.success(`${name} deactivated`);
        setPending(null);
      },
      onError: () => setPending(null),
    });
  };

  return (
    <Page title="Users">
      <LargeTitle title="Users" subtitle={users.data ? `${users.data.length} active ${users.data.length === 1 ? 'account' : 'accounts'}` : 'Active accounts'} />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Five segments don't fit a phone: a menu there, the segmented control from 640 px. */}
        <div className="hidden sm:block">
          <SegmentedControl<RoleFilter>
            ariaLabel="Filter users by role"
            className="min-w-[460px]"
            value={role}
            onChange={setRole}
            segments={ROLE_FILTERS}
          />
        </div>
        <div className="flex items-center gap-2 sm:contents">
          <SearchField value={query} onChange={setQuery} />
          <div className="relative shrink-0 sm:hidden">
            <select
              aria-label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value as RoleFilter)}
              className="h-9 appearance-none rounded-[10px] bg-fill pl-3 pr-8 text-body font-medium text-label focus:shadow-focus"
            >
              {ROLE_FILTERS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-label-2" aria-hidden />
          </div>
        </div>
      </div>

      {users.isLoading ? (
        <SkeletonList rows={6} label="Loading users" />
      ) : users.isError ? (
        <ErrorState message={errorText(users.error)} onRetry={() => users.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Search size={24} />}
          title={query ? 'No match' : 'No user with this role'}
          message={query ? `Nobody matches “${query.trim()}”. Check the spelling or clear the search.` : 'Accounts appear here once they are created.'}
          action={
            query && (
              <Button variant="tinted" size="sm" onClick={() => setQuery('')}>
                Clear search
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-card bg-surface">
          <motion.ul key={`${role}-phone`} role="list" aria-label="Users" variants={listVariants} initial="initial" animate="animate" className="md:hidden">
            {list.slice(0, limit).map((u) => (
              <UserRowPhone key={u.id} u={u} isMe={u.id === me.id} onDeactivate={setPending} />
            ))}
          </motion.ul>
          <div className="hidden md:block">
            <UsersTable key={role} users={list.slice(0, limit)} meId={me.id} onDeactivate={setPending} />
          </div>
          {list.length > limit && (
            <div className="flex items-center justify-between gap-3 px-5 py-3 hairline-t">
              <span className="tabular text-footnote text-label-2">
                Showing {limit} of {list.length}
              </span>
              <Button variant="plain" size="sm" onClick={() => setLimit((n) => n + PAGE)}>
                Show {Math.min(PAGE, list.length - limit)} more
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!pending}
        title={pending ? `Deactivate ${displayName(pending)}?` : 'Deactivate?'}
        message="The account disappears from MediLink lists and stops receiving alerts. Its history is kept."
        confirmLabel="Deactivate"
        cancelLabel="Cancel"
        destructive
        loading={deactivate.isPending}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </Page>
  );
}
