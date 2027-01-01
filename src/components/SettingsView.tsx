import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Ban, Check, Copy, ExternalLink, ImagePlus, MapPin, Plus, ShieldAlert, Trash2, UserCheck, X } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { formatDateTimeId, ROLE_LABELS } from '../lib/format.ts';
import { QrisSettingsCard } from './QrisSettingsCard.tsx';
import { BackupArchivePanel } from './BackupArchivePanel.tsx';
import { SignaturePadCard } from './SignatureManager.tsx';
import { ChangePasswordCard } from './ChangePasswordCard.tsx';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, MoneyDisplay, StatusLabel } from './UIPrimitives.tsx';

export type SettingsSubTab = 'general' | 'fees' | 'invitations' | 'members' | 'audit' | 'backup';

interface ActiveTenantInfo {
  tenantId: string;
  tenantName: string;
  tenantCode: string;
  address: string | null;
  district: string | null;
  city: string | null;
  allowPartialPayments: boolean;
  expenseApprovalThreshold: string;
  logoUrl?: string | null;
  role: string;
}

interface FeeTypeRow {
  id: string;
  name: string;
  amount: string;
  frequency: string;
  dueDay: number | null;
  cashAccountName: string;
  isActive: boolean;
}

interface CashAccountOption {
  id: string;
  name: string;
}

interface InvitationRow {
  id: string;
  inviteCode: string;
  purpose: string;
  assignedRole: string;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  revokedAt: string | null;
}

interface JoinRequestRow {
  id: string;
  fullName: string;
  phone: string | null;
  requestedHouseCode: string | null;
  requestedAddressDetail?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  note: string | null;
  status: string;
  createdAt: string;
}

interface MembershipRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
}

interface AuditLogRow {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  reason: string | null;
  afterData: unknown;
  createdAt: string;
}

const SECTION_HEADERS: Record<SettingsSubTab, { title: string; subtitle: string }> = {
  general: {
    title: 'Profil & Kebijakan RT',
    subtitle: 'Kelola identitas wilayah, aturan pembayaran sebagian, dan batas persetujuan pengeluaran Ketua RT.',
  },
  fees: {
    title: 'Jenis Iuran Rutin',
    subtitle: 'Atur nominal tarif iuran bulanan dan akun kas tujuan masing-masing iuran.',
  },
  invitations: {
    title: 'Undangan & Persetujuan Warga',
    subtitle: 'Terbitkan kode undangan atau QR Code serta setujui permintaan bergabung warga baru.',
  },
  members: {
    title: 'Pengurus & Anggota Terdaftar',
    subtitle: 'Tetapkan hak akses Ketua RT, Bendahara, Petugas, dan Warga secara terpusat.',
  },
  audit: {
    title: 'Log Audit Aktivitas',
    subtitle: 'Riwayat permanen seluruh perubahan konfigurasi, verifikasi pembayaran, dan koreksi transaksi.',
  },
  backup: {
    title: 'Backup & Arsip Database RT',
    subtitle: 'Ekspor seluruh arsip data lingkungan RT dalam format JSON lengkap maupun spreadsheet CSV per modul.',
  },
};

type PendingConfirm =
  | { kind: 'save_tenant' }
  | { kind: 'create_fee' }
  | { kind: 'toggle_fee'; fee: FeeTypeRow }
  | { kind: 'create_invite'; purpose: 'resident_join' | 'staff_join'; assignedRole: string }
  | { kind: 'revoke_invite'; inv: InvitationRow }
  | { kind: 'approve_join'; jr: JoinRequestRow; householdId: string }
  | { kind: 'reject_join'; jr: JoinRequestRow }
  | { kind: 'change_role'; member: MembershipRow; nextRole: string };

export const SettingsView: React.FC<{
  tenant: ActiveTenantInfo;
  activeTab: SettingsSubTab;
  onTenantUpdated: () => Promise<void>;
}> = ({ tenant, activeTab, onTenantUpdated }) => {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState(tenant.tenantName);
  const [address, setAddress] = useState(tenant.address ?? '');
  const [district, setDistrict] = useState(tenant.district ?? '');
  const [city, setCity] = useState(tenant.city ?? '');
  const [allowPartial, setAllowPartial] = useState(tenant.allowPartialPayments);
  const [threshold, setThreshold] = useState(tenant.expenseApprovalThreshold);
  const [logoUrl, setLogoUrl] = useState<string | null>(tenant.logoUrl ?? null);
  const [logoUploading, setLogoUploading] = useState(false);

  const [feeTypes, setFeeTypes] = useState<FeeTypeRow[]>([]);
  const [accounts, setAccounts] = useState<CashAccountOption[]>([]);
  const [showAddFee, setShowAddFee] = useState(false);
  const [feeName, setFeeName] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeAccountId, setFeeAccountId] = useState('');
  const [feeDueDay, setFeeDueDay] = useState('10');

  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequestRow[]>([]);
  const [households, setHouseholds] = useState<Array<{ id: string; houseCode: string }>>([]);
  const [createdInvite, setCreatedInvite] = useState<{ inviteCode: string; rawToken: string } | null>(null);
  const [inviteMaxUses, setInviteMaxUses] = useState('100');
  const [copied, setCopied] = useState(false);

  const [members, setMembers] = useState<MembershipRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const isChair = tenant.role === 'rt_chair';
  const canManageQris = tenant.role === 'rt_chair' || tenant.role === 'treasurer';

  useEffect(() => {
    setName(tenant.tenantName);
    setAddress(tenant.address ?? '');
    setDistrict(tenant.district ?? '');
    setCity(tenant.city ?? '');
    setAllowPartial(tenant.allowPartialPayments);
    setThreshold(tenant.expenseApprovalThreshold);
    setLogoUrl(tenant.logoUrl ?? null);
  }, [tenant]);

  const handleUploadRtLogo = async (file: File) => {
    setLogoUploading(true);
    setError(null);
    try {
      const uploaded = await uploadImageAndGetUrl(file, {
        folder: 'rt-logos',
        maxDim: 512,
        preferPng: true,
      });
      await apiJson('/api/v1/tenant', {
        method: 'PATCH',
        body: JSON.stringify({ logoUrl: uploaded }),
      });
      setLogoUrl(uploaded);
      setNotice('Logo lingkungan RT berhasil diperbarui!');
      await onTenantUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah logo RT.');
    } finally {
      setLogoUploading(false);
    }
  };

  const handleRemoveRtLogo = async () => {
    setLogoUploading(true);
    setError(null);
    try {
      await apiJson('/api/v1/tenant', {
        method: 'PATCH',
        body: JSON.stringify({ logoUrl: null }),
      });
      setLogoUrl(null);
      setNotice('Logo lingkungan RT dihapus.');
      await onTenantUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus logo RT.');
    } finally {
      setLogoUploading(false);
    }
  };

  const loadAll = async () => {
    setError(null);
    try {
      const [feeRes, accRes, invRes, jrRes, hhRes, memRes, audRes] = await Promise.all([
        apiJson<{ feeTypes: FeeTypeRow[] }>('/api/v1/fee-types'),
        apiJson<{ cashAccounts: CashAccountOption[] }>('/api/v1/cash-accounts'),
        apiJson<{ invitations: InvitationRow[] }>('/api/v1/invitations'),
        apiJson<{ joinRequests: JoinRequestRow[] }>('/api/v1/join-requests'),
        apiJson<{ households: Array<{ id: string; houseCode: string }> }>('/api/v1/households'),
        apiJson<{ memberships: MembershipRow[] }>('/api/v1/memberships'),
        apiJson<{ auditLogs: AuditLogRow[] }>('/api/v1/audit-logs'),
      ]);
      setFeeTypes(feeRes.feeTypes);
      setAccounts(accRes.cashAccounts);
      if (!feeAccountId && accRes.cashAccounts.length > 0) setFeeAccountId(accRes.cashAccounts[0].id);
      setInvitations(invRes.invitations);
      setJoinRequests(jrRes.joinRequests);
      setHouseholds(hhRes.households);
      setMembers(memRes.memberships);
      setAuditLogs(audRes.auditLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan RT.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [tenant.tenantId]);

  const executeConfirmedAction = async (reason?: string) => {
    if (!pendingConfirm) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      switch (pendingConfirm.kind) {
        case 'save_tenant':
          await apiJson('/api/v1/tenant', {
            method: 'PATCH',
            body: JSON.stringify({
              name,
              address,
              district,
              city,
              allowPartialPayments: allowPartial,
              expenseApprovalThreshold: threshold,
            }),
          });
          setNotice('Pengaturan profil dan kebijakan keuangan RT berhasil disimpan.');
          await onTenantUpdated();
          break;

        case 'create_fee':
          await apiJson('/api/v1/fee-types', {
            method: 'POST',
            body: JSON.stringify({
              cashAccountId: feeAccountId,
              name: feeName,
              amount: feeAmount,
              frequency: 'monthly',
              dueDay: Number(feeDueDay) || 10,
            }),
          });
          setShowAddFee(false);
          setFeeName('');
          setFeeAmount('');
          setNotice('Jenis iuran baru berhasil ditambahkan.');
          await loadAll();
          break;

        case 'toggle_fee':
          await apiJson(`/api/v1/fee-types/${pendingConfirm.fee.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ isActive: !pendingConfirm.fee.isActive }),
          });
          setNotice(`Status iuran "${pendingConfirm.fee.name}" berhasil diperbarui.`);
          await loadAll();
          break;

        case 'create_invite': {
          const parsedMaxUses = Math.min(100, Math.max(1, Number(inviteMaxUses) || 100));
          const res = await apiJson<{ invitation: { inviteCode: string; rawToken: string } }>(
            '/api/v1/invitations',
            {
              method: 'POST',
              body: JSON.stringify({
                purpose: pendingConfirm.purpose,
                assignedRole: pendingConfirm.assignedRole,
                maxUses: parsedMaxUses,
                expiresInDays: 14,
              }),
            },
          );
          setCreatedInvite(res.invitation);
          setNotice(`Kode undangan ${res.invitation.inviteCode} berhasil dibuat.`);
          await loadAll();
          break;
        }

        case 'revoke_invite':
          await apiJson(`/api/v1/invitations/${pendingConfirm.inv.id}/revoke`, {
            method: 'POST',
          });
          setNotice(`Undangan ${pendingConfirm.inv.inviteCode} telah dicabut.`);
          await loadAll();
          break;

        case 'approve_join': {
          const isCreateHh = pendingConfirm.householdId === '__CREATE__';
          await apiJson(`/api/v1/join-requests/${pendingConfirm.jr.id}/approve`, {
            method: 'POST',
            body: JSON.stringify({
              householdId: isCreateHh ? null : pendingConfirm.householdId || null,
              createHouseholdFromRequest: isCreateHh,
            }),
          });
          setNotice(`Permintaan bergabung atas nama ${pendingConfirm.jr.fullName} disetujui.`);
          await loadAll();
          break;
        }

        case 'reject_join':
          await apiJson(`/api/v1/join-requests/${pendingConfirm.jr.id}/reject`, {
            method: 'POST',
            body: JSON.stringify({ reason: reason || 'Data rumah tidak sesuai' }),
          });
          setNotice(`Permintaan bergabung atas nama ${pendingConfirm.jr.fullName} ditolak.`);
          await loadAll();
          break;

        case 'change_role':
          await apiJson(`/api/v1/memberships/${pendingConfirm.member.id}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ role: pendingConfirm.nextRole }),
          });
          setNotice(
            `Peran ${pendingConfirm.member.fullName} diubah menjadi ${ROLE_LABELS[pendingConfirm.nextRole] ?? pendingConfirm.nextRole}.`,
          );
          await loadAll();
          break;
      }
      setPendingConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses perubahan.');
      setPendingConfirm(null);
    } finally {
      setSaving(false);
    }
  };

  const confirmDialogConfig = (() => {
    if (!pendingConfirm) return null;
    switch (pendingConfirm.kind) {
      case 'save_tenant':
        return {
          title: 'Simpan Perubahan Profil & Kebijakan RT?',
          description: `Profil wilayah "${name}" serta kebijakan pembayaran & batas persetujuan akan diperbarui dan dicatat di log audit.`,
          confirmLabel: 'Simpan Pengaturan',
          danger: false,
          requireReason: false,
        };
      case 'create_fee':
        return {
          title: 'Tambahkan Jenis Iuran Baru?',
          description: `Jenis iuran "${feeName}" sebesar Rp ${Number(feeAmount || 0).toLocaleString('id-ID')} akan tersedia untuk penerbitan tagihan periode berikutnya.`,
          confirmLabel: 'Tambahkan Iuran',
          danger: false,
          requireReason: false,
        };
      case 'toggle_fee':
        return {
          title: pendingConfirm.fee.isActive ? 'Nonaktifkan Jenis Iuran?' : 'Aktifkan Jenis Iuran?',
          description: pendingConfirm.fee.isActive
            ? `Jenis iuran "${pendingConfirm.fee.name}" tidak akan ikut diterbitkan pada generate tagihan baru, namun tagihan lama tetap aman.`
            : `Jenis iuran "${pendingConfirm.fee.name}" akan diaktifkan kembali untuk periode tagihan baru.`,
          confirmLabel: pendingConfirm.fee.isActive ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan',
          danger: pendingConfirm.fee.isActive,
          requireReason: false,
        };
      case 'create_invite': {
        const parsedMaxUses = Math.min(100, Math.max(1, Number(inviteMaxUses) || 100));
        return {
          title: 'Buat Kode Undangan Baru?',
          description: `Sistem akan membuat kode undangan baru dengan peran ${ROLE_LABELS[pendingConfirm.assignedRole] ?? pendingConfirm.assignedRole} (berlaku 14 hari, maks. ${parsedMaxUses} pengguna).`,
          confirmLabel: 'Buat Undangan',
          danger: false,
          requireReason: false,
        };
      }
      case 'revoke_invite':
        return {
          title: 'Cabut Kode Undangan?',
          description: `Undangan ${pendingConfirm.inv.inviteCode} tidak akan dapat digunakan lagi oleh calon warga atau pengurus.`,
          confirmLabel: 'Ya, Cabut Undangan',
          danger: true,
          requireReason: false,
        };
      case 'approve_join':
        return {
          title: 'Setujui Permintaan Bergabung?',
          description: `Akun "${pendingConfirm.jr.fullName}" akan diaktifkan ke lingkungan RT ini dan dapat mengakses data sesuai perannya.`,
          confirmLabel: 'Setujui Warga',
          danger: false,
          requireReason: false,
        };
      case 'reject_join':
        return {
          title: 'Tolak Permintaan Bergabung?',
          description: `Permintaan bergabung atas nama "${pendingConfirm.jr.fullName}" akan ditolak.`,
          confirmLabel: 'Tolak Permintaan',
          danger: true,
          requireReason: true,
        };
      case 'change_role':
        return {
          title: 'Ubah Peran Anggota?',
          description: `Hak akses "${pendingConfirm.member.fullName}" akan diubah dari ${ROLE_LABELS[pendingConfirm.member.role] ?? pendingConfirm.member.role} menjadi ${ROLE_LABELS[pendingConfirm.nextRole] ?? pendingConfirm.nextRole} dan dicatat di log audit.`,
          confirmLabel: 'Ubah Peran',
          danger: false,
          requireReason: false,
        };
    }
  })();

  const inviteUrl = createdInvite ? `${window.location.origin}/?invite=${createdInvite.inviteCode}` : '';
  const header = SECTION_HEADERS[activeTab];

  if (showAddFee) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddFee(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Pengaturan Iuran</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Tambah Jenis Iuran Baru</h1>
            <p className="text-xs text-[#64748B]">Atur tarif bulanan dan akun kas tujuan penerimaan.</p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPendingConfirm({ kind: 'create_fee' });
          }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl"
        >
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Nama Iuran *</label>
            <input
              type="text"
              required
              value={feeName}
              onChange={(e) => setFeeName(e.target.value)}
              placeholder="Contoh: Iuran Pemeliharaan Taman"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Akun Kas Tujuan *</label>
            <select
              value={feeAccountId}
              onChange={(e) => setFeeAccountId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                required
                min={1}
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Jatuh Tempo</label>
              <input
                type="number"
                min={1}
                max={28}
                value={feeDueDay}
                onChange={(e) => setFeeDueDay(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddFee(false)}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium"
            >
              Simpan Jenis Iuran
            </button>
          </div>
        </form>

        {activeTab === 'backup' && (
        <div key="settings-backup" className="rukunin-panel-swap">
          <BackupArchivePanel canExport={tenant.role === 'rt_chair' || tenant.role === 'treasurer'} />
        </div>
      )}

      <ConfirmDialog
          open={Boolean(confirmDialogConfig)}
          title={confirmDialogConfig?.title ?? ''}
          description={confirmDialogConfig?.description ?? ''}
          confirmLabel={confirmDialogConfig?.confirmLabel ?? 'Konfirmasi'}
          danger={confirmDialogConfig?.danger}
          requireReason={confirmDialogConfig?.requireReason}
          loading={saving}
          onConfirm={executeConfirmedAction}
          onCancel={() => setPendingConfirm(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">{header.title}</h1>
          <p className="text-xs text-[#64748B] mt-0.5">{header.subtitle}</p>
        </div>

        {activeTab === 'fees' && (
          <button
            type="button"
            onClick={() => setShowAddFee(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Jenis Iuran</span>
          </button>
        )}

        {activeTab === 'invitations' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#475569]">
              <span>Maks.</span>
              <input
                type="number"
                min={1}
                max={100}
                value={inviteMaxUses}
                onChange={(e) => setInviteMaxUses(e.target.value)}
                aria-label="Maksimal pengguna undangan"
                className="w-14 text-center font-mono-tabular font-semibold text-[#173C35] focus:outline-none"
              />
              <span>pengguna</span>
            </label>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                setPendingConfirm({ kind: 'create_invite', purpose: 'resident_join', assignedRole: 'resident' })
              }
              className="px-3.5 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46] whitespace-nowrap"
            >
              + Undangan Warga
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                setPendingConfirm({ kind: 'create_invite', purpose: 'staff_join', assignedRole: 'treasurer' })
              }
              className="px-3.5 py-2 rounded-lg border border-[#173C35] bg-white text-[#173C35] text-xs font-medium hover:bg-[#F5F7F4] whitespace-nowrap"
            >
              + Undangan Bendahara
            </button>
          </div>
        )}
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />
      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {activeTab === 'general' && (
        <div key="settings-general" className="rukunin-panel-swap space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPendingConfirm({ kind: 'save_tenant' });
            }}
            className="w-full rukunin-card-info rukunin-motif-grid rounded-2xl border bg-white p-6 space-y-5"
          >
            {/* Custom Logo per RT */}
            <div className="rounded-xl border border-[#CFEBD9] bg-[#F2FAF6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-16 h-16 rounded-2xl border border-[#A7D9C1] bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={`Logo ${tenant.tenantName}`}
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <ImagePlus className="w-6 h-6 text-[#2E7D5B]/60" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0E3B2E]">Logo Khusus {tenant.tenantName}</p>
                  <p className="text-xs text-[#52605A] mt-0.5 leading-relaxed">
                    Setiap RT dapat memasang logo sendiri. Logo otomatis tampil di sidebar, beranda, Kop Surat Pengantar PDF, dan halaman verifikasi QR.
                  </p>
                </div>
              </div>
              {isChair && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label className="rukunin-btn-primary min-h-[38px] px-3.5 text-xs cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                    <span>{logoUploading ? 'Mengunggah...' : logoUrl ? 'Ganti Logo' : 'Unggah Logo RT'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={logoUploading}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadRtLogo(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      disabled={logoUploading}
                      onClick={() => void handleRemoveRtLogo()}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Nama RT / RW</label>
                <input
                  type="text"
                  disabled={!isChair}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Alamat Lingkungan</label>
                <input
                  type="text"
                  disabled={!isChair}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Kecamatan / Kelurahan</label>
                <input
                  type="text"
                  disabled={!isChair}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Kota / Kabupaten</label>
                <input
                  type="text"
                  disabled={!isChair}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">
                  Batas Persetujuan Pengeluaran Ketua RT (Rp)
                </label>
                <input
                  type="number"
                  disabled={!isChair}
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular disabled:bg-[#F5F7F4]"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isChair}
                    checked={allowPartial}
                    onChange={(e) => setAllowPartial(e.target.checked)}
                    className="rounded border-[#E2E8F0] text-[#173C35]"
                  />
                  <span>Izinkan pembayaran iuran sebagian</span>
                </label>
              </div>
            </div>

            {isChair && (
              <div className="pt-3 border-t border-[#F1F5F9] flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]"
                >
                  Simpan Pengaturan
                </button>
              </div>
            )}
          </form>

          <QrisSettingsCard
            tenantName={tenant.tenantName}
            canEdit={canManageQris}
            onSaved={() => void onTenantUpdated()}
          />

          <SignaturePadCard />

          <ChangePasswordCard />
        </div>
      )}

      {activeTab === 'fees' && (
        <div key="settings-fees" className="rukunin-panel-swap rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
          {feeTypes.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada jenis iuran"
                description="Tambahkan jenis iuran seperti Kebersihan atau Keamanan yang terhubung ke akun kas."
                actionLabel="Tambah Jenis Iuran"
                onAction={() => setShowAddFee(true)}
              />
            </div>
          ) : (
            feeTypes.map((f) => (
              <div key={f.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1F2937]">{f.name}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Masuk ke {f.cashAccountName} · Jatuh tempo tgl {f.dueDay ?? 10}
                  </p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="sm:text-right">
                    <MoneyDisplay amount={f.amount} className="text-sm font-bold text-[#173C35]" />
                    <div>
                      <StatusLabel status={f.isActive ? 'active' : 'inactive'} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ kind: 'toggle_fee', fee: f })}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F5F7F4] whitespace-nowrap"
                  >
                    {f.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'invitations' && (
        <div key="settings-invitations" className="rukunin-panel-swap space-y-6">
          {createdInvite && (
            <div className="rukunin-card-interactive rukunin-card-feature rukunin-motif-community rounded-2xl border border-[#2E765D]/30 bg-white p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="bg-[#F5F7F4] p-2.5 rounded-lg border border-[#E2E8F0]">
                <QRCodeSVG value={inviteUrl} size={108} fgColor="#173C35" />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <p className="text-xs text-[#64748B]">Kode Undangan Siap Dibagikan</p>
                <p className="mt-0.5 text-lg font-bold font-mono-tabular text-[#173C35]">
                  {createdInvite.inviteCode}
                </p>
                <p className="mt-1 text-xs text-[#475569] break-all">{inviteUrl}</p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(inviteUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7F4] border border-[#E2E8F0] text-xs font-medium text-[#173C35]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? 'Tautan Tersalin' : 'Salin Tautan Undangan'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="rukunin-card-info rukunin-motif-grid rounded-2xl border bg-white p-5">
            <h2 className="text-sm font-semibold text-[#1F2937] mb-3">Daftar Kode Undangan</h2>
            {invitations.length === 0 ? (
              <p className="text-xs text-[#64748B]">Belum ada kode undangan dibuat.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {invitations.map((inv) => (
                  <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-mono-tabular font-semibold text-[#173C35]">{inv.inviteCode}</span>
                      <span className="text-[#64748B]">
                        {' '}
                        · Peran: {ROLE_LABELS[inv.assignedRole] ?? inv.assignedRole} · Terpakai {inv.usedCount}/{inv.maxUses}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusLabel status={inv.revokedAt ? 'cancelled' : 'active'} />
                      {!inv.revokedAt && isChair && (
                        <button
                          type="button"
                          onClick={() => setPendingConfirm({ kind: 'revoke_invite', inv })}
                          className="inline-flex items-center gap-1 text-[#DC2626] hover:underline font-medium"
                        >
                          <Ban className="w-3 h-3" />
                          <span>Cabut</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5">
            <h2 className="text-sm font-semibold text-[#1F2937] mb-3">Permintaan Bergabung Warga</h2>
            {joinRequests.length === 0 ? (
              <p className="text-xs text-[#64748B]">Belum ada permintaan bergabung dari undangan.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {joinRequests.map((jr) => (
                  <div key={jr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[#1F2937]">{jr.fullName}</p>
                      <p className="text-xs text-[#64748B]">
                        {jr.requestedHouseCode ? `Rumah diajukan: ${jr.requestedHouseCode}` : 'Rumah belum dipilih'}
                        {jr.requestedAddressDetail ? ` · ${jr.requestedAddressDetail}` : ''}
                        {jr.phone ? ` · ${jr.phone}` : ''}
                      </p>
                      {jr.latitude && jr.longitude && (
                        <a
                          href={`https://www.google.com/maps?q=${jr.latitude},${jr.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E765D] hover:underline"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>
                            Pin Lokasi ({Number(jr.latitude).toFixed(5)}, {Number(jr.longitude).toFixed(5)})
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {jr.status === 'pending' && isChair ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          id={`hh-select-${jr.id}`}
                          defaultValue={
                            jr.requestedHouseCode &&
                            !households.some(
                              (h) => h.houseCode.toLowerCase() === jr.requestedHouseCode!.trim().toLowerCase(),
                            )
                              ? '__CREATE__'
                              : (households.find(
                                  (h) =>
                                    jr.requestedHouseCode &&
                                    h.houseCode.toLowerCase() === jr.requestedHouseCode.trim().toLowerCase(),
                                )?.id ??
                                households[0]?.id ??
                                '')
                          }
                          className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs bg-white"
                        >
                          {jr.requestedHouseCode && (
                            <option value="__CREATE__">
                              + Buat Rumah Baru ({jr.requestedHouseCode})
                            </option>
                          )}
                          <option value="">Tanpa tautan rumah</option>
                          {households.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.houseCode}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const sel = document.getElementById(`hh-select-${jr.id}`) as HTMLSelectElement | null;
                            setPendingConfirm({ kind: 'approve_join', jr, householdId: sel?.value ?? '' });
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2E765D] text-white text-xs font-medium"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingConfirm({ kind: 'reject_join', jr })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#DC2626] text-xs font-medium"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    ) : (
                      <StatusLabel status={jr.status} />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'members' && (
        <div key="settings-members" className="rukunin-panel-swap rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
          {members.map((m) => (
            <div key={m.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#2E765D]" />
                  <span className="text-sm font-semibold text-[#1F2937]">{m.fullName}</span>
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">{m.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <select
                  disabled={!isChair}
                  value={m.role}
                  onChange={(e) => {
                    if (e.target.value !== m.role) {
                      setPendingConfirm({ kind: 'change_role', member: m, nextRole: e.target.value });
                    }
                  }}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium bg-white disabled:bg-[#F5F7F4]"
                >
                  <option value="rt_chair">Ketua RT</option>
                  <option value="treasurer">Bendahara</option>
                  <option value="staff">Petugas</option>
                  <option value="resident">Warga</option>
                </select>
                <StatusLabel status={m.status} />
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'audit' && (
        <div key="settings-audit" className="rukunin-panel-swap rukunin-table-wrap">
          <div className="px-5 py-3.5 border-b border-[#DCE4E0] flex items-center gap-2 text-xs font-semibold text-[#173C35]">
            <ShieldAlert className="w-4 h-4" />
            <span>Catatan Jejak Audit Perubahan Sensitif (Tidak Dapat Dihapus)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="rukunin-table rukunin-table-compact min-w-[640px]">
              <thead>
                <tr>
                  <th className="w-[165px]">Waktu</th>
                  <th className="w-[150px]">Pelaku</th>
                  <th className="w-[180px]">Aksi</th>
                  <th>Alasan / Ringkasan</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="text-[#52605A] whitespace-nowrap tabular-nums">
                      {formatDateTimeId(log.createdAt)}
                    </td>
                    <td className="font-medium text-[#1F2937]">{log.actorName || 'Sistem'}</td>
                    <td className="font-mono-tabular text-[#173C35] whitespace-nowrap">{log.action}</td>
                    <td className="text-[#475569]">
                      {log.reason || (log.afterData ? JSON.stringify(log.afterData) : '-')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'backup' && (
        <div key="settings-backup" className="rukunin-panel-swap">
          <BackupArchivePanel canExport={tenant.role === 'rt_chair' || tenant.role === 'treasurer'} />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDialogConfig)}
        title={confirmDialogConfig?.title ?? ''}
        description={confirmDialogConfig?.description ?? ''}
        confirmLabel={confirmDialogConfig?.confirmLabel ?? 'Konfirmasi'}
        danger={confirmDialogConfig?.danger}
        requireReason={confirmDialogConfig?.requireReason}
        loading={saving}
        onConfirm={executeConfirmedAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
};
