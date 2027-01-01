import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { changeOwnPassword } from '../lib/firebase.ts';
import { FloatingToast } from './UIPrimitives.tsx';

export const ChangePasswordCard: React.FC<{
  compact?: boolean;
}> = ({ compact = false }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (newPassword.length < 6) {
      setError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSaving(true);
    try {
      const res = await changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(res.message || 'Kata sandi berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah kata sandi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl border border-[#DCE6E1] bg-white ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} space-y-4`}
    >
      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#173C35] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#2E7D5B]" />
            <span>Ubah Kata Sandi Akun</span>
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Ganti kata sandi bawaan (seperti <code className="font-mono">password123</code>) dengan kata sandi pribadi Anda agar akun lebih aman.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPasswords((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E1] px-2.5 py-1.5 text-[11px] font-semibold text-[#335C4D] hover:bg-[#F1F8F4] shrink-0 cursor-pointer"
        >
          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{showPasswords ? 'Sembunyikan' : 'Lihat'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#202925] mb-1">
            Kata Sandi Saat Ini <span className="text-[#DC2626]">*</span>
          </label>
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Contoh: password123"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-sm focus:border-[#2E7D5B] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#202925] mb-1">
            Kata Sandi Baru <span className="text-[#DC2626]">*</span>
          </label>
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-sm focus:border-[#2E7D5B] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#202925] mb-1">
            Ulangi Kata Sandi Baru <span className="text-[#DC2626]">*</span>
          </label>
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ketik ulang sandi baru"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-sm focus:border-[#2E7D5B] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rukunin-btn-primary min-h-[40px] px-4 py-2 text-xs sm:text-sm disabled:opacity-50"
        >
          <KeyRound className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}</span>
        </button>
      </div>
    </form>
  );
};
