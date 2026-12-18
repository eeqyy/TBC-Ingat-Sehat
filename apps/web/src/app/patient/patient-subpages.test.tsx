import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EDUCATION_VIDEOS,
  WEEKLY_BADGES,
  type EducationVideo,
  type MedicationLog,
  type PmoInvite,
  type PmoLink,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';

const {
  mockGetUser,
  mockSignOut,
  mockRouterPush,
  mockRouterReplace,
  mockProfileSingle,
  mockProfileUpdateEq,
  mockPmoProfilesIn,
  mockScheduleMaybeSingle,
  mockLogsRange,
  mockLogsEqIsDemo,
  mockEducationOrder,
  mockInviteLimit,
  mockInviteDeleteEq,
  mockInviteInsertSingle,
  mockPmoLinksOrder,
  mockPmoLinkRevokeEqPatient,
  mockLinkPmoByEmail,
  mockTriggerDemoEscalation,
  mockResetDemoLogs,
  mockPlayCue,
  mockStopCurrentAudio,
  mockToDataURL,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockSignOut: vi.fn(),
  mockRouterPush: vi.fn(),
  mockRouterReplace: vi.fn(),
  mockProfileSingle: vi.fn(),
  mockProfileUpdateEq: vi.fn(),
  mockPmoProfilesIn: vi.fn(),
  mockScheduleMaybeSingle: vi.fn(),
  mockLogsRange: vi.fn(),
  mockLogsEqIsDemo: vi.fn(),
  mockEducationOrder: vi.fn(),
  mockInviteLimit: vi.fn(),
  mockInviteDeleteEq: vi.fn(),
  mockInviteInsertSingle: vi.fn(),
  mockPmoLinksOrder: vi.fn(),
  mockPmoLinkRevokeEqPatient: vi.fn(),
  mockLinkPmoByEmail: vi.fn(),
  mockTriggerDemoEscalation: vi.fn(),
  mockResetDemoLogs: vi.fn(),
  mockPlayCue: vi.fn().mockResolvedValue(true),
  mockStopCurrentAudio: vi.fn(),
  mockToDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_QR'),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/patient/calendar',
  useRouter: () => ({
    push: mockRouterPush,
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
    linkPmoByEmail: mockLinkPmoByEmail,
    triggerDemoEscalation: mockTriggerDemoEscalation,
    resetDemoLogs: mockResetDemoLogs,
  };
});

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: mockProfileSingle,
            }),
            in: mockPmoProfilesIn,
          }),
          update: (payload: unknown) => ({
            eq: (col: string, val: string) =>
              mockProfileUpdateEq(payload, col, val),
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
                eq: (col: string, val: unknown) => {
                  mockLogsEqIsDemo(col, val);
                  return {
                    order: () => ({
                      order: () => ({
                        range: mockLogsRange,
                      }),
                    }),
                  };
                },
              }),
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
      if (table === 'pmo_invites') {
        return {
          select: () => ({
            eq: () => ({
              gt: () => ({
                order: () => ({
                  limit: mockInviteLimit,
                }),
              }),
            }),
          }),
          delete: () => ({
            eq: (col: string, val: string) => mockInviteDeleteEq(col, val),
          }),
          insert: (row: unknown) => ({
            select: () => ({
              single: () => mockInviteInsertSingle(row),
            }),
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
                mockPmoLinkRevokeEqPatient(payload, col1, val1, col2, val2),
            }),
          }),
        };
      }
      return {};
    },
  }),
}));

import PatientCalendarPage from './calendar/page';
import PatientEducationPage from './education/page';
import PatientPmoPage from './pmo/page';
import PatientSettingsPage from './settings/page';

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
  doctor_notes: 'Minum setelah sarapan.',
  puskesmas_name: 'Puskesmas Garut Kota',
  puskesmas_phone: '081211112222',
  puskesmas_maps_url: 'https://maps.google.com/?q=Garut',
  is_active: true,
  updated_at: '2026-12-01T00:00:00.000Z',
};

function makeTakenLog(dateStr: string, index: number): MedicationLog {
  return {
    id: `log-${index}`,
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
  };
}

const WEEK_1_TAKEN_LOGS: MedicationLog[] = [
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
  '2026-12-07',
].map((dateStr, idx) => makeTakenLog(dateStr, idx + 1));

const MOCK_INVITE: PmoInvite = {
  id: 'inv-1',
  patient_id: 'patient-1',
  invite_code: 'PMO789',
  expires_at: '2026-12-31T23:59:59.000Z',
  created_at: '2026-12-10T00:00:00.000Z',
};

const MOCK_PMO_LINK: PmoLink = {
  id: 'link-1',
  patient_id: 'patient-1',
  pmo_id: 'pmo-1',
  relationship_label: 'Anak Kandung',
  status: 'active',
  created_at: '2026-12-02T00:00:00.000Z',
  updated_at: '2026-12-02T00:00:00.000Z',
};

const MOCK_PMO_PROFILE: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'> = {
  id: 'pmo-1',
  full_name: 'Budi Santoso',
  email: 'budi.pmo@example.com',
  phone: '081299998888',
};

describe('Patient subpages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'patient-1', email: 'siti@example.com' } },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
    mockProfileSingle.mockResolvedValue({
      data: MOCK_PATIENT_PROFILE,
      error: null,
    });
    mockProfileUpdateEq.mockResolvedValue({ error: null });
    mockScheduleMaybeSingle.mockResolvedValue({
      data: MOCK_ACTIVE_SCHEDULE,
      error: null,
    });
    mockLogsRange.mockResolvedValue({
      data: WEEK_1_TAKEN_LOGS,
      error: null,
    });
    mockEducationOrder.mockResolvedValue({
      data: [...DEFAULT_EDUCATION_VIDEOS],
      error: null,
    });
    mockInviteLimit.mockResolvedValue({
      data: [MOCK_INVITE],
      error: null,
    });
    mockInviteDeleteEq.mockResolvedValue({ error: null });
    mockInviteInsertSingle.mockImplementation(async (row: { invite_code: string }) => ({
      data: {
        id: 'inv-2',
        patient_id: 'patient-1',
        invite_code: row.invite_code,
        expires_at: '2026-12-31T23:59:59.000Z',
        created_at: '2026-12-15T00:00:00.000Z',
      },
      error: null,
    }));
    mockPmoLinksOrder.mockResolvedValue({
      data: [MOCK_PMO_LINK],
      error: null,
    });
    mockPmoProfilesIn.mockResolvedValue({
      data: [MOCK_PMO_PROFILE],
      error: null,
    });
    mockPmoLinkRevokeEqPatient.mockResolvedValue({ error: null });
    mockLinkPmoByEmail.mockResolvedValue({
      ...MOCK_PMO_LINK,
      id: 'link-2',
    });
    mockTriggerDemoEscalation.mockResolvedValue({
      id: 'demo-log-1',
      schedule_id: 'sched-1',
      patient_id: 'patient-1',
      log_date: '2026-12-15',
      scheduled_time: '07:00',
      scheduled_at: '2026-12-15T00:00:00.000Z',
      status: 'pending',
      taken_at: null,
      is_demo: true,
      created_at: '2026-12-15T00:00:00.000Z',
      updated_at: '2026-12-15T00:00:00.000Z',
    });
    mockResetDemoLogs.mockResolvedValue(1);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('/patient/calendar', () => {
    it('renders ComplianceCalendar, real non-demo adherence summary, and 26 weekly badges with unlocked/locked states', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(new Date('2026-12-08T03:00:00.000Z'));

      render(<PatientCalendarPage />);

      expect(
        await screen.findByRole('region', {
          name: /kalender kepatuhan minum obat/i,
        }),
      ).toBeInTheDocument();

      expect(mockLogsEqIsDemo).toHaveBeenCalledWith('is_demo', false);

      // Days 1-7 taken out of 8 days up to 2026-12-08 -> 88% (7/8)
      expect(screen.getByText('88%')).toBeInTheDocument();
      expect(screen.getByText('7/8 dosis')).toBeInTheDocument();

      // Week 1 unlocked, Week 2..26 locked
      const week1Badge = screen.getByLabelText(/pekan 1: langkah pertama - terbuka/i);
      const week2Badge = screen.getByLabelText(/pekan 2: ritme baik - terkunci/i);
      expect(week1Badge).toBeInTheDocument();
      expect(week2Badge).toBeInTheDocument();

      // All 26 badges are rendered
      for (const badge of WEEKLY_BADGES) {
        expect(screen.getByText(badge.title)).toBeInTheDocument();
      }
    });
  });

  describe('/patient/education', () => {
    it('renders education videos with explicit dimensions, Indonesian VTT subtitle tracks, and falls back to DEFAULT_EDUCATION_VIDEOS when empty', async () => {
      mockEducationOrder.mockResolvedValueOnce({
        data: [],
        error: null,
      });

      const { container } = render(<PatientEducationPage />);

      for (const video of DEFAULT_EDUCATION_VIDEOS) {
        expect(await screen.findByText(video.title)).toBeInTheDocument();
        expect(screen.getByText(video.description)).toBeInTheDocument();
      }

      const videoElements = container.querySelectorAll('video');
      expect(videoElements).toHaveLength(DEFAULT_EDUCATION_VIDEOS.length);
      videoElements.forEach((videoEl) => {
        expect(videoEl).toHaveAttribute('controls');
        expect(videoEl).toHaveAttribute('playsinline');
        expect(videoEl).toHaveAttribute('width');
        expect(videoEl).toHaveAttribute('height');

        const trackEl = videoEl.querySelector('track');
        expect(trackEl).not.toBeNull();
        expect(trackEl).toHaveAttribute('kind', 'subtitles');
        expect(trackEl).toHaveAttribute('srclang', 'id');
        expect(trackEl).toHaveAttribute('default');
      });
    });

    it('renders database education_videos ordered by sort_order when available', async () => {
      const customVideo: EducationVideo = {
        id: 'edu-custom-1',
        title: 'Panduan Minum Obat TB Khusus',
        description: 'Ringkasan edukasi dari database Puskesmas.',
        duration_seconds: 35,
        video_url: '/media/videos/custom.mp4',
        subtitle_vtt_url: '/media/videos/custom.id.vtt',
        thumbnail_url: null,
        category: 'dasar-pengobatan',
        sort_order: 1,
      };
      mockEducationOrder.mockResolvedValueOnce({
        data: [customVideo],
        error: null,
      });

      render(<PatientEducationPage />);

      expect(await screen.findByText(customVideo.title)).toBeInTheDocument();
      expect(screen.getByText(customVideo.description)).toBeInTheDocument();
    });

    it('renders fallback notice when the <source> media error event fires', async () => {
      const { container } = render(<PatientEducationPage />);

      expect(
        await screen.findByText(DEFAULT_EDUCATION_VIDEOS[0].title),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/berkas video belum diunggah pada perangkat ini/i),
      ).not.toBeInTheDocument();

      const firstSource = container.querySelector('video source');
      expect(firstSource).not.toBeNull();
      fireEvent.error(firstSource!);

      expect(
        await screen.findByText(/berkas video belum diunggah pada perangkat ini/i),
      ).toBeInTheDocument();
    });
  });

  describe('/patient/pmo', () => {
    it('shows 6-char referral code + invite QR, links PMO by email or pmo QR, rejects wrong QR kind, and revokes active PMO link', async () => {
      const user = userEvent.setup();
      render(<PatientPmoPage />);

      expect(await screen.findByText('PMO789')).toBeInTheDocument();
      expect(screen.getByText('ingatobat:invite:PMO789')).toBeInTheDocument();
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
      expect(screen.getByText('Anak Kandung')).toBeInTheDocument();

      const pmoInput = screen.getByLabelText(
        /email akun pmo atau tempel kode qr pmo/i,
      );
      const relationInput = screen.getByLabelText(/hubungan dengan pasien/i);
      const submitBtn = screen.getByRole('button', { name: /tautkan pmo/i });

      // 1) Reject wrong QR kind (ingatobat:patient:...) without calling linkPmoByEmail
      await user.type(pmoInput, 'ingatobat:patient:IO-ABC123');
      await user.click(submitBtn);

      expect(
        await screen.findByText(/bukan qr akun pmo/i),
      ).toBeInTheDocument();
      expect(mockLinkPmoByEmail).not.toHaveBeenCalled();

      // 1b) Reject random external URL without calling linkPmoByEmail
      await user.clear(pmoInput);
      await user.type(pmoInput, 'https://example.com');
      await user.click(submitBtn);

      expect(
        await screen.findByText(/kode qr tidak dikenali/i),
      ).toBeInTheDocument();
      expect(mockLinkPmoByEmail).not.toHaveBeenCalled();

      // 2) Accept PMO email + relationship label
      await user.clear(pmoInput);
      await user.type(pmoInput, 'keluarga@example.com');
      await user.type(relationInput, 'Istri');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(mockLinkPmoByEmail).toHaveBeenCalledWith(
          expect.anything(),
          'keluarga@example.com',
          'Istri',
        );
      });

      // 3) Accept valid ingatobat:pmo:<email> QR payload
      await user.clear(pmoInput);
      await user.clear(relationInput);
      await user.type(pmoInput, 'ingatobat:pmo:Kakak@Example.com');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(mockLinkPmoByEmail).toHaveBeenCalledWith(
          expect.anything(),
          'kakak@example.com',
          '',
        );
      });

      // 4) Revoke active PMO access
      const revokeBtn = screen.getByRole('button', {
        name: /cabut akses budi santoso/i,
      });
      await user.click(revokeBtn);

      await waitFor(() => {
        expect(mockPmoLinkRevokeEqPatient).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'revoked' }),
          'id',
          'link-1',
          'patient_id',
          'patient-1',
        );
      });
    });

    it('regenerates a 6-char referral invite code and revokes prior invites first', async () => {
      const user = userEvent.setup();
      render(<PatientPmoPage />);

      expect(await screen.findByText('PMO789')).toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: /buat kode undangan baru/i }),
      );

      await waitFor(() => {
        expect(mockInviteDeleteEq).toHaveBeenCalledWith(
          'patient_id',
          'patient-1',
        );
        expect(mockInviteInsertSingle).toHaveBeenCalledWith(
          expect.objectContaining({
            patient_id: 'patient-1',
            invite_code: expect.stringMatching(/^[A-Z0-9]{6}$/),
          }),
        );
      });
    });
  });

  describe('/patient/settings', () => {
    it('toggles Bahasa Indonesia/Sunda audio, triggers Demo Simulation Mode stages & Reset Demo, and links to /about', async () => {
      const user = userEvent.setup();
      render(<PatientSettingsPage />);

      // Wait for profile load
      const idBtn = await screen.findByRole('button', {
        name: /bahasa indonesia/i,
      });
      const suBtn = screen.getByRole('button', { name: /basa sunda/i });

      expect(idBtn).toHaveAttribute('aria-pressed', 'true');
      expect(suBtn).toHaveAttribute('aria-pressed', 'false');

      // Switch to Sundanese and test audio
      await user.click(suBtn);
      await waitFor(() => {
        expect(mockProfileUpdateEq).toHaveBeenCalledWith(
          { preferred_language: 'su' },
          'id',
          'patient-1',
        );
      });

      await user.click(
        screen.getByRole('button', {
          name: /tes alarm & suara penyemangat/i,
        }),
      );
      expect(mockPlayCue).toHaveBeenCalledWith('vo_remind_su', 'su');

      // Link to /about
      const aboutLink = screen.getByRole('link', {
        name: /tentang, disclaimer medis & kredit/i,
      });
      expect(aboutLink).toHaveAttribute('href', '/about');

      // Demo accordion is closed by default
      const demoToggle = screen.getByRole('button', {
        name: /mode simulasi demo \(showcase\)/i,
      });
      expect(demoToggle).toHaveAttribute('aria-expanded', 'false');
      expect(
        screen.queryByRole('button', { name: /menit ke-0/i }),
      ).not.toBeInTheDocument();

      // Open Demo accordion and trigger all 3 escalation stages + taken + reset
      await user.click(demoToggle);
      expect(demoToggle).toHaveAttribute('aria-expanded', 'true');

      await user.click(screen.getByRole('button', { name: /menit ke-0/i }));
      await waitFor(() => {
        expect(mockTriggerDemoEscalation).toHaveBeenCalledWith(
          expect.anything(),
          'minute_0',
        );
      });

      await user.click(screen.getByRole('button', { name: /menit ke-15/i }));
      await waitFor(() => {
        expect(mockTriggerDemoEscalation).toHaveBeenCalledWith(
          expect.anything(),
          'minute_15',
        );
      });

      await user.click(screen.getByRole('button', { name: /menit ke-30/i }));
      await waitFor(() => {
        expect(mockTriggerDemoEscalation).toHaveBeenCalledWith(
          expect.anything(),
          'minute_30',
        );
      });

      await user.click(
        screen.getByRole('button', { name: /tandai diminum \(demo\)/i }),
      );
      await waitFor(() => {
        expect(mockTriggerDemoEscalation).toHaveBeenCalledWith(
          expect.anything(),
          'taken',
        );
      });

      await user.click(screen.getByRole('button', { name: /reset demo/i }));
      await waitFor(() => {
        expect(mockResetDemoLogs).toHaveBeenCalledWith(expect.anything());
      });

      // Sign out button
      await user.click(screen.getByRole('button', { name: /keluar akun/i }));
      await waitFor(() => {
        expect(mockSignOut).toHaveBeenCalled();
        expect(mockRouterReplace).toHaveBeenCalledWith('/login');
      });
    });

    it('rolls back optimistic language selection if saving to profiles fails', async () => {
      const user = userEvent.setup();
      mockProfileUpdateEq.mockResolvedValueOnce({
        error: { message: 'Gagal menyimpan bahasa' },
      });

      render(<PatientSettingsPage />);

      const idBtn = await screen.findByRole('button', {
        name: /bahasa indonesia/i,
      });
      const suBtn = screen.getByRole('button', { name: /basa sunda/i });

      expect(idBtn).toHaveAttribute('aria-pressed', 'true');
      await user.click(suBtn);

      expect(
        await screen.findByText(/gagal menyimpan bahasa/i),
      ).toBeInTheDocument();
      expect(idBtn).toHaveAttribute('aria-pressed', 'true');
      expect(suBtn).toHaveAttribute('aria-pressed', 'false');
    });
  });
});
