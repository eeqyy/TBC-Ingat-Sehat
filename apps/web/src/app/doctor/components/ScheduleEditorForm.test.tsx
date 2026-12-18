import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_DURATION_DAYS,
  DEFAULT_INTENSIVE_DAYS,
  DEFAULT_TIMEZONE,
  twoPhaseScheduleSchema,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { ScheduleEditorForm } from './ScheduleEditorForm';

const FIXED_NOW = new Date('2026-12-15T03:00:00.000Z'); // 2026-12-15 10:00 WIB

describe('ScheduleEditorForm', () => {
  it('defaults to 180 duration_days, 60 intensive_days, Asia/Jakarta timezone, and 07:00 reminder slot without em-dash', () => {
    const onSave = vi.fn();
    const { container } = render(
      <ScheduleEditorForm
        patientId="patient-1"
        initialSchedule={null}
        onSave={onSave}
        now={FIXED_NOW}
      />,
    );

    const startDateInput = screen.getByLabelText(/tanggal mulai/i) as HTMLInputElement;
    const timezoneSelect = screen.getByLabelText(/zona waktu/i) as HTMLSelectElement;
    const durationInput = screen.getByLabelText(/total durasi/i) as HTMLInputElement;
    const intensiveInput = screen.getByLabelText(/durasi fase intensif/i) as HTMLInputElement;
    const firstSlotInput = screen.getByLabelText(/jam pengingat ke-1/i) as HTMLInputElement;

    expect(startDateInput.value).toBe('2026-12-15');
    expect(timezoneSelect.value).toBe(DEFAULT_TIMEZONE);
    expect(Number(durationInput.value)).toBe(DEFAULT_DURATION_DAYS);
    expect(Number(intensiveInput.value)).toBe(DEFAULT_INTENSIVE_DAYS);
    expect(firstSlotInput.value).toBe('07:00');

    expect(container.textContent).not.toContain('\u2014');
  });

  it('allows selecting Fase Lanjutan specific_days (Senin/Rabu/Jumat), adding 19:00 slot, and submits twoPhaseScheduleSchema-validated payload', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <ScheduleEditorForm
        patientId="patient-1"
        initialSchedule={null}
        onSave={onSave}
        now={FIXED_NOW}
      />,
    );

    // Add second reminder slot and ensure value is 19:00
    await user.click(screen.getByRole('button', { name: /tambah jam pengingat/i }));
    const secondSlotInput = screen.getByLabelText(/jam pengingat ke-2/i) as HTMLInputElement;
    fireEvent.change(secondSlotInput, { target: { value: '19:00' } });
    expect(secondSlotInput.value).toBe('19:00');

    // Select Fase Lanjutan specific_days (Senin=1, Rabu=3, Jumat=5)
    const continuationGroup = screen.getByRole('group', {
      name: /fase lanjutan/i,
    });
    await user.click(
      within(continuationGroup).getByRole('radio', { name: /hari tertentu/i }),
    );
    await user.click(
      within(continuationGroup).getByRole('checkbox', { name: /senin/i }),
    );
    await user.click(
      within(continuationGroup).getByRole('checkbox', { name: /rabu/i }),
    );
    await user.click(
      within(continuationGroup).getByRole('checkbox', { name: /jumat/i }),
    );

    // Fill optional Puskesmas info
    await user.type(
      screen.getByLabelText(/nama puskesmas rujukan/i),
      'Puskesmas Tarogong',
    );
    await user.type(
      screen.getByLabelText(/nomor telepon puskesmas/i),
      '0262123456',
    );

    await user.click(screen.getByRole('button', { name: /simpan jadwal/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    const submittedPayload = onSave.mock.calls[0][0];
    const parsed = twoPhaseScheduleSchema.safeParse(submittedPayload);
    expect(parsed.success).toBe(true);
    expect(submittedPayload).toEqual({
      start_date: '2026-12-15',
      timezone: 'Asia/Jakarta',
      duration_days: 180,
      intensive_days: 60,
      reminder_times: ['07:00', '19:00'],
      intensive_frequency_type: 'daily',
      intensive_frequency_days: [],
      continuation_frequency_type: 'specific_days',
      continuation_frequency_days: [1, 3, 5],
      doctor_notes: null,
      puskesmas_name: 'Puskesmas Tarogong',
      puskesmas_phone: '0262123456',
      puskesmas_maps_url: null,
    });
  });

  it('rejects submission when Fase Lanjutan specific_days has no days selected', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <ScheduleEditorForm
        patientId="patient-1"
        initialSchedule={null}
        onSave={onSave}
        now={FIXED_NOW}
      />,
    );

    const continuationGroup = screen.getByRole('group', {
      name: /fase lanjutan/i,
    });
    await user.click(
      within(continuationGroup).getByRole('radio', { name: /hari tertentu/i }),
    );

    await user.click(screen.getByRole('button', { name: /simpan jadwal/i }));

    expect(
      await screen.findByText(/pilih minimal 1 hari minum obat untuk fase lanjutan/i),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('rejects submission when intensive_days is greater than or equal to duration_days', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <ScheduleEditorForm
        patientId="patient-1"
        initialSchedule={null}
        onSave={onSave}
        now={FIXED_NOW}
      />,
    );

    const durationInput = screen.getByLabelText(/total durasi/i);
    const intensiveInput = screen.getByLabelText(/durasi fase intensif/i);

    fireEvent.change(durationInput, { target: { value: '60' } });
    fireEvent.change(intensiveInput, { target: { value: '60' } });

    await user.click(screen.getByRole('button', { name: /simpan jadwal/i }));

    expect(
      await screen.findByText(/durasi fase intensif harus lebih kecil dari total durasi hari/i),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('pre-fills existing active schedule values when initialSchedule is provided', () => {
    const onSave = vi.fn();
    const existingSchedule: TreatmentSchedule = {
      id: 'sched-existing',
      patient_id: 'patient-1',
      doctor_id: 'doc-1',
      start_date: '2026-11-01',
      timezone: 'Asia/Makassar',
      duration_days: 180,
      intensive_days: 56,
      reminder_times: ['06:30', '18:30'],
      intensive_frequency_type: 'daily',
      intensive_frequency_days: [],
      continuation_frequency_type: 'specific_days',
      continuation_frequency_days: [1, 3, 5],
      doctor_notes: 'Minum sesudah sarapan',
      puskesmas_name: 'Puskesmas Garut Kota',
      puskesmas_phone: '0262998877',
      puskesmas_maps_url: 'https://maps.google.com/?q=Puskesmas+Garut',
      is_active: true,
      updated_at: '2026-12-10T00:00:00.000Z',
    };

    render(
      <ScheduleEditorForm
        patientId="patient-1"
        initialSchedule={existingSchedule}
        onSave={onSave}
        now={FIXED_NOW}
      />,
    );

    expect(
      (screen.getByLabelText(/tanggal mulai/i) as HTMLInputElement).value,
    ).toBe('2026-11-01');
    expect(
      (screen.getByLabelText(/zona waktu/i) as HTMLSelectElement).value,
    ).toBe('Asia/Makassar');
    expect(
      (screen.getByLabelText(/durasi fase intensif/i) as HTMLInputElement).value,
    ).toBe('56');
    expect(
      (screen.getByLabelText(/jam pengingat ke-1/i) as HTMLInputElement).value,
    ).toBe('06:30');
    expect(
      (screen.getByLabelText(/jam pengingat ke-2/i) as HTMLInputElement).value,
    ).toBe('18:30');
    expect(
      (screen.getByLabelText(/catatan dokter/i) as HTMLTextAreaElement).value,
    ).toBe('Minum sesudah sarapan');
  });

  it('displays inline field error and marks input invalid when puskesmas_phone exceeds 30 characters', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <ScheduleEditorForm
        patientId="patient-1"
        initialSchedule={null}
        onSave={onSave}
        now={FIXED_NOW}
      />,
    );

    const phoneInput = screen.getByLabelText(/nomor telepon puskesmas/i);
    fireEvent.change(phoneInput, { target: { value: '0'.repeat(31) } });

    await user.click(screen.getByRole('button', { name: /simpan jadwal/i }));

    expect(phoneInput).toHaveAttribute('aria-invalid', 'true');
    const errorEl = await screen.findByText(/at most 30 character/i);
    expect(errorEl).toBeInTheDocument();
    expect(errorEl).toHaveAttribute('role', 'alert');
    expect(onSave).not.toHaveBeenCalled();
  });
});
