import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EDUCATION_VIDEOS,
  buildSupportiveWhatsAppUrl,
  formatQrPayload,
  type MedicationLog,
  type PmoLink,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';

const {
  mockGetUser,
  mockSignOut,
  mockRouterReplace,
  mockPmoProfileSingle,
  mockPmoLinksOrder,
  mockPmoLinkRevokeEqPmo,
  mockPatientProfilesIn,
  mockScheduleMaybeSingle,
  mockTodayLogsFilter,
  mockCalendarLogsIsDemo,
  mockCalendarLogsRange,
  mockEducationOrder,
  mockLinkPmoByCode,
  mockRemoveChannel,
  mockChannelSubscribe,
  mockToDataURL,
  realtimeHandlers,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockSignOut: vi.fn(),
  mockRouterReplace: vi.fn(),
  mockPmoProfileSingle: vi.fn(),
  mockPmoLinksOrder: vi.fn(),
  mockPmoLinkRevokeEqPmo: vi.fn(),
  mockPatientProfilesIn: vi.fn(),
  mockScheduleMaybeSingle: vi.fn(),
  mockTodayLogsFilter: vi.fn(),
  mockCalendarLogsIsDemo: vi.fn(),
  mockCalendarLogsRange: vi.fn(),
  mockEducationOrder: vi.fn(),
  mockLinkPmoByCode: vi.fn(),
  mockRemoveChannel: vi.fn(),
  mockChannelSubscribe: vi.fn(),
  mockToDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_QR'),
  realtimeHandlers: new Map<string, (payload: unknown) => void>(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/pmo',
  useRouter: () => ({
    push: vi.fn(),
    replace: mockRouterReplace,
    refresh: vi.fn(),
  }),
}));

vi.mock('qrcode', () => ({
  default: {
    toDataURL: mockToDataURL,
  },
  toDataURL: mockToDataURL,
}));

vi.mock('@ingat-obat/shared', async () => {
  const actual = await vi.importActual<typeof import('@ingat-obat/shared')>(
    '@ingat-obat/shared',
  );
  return {
    ...actual,
    linkPmoByCode: mockLinkPmoByCode,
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
        signOut: mockSignOut,
      },
      from: (table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                single: mockPmoProfileSingle,
              }),
              in: mockPatientProfilesIn,
            }),
          };
        }
        if (table === 'pmo_links') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: mockPmoLinksOrder,
                }),
              }),
            }),
            update: (payload: unknown) => ({
              eq: (col1: string, val1: string) => ({
                eq: (col2: string, val2: string) =>
                  mockPmoLinkRevokeEqPmo(payload, col1, val1, col2, val2),
              }),
            }),
          };
        }
        if (table === 'treatment_schedules') {
          return {
            select: () => ({
              eq: (_col: string, patientId: string) => ({
                eq: () => ({
                  maybeSingle: () => mockScheduleMaybeSingle(patientId),
                }),
              }),
            }),
          };
        }
        if (table === 'medication_logs') {
          return {
            select: () => ({
              eq: (_col: string, patientId: string) => ({
                eq: (col2: string, val2: unknown) => {
                  // Today logs query uses .eq('log_date', ...) -> .or(...) or .eq('is_demo', true)
                  if (col2 === 'log_date') {
                    return {
                      or: (expr: string) =>
                        mockTodayLogsFilter(patientId, val2, expr),
                      eq: (col3: string, val3: unknown) =>
                        mockTodayLogsFilter(
                          patientId,
                          val2,
                          `${col3}.eq.${String(val3)}`,
                        ),
                    };
                  }
                  // Calendar pagination query uses .eq('schedule_id', ...) -> .eq('is_demo', false)
                  return {
                    eq: (col3: string, val3: unknown) => {
                      mockCalendarLogsIsDemo(col3, val3);
                      return {
                        order: () => ({
                          order: () => ({
                            range: (from: number, to: number) =>
                              mockCalendarLogsRange(patientId, from, to),
                          }),
                        }),
                      };
                    },
                  };
                },
              }),
            }),
          };
        }
        if (table === 'education_videos') {
          return {
            select: () => ({
              order: mockEducationOrder,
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

import PmoLayout from './layout';
import PmoHomePage from './page';
import PmoCalendarPage from './calendar/page';
import PmoEducationPage from './education/page';
import PmoProfilePage from './profile/page';

const FIXED_NOW_ISO = '2026-12-15T03:00:00.000Z'; // 10:00 WIB on 2026-12-15

const MOCK_PMO_PROFILE: Profile = {
  id: 'pmo-1',
  role: 'pmo',
  full_name: 'Pak Budi Santoso',
  email: 'budi.pmo@example.com',
  nik: null,
  patient_code: null,
  phone: '081355556666',
  preferred_language: 'id',
  created_at: '2026-12-01T00:00:00.000Z',
};

const MOCK_PATIENT_1: Profile = {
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

const MOCK_PATIENT_2: Profile = {
  id: 'patient-2',
  role: 'patient',
  full_name: 'Pak Dedi Kusuma',
  email: 'dedi@example.com',
  nik: '3201234567890002',
  patient_code: 'IO-DEF456',
  phone: '081398765432',
  preferred_language: 'su',
  created_at: '2026-12-01T00:00:00.000Z',
};

const MOCK_LINK_1: PmoLink = {
  id: 'link-1',
  patient_id: 'patient-1',
  pmo_id: 'pmo-1',
  relationship_label: 'Suami',
  status: 'active',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

const MOCK_LINK_2: PmoLink = {
  id: 'link-2',
  patient_id: 'patient-2',
  pmo_id: 'pmo-1',
  relationship_label: 'Adik',
  status: 'active',
  created_at: '2026-12-02T00:00:00.000Z',
  updated_at: '2026-12-02T00:00:00.000Z',
};

const MOCK_SCHEDULE_1: TreatmentSchedule = {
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
  doctor_notes: 'Minum obat setelah makan pagi.',
  puskesmas_name: 'Puskesmas Tarogong',
  puskesmas_phone: '081298765432',
  puskesmas_maps_url: 'https://maps.google.com/?q=Puskesmas+Tarogong',
  is_active: true,
  updated_at: '2026-12-01T00:00:00.000Z',
};

const MOCK_SCHEDULE_2: TreatmentSchedule = {
  ...MOCK_SCHEDULE_1,
  id: 'sched-2',
  patient_id: 'patient-2',
  start_date: '2026-10-01',
  doctor_notes: 'Kontrol ulang tiap dua pekan.',
};

const MOCK_ESCALATED_LOG: MedicationLog = {
  id: 'log-esc-1',
  schedule_id: 'sched-1',
  patient_id: 'patient-1',
  log_date: '2026-12-15',
  scheduled_time: '07:00',
  scheduled_at: '2026-12-15T00:00:00.000Z',
  status: 'escalated_30',
  taken_at: null,
  is_demo: false,
  created_at: '2026-12-15T00:00:00.000Z',
  updated_at: '2026-12-15T00:30:00.000Z',
};

describe('PMO Portal (/pmo/*)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    realtimeHandlers.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FIXED_NOW_ISO));

    mockGetUser.mockResolvedValue({
      data: { user: { id: 'pmo-1', email: 'budi.pmo@example.com' } },
      error: null,
    });
    mockPmoProfileSingle.mockResolvedValue({
      data: MOCK_PMO_PROFILE,
      error: null,
    });
    mockPmoLinksOrder.mockResolvedValue({
      data: [MOCK_LINK_1],
      error: null,
    });
    mockPatientProfilesIn.mockResolvedValue({
      data: [MOCK_PATIENT_1],
      error: null,
    });
    mockScheduleMaybeSingle.mockResolvedValue({
      data: MOCK_SCHEDULE_1,
      error: null,
    });
    mockTodayLogsFilter.mockResolvedValue({
      data: [],
      error: null,
    });
    mockCalendarLogsRange.mockResolvedValue({
      data: [],
      error: null,
    });
    mockEducationOrder.mockResolvedValue({
      data: DEFAULT_EDUCATION_VIDEOS,
      error: null,
    });
    mockPmoLinkRevokeEqPmo.mockResolvedValue({ error: null });
    mockSignOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders mobile-first PmoLayout with 4 accessible bottom navigation tabs and /about link', () => {
    render(
      <PmoLayout>
        <div>Konten PMO</div>
      </PmoLayout>,
    );

    expect(screen.getByText('INGAT OBAT')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /tentang/i }),
    ).toHaveAttribute('href', '/about');

    const nav = screen.getByRole('navigation', { name: /navigasi pmo/i });
    const tabs = nav.querySelectorAll('a');
    expect(tabs).toHaveLength(4);

    expect(screen.getByRole('link', { name: /beranda/i })).toHaveAttribute(
      'href',
      '/pmo',
    );
    expect(screen.getByRole('link', { name: /kalender/i })).toHaveAttribute(
      'href',
      '/pmo/calendar',
    );
    expect(screen.getByRole('link', { name: /edukasi/i })).toHaveAttribute(
      'href',
      '/pmo/education',
    );
    expect(screen.getByRole('link', { name: /profil/i })).toHaveAttribute(
      'href',
      '/pmo/profile',
    );

    for (const tab of Array.from(tabs)) {
      expect(tab.className).toContain('min-h-[56px]');
    }
  });

  it('renders connect-patient form when no patients are linked, validates QR payload, and calls linkPmoByCode', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    mockPmoLinksOrder
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [MOCK_LINK_1], error: null });

    mockLinkPmoByCode.mockResolvedValue(MOCK_LINK_1);

    render(<PmoHomePage />);

    const codeInput = await screen.findByLabelText(/kode referral/i);
    const relationInput = screen.getByLabelText(/hubungan/i);

    // Reject wrong QR kind without calling linkPmoByCode
    await user.type(codeInput, 'ingatobat:pmo:budi.pmo@example.com');
    await user.click(
      screen.getByRole('button', { name: /hubungkan pasien/i }),
    );
    expect(mockLinkPmoByCode).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent(/kode undangan/i);

    // Submit valid 6-char referral code
    await user.clear(codeInput);
    await user.type(codeInput, 'abc234');
    await user.type(relationInput, 'Suami');
    await user.click(
      screen.getByRole('button', { name: /hubungkan pasien/i }),
    );

    await waitFor(() => {
      expect(mockLinkPmoByCode).toHaveBeenCalledWith(
        expect.anything(),
        'ABC234',
        'Suami',
      );
    });

    expect(
      await screen.findByRole('heading', { name: /ibu siti aminah/i }),
    ).toBeInTheDocument();
  });

  it('accepts official ingatobat:invite:<code> QR payload in connect-patient form', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    mockPmoLinksOrder
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [MOCK_LINK_1], error: null });
    mockLinkPmoByCode.mockResolvedValue(MOCK_LINK_1);

    render(<PmoHomePage />);

    const codeInput = await screen.findByLabelText(/kode referral/i);
    await user.type(codeInput, formatQrPayload('invite', 'XYZ789'));
    await user.click(
      screen.getByRole('button', { name: /hubungkan pasien/i }),
    );

    await waitFor(() => {
      expect(mockLinkPmoByCode).toHaveBeenCalledWith(
        expect.anything(),
        'XYZ789',
        '',
      );
    });
  });

  it('displays 30-min escalation banner with tel: and supportive WhatsApp links (ID & Sunda) and responds to Realtime demo logs', async () => {
    mockTodayLogsFilter.mockResolvedValue({
      data: [MOCK_ESCALATED_LOG],
      error: null,
    });

    render(<PmoHomePage />);

    expect(
      await screen.findByText(/perlu perhatian \(lewat 30 menit\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/hari ke-15 dari 180/i)).toBeInTheDocument();
    expect(screen.getByText(/fase intensif/i)).toBeInTheDocument();
    expect(
      screen.getByText(/minum obat setelah makan pagi\./i),
    ).toBeInTheDocument();

    const telLink = screen.getByRole('link', { name: /telepon/i });
    expect(telLink).toHaveAttribute('href', 'tel:081234567890');

    const waIdLink = screen.getByRole('link', {
      name: /whatsapp.*indonesia/i,
    });
    expect(waIdLink).toHaveAttribute(
      'href',
      buildSupportiveWhatsAppUrl('081234567890', 'Ibu Siti Aminah', 'id'),
    );

    const waSuLink = screen.getByRole('link', {
      name: /whatsapp.*sunda/i,
    });
    expect(waSuLink).toHaveAttribute(
      'href',
      buildSupportiveWhatsAppUrl('081234567890', 'Ibu Siti Aminah', 'su'),
    );

    // Simulate patient confirming medication via Supabase Realtime
    const logsHandler = realtimeHandlers.get('medication_logs');
    expect(logsHandler).toBeDefined();

    act(() => {
      logsHandler?.({
        eventType: 'UPDATE',
        new: {
          ...MOCK_ESCALATED_LOG,
          status: 'taken',
          taken_at: '2026-12-15T01:05:00.000Z',
        },
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/perlu perhatian \(lewat 30 menit\)/i),
      ).not.toBeInTheDocument();
    });
    expect(screen.getAllByText(/sudah minum/i).length).toBeGreaterThan(0);

    // Simulate Showcase Demo Mode escalation (is_demo: true) arriving over Realtime
    act(() => {
      logsHandler?.({
        eventType: 'INSERT',
        new: {
          ...MOCK_ESCALATED_LOG,
          id: 'demo-log-1',
          is_demo: true,
          status: 'escalated_30',
        },
      });
    });

    expect(
      await screen.findByText(/perlu perhatian \(lewat 30 menit\)/i),
    ).toBeInTheDocument();
  });

  it('supports multi-patient selector when >1 active pmo_links exist', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    mockPmoLinksOrder.mockResolvedValue({
      data: [MOCK_LINK_1, MOCK_LINK_2],
      error: null,
    });
    mockPatientProfilesIn.mockResolvedValue({
      data: [MOCK_PATIENT_1, MOCK_PATIENT_2],
      error: null,
    });
    mockScheduleMaybeSingle.mockImplementation((patientId: string) =>
      Promise.resolve({
        data: patientId === 'patient-2' ? MOCK_SCHEDULE_2 : MOCK_SCHEDULE_1,
        error: null,
      }),
    );

    render(<PmoHomePage />);

    const selector = await screen.findByLabelText(/pilih pasien/i);
    expect(selector).toBeInTheDocument();
    expect(
      screen.getByText(/minum obat setelah makan pagi\./i),
    ).toBeInTheDocument();

    await user.selectOptions(selector, 'patient-2');

    expect(
      await screen.findByText(/kontrol ulang tiap dua pekan\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/fase lanjutan/i)).toBeInTheDocument();
  });

  it('handles pmo_links Realtime revocation cleanly under StrictMode by switching to next patient and clearing when empty without duplicate loads', async () => {
    let currentLinks = [MOCK_LINK_1, MOCK_LINK_2];
    let currentProfiles = [MOCK_PATIENT_1, MOCK_PATIENT_2];

    mockPmoLinksOrder.mockImplementation(() =>
      Promise.resolve({ data: currentLinks, error: null }),
    );
    mockPatientProfilesIn.mockImplementation(() =>
      Promise.resolve({ data: currentProfiles, error: null }),
    );
    mockScheduleMaybeSingle.mockImplementation((patientId: string) =>
      Promise.resolve({
        data: patientId === 'patient-2' ? MOCK_SCHEDULE_2 : MOCK_SCHEDULE_1,
        error: null,
      }),
    );

    render(
      <StrictMode>
        <PmoHomePage />
      </StrictMode>,
    );

    expect(
      await screen.findByRole('heading', { name: /ibu siti aminah/i }),
    ).toBeInTheDocument();

    const pmoLinksHandler = realtimeHandlers.get('pmo_links');
    expect(pmoLinksHandler).toBeDefined();

    mockScheduleMaybeSingle.mockClear();

    // Revoke currently selected patient-1 -> switches cleanly to patient-2
    currentLinks = [MOCK_LINK_2];
    currentProfiles = [MOCK_PATIENT_2];

    act(() => {
      pmoLinksHandler?.({
        eventType: 'UPDATE',
        new: { ...MOCK_LINK_1, status: 'revoked' },
      });
    });

    expect(
      await screen.findByRole('heading', { name: /pak dedi kusuma/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/kontrol ulang tiap dua pekan\./i),
    ).toBeInTheDocument();
    expect(mockScheduleMaybeSingle).toHaveBeenCalledTimes(1);
    expect(mockScheduleMaybeSingle).toHaveBeenCalledWith('patient-2');

    // Revoke remaining patient-2 -> clears to empty connect-patient state
    currentLinks = [];
    currentProfiles = [];

    act(() => {
      pmoLinksHandler?.({
        eventType: 'UPDATE',
        new: { ...MOCK_LINK_2, status: 'revoked' },
      });
    });

    expect(
      await screen.findByRole('heading', { name: /hubungkan dengan pasien/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /pak dedi kusuma/i }),
    ).not.toBeInTheDocument();
  });

  it('renders PmoCalendarPage with non-demo paginated logs, ComplianceCalendar, and unlocked WEEKLY_BADGES count', async () => {
    const week1Logs: MedicationLog[] = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ].map((dateStr, i) => ({
      id: `cal-log-${i}`,
      schedule_id: 'sched-1',
      patient_id: 'patient-1',
      log_date: dateStr,
      scheduled_time: '07:00',
      scheduled_at: `${dateStr}T00:00:00.000Z`,
      status: 'taken',
      taken_at: `${dateStr}T00:05:00.000Z`,
      is_demo: false,
      created_at: `${dateStr}T00:00:00.000Z`,
      updated_at: `${dateStr}T00:05:00.000Z`,
    }));

    mockCalendarLogsRange.mockResolvedValue({
      data: week1Logs,
      error: null,
    });

    render(<PmoCalendarPage />);

    expect(
      await screen.findByText(/kalender & lencana kepatuhan/i),
    ).toBeInTheDocument();
    expect(mockCalendarLogsIsDemo).toHaveBeenCalledWith('is_demo', false);
    expect(screen.getByText('1/26')).toBeInTheDocument();
    expect(screen.getByText(/langkah pertama/i)).toBeInTheDocument();
  });

  it('renders PmoEducationPage with video subtitles and source onError fallback', async () => {
    const { container } = render(<PmoEducationPage />);

    expect(
      await screen.findByText(DEFAULT_EDUCATION_VIDEOS[0].title),
    ).toBeInTheDocument();

    const sources = container.querySelectorAll('video source');
    expect(sources.length).toBeGreaterThan(0);

    const tracks = container.querySelectorAll('video track[kind="subtitles"]');
    expect(tracks.length).toBeGreaterThan(0);

    fireEvent.error(sources[0]);
    expect(
      await screen.findByText(/berkas video belum diunggah/i),
    ).toBeInTheDocument();
  });

  it('renders PmoProfilePage with PMO QR payload and revokes patient monitoring via Keluar dari Pantauan', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(<PmoProfilePage />);

    expect(
      await screen.findByText('QR Akun PMO Anda'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('ingatobat:pmo:budi.pmo@example.com'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ibu Siti Aminah')).toBeInTheDocument();

    const leaveButton = screen.getByRole('button', {
      name: /keluar dari pantauan/i,
    });
    await user.click(leaveButton);

    await waitFor(() => {
      expect(mockPmoLinkRevokeEqPmo).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'revoked' }),
        'id',
        'link-1',
        'pmo_id',
        'pmo-1',
      );
    });

    expect(
      await screen.findByText(/belum ada pasien yang dipantau/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /tentang/i }),
    ).toHaveAttribute('href', '/about');
    expect(
      screen.getByRole('button', { name: /keluar akun/i }),
    ).toBeInTheDocument();
  });
});
