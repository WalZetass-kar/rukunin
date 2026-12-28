import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, ShieldCheck, XCircle } from 'lucide-react';
import { formatDateId } from '../lib/format.ts';
import { RukuninLogo } from './RukuninLogo.tsx';

interface VerifyResult {
  valid: boolean;
  message?: string;
  verification?: {
    verifyCode: string;
    letterNumber: string;
    letterTypeLabel: string;
    formalTitle: string;
    applicantName: string;
    houseCode: string | null;
    purpose: string;
    approvedByName: string | null;
    approvedAt: string | null;
    tenantName: string;
    tenantDistrict: string | null;
    tenantCity: string | null;
    tenantLogoUrl?: string | null;
  };
}

export const VerifyLetterPage: React.FC<{ code: string; onBackHome: () => void }> = ({
  code,
  onBackHome,
}) => {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<VerifyResult | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/v1/public/verify-letter/${encodeURIComponent(code)}`)
      .then((res) => res.json())
      .then((json: VerifyResult) => {
        if (active) setResult(json);
      })
      .catch(() => {
        if (active) setResult({ valid: false, message: 'Gagal terhubung ke server verifikasi.' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div className="min-h-[100dvh] bg-[#F2FAF6] px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg space-y-4">
        <div className="flex items-center justify-between">
          <RukuninLogo variant="light" />
          <button
            type="button"
            onClick={onBackHome}
            className="rukunin-btn-outline min-h-[38px] px-3 text-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Beranda</span>
          </button>
        </div>

        <div className="rounded-2xl border border-[#CFEBD9] bg-white p-6 sm:p-7 shadow-md space-y-5">
          {loading ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-10 h-10 rounded-full border-2 border-[#2E7D5B] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs font-semibold text-[#52605A]">Memeriksa keaslian dokumen surat...</p>
            </div>
          ) : result?.valid && result.verification ? (
            <>
              <div className="rounded-xl bg-[#D6F7E8] border border-[#5EBE97]/50 p-4 flex items-center gap-3">
                {result.verification.tenantLogoUrl ? (
                  <span className="w-12 h-12 rounded-xl bg-white border border-[#A7D9C1] p-1 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={result.verification.tenantLogoUrl}
                      alt={result.verification.tenantName}
                      className="max-w-full max-h-full object-contain"
                    />
                  </span>
                ) : (
                  <span className="w-10 h-10 rounded-xl bg-[#0E3B2E] text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0E3B2E]">SURAT ASLI &amp; TERVERIFIKASI</p>
                  <p className="text-xs text-[#174D38] mt-0.5">
                    Dokumen ini resmi diterbitkan oleh {result.verification.tenantName} melalui RuangRT.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-3 py-2 border-b border-[#E7F4ED]">
                  <span className="text-[#52605A]">Nomor Surat</span>
                  <strong className="font-mono text-[#0E3B2E] text-right">
                    {result.verification.letterNumber}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#E7F4ED]">
                  <span className="text-[#52605A]">Jenis Surat</span>
                  <strong className="text-[#0E3B2E] text-right">
                    {result.verification.letterTypeLabel}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#E7F4ED]">
                  <span className="text-[#52605A]">Lingkungan RT</span>
                  <strong className="text-[#0E3B2E] text-right">
                    {result.verification.tenantName}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#E7F4ED]">
                  <span className="text-[#52605A]">Nama Pemohon</span>
                  <strong className="text-[#0E3B2E] text-right">
                    {result.verification.applicantName}
                    {result.verification.houseCode ? ` (${result.verification.houseCode})` : ''}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#E7F4ED]">
                  <span className="text-[#52605A]">Disetujui Oleh</span>
                  <strong className="text-[#0E3B2E] text-right">
                    {result.verification.approvedByName || 'Pengurus RT'}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <span className="text-[#52605A]">Tanggal Terbit</span>
                  <strong className="text-[#0E3B2E] text-right">
                    {result.verification.approvedAt ? formatDateId(result.verification.approvedAt) : '-'}
                  </strong>
                </div>
              </div>

              <div className="rounded-xl bg-[#F2FAF6] p-3 text-xs text-[#174D38] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#2E7D5B] shrink-0" />
                <span>Kode verifikasi: <strong className="font-mono">{result.verification.verifyCode}</strong></span>
              </div>
            </>
          ) : (
            <div className="py-6 text-center space-y-3">
              <span className="w-12 h-12 rounded-2xl bg-red-100 text-[#DC2626] flex items-center justify-center mx-auto">
                <XCircle className="w-6 h-6" />
              </span>
              <h1 className="text-base font-bold text-[#991B1B]">Dokumen Tidak Terverifikasi</h1>
              <p className="text-xs text-[#52605A] max-w-sm mx-auto">
                {result?.message || 'Kode verifikasi surat tidak ditemukan atau dokumen tidak sah.'}
              </p>
              <p className="text-[11px] font-mono text-[#64748B] inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" />
                <span>Kode: {code}</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
