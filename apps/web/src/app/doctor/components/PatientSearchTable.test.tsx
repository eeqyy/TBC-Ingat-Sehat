import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type {
  MedicationLog,
  Profile,
  TreatmentSchedule,
} from '@ingat-obat/shared';
import {
  PatientSearchTable,
  type DoctorPatientItem,
} from './PatientSearchTable';

const FIXED_NOW = new Date('2026-12-15T03:00:00.000Z'); // 2026-12-15 10:00 WIB

function buildProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'patient-1',
    role: 'patient',
    full_name: 'Asep Sunandar',
    email: 'asep@example.com',
    nik: '3205010101800001',
    patient_code: 'IO-240601',
    phone: '081234567890',
    preferred_language: 'id',
    created_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function buildSchedule(
  overrides: Partial<TreatmentSchedule> = {},
): TreatmentSchedule {
  return {
    id: 'sched-1',
    patient_id: 'patient-1',
    doctor_id: 'doctor-1',
    start_date: '2026-12-11', // 5 days including 2026-12-15
    timezone: 'Asia/Jakarta',
    duration_days: 180,
    intensive_days: 60,
    reminder_times: ['07:00'],
    intensive_frequency_type: 'daily',
    intensive_frequency_days: [],
    continuation_frequency_type: 'daily',
    continuation_frequency_days: [],
    doctor_notes: null,
    puskesmas_name: 'Puskesmas Tarogong',
    puskesmas_phone: '0262123456',
    puskesmas_maps_url: null,
    is_active: true,
    updated_at: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

function buildLog(overrides: Partial<MedicationLog> = {}): MedicationLog {
  return {
    id: 'log-1',
    schedule_id: 'sched-1',
    patient_id: 'patient-1',
    log_date: '2026-12-15',
    scheduled_time: '07:00',
    scheduled_at: '2026-12-15T00:00:00.000Z',
    status: 'taken',
    taken_at: '2026-12-15T00:05:00.000Z',
    is_demo: false,
    created_at: '2026-12-15T00:00:00.000Z',
    updated_at: '2026-12-15T00:05:00.000Z',
    ...overrides,
  };
}

function buildTakenLogsForDates(
  patientId: string,
  scheduleId: string,
  dates: string[],
): MedicationLog[] {
  return dates.map((date, idx) =>
    buildLog({
      id: `${patientId}-log-${idx + 1}`,
      patient_id: patientId,
      schedule_id: scheduleId,
      log_date: date,
      scheduled_at: `${date}T00:00:00.000Z`,
      status: 'taken',
      taken_at: `${date}T00:05:00.000Z`,
      is_demo: false,
    }),
  );
}

const SAMPLE_PATIENTS: DoctorPatientItem[] = [
  {
    profile: buildProfile({
      id: 'patient-patuh',
      full_name: 'Asep Sunandar',
      nik: '3205010101800001',
      patient_code: 'IO-240601',
    }),
    activeSchedule: buildSchedule({
      id: 'sched-patuh',
      patient_id: 'patient-patuh',
      start_date: '2026-12-11',
    }),
    logs: [
      ...buildTakenLogsForDates('patient-patuh', 'sched-patuh', [
        '2026-12-11',
        '2026-12-12',
        '2026-12-13',
        '2026-12-14',
        '2026-12-15',
      ]),
      // Demo escalation must NOT push this compliant patient into Perlu Perhatian
      buildLog({
        id: 'demo-log-patuh',
        patient_id: 'patient-patuh',
        schedule_id: 'sched-patuh',
        log_date: '2026-12-15',
        status: 'escalated_30',
        taken_at: null,
        is_demo: true,
      }),
    ],
  },
  {
    profile: buildProfile({
      id: 'patient-escalated',
      full_name: 'Siti Rohmah',
      nik: '3205020202850002',
      patient_code: 'IO-240602',
      email: 'siti.rohmah@example.com',
    }),
    activeSchedule: buildSchedule({
      id: 'sched-escalated',
      patient_id: 'patient-escalated',
      start_date: '2026-12-11',
    }),
    logs: [
      // 4/5 = 80% adherence, but today's status is escalated_30 -> Perlu Perhatian
      ...buildTakenLogsForDates('patient-escalated', 'sched-escalated', [
        '2026-12-11',
        '2026-12-12',
        '2026-12-13',
        '2026-12-14',
      ]),
      buildLog({
        id: 'escalated-today',
        patient_id: 'patient-escalated',
        schedule_id: 'sched-escalated',
        log_date: '2026-12-15',
        status: 'escalated_30',
        taken_at: null,
        is_demo: false,
      }),
    ],
  },
  {
    profile: buildProfile({
      id: 'patient-low',
      full_name: 'Dedi Mulyadi',
      nik: '3205030303780003',
      patient_code: 'IO-240603',
      email: 'dedi@example.com',
    }),
    activeSchedule: buildSchedule({
      id: 'sched-low',
      patient_id: 'patient-low',
      start_date: '2026-12-11',
    }),
    logs: [
      // 2/5 = 40% adherence (< 80%), today taken -> still Perlu Perhatian
      ...buildTakenLogsForDates('patient-low', 'sched-low', [
        '2026-12-11',
        '2026-12-15',
      ]),
    ],
  },
  {
    profile: buildProfile({
      id: 'patient-waiting',
      full_name: 'Neng Yanti',
      nik: '3205040404920004',
      patient_code: 'IO-240604',
      email: 'yanti@example.com',
    }),
    activeSchedule: null,
    logs: [],
  },
];

describe('PatientSearchTable', () => {
  it('filters patients by NIK or patient_code and links patient names to /doctor/patients/<id>', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <PatientSearchTable patients={SAMPLE_PATIENTS} now={FIXED_NOW} />,
    );

    const searchInput = screen.getByLabelText(/cari pasien/i);

    // Search by NIK
    await user.type(searchInput, '3205010101800001');
    const asepLink = screen.getByRole('link', { name: /asep sunandar/i });
    expect(asepLink).toHaveAttribute('href', '/doctor/patients/patient-patuh');
    expect(screen.queryByText(/siti rohmah/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/neng yanti/i)).not.toBeInTheDocument();

    // Clear and search by patient_code
    await user.clear(searchInput);
    await user.type(searchInput, 'IO-240601');
    expect(
      screen.getByRole('link', { name: /asep sunandar/i }),
    ).toHaveAttribute('href', '/doctor/patients/patient-patuh');
    expect(screen.queryByText(/dedi mulyadi/i)).not.toBeInTheDocument();

    // Ensure no em-dash appears anywhere in rendered UI
    expect(container.textContent).not.toContain('\u2014');
  });

  it('shows only patients without an active treatment schedule under the Menunggu Jadwal tab', async () => {
    const user = userEvent.setup();
    render(<PatientSearchTable patients={SAMPLE_PATIENTS} now={FIXED_NOW} />);

    const waitingTab = screen.getByRole('tab', {
      name: /menunggu jadwal/i,
    });
    await user.click(waitingTab);

    expect(waitingTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('link', { name: /neng yanti/i }),
    ).toHaveAttribute('href', '/doctor/patients/patient-waiting');
    expect(screen.queryByText(/asep sunandar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/siti rohmah/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/dedi mulyadi/i)).not.toBeInTheDocument();
  });

  it('shows only non-demo escalated_30 or <80% adherence patients under the Perlu Perhatian tab', async () => {
    const user = userEvent.setup();
    render(<PatientSearchTable patients={SAMPLE_PATIENTS} now={FIXED_NOW} />);

    const attentionTab = screen.getByRole('tab', {
      name: /perlu perhatian/i,
    });
    await user.click(attentionTab);

    expect(attentionTab).toHaveAttribute('aria-selected', 'true');
    // Siti (today escalated_30) and Dedi (40% adherence) MUST appear
    expect(
      screen.getByRole('link', { name: /siti rohmah/i }),
    ).toHaveAttribute('href', '/doctor/patients/patient-escalated');
    expect(
      screen.getByRole('link', { name: /dedi mulyadi/i }),
    ).toHaveAttribute('href', '/doctor/patients/patient-low');

    // Asep (100% real adherence, only demo escalation) and Neng Yanti (no schedule) MUST NOT appear
    expect(screen.queryByText(/asep sunandar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/neng yanti/i)).not.toBeInTheDocument();
  });
});
