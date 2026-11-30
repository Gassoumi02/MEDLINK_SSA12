# Building MediLink pages

This guide is for whoever builds the hospital, pharmacy and admin pages. Reuse `src/ui` and `src/api`, and don't add a second button, pill or fetch helper. `UI-SPEC.md` (in `medlink-e2e`) is still the source of truth for what each page shows.

## 1. Where a page goes

Each role area is a `RoleLayout` in `src/app/routes.tsx`. `RoleLayout` checks the role, draws the `AppShell` (sidebar, tab bar and user menu), loads the MediLink profile, and renders the child route. Every role's pages are built: donor in `src/pages/donor`, hospital in `src/pages/hospital`, pharmacy in `src/pages/pharmacy` and admin in `src/pages/admin`. Pieces shared by hospital and pharmacy (`StockView`, `SurplusForm`, `NeedRow`, `useSiteMe`) are in `src/pages/shared`.

- Put the page in `src/pages/<role>/<Page>.tsx`. Add a route for each sub-page you need, such as `needs/:requestId` (that one already exists).
- The menu entries are in `src/app/nav.ts` (`navByRole`). The phone tab bar shows the first 5. Give an index route `end: true`.
- Current routes:
  - `/donor`: Home, `alerts`, `alerts/:alertId`, `appointments`, `profile`
  - `/hospital`: dashboard (index), `needs`, `needs/:requestId`, `appointments`, `stock`, `market` (the surplus market, read-only)
  - `/pharmacy`: stock (index), `surplus`, `market`, `needs`
  - `/admin`: users (index), `platform`
- `/` redirects to the first role the person has: admin, then hospital, pharmacy, donor. A person without the role of an area is sent back to their own area.

### The profile and the site id

```tsx
import { useMe } from '@/auth';
const { me } = useMe();   // already loaded inside RoleLayout, so `me` is set
const siteId = me!.id;    // for hospital and pharmacy, the site id IS the user id
```

`useAuth()` gives `profile` (token claims), `roles`, `hasRole('admin')`, `getToken()` and `logout()`.

## 2. Page skeleton

```tsx
import { Page, LargeTitle, SectionHeader, SkeletonList, ErrorState, EmptyState } from '@/ui';
import { useSiteRequests, errorText } from '@/api';

export function HospitalNeeds() {
  const { me } = useMe();
  const needs = useSiteRequests(me!.id);
  return (
    <Page title="Needs">                       {/* sets document.title and plays the page transition */}
      <LargeTitle title="Needs" actions={<Button icon={<Plus size={16} />}>New need</Button>} />
      {needs.isLoading ? <SkeletonList rows={4} />
        : needs.isError ? <ErrorState message={errorText(needs.error)} onRetry={() => needs.refetch()} />
        : needs.data!.length === 0 ? <EmptyState icon={<ClipboardList size={24} />} title="No needs yet" message="Publish a need to alert compatible donors nearby." action={…} />
        : <GroupedList animate>…</GroupedList>}
    </Page>
  );
}
```

Every page has a loading state (skeletons, never a spinner alone), an empty state (icon, one sentence and an action) and an error state.

## 3. Components (`@/ui`)

| Component | Use it for |
| --- | --- |
| `AppShell`, `ThemeToggle`, `Avatar` | Already wired by `RoleLayout`. `ThemeToggle` is Light / Dark / Auto |
| `Page`, `LargeTitle`, `SectionHeader` | Page frame, 34 pt title with `subtitle` / `actions`, section headings in sentence case |
| `Card` | Plain surface (`elevation="lifted"` adds the soft shadow) |
| `GroupedList` + `ListRow` | iOS settings-style rows: `icon` + `iconBg`, `title`, `subtitle`, `detail`, `to` or `onClick` (chevron automatic) |
| `Button` | `variant`: `filled` / `tinted` / `gray` / `plain` / `destructive`; `tone`: `blue` / `pink` / `green` / `red`; `size`: `sm` / `md` / `lg`; `loading`, `icon`, `fullWidth` |
| `SegmentedControl` | Status filters, tabs, urgency picker (`ariaLabel` required) |
| `TextField`, `TextArea`, `Select` | Always labelled; `error` and `hint` are wired to `aria-describedby` |
| `Stepper` | Quantities (`min` / `max` / `unit`) |
| `Badge` | Blood group pill: `<Badge group="O-" size="sm|md|lg" />` |
| `UrgencyPill`, `StatusPill`, `Pill` | CRITICAL red / HIGH orange / NORMAL gray; appointment, request and UP/DOWN statuses; generic tinted pill |
| `StatTile` | Dashboard numbers: `value`, `label`, `unit`, `trend={{ value: -2, label: 'this week' }}`, `tone` |
| `Sheet` | Forms and confirmations: bottom sheet on phones, centred modal from 640 px; `footer` for the main button |
| `ConfirmDialog` | Destructive confirmations (cancel, deactivate, no-show) |
| `toast` | `toast.success('Need published')`, `toast.error(…)`, `toast.info(…)`. API errors are toasted for you |
| `Skeleton`, `SkeletonList`, `EmptyState`, `ErrorState` | Loading, empty and error states |
| `MapView` | `pins: MapPin[]` (`color`, `kind: 'pin' | 'dot'`, `draggable`), fits all pins, lazy-loaded. Standard OpenStreetMap tiles, calmed per theme by a CSS filter on the tile pane (markers stay vivid); plug in another provider with runtime `MAP_TILES_LIGHT` / `MAP_TILES_DARK` (env.js) or `VITE_MAP_TILES_LIGHT` / `VITE_MAP_TILES_DARK` |
| `BloodGroupPicker` | The 8 blood groups as large tiles (radio group, arrows / Home / End), with compatibility chips from the ABO/Rh table: `compatibility` `donor` (can give to / receive from), `need` (compatible donors), `stock` (can give to) or `none`; `error` |
| `FormSection`, `FieldRow` | Inset grouped form sections (heading, hairline rows, footer, `action`) and their rows (label + hint left, control right, or a padded cell). `Sheet grouped` gives sheets the grouped background |
| `SubmitBar` | The primary action with its sentence: `reason` (what is missing, button aria-disabled but clickable to reveal errors; `hardDisabled` to disable) or `summary` (what will happen) |
| `useField`, `touchAll` | Validation timing: error on blur, live while correcting, tick once valid. Rules in `@/lib/validation` (Tunisian phone, names, quantities) say how to fix the value |
| `Switch` | iOS toggle row with `label` and `hint` (`role=switch`) |
| `Notice` | Inline tinted banner (`tone` orange / red / green / blue, `title`): warnings, eligibility, outcomes |
| `DateStrip`, `SlotGrid` | Day picker (`days` from `nextDays(7)`) and time chips with places left |
| `DateField`, `Calendar` | Every date input (never a native `type="date"`): `value` / `onChange` as `yyyy-MM-dd` or `''`, `min` / `max`, `clearable`. Popover from 640 px, bottom sheet on phones; arrows, PageUp / PageDown, Home / End, Enter, Escape |
| `BrandMark`, `DropGlyph`, `SuccessCheck` | Brand, and the drawn check mark for success moments |
| `spring`, `listVariants`, `itemVariants`, `press` | Motion presets (framer-motion respects reduced motion through `MotionConfig`) |

`/__gallery` (dev) shows all of them in both themes.

## 4. Data (`@/api`)

Every call goes through `http` in `src/api/http.ts`. It prefixes `config.apiUrl`, adds the Keycloak bearer token (refreshed when it has less than 30 s left), encodes `+` as `%2B`, and throws an `ApiError` (`status`, `problem`, `userMessage` = the ProblemDetail `detail`).

- **Queries**: an error shows as a toast automatically, except a 404 (show it inline). Pass `meta: { silent: true }` to handle it yourself.
- **Mutations**: an error shows as a toast with the `detail` text automatically. You only handle success:
  `create.mutate(body, { onSuccess: () => toast.success('Need published') })`.

The hooks that exist (the names match the README endpoints):

| Service | Queries | Mutations |
| --- | --- | --- |
| Users | `useMeQuery`, `useUser(id)`, `useUsers(role?)`, `useSite(id)` | `useCreateUser`, `useUpdateLocation`, `useDeactivateUser` |
| Requests | `useBloodRequest(id)`, `useUrgentRequests()`, `useSiteRequests(siteId)` | `useCreateRequest`, `useSetRequestStatus`, `useVerifyRequest` |
| Matching | `useAlerts(donorId)`, `useMatchResult(requestId)` | `useRunMatching({ requestId, limit })`, `useMarkAlertRead` |
| Appointments | `useDonorAppointments`, `useSiteAppointments(siteId, date?)`, `useSlots(siteId, date)` | `useBookAppointment`, `useCancelAppointment`, `useCompleteAppointment({ id, recordDonation, quantity })`, `useNoShowAppointment` |
| Donations | `useEligibility`, `useDonorDonations`, `useSiteDonations`, `useDonationStats(siteId)` | none |
| Stocks | `useSiteStock(siteId)`, `useSurplus(type?, bloodGroup?)` | `useDeclareSurplus`, `useConsumeStock` |
| Gateway | `usePlatformHealth()` (admin, refreshes every 15 s) | none |

Plain functions (`requestsApi.create`, `matchingApi.run` and so on) exist for anything a hook doesn't cover. Mutations invalidate their service's query tree (`['requests']`, `['appointments']` and so on). Completing an appointment also invalidates `['donations']` and `['stocks']`. Types are in `src/api/types.ts`.

Appointment times are Africa/Tunis wall-clock strings without an offset. Display them with `formatTime` and `formatDayLong` from `@/lib/format`, and send them back unchanged.

## 5. Conventions

- **Colours**: only tokens, either as Tailwind classes (`bg-surface`, `text-label-2`, `bg-fill`, `text-[var(--red-ink)]`) or as CSS variables. Never use hex values in components, so both themes work. For text on a tint, use the `--*-ink` colours, which meet AA contrast.
- **Type**: `text-large-title`, `text-title`, `text-headline`, `text-body`, `text-callout`, `text-footnote`, `text-caption`. Add `tabular` to numbers.
- **Shape**: `rounded-control` (12), `rounded-card` (16), `rounded-sheet` (22), `rounded-full` (pills). Use hairlines (`hairline-b`, `bg-separator`), not borders.
- **Copy**: sentence case and no caps labels. Buttons say what happens ("Publish need", "Record donation"), and the toast repeats the verb ("Need published"). Errors say what happened and what to do next.
- **Motion**: page transitions come from `Page`, list stagger from `GroupedList animate` or `listVariants`, and presses from `Button`. Don't add hover animations on cards.
- **Accessibility**: every input has a label, icon-only buttons have an `aria-label`, and dialogs are `Sheet` or `ConfirmDialog` (focus trap, Escape and focus return).
- **Layout**: phone first, with 16 px gutters. Use `lg:grid-cols-[…]` for two columns on desktop. There is no horizontal scroll, and the shell's content is capped at 1100 px.

## 6. Tests

`src/test/render.tsx` gives `renderApp(path, { roles: ['hospital'] })`, which renders the real routes with a fake signed-in user, and `renderUi(element)`. `src/test/server.ts` is the MSW server with default handlers (base `http://localhost:8080`). Override them per test with `server.use(http.get(`${API}/api/...`, () => HttpResponse.json(...)))`. `MapView` is mocked in tests and renders its pin labels. See `src/pages/donor/donor.test.tsx` for complete flows.

Before you push, run `npm run lint`, `npm run typecheck`, `npm test -- --run` and `npm run build`. All four must pass.
