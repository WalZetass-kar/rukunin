import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Vote,
  X,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, StatusLabel } from './UIPrimitives.tsx';

export interface PollItem {
  id: string;
  title: string;
  description: string | null;
  createdByName: string;
  status: 'open' | 'closed';
  closesAt: string | null;
  createdAt: string;
  totalVotes: number;
  options: Array<{
    id: string;
    label: string;
    votes: number;
    percentage: number;
  }>;
  myVote: {
    optionId: string;
    voterName: string;
    houseCode: string | null;
    votedAt: string;
  } | null;
}

export const PollsView: React.FC<{ role: string }> = ({ role }) => {
  const canManage = role === 'rt_chair' || role === 'staff';
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [myHouseCode, setMyHouseCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [options, setOptions] = useState<string[]>(['Setuju', 'Tidak Setuju']);
  const [deleteTarget, setDeleteTarget] = useState<PollItem | null>(null);

  const loadPolls = useCallback(async (showSkeleton = false) => {
    if (showSkeleton) setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ polls: PollItem[]; myHouseCode: string | null }>('/api/v1/polls');
      setPolls(res.polls);
      setMyHouseCode(res.myHouseCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat polling musyawarah.');
    } finally {
      if (showSkeleton) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolls(true);
  }, [loadPolls]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create');
    setError(null);
    setNotice(null);
    try {
      await apiJson('/api/v1/polls', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          closesAt: closesAt || null,
          options: options.filter((o) => o.trim().length > 0),
        }),
      });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setClosesAt('');
      setOptions(['Setuju', 'Tidak Setuju']);
      await loadPolls(false);
      setNotice('Musyawarah & voting warga berhasil diterbitkan!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat polling.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVote = async (pollId: string, optionId: string) => {
    setBusyId(pollId);
    setError(null);
    setNotice(null);

    // Instant optimistic update (zero flicker, zero refresh!)
    const snapshot = polls;
    setPolls((prev) =>
      prev.map((poll) => {
        if (poll.id !== pollId) return poll;
        const prevOptionId = poll.myVote?.optionId ?? null;
        if (prevOptionId === optionId) return poll;
        const nextTotal = prevOptionId ? poll.totalVotes : poll.totalVotes + 1;
        const nextOptions = poll.options.map((opt) => {
          let nextVotes = opt.votes;
          if (opt.id === prevOptionId) nextVotes = Math.max(0, nextVotes - 1);
          if (opt.id === optionId) nextVotes += 1;
          const percentage = nextTotal > 0 ? Math.round((nextVotes / nextTotal) * 100) : 0;
          return { ...opt, votes: nextVotes, percentage };
        });
        return {
          ...poll,
          totalVotes: nextTotal,
          options: nextOptions,
          myVote: {
            optionId,
            voterName: poll.myVote?.voterName || 'Anda',
            houseCode: myHouseCode,
            votedAt: new Date().toISOString(),
          },
        };
      }),
    );

    try {
      const res = await apiJson<{ voted: boolean; changed?: boolean }>(`/api/v1/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      void loadPolls(false);
      if (res.changed) {
        setNotice(
          myHouseCode
            ? `Pilihan suara Rumah ${myHouseCode} berhasil dipindahkan!`
            : 'Pilihan suara Anda berhasil diubah!',
        );
      } else {
        setNotice(
          myHouseCode
            ? `Suara Rumah ${myHouseCode} berhasil dicatat secara transparan!`
            : 'Suara Anda berhasil dicatat!',
        );
      }
    } catch (err) {
      setPolls(snapshot);
      setError(err instanceof Error ? err.message : 'Gagal mengirim suara.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (poll: PollItem) => {
    setBusyId(poll.id);
    setError(null);
    try {
      await apiJson(`/api/v1/polls/${poll.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: poll.status === 'open' ? 'closed' : 'open' }),
      });
      await loadPolls(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status polling.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      await apiJson(`/api/v1/polls/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadPolls(false);
      setNotice('Polling musyawarah dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus polling.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Musyawarah &amp; Voting Warga</h1>
          <p className="text-xs text-[#52605A] mt-0.5">
            Pengambilan keputusan RT yang transparan dengan sistem <strong>1 Rumah Tangga = 1 Suara</strong>.
            {myHouseCode ? ` Hak suara Anda terhubung ke Rumah ${myHouseCode}.` : ''}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="rukunin-btn-primary min-h-[40px] px-4 text-xs shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Buat Voting Baru</span>
          </button>
        )}
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#991B1B] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-bold underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-2xl border border-[#DCE6E1] bg-white animate-pulse" />
          ))}
        </div>
      ) : polls.length === 0 ? (
        <EmptyState
          icon={Vote}
          title="Belum ada voting musyawarah"
          description={
            canManage
              ? 'Buat polling untuk menentukan jadwal kerja bakti, rencana perbaikan fasilitas, atau keputusan RT bersama.'
              : 'Belum ada agenda voting musyawarah yang dibuka oleh pengurus RT.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {polls.map((poll, idx) => {
            const isOpen = poll.status === 'open';
            const maxVotes = Math.max(0, ...poll.options.map((o) => o.votes));

            return (
              <article
                key={poll.id}
                style={{ ['--item-idx' as string]: idx }}
                className="rukunin-list-item rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-5 flex flex-col justify-between gap-4 min-w-0"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusLabel tone={isOpen ? 'success' : 'neutral'}>
                          {isOpen ? 'Voting Dibuka' : 'Voting Ditutup'}
                        </StatusLabel>
                        <span className="text-[11px] font-bold text-[#2E765D] tabular-nums">
                          {poll.totalVotes} suara rumah
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-[#173C35] leading-snug break-words">
                        {poll.title}
                      </h2>
                      {poll.description && (
                        <p className="text-xs text-[#52605A] leading-relaxed break-words">
                          {poll.description}
                        </p>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === poll.id}
                          onClick={() => void handleToggleStatus(poll)}
                          title={isOpen ? 'Tutup voting' : 'Buka kembali'}
                          className="p-2 rounded-lg border border-[#DCE6E1] text-[#173C35] hover:bg-[#E8F1EE]"
                        >
                          {isOpen ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(poll)}
                          title="Hapus voting"
                          className="p-2 rounded-lg border border-[#DCE6E1] text-[#64748B] hover:text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Options & Live Results (switchable while open!) */}
                  <div className="space-y-2.5">
                    {poll.options.map((opt) => {
                      const isMyChoice = poll.myVote?.optionId === opt.id;
                      const isLeading = poll.totalVotes > 0 && opt.votes === maxVotes;
                      const clickable = isOpen && !isMyChoice;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!clickable || busyId === poll.id}
                          onClick={() => void handleVote(poll.id, opt.id)}
                          className={`relative w-full text-left rounded-xl border p-3.5 overflow-hidden transition-all ${
                            isMyChoice
                              ? 'border-[#2E7D5B] ring-2 ring-[#2E7D5B]/25 bg-[#F2FAF6]'
                              : clickable
                                ? 'border-[#DCE6E1] bg-white hover:border-[#5EBE97] hover:bg-[#F7FDF9] cursor-pointer'
                                : 'border-[#E5EEE9] bg-[#FAFCFB] cursor-default'
                          }`}
                        >
                          <div
                            className={`rukunin-bar-fill absolute inset-y-0 left-0 ${
                              isMyChoice
                                ? 'bg-[#5EBE97]/30'
                                : isLeading
                                  ? 'bg-[#D6F7E8]/80'
                                  : 'bg-[#E9F6F0]/70'
                            }`}
                            style={{ width: `${opt.percentage}%` }}
                          />
                          <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#173C35] inline-flex items-center gap-2 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-all duration-200 ${
                                  isMyChoice
                                    ? 'border-[#0E3B2E] bg-[#0E3B2E] text-white scale-105'
                                    : 'border-[#9CCAB4] bg-white'
                                }`}
                              >
                                {isMyChoice && <CheckCircle2 className="w-3 h-3 rukunin-pop-in" />}
                              </span>
                              <span className="break-words">{opt.label}</span>
                              {isLeading && !isOpen && (
                                <span className="rounded-full bg-[#0E3B2E] text-white px-2 py-0.5 text-[10px] font-bold shrink-0">
                                  Terbanyak
                                </span>
                              )}
                            </span>
                            <span className="font-bold text-[#0E3B2E] tabular-nums shrink-0">
                              {opt.percentage}% <span className="font-medium text-[#52605A]">({opt.votes})</span>
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5EEE9] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52605A]">
                  <span>
                    {poll.myVote
                      ? isOpen
                        ? `Pilihan Anda tercatat${poll.myVote.houseCode ? ` (Rumah ${poll.myVote.houseCode})` : ''} · Ketuk pilihan lain untuk pindah suara`
                        : `Suara final (${poll.myVote.voterName}${poll.myVote.houseCode ? ` · Rumah ${poll.myVote.houseCode}` : ''})`
                      : isOpen
                        ? 'Ketuk salah satu pilihan untuk memberikan suara'
                        : 'Voting telah berakhir'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {poll.closesAt ? `Tutup ${formatDateTimeId(poll.closesAt)}` : `Oleh ${poll.createdByName}`}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Poll Modal */}
      <Modal
        open={createOpen}
        title="Buat Voting / Musyawarah Warga"
        subtitle="Setiap rumah tangga hanya dapat memberikan 1 suara untuk menjaga keadilan musyawarah."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Judul Agenda / Pertanyaan</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Jadwal Kerja Bakti Pembersihan Saluran Bulan Depan"
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Penjelasan Singkat (Opsional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Informasi latar belakang keputusan yang akan diambil..."
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#202925]">Pilihan Jawaban (Min. 2)</label>
              {options.length < 8 && (
                <button
                  type="button"
                  onClick={() => setOptions((p) => [...p, ''])}
                  className="text-xs font-bold text-[#2E765D] hover:underline"
                >
                  + Tambah Pilihan
                </button>
              )}
            </div>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                  }
                  placeholder={`Pilihan ${idx + 1}`}
                  className="flex-1 h-9 px-3 rounded-lg border border-[#DCE6E1] text-xs"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 rounded-lg text-[#64748B] hover:text-[#DC2626]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Batas Waktu (Opsional)</label>
            <input
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="rukunin-btn-primary min-h-[40px] px-5 text-xs"
            >
              {busyId === 'create' ? 'Menyimpan...' : 'Terbitkan Voting'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Polling Musyawarah?"
        description={`Voting "${deleteTarget?.title ?? ''}" beserta seluruh data suaranya akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        danger
        loading={busyId === deleteTarget?.id}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
