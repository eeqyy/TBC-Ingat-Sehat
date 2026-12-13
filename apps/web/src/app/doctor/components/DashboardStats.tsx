import { AlertTriangle, CalendarClock, CheckCircle2, Users } from 'lucide-react';

/** Aggregated non-demo clinic metrics displayed at the top of the Doctor dashboard. */
export interface DoctorDashboardStatsData {
  totalPatients: number;
  scheduledPatientsCount: number;
  averageCompliancePercent: number;
  todayTakenCount: number;
  todayScheduledCount: number;
  needsAttentionCount: number;
  awaitingScheduleCount: number;
}

export interface DashboardStatsProps {
  stats: DoctorDashboardStatsData;
}

/** Summary KPI cards for TB treatment adherence, today's doses, attention alerts, and awaiting schedules. */
export function DashboardStats({ stats }: DashboardStatsProps) {
  const hasAttentionAlerts = stats.needsAttentionCount > 0;
  const hasAwaitingSchedule = stats.awaitingScheduleCount > 0;

  return (
    <section aria-label="Ringkasan kepatuhan pasien" className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#334155]">Total Pasien</p>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F172A]">
            {stats.totalPatients}
          </p>
          <p className="mt-1 text-xs font-medium text-[#475569]">
            {stats.scheduledPatientsCount} pasien dengan jadwal aktif
          </p>
        </div>

        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#334155]">
              Kepatuhan Keseluruhan
            </p>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#15803D]">
            {stats.averageCompliancePercent}%
          </p>
          <p className="mt-1 text-xs font-medium text-[#475569]">
            Hari ini: {stats.todayTakenCount} dari {stats.todayScheduledCount}{' '}
            dosis diminum
          </p>
        </div>

        <div
          className={`rounded-2xl border p-5 shadow-sm ${
            hasAttentionAlerts
              ? 'border-[#F59E0B] bg-[#FFFBEB]'
              : 'border-[#CBD5E1] bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <p
              className={`text-sm font-semibold ${
                hasAttentionAlerts ? 'text-[#92400E]' : 'text-[#334155]'
              }`}
            >
              Perlu Perhatian
            </p>
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                hasAttentionAlerts
                  ? 'bg-[#FEF3C7] text-[#B45309]'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p
            className={`mt-3 text-3xl font-extrabold tracking-tight ${
              hasAttentionAlerts ? 'text-[#92400E]' : 'text-[#0F172A]'
            }`}
          >
            {stats.needsAttentionCount}
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              hasAttentionAlerts ? 'text-[#92400E]' : 'text-[#475569]'
            }`}
          >
            Eskalasi 30 menit hari ini atau kepatuhan di bawah 80%
          </p>
        </div>

        <div
          className={`rounded-2xl border p-5 shadow-sm ${
            hasAwaitingSchedule
              ? 'border-[#99F6E4] bg-[#F0FDFA]'
              : 'border-[#CBD5E1] bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <p
              className={`text-sm font-semibold ${
                hasAwaitingSchedule ? 'text-[#0F766E]' : 'text-[#334155]'
              }`}
            >
              Menunggu Jadwal
            </p>
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                hasAwaitingSchedule
                  ? 'bg-white text-[#0F766E] ring-1 ring-[#99F6E4]'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p
            className={`mt-3 text-3xl font-extrabold tracking-tight ${
              hasAwaitingSchedule ? 'text-[#0F766E]' : 'text-[#0F172A]'
            }`}
          >
            {stats.awaitingScheduleCount}
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              hasAwaitingSchedule ? 'text-[#115E59]' : 'text-[#475569]'
            }`}
          >
            Akun pasien baru yang belum memiliki jadwal aktif
          </p>
        </div>
      </div>

      <p className="text-xs font-medium text-[#475569]">
        Catatan: seluruh metrik dihitung dari catatan dosis nyata pasien (data
        simulasi demo tidak disertakan).
      </p>
    </section>
  );
}
