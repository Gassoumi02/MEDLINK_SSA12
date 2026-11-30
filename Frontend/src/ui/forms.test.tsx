import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { BloodGroup } from '@/api/types';
import { BLOOD_GROUPS } from '@/api/types';
import { personName, tunisianPhone } from '@/lib/validation';
import { BloodGroupPicker, FieldRow, FormSection, SubmitBar, TextArea, TextField, compatibilityAnnouncement, useField } from '@/ui';

function PhoneDemo() {
  const [v, setV] = useState('');
  const f = useField(v, tunisianPhone);
  return <TextField label="Phone" hint="A Tunisian number, 8 digits." value={v} onChange={(e) => setV(e.target.value)} {...f.props} />;
}

describe('TextField with useField', () => {
  it('helper text first, error with icon on blur, live while correcting, tick when valid', async () => {
    const user = userEvent.setup();
    render(
      <>
        <PhoneDemo />
        <button type="button">Next</button>
      </>,
    );
    const input = screen.getByLabelText('Phone');
    expect(input).toHaveAccessibleDescription('A Tunisian number, 8 digits.');

    await user.type(input, '20 12');
    expect(input).not.toHaveAttribute('aria-invalid'); // not while typing the first time
    await user.tab();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a phone number like +216 20 123 456');
    const message = document.getElementById(input.getAttribute('aria-describedby')!)!;
    expect(message.querySelector('svg')).toBeInTheDocument();

    await user.click(input);
    await user.type(input, '3 456');
    // Corrected: the error goes at once and the tick shows.
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(screen.getByTestId('field-valid')).toBeInTheDocument();
  });

  it('shows the tick as soon as an edited value is valid, before blur', async () => {
    function NameDemo() {
      const [v, setV] = useState('');
      const f = useField(v, personName('first name'));
      return <TextField label="First name" value={v} onChange={(e) => setV(e.target.value)} {...f.props} />;
    }
    render(<NameDemo />);
    expect(screen.queryByTestId('field-valid')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('First name'), 'Amira');
    expect(screen.getByTestId('field-valid')).toBeInTheDocument();
  });

  it('TextArea counts characters', async () => {
    function Demo() {
      const [v, setV] = useState('');
      return <TextArea label="Notes" value={v} onChange={(e) => setV(e.target.value)} maxLength={500} showCount />;
    }
    render(<Demo />);
    expect(screen.getByText('0/500')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Notes'), 'Bloc');
    expect(screen.getByText('4/500')).toBeInTheDocument();
  });
});

describe('FormSection, FieldRow and SubmitBar', () => {
  it('is an inset group named by its heading, with rows', () => {
    render(
      <FormSection title="What" footer="Footers explain the rows.">
        <FieldRow label="Quantity" hint="1 unit is one bag.">
          <span>2</span>
        </FieldRow>
      </FormSection>,
    );
    const region = screen.getByRole('region', { name: 'What' });
    expect(within(region).getByText('Quantity')).toBeInTheDocument();
    expect(within(region).getByText('Footers explain the rows.')).toBeInTheDocument();
  });

  it('a blocked action says why, stays focusable and still reports the click', async () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <SubmitBar reason="Choose a blood group to publish." onClick={onClick}>
        Publish need
      </SubmitBar>,
    );
    const button = screen.getByRole('button', { name: 'Publish need' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(button).toHaveAccessibleDescription('Choose a blood group to publish.');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <SubmitBar summary="Publish need: 2 units of O−, critical, as soon as possible" onClick={onClick}>
        Publish need
      </SubmitBar>,
    );
    expect(button).not.toHaveAttribute('aria-disabled');
    expect(button).toHaveAccessibleDescription('Publish need: 2 units of O−, critical, as soon as possible');

    rerender(
      <SubmitBar reason="Change a detail to save." hardDisabled>
        Save changes
      </SubmitBar>,
    );
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByText('Change a detail to save.')).toBeInTheDocument();
  });
});

describe('BloodGroupPicker', () => {
  function Demo({ mode }: { mode?: 'donor' | 'need' | 'stock' }) {
    const [g, setG] = useState<BloodGroup>();
    return <BloodGroupPicker value={g} onChange={setG} compatibility={mode} />;
  }

  it('is a radio group of 8 with one tab stop, arrows, Home and End', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual([...BLOOD_GROUPS]);
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);
    await user.tab();
    expect(radios[0]).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('radio', { name: 'O-' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowRight}'); // wraps
    expect(screen.getByRole('radio', { name: 'A+' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'AB+' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'AB+' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{Home}');
    expect(screen.getByRole('radio', { name: 'A+' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getAllByRole('radio').filter((r) => r.tabIndex === 0)).toEqual([screen.getByRole('radio', { name: 'A+' })]);
  });

  it('shows and announces the compatibility of the chosen group', async () => {
    render(<Demo />);
    expect(screen.getByText('Choose a blood type to see who it can help.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'O-' }));
    const give = screen.getByRole('list', { name: 'Can give to' });
    expect(within(give).getAllByRole('listitem')).toHaveLength(8);
    expect(within(screen.getByRole('list', { name: 'Can receive from' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['O−']);
    expect(screen.getByText('O− is the universal donor: hospitals call on it first in emergencies.')).toBeInTheDocument();
    const live = screen.getByText('O negative selected. Can give to all 8 groups. Can receive from O negative only.');
    expect(live).toHaveAttribute('aria-live', 'polite');
  });

  it('stock mode only says who the unit can go to', async () => {
    render(<Demo mode="stock" />);
    await userEvent.click(screen.getByRole('radio', { name: 'B+' }));
    expect(within(screen.getByRole('list', { name: 'Can give to' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['B+', 'AB+']);
    expect(screen.queryByRole('list', { name: 'Can receive from' })).not.toBeInTheDocument();
  });

  it('announcements for every group read the full table', () => {
    expect(compatibilityAnnouncement('AB+', 'donor')).toBe('AB positive selected. Can give to AB positive only. Can receive from all 8 groups.');
    expect(compatibilityAnnouncement('A-', 'need')).toBe('A negative selected. Compatible donors A negative and O negative.');
    expect(compatibilityAnnouncement('O+', 'stock')).toBe('O positive selected. Can give to A positive, B positive, AB positive and O positive.');
  });

  it('an error is announced and named on the group', () => {
    render(<BloodGroupPicker value={undefined} onChange={() => {}} ariaLabel="Blood group" error="Choose the blood group you need." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Choose the blood group you need.');
    expect(screen.getByRole('radiogroup', { name: 'Blood group' })).toHaveAccessibleDescription('Choose the blood group you need.');
  });
});
