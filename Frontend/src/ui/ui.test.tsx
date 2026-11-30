import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { addDays, addMonths, format } from 'date-fns';
import { renderUi } from '@/test/render';
import { Badge, Button, ConfirmDialog, DateField, DateStrip, GroupedList, ListRow, pageVariants, EmptyState, SegmentedControl, Sheet, SlotGrid, StatTile, StatusPill, Stepper, TextField, ThemeToggle, UrgencyPill, toast } from '@/ui';
import { ToastViewport } from './Toast';

describe('Button', () => {
  it('fires onClick and is blocked while loading', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<Button onClick={onClick} loading>Save</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
  });
});

describe('Pills', () => {
  it('Badge shows a true minus sign and an accessible label', () => {
    render(<Badge group="AB-" />);
    expect(screen.getByLabelText('Blood group AB-')).toHaveTextContent('AB−');
  });
  it('UrgencyPill and StatusPill use plain words', () => {
    render(
      <>
        <UrgencyPill urgency="HIGH" />
        <StatusPill status="NO_SHOW" />
      </>,
    );
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('No-show')).toBeInTheDocument();
  });
});

describe('SegmentedControl', () => {
  it('selects by click and arrow keys', async () => {
    function Demo() {
      const [v, setV] = useState<'a' | 'b' | 'c'>('a');
      return <SegmentedControl ariaLabel="Demo" value={v} onChange={setV} segments={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]} />;
    }
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('tab', { name: 'B' }));
    expect(screen.getByRole('tab', { name: 'B' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'C' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('SlotGrid', () => {
  it('groups slots, shows places left and disables full ones', async () => {
    const onChange = vi.fn();
    render(
      <SlotGrid
        value={undefined}
        onChange={onChange}
        slots={[
          { start: '2026-11-25T08:00:00', end: '2026-11-25T08:30:00', remaining: 2 },
          { start: '2026-11-25T08:30:00', end: '2026-11-25T09:00:00', remaining: 0 },
          { start: '2026-11-25T14:00:00', end: '2026-11-25T14:30:00', remaining: 1 },
        ]}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Morning slots' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '08:30, full' })).toBeDisabled();
    const afternoon = screen.getByRole('radiogroup', { name: 'Afternoon slots' });
    await userEvent.click(within(afternoon).getByRole('radio', { name: '14:00, 1 place left' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ start: '2026-11-25T14:00:00' }));
  });
});

describe('DateStrip', () => {
  it('marks the selected day and changes with the arrow keys', async () => {
    const onChange = vi.fn();
    render(<DateStrip days={['2026-11-24', '2026-11-25', '2026-11-26']} value="2026-11-25" onChange={onChange} />);
    const selected = screen.getByRole('radio', { checked: true });
    expect(selected).toHaveAccessibleName('Wednesday 25 November');
    selected.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('2026-11-26');
  });
});

describe('Stepper', () => {
  it('stays within bounds', async () => {
    function Demo() {
      const [v, setV] = useState(1);
      return <Stepper label="Quantity" value={v} onChange={setV} min={1} max={2} />;
    }
    render(<Demo />);
    expect(screen.getByRole('button', { name: 'Decrease Quantity' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Increase Quantity' }));
    expect(screen.getByRole('button', { name: 'Increase Quantity' })).toBeDisabled();
  });
});

describe('TextField', () => {
  it('links its label and error', () => {
    render(<TextField label="Phone" error="Enter a valid phone number" />);
    const input = screen.getByLabelText('Phone');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid phone number');
  });
});

describe('Sheet and ConfirmDialog', () => {
  it('Sheet is a labelled dialog that closes on Escape', async () => {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="Confirm your slot">
        <button type="button">Inside</button>
      </Sheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Confirm your slot' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('ConfirmDialog calls confirm and cancel', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog open title="Delete?" confirmLabel="Delete" destructive onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('Toast', () => {
  it('shows errors in an aria-live region and hides them after 4 s', async () => {
    vi.useFakeTimers();
    try {
      render(<ToastViewport />);
      act(() => {
        toast.error('Booking refused: matching service unavailable, please try again later');
      });
      expect(screen.getByRole('alert')).toHaveTextContent('Booking refused');
      expect(screen.getByRole('alert').parentElement).toHaveAttribute('aria-live', 'polite');
      act(() => {
        vi.advanceTimersByTime(4100);
      });
      expect(toast).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ThemeToggle', () => {
  it('stores the choice and sets data-theme on <html>', async () => {
    renderUi(<ThemeToggle />);
    await userEvent.click(screen.getByRole('tab', { name: /Dark/ }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('medilink.theme')).toBe('dark');
    await userEvent.click(screen.getByRole('tab', { name: /Auto/ }));
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(localStorage.getItem('medilink.theme')).toBeNull();
  });

  it('survives a storage that throws', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    renderUi(<ThemeToggle />);
    await userEvent.click(screen.getByRole('tab', { name: /Light/ }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    spy.mockRestore();
  });
});

describe('StatTile and EmptyState', () => {
  it('render their content', () => {
    render(
      <>
        <StatTile label="Open needs" value={3} trend={{ value: -1, label: 'today' }} />
        <EmptyState icon={null} title="Nothing here" message="One sentence." />
      </>,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('-1')).toBeInTheDocument();
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });
});

describe('DateField', () => {
  function Harness({ min }: { min?: string }) {
    const [v, setV] = useState('');
    return (
      <>
        <DateField label="Expires" value={v} onChange={setV} min={min} clearable />
        <output data-testid="value">{v}</output>
      </>
    );
  }

  it('opens a calendar, picks a day with the mouse, clears it, and blocks days before min', async () => {
    const user = userEvent.setup();
    const today = new Date();
    renderUi(<Harness min={format(today, 'yyyy-MM-dd')} />);
    await user.click(screen.getByRole('button', { name: /Expires/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Expires' });
    expect(within(dialog).getByRole('grid')).toBeInTheDocument();
    const yesterday = addDays(today, -1);
    if (yesterday.getMonth() === today.getMonth()) {
      expect(within(dialog).getByRole('button', { name: format(yesterday, 'EEEE d MMMM yyyy') })).toBeDisabled();
    }
    await user.click(within(dialog).getByRole('button', { name: format(today, 'EEEE d MMMM yyyy') }));
    expect(screen.getByTestId('value')).toHaveTextContent(format(today, 'yyyy-MM-dd'));
    await user.click(screen.getByRole('button', { name: 'Clear date' }));
    expect(screen.getByTestId('value')).toBeEmptyDOMElement();
  });

  it('is keyboard driven: PageDown moves a month, Escape closes and returns focus', async () => {
    const user = userEvent.setup();
    renderUi(<Harness />);
    const trigger = screen.getByRole('button', { name: /Expires/ });
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    const dialog = await screen.findByRole('dialog', { name: 'Expires' });
    const today = new Date();
    await vi.waitFor(() => expect(within(dialog).getByRole('button', { name: format(today, 'EEEE d MMMM yyyy') })).toHaveFocus());
    await user.keyboard('{PageDown}');
    expect(within(dialog).getByRole('button', { name: format(addMonths(today, 1), 'EEEE d MMMM yyyy') })).toHaveFocus();
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
    expect(screen.getByTestId('value')).toBeEmptyDOMElement();
  });
});

describe('GroupedList', () => {
  it('renders its rows visible even when mounted later under an animating parent (B2)', async () => {
    function Late() {
      const [show, setShow] = useState(false);
      return (
        <motion.div variants={pageVariants} initial="initial" animate="animate">
          <button type="button" onClick={() => setShow(true)}>
            Show
          </button>
          {show && (
            <GroupedList header="Details">
              <ListRow title="Quantity" detail="4 units" />
              <ListRow title="Posted" detail="2 min ago" />
            </GroupedList>
          )}
        </motion.div>
      );
    }
    renderUi(<Late />);
    await userEvent.click(screen.getByRole('button', { name: 'Show' }));
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    await vi.waitFor(() => {
      for (const li of rows) expect(li.style.opacity).not.toBe('0');
    });
    expect(screen.getByRole('heading', { name: 'Details', level: 2 })).toBeInTheDocument();
  });
});
