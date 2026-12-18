import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DAILY_ENCOURAGEMENTS,
  MASCOT_STATES,
  type MedicationLog,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';

const {
  mockGetUser,
  mockProfileSingle,
  mockScheduleMaybeSingle,
  mockLogsEqDate,
  mockLogsOrFilter,
  mockConfirmMedicationLog,
  mockUndoMedicationLog,
  mockPlayCue,
  mockStopCurrentAudio,
  mockRemoveChannel,
  mockChannelSubscribe,
  mockToDataURL,
  realtimeHandlers,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockProfileSingle: vi.fn(),
  mockScheduleMaybeSingle: vi.fn(),
  mockLogsEqDate: vi.fn(),
  mockLogsOrFilter: vi.fn(),
  mockConfirmMedicationLog: vi.fn(),
  mockUndoMedicationLog: vi.fn(),
  mockPlayCue: vi.fn().mockResolvedValue(true),
  mockStopCurrentAudio: vi.fn(),
  mockRemoveChannel: vi.fn(),
  mockChannelSubscribe: vi.fn(),
  mockToDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_QR'),
  realtimeHandlers: new Map<string, (payload: unknown) => void>(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/patient',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('qrcode', () => ({
  default: {
    toDataURL: mockToDataURL,
  },
  toDataURL: mockToDataURL,
}));

vi.mock('@/lib/audio-engine', () => ({
  playCue: mockPlayCue,
  stopCurrentAudio: mockStopCurrentAudio,
}));

vi.mock('@ingat-obat/shared', async () => {
  const actual = await vi.importActual<typeof import('@ingat-obat/shared')>(
    '@ingat-obat/shared',
  );
  return {
    ...actual,
    confirmMedicationLog: mockConfirmMedicationLog,
    undoMedicationLog: mockUndoMedicationLog,
  };
});

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => {
    const channelObj = {
      on: vi.fn(
        (
          _event: string,
          filter: { table?: string },
          handler: (payload: unknown) => void,
        ) => {
          if (filter?.table) {
            realtimeHandlers.set(filter.table, handler);
          }
          return channelObj;
        },
      ),
      subscribe: mockChannelSubscribe.mockImplementation(() => channelObj),
    };

    return {
      auth: {
        getUser: mockGetUser,
      },
      from: (table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                single: mockProfileSingle,
              }),
            }),
            update: () => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        if (table === 'treatment_schedules') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: mockScheduleMaybeSingle,
                }),
              }),
            }),
          };
        }
        if (table === 'medication_logs') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  or: (filterExpr: string) => {
                    mockLogsOrFilter(filterExpr);
                    return mockLogsEqDate();
                  },
                }),
              }),
            }),
          };
        }
        return {};
      },
      channel: () => channelObj,
      removeChannel: mockRemoveChannel,
    };
  },
}));

import PatientLayout from './layout';
import PatientHomePage from './page';

const MOCK_PATIENT_PROFILE: Profile = {
  id: 'patient-1',
  role: 'patient',
  full_name: 'Ibu Siti Aminah',
  email: 'siti@example.com',
  nik: '3201234567890001',
  patient_code: 'IO-ABC123',
  phone: '081234567890',
  preferred_language: 'id',
  created_at: '2026-12-01T00:00:00.000Z',
};

// Fixed WIB time: 2026-12-15 10:00 WIB (03:00 UTC)
// With start_date = 2026-12-01, 2026-12-15 is Day 15 of 180 (Fase Intensif).
const FIXED_NOW_ISO = '2026-12-15T03:00:00.000Z';

const MOCK_ACTIVE_SCHEDULE: TreatmentSchedule = {
  id: 'sched-1',
  patient_id: 'patient-1',
  doctor_id: 'doc-1',
  start_date: '2026-12-01',
  timezone: 'Asia/Jakarta',
  duration_days: 180,
  intensive_days: 60,
  reminder_times: ['07:00'],
  intensive_frequency_type: 'daily',
  intensive_frequency_days: [],
  continuation_frequency_type: 'specific_days',
  continuation_frequency_days: [1, 3, 5],
  doctor_notes: 'Minum setelah sarapan ringan dengan air putih.',
  puskesmas_name: 'Puskesmas Tarogong',
  puskesmas_phone: '081298765432',
  puskesmas_maps_url: 'https://maps.google.com/?q=Puskesmas+Tarogong',
  is_active: true,
  updated_at: '2026-12-01T00:00:00.000Z',
};

const MOCK_ESCALATED_LOG: MedicationLog = {
  id: 'log-1',
  schedule_id: 'sched-1',
  patient_id: 'patient-1',
  log_date: '2026-12-15',
  scheduled_time: '07:00',
  scheduled_at: '2026-12-15T00:00:00.000Z', // 07:00 WIB (3 hours before 10:00 WIB)
  status: 'escalated_30',
  taken_at: null,
  is_demo: false,
  created_at: '2026-12-15T00:00:00.000Z',
  updated_at: '2026-12-15T00:30:00.000Z',
};

describe('PatientLayout & PatientHomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    realtimeHandlers.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FIXED_NOW_ISO));

    mockGetUser.mockResolvedValue({
      data: { user: { id: 'patient-1' } },
      error: null,
    });
    mockProfileSingle.mockResolvedValue({
      data: MOCK_PATIENT_PROFILE,
      error: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders mobile-first patient layout with bottom nav tabs and /about link without em-dash', () => {
    const { container } = render(
      <PatientLayout>
        <div>Konten Beranda</div>
      </PatientLayout>,
    );

    expect(screen.getByRole('link', { name: /tentang/i })).toHaveAttribute(
      'href',
      '/about',
    );
    expect(screen.getByRole('link', { name: /beranda/i })).toHaveAttribute(
      'href',
      '/patient',
    );
    expect(screen.getByRole('link', { name: /kalender/i })).toHaveAttribute(
      'href',
      '/patient/calendar',
    );
    expect(screen.getByRole('link', { name: /edukasi/i })).toHaveAttribute(
      'href',
      '/patient/education',
    );
    expect(screen.getByRole('link', { name: /pmo/i })).toHaveAttribute(
      'href',
      '/patient/pmo',
    );
    expect(screen.getByRole('link', { name: /pengaturan/i })).toHaveAttribute(
      'href',
      '/patient/settings',
    );
    expect(container.textContent).not.toContain('\u2014');
  });

  it('shows NIK, Kode ID Pasien, QR ingatobat:patient:..., and doctor instruction when no active schedule exists', async () => {
    mockScheduleMaybeSingle.mockResolvedValue({ data: null, error: null });

    const { container } = render(<PatientHomePage />);

    expect(await screen.findByText('3201234567890001')).toBeInTheDocument();
    expect(screen.getByText('IO-ABC123')).toBeInTheDocument();
    expect(
      screen.getByText(
        /tunjukkan id ini ke dokter\/pemeriksa anda agar jadwal segera diatur/i,
      ),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(mockToDataURL).toHaveBeenCalledWith(
        'ingatobat:patient:IO-ABC123',
        expect.any(Object),
      );
    });
    expect(
      await screen.findByAltText(/kode qr/i),
    ).toHaveAttribute('src', 'data:image/png;base64,MOCK_QR');
    expect(container.textContent).not.toContain('\u2014');
  });

  it('shows 2D mascot, stigma-free encouragement, Hari ke-15 dari 180, Fase Intensif, time icon, extra-large confirm button, and Puskesmas referral actions', async () => {
    mockScheduleMaybeSingle.mockResolvedValue({
      data: MOCK_ACTIVE_SCHEDULE,
      error: null,
    });
    mockLogsEqDate.mockResolvedValue({
      data: [MOCK_ESCALATED_LOG],
      error: null,
    });

    const { container } = render(<PatientHomePage />);

    expect(await screen.findByText(/hari ke-15 dari 180/i)).toBeInTheDocument();
    expect(screen.getByText(/fase intensif/i)).toBeInTheDocument();

    // 2D Mascot in remind_wave state
    expect(
      screen.getByRole('img', {
        name: MASCOT_STATES.remind_wave.altText,
      }),
    ).toBeInTheDocument();

    // Stigma-free daily encouragement from DAILY_ENCOURAGEMENTS
    const expectedEncouragement =
      DAILY_ENCOURAGEMENTS[15 % DAILY_ENCOURAGEMENTS.length].id;
    expect(screen.getByText(expectedEncouragement)).toBeInTheDocument();

    // Time-of-day label for 07:00
    expect(screen.getByText(/07:00/)).toBeInTheDocument();
    expect(screen.getAllByText(/pagi/i).length).toBeGreaterThanOrEqual(1);

    // Extra-large confirmation button (min-h-[56px])
    const confirmButton = screen.getByRole('button', {
      name: /saya sudah minum obat/i,
    });
    expect(confirmButton).toBeInTheDocument();
    expect(confirmButton.className).toContain('min-h-[56px]');

    // Puskesmas referral actions
    expect(screen.getByText(/rujukan puskesmas/i)).toBeInTheDocument();
    expect(screen.getByText(/puskesmas tarogong/i)).toBeInTheDocument();

    const phoneLink = screen.getByRole('link', { name: /telepon puskesmas/i });
    expect(phoneLink).toHaveAttribute('href', 'tel:081298765432');

    const waLink = screen.getByRole('link', { name: /whatsapp puskesmas/i });
    expect(waLink.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/6281298765432/);

    const mapsLink = screen.getByRole('link', { name: /buka peta/i });
    expect(mapsLink).toHaveAttribute(
      'href',
      'https://maps.google.com/?q=Puskesmas+Tarogong',
    );

    expect(container.textContent).not.toContain('\u2014');
  });

  it('confirms escalated_30 log, celebrates with mascot, shows 10s Undo button, and reverts via undoMedicationLog back to escalated_30 and taken_at null', async () => {
    const user = userEvent.setup();
    mockScheduleMaybeSingle.mockResolvedValue({
      data: MOCK_ACTIVE_SCHEDULE,
      error: null,
    });
    mockLogsEqDate.mockResolvedValue({
      data: [MOCK_ESCALATED_LOG],
      error: null,
    });

    const confirmedLog: MedicationLog = {
      ...MOCK_ESCALATED_LOG,
      status: 'taken',
      taken_at: FIXED_NOW_ISO,
      updated_at: FIXED_NOW_ISO,
    };

    const revertedLog: MedicationLog = {
      ...MOCK_ESCALATED_LOG,
      status: 'escalated_30',
      taken_at: null,
      updated_at: FIXED_NOW_ISO,
    };

    mockConfirmMedicationLog.mockResolvedValue(confirmedLog);
    mockUndoMedicationLog.mockResolvedValue(revertedLog);

    render(<PatientHomePage />);

    const confirmButton = await screen.findByRole('button', {
      name: /saya sudah minum obat/i,
    });
    await user.click(confirmButton);

    await waitFor(() => {
      expect(mockConfirmMedicationLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ logId: 'log-1' }),
      );
    });

    // Mascot transitions to celebrate_thumbs_up
    expect(
      await screen.findByRole('img', {
        name: MASCOT_STATES.celebrate_thumbs_up.altText,
      }),
    ).toBeInTheDocument();

    // Undo button appears
    const undoButton = screen.getByRole('button', {
      name: /batalkan \(undo\)/i,
    });
    expect(undoButton).toBeInTheDocument();

    // Click Undo within 10 seconds
    await user.click(undoButton);

    await waitFor(() => {
      expect(mockUndoMedicationLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          id: 'log-1',
          scheduled_at: MOCK_ESCALATED_LOG.scheduled_at,
          log_date: MOCK_ESCALATED_LOG.log_date,
        }),
        expect.objectContaining({ timeZone: 'Asia/Jakarta' }),
      );
    });

    // Mascot returns to remind_wave and undo banner disappears
    expect(
      await screen.findByRole('img', {
        name: MASCOT_STATES.remind_wave.altText,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /batalkan \(undo\)/i }),
    ).not.toBeInTheDocument();
  });

  it('toggles audio language between ID and Sunda and calls playCue with the selected language', async () => {
    const user = userEvent.setup();
    mockScheduleMaybeSingle.mockResolvedValue({
      data: MOCK_ACTIVE_SCHEDULE,
      error: null,
    });
    mockLogsEqDate.mockResolvedValue({
      data: [MOCK_ESCALATED_LOG],
      error: null,
    });

    render(<PatientHomePage />);

    const suToggle = await screen.findByRole('button', { name: /sunda/i });
    const idToggle = screen.getByRole('button', { name: /^id\b|indonesia/i });

    await user.click(suToggle);

    expect(mockPlayCue).toHaveBeenCalledWith('vo_remind_su', 'su');
    const suEncouragement =
      DAILY_ENCOURAGEMENTS[15 % DAILY_ENCOURAGEMENTS.length].su;
    expect(screen.getByText(suEncouragement)).toBeInTheDocument();

    await user.click(idToggle);

    expect(mockPlayCue).toHaveBeenCalledWith('vo_remind_id', 'id');

    const manualAudioBtn = screen.getByRole('button', {
      name: /putar suara penyemangat/i,
    });
    await user.click(manualAudioBtn);
    expect(mockPlayCue).toHaveBeenLastCalledWith('vo_remind_id', 'id');
  });

  it('renders error alert with #B45309 retry button and reloads data on click', async () => {
    const user = userEvent.setup();
    mockProfileSingle.mockResolvedValueOnce({
      data: null,
      error: { message: 'Koneksi bermasalah' },
    });

    render(<PatientHomePage />);

    const alertEl = await screen.findByRole('alert');
    expect(alertEl).toHaveTextContent(/koneksi bermasalah/i);

    const retryButton = screen.getByRole('button', { name: /coba lagi/i });
    expect(retryButton.className).toContain('bg-[#B45309]');

    mockProfileSingle.mockResolvedValueOnce({
      data: MOCK_PATIENT_PROFILE,
      error: null,
    });
    mockScheduleMaybeSingle.mockResolvedValueOnce({ data: null, error: null });

    await user.click(retryButton);
    expect(await screen.findByText('3201234567890001')).toBeInTheDocument();
  });

  it('rejects unsafe puskesmas_maps_url schemes and keeps normal confirmation targeting is_demo=false when demo log is active', async () => {
    const user = userEvent.setup();
    mockScheduleMaybeSingle.mockResolvedValue({
      data: {
        ...MOCK_ACTIVE_SCHEDULE,
        puskesmas_maps_url: 'javascript:alert(1)',
      },
      error: null,
    });

    const demoEscalatedLog: MedicationLog = {
      ...MOCK_ESCALATED_LOG,
      id: 'demo-log-1',
      is_demo: true,
    };

    mockLogsEqDate.mockResolvedValue({
      data: [demoEscalatedLog],
      error: null,
    });

    mockConfirmMedicationLog.mockResolvedValue({
      ...MOCK_ESCALATED_LOG,
      id: 'real-log-1',
      status: 'taken',
      taken_at: FIXED_NOW_ISO,
      is_demo: false,
    });

    render(<PatientHomePage />);

    expect(
      await screen.findByText(/mode simulasi demo aktif/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /buka peta/i }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /saya sudah minum obat/i }),
    );

    await waitFor(() => {
      expect(mockConfirmMedicationLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          scheduleId: 'sched-1',
          patientId: 'patient-1',
          logDate: '2026-12-15',
          scheduledTime: '07:00',
          isDemo: false,
        }),
      );
    });
  });

  it('filters fetchTodayLogs by active schedule_id and ignores logs from a deactivated schedule on load and realtime', async () => {
    mockScheduleMaybeSingle.mockResolvedValue({
      data: MOCK_ACTIVE_SCHEDULE,
      error: null,
    });

    const staleDeactivatedLog: MedicationLog = {
      ...MOCK_ESCALATED_LOG,
      id: 'log-old-sched',
      schedule_id: 'sched-deactivated',
      status: 'taken',
      taken_at: FIXED_NOW_ISO,
    };

    mockLogsEqDate.mockResolvedValue({
      data: [staleDeactivatedLog],
      error: null,
    });

    render(<PatientHomePage />);

    // Active schedule slot remains pending/actionable instead of adopting stale 'taken' log
    expect(
      await screen.findByRole('button', { name: /saya sudah minum obat/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/menunggu diminum/i)).toBeInTheDocument();
    expect(mockLogsOrFilter).toHaveBeenCalledWith(
      'schedule_id.eq.sched-1,is_demo.eq.true',
    );

    // Realtime medication_logs from deactivated schedule should also be ignored
    const logsHandler = realtimeHandlers.get('medication_logs');
    expect(logsHandler).toBeDefined();

    act(() => {
      logsHandler?.({
        eventType: 'UPDATE',
        new: {
          ...staleDeactivatedLog,
          id: 'log-old-sched-2',
          status: 'taken',
        },
      });
    });

    expect(
      screen.getByRole('button', { name: /saya sudah minum obat/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/semua dosis hari ini sudah diminum/i),
    ).not.toBeInTheDocument();
  });
});
