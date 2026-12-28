import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  MapPin,
  Printer,
  Radio,
  RefreshCw,
  Shield,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import { ListRowsSkeleton } from '../Skeletons.tsx';
import { ConfirmDialog, EmptyState, FloatingToast, GreenBotanicalBackdrop, Modal } from '../UIPrimitives.tsx';

export interface RondaAssignmentItem {
  id: string;
  residentId: string;
  userId: string | null;
  fullName: string;
  houseCode: string;
  phone: string | null;
  isLeader: boolean;
  note: string | null;
  isMe: boolean;
}

export interface RondaDaySchedule {
  id: string;
  dayOfWeek: number;
  dayLabel: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  postLocation: string;
  notes: string | null;
  isActive: boolean;
  isToday: boolean;
  isMine: boolean;
  assignments: RondaAssignmentItem[];
}

export interface MyRondaSummaryItem {
  scheduleId: string;
  dayOfWeek: number;
  dayLabel: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  postLocation: string;
  isToday: boolean;
  isLeader: boolean;
  teammatesCount: number;
}

export interface RondaScheduleResponse {
  canManage?: boolean;
  todayDayOfWeek: number;
  todayLabel: string;
  myResidentId: string | null;
  mySchedules: MyRondaSummaryItem[];
  schedules: RondaDaySchedule[];
  availableResidents: Array<{
    id: string;
    fullName: string;
    phone: string | null;
    isPrimaryPayer: boolean;
    houseCode: string;
  }>;
}

interface RondaPanelProps {
  userRole: string;
  tenantName?: string;
  onOpenWalkieTalkie?: () => void;
}

export const RondaPanel: React.FC<RondaPanelProps> = ({ userRole, tenantName, onOpenWalkieTalkie }) => {
  const [data, setData] = useState<RondaScheduleResponse | null>(null);
  const canManage =
    (userRole === 'rt_chair' || userRole === 'staff') && data?.canManage !== false;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedResidentByDay, setSelectedResidentByDay] = useState<Record<number, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmAutoGenOpen, setConfirmAutoGenOpen] = useState(false);

  // Edit shift modal state
  const [editingDay, setEditingDay] = useState<RondaDaySchedule | null>(null);
  const [shiftName, setShiftName] = useState('');
  const [startTime, setStartTime] = useState('22:00');
  const [endTime, setEndTime] = useState('04:00');
  const [postLocation, setPostLocation] = useState('Pos Kamling Utama');
  const [shiftNotes, setShiftNotes] = useState('');
  const [shiftActive, setShiftActive] = useState(true);

  // #4 Check-in & Monthly Attendance state
  const [checkinsData, setCheckinsData] = useState<{
    todayDate: string;
    month: string;
    myCheckedInToday: boolean;
    todayCheckins: Array<{
      id: string;
      fullName: string;
      houseCode: string | null;
      note: string | null;
      latitude: string | null;
      longitude: string | null;
      createdAt: string;
    }>;
    monthlySummary: Array<{
      userId: string;
      fullName: string;
      houseCode: string | null;
      totalCheckins: number;
      lastCheckinDate: string;
    }>;
  } | null>(null);
  const [checkinNote, setCheckinNote] = useState('');
  const [checkinBusy, setCheckinBusy] = useState(false);

  const loadCheckins = useCallback(async () => {
    try {
      const res = await apiJson<NonNullable<typeof checkinsData>>('/api/v1/ronda/checkins');
      setCheckinsData(res);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadSchedule = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const resp = await apiJson<RondaScheduleResponse>('/api/v1/ronda/schedule');
      setData(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jadwal ronda.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule(true);
    void loadCheckins();
  }, [loadSchedule, loadCheckins]);

  const handleRondaCheckin = async () => {
    setCheckinBusy(true);
    setError(null);
    try {
      let coords: { latitude?: number; longitude?: number } = {};
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 4500, maximumAge: 30000 },
          );
        });
      }
      await apiJson('/api/v1/ronda/checkin', {
        method: 'POST',
        body: JSON.stringify({
          note: checkinNote.trim() || 'Hadir piket ronda · situasi lingkungan aman terkendali',
          ...coords,
        }),
      });
      setCheckinNote('');
      await loadCheckins();
      setNotice(
        coords.latitude
          ? 'Check-in piket ronda berhasil dicatat beserta titik GPS Anda!'
          : 'Check-in piket ronda berhasil dicatat!',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat check-in ronda.');
    } finally {
      setCheckinBusy(false);
    }
  };

  const openEditShift = (day: RondaDaySchedule) => {
    setEditingDay(day);
    setShiftName(day.shiftName);
    setStartTime(day.startTime);
    setEndTime(day.endTime);
    setPostLocation(day.postLocation);
    setShiftNotes(day.notes ?? '');
    setShiftActive(day.isActive);
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDay) return;
    setBusyKey(`edit-${editingDay.dayOfWeek}`);
    setError(null);
    try {
      await apiJson(`/api/v1/ronda/schedule/${editingDay.dayOfWeek}`, {
        method: 'PUT',
        body: JSON.stringify({
          shiftName,
          startTime,
          endTime,
          postLocation,
          notes: shiftNotes,
          isActive: shiftActive,
        }),
      });
      setNotice(`Pengaturan ronda hari ${editingDay.dayLabel} disimpan.`);
      setEditingDay(null);
      await loadSchedule(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan shift.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAssignResident = async (dayOfWeek: number) => {
    const residentId = selectedResidentByDay[dayOfWeek];
    if (!residentId) return;
    setBusyKey(`assign-${dayOfWeek}`);
    setError(null);
    try {
      await apiJson('/api/v1/ronda/assign', {
        method: 'POST',
        body: JSON.stringify({ dayOfWeek, residentId }),
      });
      setSelectedResidentByDay((prev) => ({ ...prev, [dayOfWeek]: '' }));
      setNotice('Petugas ronda berhasil ditambahkan.');
      await loadSchedule(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan petugas ronda.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleLeader = async (item: RondaAssignmentItem) => {
    setBusyKey(`leader-${item.id}`);
    setError(null);
    try {
      await apiJson(`/api/v1/ronda/assign/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isLeader: !item.isLeader }),
      });
      await loadSchedule(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status komandan regu.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveAssignment = async (item: RondaAssignmentItem) => {
    setBusyKey(`del-${item.id}`);
    setError(null);
    try {
      await apiJson(`/api/v1/ronda/assign/${item.id}`, { method: 'DELETE' });
      setNotice(`${item.fullName} dihapus dari jadwal ronda.`);
      await loadSchedule(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus petugas ronda.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAutoGenerate = async () => {
    setBusyKey('autogen');
    setError(null);
    try {
      const resp = await apiJson<{ assignedCount: number; daysCount: number }>(
        '/api/v1/ronda/auto-generate',
        {
          method: 'POST',
          body: JSON.stringify({ replaceExisting: true, primaryPayersOnly: true }),
        },
      );
      setConfirmAutoGenOpen(false);
      setNotice(`Berhasil membagi ${resp.assignedCount} petugas ke ${resp.daysCount} hari ronda secara merata.`);
      await loadSchedule(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membagi jadwal otomatis.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendReminder = async () => {
    setBusyKey('remind');
    setError(null);
    try {
      const resp = await apiJson<{
        dayLabel: string;
        assignedCount: number;
        siagaNotified: boolean;
        waConnected: boolean;
        waSentCount: number;
      }>('/api/v1/ronda/remind', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const waInfo = resp.waConnected
        ? ` & ${resp.waSentCount} pesan WhatsApp terkirim`
        : ' (Bot WA belum terhubung)';
      setNotice(`Pengingat piket malam ${resp.dayLabel} (${resp.assignedCount} petugas) dikirim ke Chat Siaga${waInfo}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengingat ronda.');
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !data) {
    return <ListRowsSkeleton rows={5} label="Memuat jadwal ronda..." />;
  }

  if (!data) {
    return (
      <EmptyState
        title="Jadwal ronda belum dapat dimuat"
        description={error ?? 'Periksa koneksi Anda lalu coba muat ulang.'}
        actionLabel="Muat Ulang"
        onAction={() => void loadSchedule(true)}
      />
    );
  }

  const todaySched = data.schedules.find((s) => s.isToday);

  return (
    <div className="space-y-5">
      {/* Banner Highlight: Jadwal Piket Saya */}
      <div className="no-print relative overflow-hidden rounded-2xl bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1c4a41] to-[#235c51] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <GreenBotanicalBackdrop variant="siaga" />
        <div className="relative z-10 space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#A7F3D0]">
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span>Jadwal Piket Ronda Saya</span>
          </div>
          {data.mySchedules.length > 0 ? (
            <>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Anda terjadwal hari{' '}
                {data.mySchedules.map((s) => s.dayLabel).join(' & ')}
              </h2>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-white/85">
                {data.mySchedules.map((s) => (
                  <span
                    key={s.scheduleId}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium ${
                      s.isToday
                        ? 'bg-[#2E765D] text-white border border-[#A7F3D0]/50'
                        : 'bg-white/10 text-white/90'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {s.dayLabel} · {s.startTime}–{s.endTime} · {s.postLocation}
                    </span>
                    {s.isToday && (
                      <strong className="ml-1 text-[#A7F3D0]">(Malam Ini)</strong>
                    )}
                    {s.isLeader && (
                      <strong className="ml-1 text-[#FDE68A]">· Komandan Regu</strong>
                    )}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Anda belum terjadwal piket ronda
              </h2>
              <p className="text-xs text-white/75">
                Daftar petugas tiap hari dapat dilihat di bawah. Hubungi pengurus RT jika ingin mendaftar atau menukar giliran.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenWalkieTalkie && (
            <button
              type="button"
              onClick={onOpenWalkieTalkie}
              className="min-h-[42px] px-4 rounded-xl bg-[#2E765D] hover:bg-[#358569] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
            >
              <Radio className="w-4 h-4" />
              <span>Buka Walkie-Talkie</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadSchedule(false)}
            aria-label="Segarkan jadwal ronda"
            className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="no-print rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {/* Tonight Summary + Manager Action Toolbar */}
      <div className="no-print rukunin-stagger-item rukunin-stagger-1 rukunin-toolbar rukunin-motif-siaga p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F1EE] px-2.5 py-0.5 text-[11px] font-bold text-[#173C35]">
              <Shield className="w-3 h-3 text-[#2E765D]" />
              Malam Ini: {data.todayLabel}
            </span>
            {todaySched && (
              <span className="text-xs text-[#64748B]">
                {todaySched.startTime}–{todaySched.endTime} · {todaySched.postLocation}
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-[#173C35]">
            {todaySched && todaySched.isActive && todaySched.assignments.length > 0
              ? `Petugas: ${todaySched.assignments.map((a) => `${a.fullName} (${a.houseCode})`).join(', ')}`
              : todaySched && !todaySched.isActive
                ? 'Shift malam ini sedang diliburkan pengurus.'
                : 'Belum ada warga yang ditugaskan untuk ronda malam ini.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManage && (
            <>
              <button
                type="button"
                disabled={busyKey === 'remind'}
                onClick={() => void handleSendReminder()}
                className="min-h-[40px] px-3.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <BellRing className="w-3.5 h-3.5 text-[#2E765D]" />
                <span>{busyKey === 'remind' ? 'Mengirim...' : 'Kirim Pengingat'}</span>
              </button>
              <button
                type="button"
                disabled={busyKey === 'autogen'}
                onClick={() => setConfirmAutoGenOpen(true)}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#173C35] hover:bg-[#1f4f46] text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Bagi Otomatis</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] px-3.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F5F7F4] text-xs font-semibold text-[#173C35] inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Jadwal</span>
          </button>
        </div>
      </div>

      {/* #4 Presensi Check-in Piket Ronda & Rekap Kehadiran Bulanan */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#173C35]">Presensi / Check-in Piket Ronda</h3>
              <p className="text-xs text-[#52605A]">
                Catat kehadiran piket malam ini beserta titik GPS &amp; laporan situasi singkat.
              </p>
            </div>
            {checkinsData?.myCheckedInToday && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#D6F7E8] text-[#0E3B2E] px-2.5 py-0.5 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D5B]" />
                <span>Sudah Check-in</span>
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={checkinNote}
              onChange={(e) => setCheckinNote(e.target.value)}
              placeholder="Catatan situasi (mis: Jam 23.00 keliling Blok A-C aman)"
              className="flex-1 h-10 px-3 rounded-xl border border-[#DCE6E1] text-xs bg-white"
            />
            <button
              type="button"
              disabled={checkinBusy}
              onClick={() => void handleRondaCheckin()}
              className="rukunin-btn-primary min-h-[40px] px-4 text-xs shrink-0 disabled:opacity-60"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {checkinBusy
                  ? 'Mencatat...'
                  : checkinsData?.myCheckedInToday
                    ? 'Perbarui Catatan'
                    : 'Check-in Ronda'}
              </span>
            </button>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#52605A]">
              Hadir Malam Ini ({checkinsData?.todayCheckins.length ?? 0})
            </p>
            {!checkinsData || checkinsData.todayCheckins.length === 0 ? (
              <p className="text-xs text-[#64748B]">Belum ada petugas yang check-in malam ini.</p>
            ) : (
              <ul className="space-y-1.5">
                {checkinsData.todayCheckins.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-xl border border-[#E5EEE9] bg-[#F8FBF9] px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[#173C35]">{c.fullName}</span>
                      {c.houseCode && <span className="text-[#52605A]"> ({c.houseCode})</span>}
                      {c.note && <p className="text-[11px] text-[#52605A] truncate">{c.note}</p>}
                    </div>
                    <span className="text-[11px] font-mono text-[#2E7D5B] shrink-0">
                      {new Date(c.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                      {c.latitude ? ' · GPS' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#173C35]">Rekap Kehadiran Bulanan</h3>
              <p className="text-xs text-[#52605A]">Periode: {checkinsData?.month || 'Bulan Ini'}</p>
            </div>
            <span className="text-xs font-bold text-[#2E7D5B] tabular-nums">
              {checkinsData?.monthlySummary.reduce((s, r) => s + r.totalCheckins, 0) ?? 0} total check-in
            </span>
          </div>

          {!checkinsData || checkinsData.monthlySummary.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 text-center">
              Belum ada data kehadiran ronda untuk bulan ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="rukunin-table rukunin-table-compact">
                <thead>
                  <tr>
                    <th>Petugas</th>
                    <th>Rumah</th>
                    <th className="text-right">Hadir</th>
                    <th className="text-right">Terakhir</th>
                  </tr>
                </thead>
                <tbody>
                  {checkinsData.monthlySummary.slice(0, 12).map((row) => (
                    <tr key={row.userId}>
                      <td className="font-semibold text-[#173C35]">{row.fullName}</td>
                      <td>{row.houseCode || '-'}</td>
                      <td className="text-right font-bold text-[#2E7D5B] tabular-nums">{row.totalCheckins}x</td>
                      <td className="text-right font-mono text-[11px] text-[#52605A]">{row.lastCheckinDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 7-Day Weekly Schedule Cards (Screen View) */}
      <div className="no-print grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.schedules.map((day) => {
          const assignedIds = new Set(day.assignments.map((a) => a.residentId));
          const addCandidates = data.availableResidents.filter((r) => !assignedIds.has(r.id));

          return (
            <section
              key={day.id}
              className={`rukunin-card-interactive rukunin-motif-community rounded-2xl border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                day.isMine
                  ? 'rukunin-card-feature border-[#2E765D] ring-1 ring-[#2E765D]/30'
                  : day.isToday
                    ? 'rukunin-card-info border-[#173C35]/50'
                    : 'rukunin-card-info'
              } ${!day.isActive ? 'opacity-70' : ''}`}
            >
              <div className="space-y-3">
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-bold text-[#173C35]">{day.dayLabel}</h3>
                      {day.isToday && (
                        <span className="rounded-full bg-[#173C35] text-white px-2 py-0.5 text-[10px] font-bold">
                          Malam Ini
                        </span>
                      )}
                      {day.isMine && (
                        <span className="rounded-full bg-[#E8F1EE] text-[#173C35] border border-[#2E765D]/30 px-2 py-0.5 text-[10px] font-bold">
                          Giliran Anda
                        </span>
                      )}
                      {!day.isActive && (
                        <span className="rounded-full bg-[#F1F5F9] text-[#64748B] px-2 py-0.5 text-[10px] font-semibold">
                          Libur
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#64748B] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {day.shiftName} · {day.startTime}–{day.endTime}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{day.postLocation}</span>
                    </p>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEditShift(day)}
                      title={`Edit shift ${day.dayLabel}`}
                      className="p-2 rounded-lg border border-[#E2E8F0] hover:bg-[#F5F7F4] text-[#475569] hover:text-[#173C35] shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {day.notes && (
                  <p className="rounded-lg bg-[#F5F7F4] px-3 py-2 text-[11px] text-[#52605A]">
                    {day.notes}
                  </p>
                )}

                {/* Roster List */}
                {day.assignments.length === 0 ? (
                  <div className="py-4 text-center text-xs text-[#64748B] flex flex-col items-center gap-1">
                    <Users className="w-5 h-5 text-[#94A3B8]" />
                    <span>Belum ada petugas untuk malam {day.dayLabel}.</span>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {day.assignments.map((member) => (
                      <li
                        key={member.id}
                        className={`py-2 flex items-center justify-between gap-2 ${
                          member.isMe ? 'bg-[#E8F1EE]/50 -mx-2 px-2 rounded-lg' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-block rounded bg-[#F5F7F4] border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-bold text-[#173C35] tabular-nums shrink-0">
                              {member.houseCode}
                            </span>
                            <span className="text-xs font-semibold text-[#1F2937] truncate">
                              {member.fullName}
                            </span>
                            {member.isMe && (
                              <span className="rounded bg-[#2E765D] text-white px-1.5 py-0.5 text-[10px] font-bold">
                                Anda
                              </span>
                            )}
                            {member.isLeader && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#FEF3C7] text-[#92400E] px-1.5 py-0.5 text-[10px] font-bold">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                Komandan
                              </span>
                            )}
                          </div>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busyKey === `leader-${member.id}`}
                              onClick={() => void handleToggleLeader(member)}
                              title={member.isLeader ? 'Lepas Komandan Regu' : 'Jadikan Komandan Regu'}
                              className={`p-1.5 rounded-md border transition-colors ${
                                member.isLeader
                                  ? 'border-[#F59E0B]/40 bg-[#FEF3C7] text-[#B45309]'
                                  : 'border-[#E2E8F0] text-[#64748B] hover:text-[#173C35]'
                              }`}
                            >
                              <Star className={`w-3.5 h-3.5 ${member.isLeader ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `del-${member.id}`}
                              onClick={() => void handleRemoveAssignment(member)}
                              title="Hapus petugas"
                              className="p-1.5 rounded-md border border-[#E2E8F0] text-[#64748B] hover:text-[#DC2626] hover:border-[#DC2626]/30 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Manager Quick Assign Dropdown */}
              {canManage && (
                <div className="pt-3 border-t border-[#E2E8F0] flex items-center gap-2">
                  <select
                    value={selectedResidentByDay[day.dayOfWeek] ?? ''}
                    onChange={(e) =>
                      setSelectedResidentByDay((prev) => ({
                        ...prev,
                        [day.dayOfWeek]: e.target.value,
                      }))
                    }
                    className="flex-1 min-w-0 h-9 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] px-2.5 text-xs text-[#1F2937] focus:outline-none focus:border-[#173C35]"
                  >
                    <option value="">
                      {addCandidates.length > 0 ? '+ Pilih warga untuk piket...' : 'Semua warga sudah masuk'}
                    </option>
                    {addCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.houseCode} — {c.fullName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedResidentByDay[day.dayOfWeek] || busyKey === `assign-${day.dayOfWeek}`}
                    onClick={() => void handleAssignResident(day.dayOfWeek)}
                    className="h-9 px-3 rounded-lg bg-[#2E765D] hover:bg-[#245f4b] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Print-Friendly Structured Table for Pos Kamling */}
      <div className="print-report hidden print:block bg-white text-[#111111] space-y-4">
        <div className="border-b-2 border-[#111111] pb-3 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold">Jadwal Keamanan Lingkungan</p>
            <h1 className="text-xl font-bold">
              Jadwal Piket Ronda {tenantName ? `— ${tenantName}` : 'Lingkungan'}
            </h1>
          </div>
          <p className="text-[11px] text-right">
            Dicetak: {new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}
          </p>
        </div>

        <table className="print-table text-xs w-full">
          <thead>
            <tr>
              <th className="w-[36px] text-center">No</th>
              <th className="w-[90px]">Hari</th>
              <th className="w-[180px]">Jam &amp; Pos Kamling</th>
              <th>Urutan Petugas Ronda</th>
              <th className="w-[150px]">Catatan / Paraf</th>
            </tr>
          </thead>
          <tbody>
            {data.schedules.map((day, idx) => (
              <tr key={day.id} className="print-section">
                <td className="text-center font-semibold">{idx + 1}</td>
                <td className="font-bold">{day.dayLabel}</td>
                <td>
                  {day.isActive ? (
                    <>
                      <div className="font-semibold">{day.shiftName}</div>
                      <div>
                        {day.startTime}–{day.endTime} WIB
                      </div>
                      <div>{day.postLocation}</div>
                    </>
                  ) : (
                    <span>Libur / Tidak Aktif</span>
                  )}
                </td>
                <td>
                  {day.assignments.length > 0 ? (
                    <ol className="list-decimal pl-4 space-y-0.5 m-0">
                      {day.assignments.map((a) => (
                        <li key={a.id}>
                          <span className="font-semibold">{a.fullName}</span> ({a.houseCode})
                          {a.isLeader ? ' — Komandan Regu' : ''}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <span>Belum ada petugas</span>
                  )}
                </td>
                <td>{day.notes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="print-section pt-2 flex justify-between text-[11px]">
          <span>Harap hadir di pos 10 menit sebelum giliran jaga dimulai.</span>
          <span>Pengurus / Koordinator Keamanan RT</span>
        </div>
      </div>

      {/* Edit Shift Modal */}
      <Modal
        open={Boolean(editingDay)}
        title={`Edit Shift Ronda — ${editingDay?.dayLabel ?? ''}`}
        subtitle="Atur jam jaga, pos kamling, dan catatan piket untuk hari ini."
        onClose={() => setEditingDay(null)}
      >
        <form onSubmit={handleSaveShift} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#173C35] mb-1">Nama Shift</label>
            <input
              type="text"
              required
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#173C35] mb-1">Jam Mulai</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#173C35] mb-1">Jam Selesai</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#173C35] mb-1">Lokasi Pos Ronda</label>
            <input
              type="text"
              required
              value={postLocation}
              onChange={(e) => setPostLocation(e.target.value)}
              placeholder="Contoh: Pos Kamling Gerbang Utama"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#173C35] mb-1">Catatan Shift (Opsional)</label>
            <textarea
              rows={2}
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              placeholder="Misal: Patroli keliling blok setiap 2 jam"
              className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[#1F2937] cursor-pointer">
            <input
              type="checkbox"
              checked={shiftActive}
              onChange={(e) => setShiftActive(e.target.checked)}
              className="rounded border-[#CBD5E1]"
            />
            <span>Shift aktif minggu ini (hapus centang jika diliburkan)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingDay(null)}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={Boolean(busyKey)}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46] disabled:opacity-60"
            >
              {busyKey ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmAutoGenOpen}
        title="Bagi Jadwal Ronda Otomatis?"
        description="Seluruh daftar warga aktif (kepala keluarga) akan dibagi rata dari Senin hingga Minggu dan menimpa penugasan yang ada saat ini."
        confirmLabel="Ya, Bagi Rata Sekarang"
        loading={busyKey === 'autogen'}
        onConfirm={() => void handleAutoGenerate()}
        onCancel={() => setConfirmAutoGenOpen(false)}
      />
    </div>
  );
};
