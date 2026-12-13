'use client';

import { useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  ExternalLink,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';
import {
  DEFAULT_TIMEZONE,
  type MedicationLog,
  type MedicationLogStatus,
  type PmoLink,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';

export interface PmoLinkWithProfile {
  link: PmoLink;
  pmoProfile: Profile | null;
}

export interface PatientAdherenceHistoryProps {
  schedule: TreatmentSchedule | null;
  logs: MedicationLog[];
  pmoLinks: PmoLinkWithProfile[];
}

type LogStatusFilter = 'all' | MedicationLogStatus;

const LOG_STATUS_BADGES: Readonly<
  Record<MedicationLogStatus, { label: string; className: string }>
> = {
  taken: {
    label: 'Sudah Diminum',
    className: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]',
  },
  pending: {
    label: 'Menunggu Konfirmasi',
    className: 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
  },
  reminded_15: {
    label: 'Pengingat 15 Menit',
    className: 'border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
  },
  escalated_30: {
    label: 'Eskalasi 30 Menit',
    className: 'border border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]',
  },
  missed: {
    label: 'Terlewat',
    className: 'border border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]',
  },
};

const PAGE_SIZE = 20;

function getSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatDateTimeInZone(isoString: string | null, timeZone: string): string {
  if (!isoString) {
    return 'Belum dikonfirmasi';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Waktu tidak valid';
  }
  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/** Displays Puskesmas referral info, linked PMOs, and real (non-demo) medication dose logs. */
export function PatientAdherenceHistory({
  schedule,
  logs,
  pmoLinks,
}: PatientAdherenceHistoryProps) {
  const [statusFilter, setStatusFilter] = useState<LogStatusFilter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const timeZone = schedule?.timezone || DEFAULT_TIMEZONE;
  const safeMapsUrl = getSafeExternalUrl(schedule?.puskesmas_maps_url);

  const realLogs = useMemo(() => {
    return logs
      .filter((log) => !log.is_demo)
      .slice()
      .sort((a, b) => {
        if (a.log_date !== b.log_date) {
          return b.log_date.localeCompare(a.log_date);
        }
        return b.scheduled_time.localeCompare(a.scheduled_time);
      });
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (statusFilter === 'all') {
      return realLogs;
    }
    return realLogs.filter((log) => log.status === statusFilter);
  }, [realLogs, statusFilter]);

  const visibleLogs = filteredLogs.slice(0, visibleCount);
  const hasMoreLogs = filteredLogs.length > visibleCount;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section
          aria-label="Informasi Puskesmas rujukan dan catatan dokter"
          className="rounded-3xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-center gap-3 border-b border-[#E2E8F0] pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Puskesmas Rujukan & Catatan
              </h2>
              <p className="text-xs font-medium text-[#475569]">
                Kontak fasilitas kesehatan dan pesan klinis yang tampil di HP
                pasien dan PMO.
              </p>
            </div>
          </div>

          {!schedule ? (
            <p className="mt-4 text-sm text-[#475569]">
              Informasi Puskesmas rujukan akan tampil setelah jadwal pengobatan
              dibuat.
            </p>
          ) : (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4 rounded-xl bg-[#F8FAFC] p-3">
                <dt className="font-semibold text-[#334155]">Puskesmas</dt>
                <dd className="text-right font-bold text-[#0F172A]">
                  {schedule.puskesmas_name || 'Belum diisi'}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-4 rounded-xl bg-[#F8FAFC] p-3">
                <dt className="flex items-center gap-1.5 font-semibold text-[#334155]">
                  <Phone className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>Telepon Puskesmas</span>
                </dt>
                <dd className="text-right font-bold text-[#0F172A]">
                  {schedule.puskesmas_phone ? (
                    <a
                      href={`tel:${schedule.puskesmas_phone}`}
                      className="text-[#0F766E] underline-offset-4 hover:underline"
                    >
                      {schedule.puskesmas_phone}
                    </a>
                  ) : (
                    'Belum diisi'
                  )}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-4 rounded-xl bg-[#F8FAFC] p-3">
                <dt className="flex items-center gap-1.5 font-semibold text-[#334155]">
                  <MapPin className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>Lokasi Peta</span>
                </dt>
                <dd className="text-right font-bold">
                  {safeMapsUrl ? (
                    <a
                      href={safeMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0F766E] underline-offset-4 hover:underline"
                    >
                      <span>Buka Peta</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-[#475569]">Belum tersedia</span>
                  )}
                </dd>
              </div>

              <div className="rounded-xl bg-[#F0FDFA] p-3.5">
                <dt className="text-xs font-bold tracking-wide text-[#0F766E] uppercase">
                  Catatan Dokter
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#0F172A]">
                  {schedule.doctor_notes || 'Belum ada catatan khusus dari dokter.'}
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section
          aria-label="Daftar pendamping minum obat terhubung"
          className="rounded-3xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-center gap-3 border-b border-[#E2E8F0] pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                PMO / Pendamping Minum Obat
              </h2>
              <p className="text-xs font-medium text-[#475569]">
                Keluarga atau pendamping yang terhubung dan menerima eskalasi 30
                menit.
              </p>
            </div>
          </div>

          {pmoLinks.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center">
              <p className="text-sm font-bold text-[#0F172A]">
                Belum Ada PMO Terhubung
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Pasien dapat mengundang keluarga atau pendamping melalui QR/kode
                referal di aplikasi pasien.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {pmoLinks.map(({ link, pmoProfile }) => {
                const isActive = link.status === 'active';
                return (
                  <li
                    key={link.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-[#0F172A]">
                        {pmoProfile?.full_name ?? 'Pendamping Terdaftar'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        {link.relationship_label
                          ? `Hubungan: ${link.relationship_label}`
                          : 'Pendamping keluarga'}
                        {pmoProfile?.phone ? ` | ${pmoProfile.phone}` : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                        isActive
                          ? 'border border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]'
                          : 'border border-[#CBD5E1] bg-white text-[#475569]'
                      }`}
                    >
                      {isActive ? 'Aktif' : 'Dicabut'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section
        aria-label="Riwayat dosis minum obat nyata"
        className="rounded-3xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Riwayat Dosis Harian (Data Nyata)
              </h2>
              <p className="text-xs font-medium text-[#475569]">
                Menampilkan {filteredLogs.length} catatan dosis nyata pasien
                (simulasi demo dikecualikan).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="history-status-filter"
              className="text-xs font-bold text-[#334155]"
            >
              Filter Status:
            </label>
            <select
              id="history-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as LogStatusFilter);
                setVisibleCount(PAGE_SIZE);
              }}
              className="min-h-[44px] rounded-xl border border-[#94A3B8] bg-white px-3 text-xs font-bold text-[#0F172A] focus:border-[#0F766E]"
            >
              <option value="all">Semua Status</option>
              <option value="taken">Sudah Diminum</option>
              <option value="escalated_30">Eskalasi 30 Menit</option>
              <option value="reminded_15">Pengingat 15 Menit</option>
              <option value="missed">Terlewat</option>
              <option value="pending">Menunggu Konfirmasi</option>
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center">
            <p className="text-sm font-bold text-[#0F172A]">
              Belum Ada Catatan Dosis Nyata
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Catatan minum obat pasien akan tampil secara langsung di tabel ini
              begitu dosis mulai dijadwalkan atau dikonfirmasi.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-xs font-bold tracking-wide text-[#475569] uppercase">
                    <th scope="col" className="py-3 pr-4">
                      Tanggal
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Jam Jadwal
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Status
                    </th>
                    <th scope="col" className="py-3 pl-4">
                      Waktu Konfirmasi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {visibleLogs.map((log) => {
                    const badge = LOG_STATUS_BADGES[log.status];
                    return (
                      <tr key={log.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 pr-4 font-mono text-xs font-bold text-[#0F172A]">
                          {log.log_date}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#334155]">
                          {log.scheduled_time.slice(0, 5)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 text-xs text-[#475569]">
                          {formatDateTimeInZone(log.taken_at, timeZone)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {hasMoreLogs ? (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#0F766E] px-5 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
                >
                  Muat Lebih Banyak ({filteredLogs.length - visibleCount}{' '}
                  tersisa)
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
