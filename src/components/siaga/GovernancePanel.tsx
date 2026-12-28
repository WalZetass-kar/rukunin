import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Plus,
  Radio,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import { formatDateTimeId } from '../../lib/format.ts';
import { ListRowsSkeleton } from '../Skeletons.tsx';
import { ConfirmDialog, EmptyState, FloatingToast, Modal } from '../UIPrimitives.tsx';
import {
  BATTERY_POLICY_LABELS,
  BRIDGE_MODE_LABELS,
  formatRelativeTimeId,
  GROUP_ROLE_LABELS,
  GROUP_TYPE_LABELS,
  type SiagaAuditLog,
  type SiagaBridgeNode,
  type SiagaDevice,
  type SiagaGroup,
  type SiagaGroupMemberDetail,
} from './types.ts';

interface GovernancePanelProps {
  groups: SiagaGroup[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  userRole: string;
  onGroupsChanged: () => void;
}

export const GovernancePanel: React.FC<GovernancePanelProps> = ({
  groups,
  selectedGroupId,
  onSelectGroup,
  userRole,
  onGroupsChanged,
}) => {
  const canAdminister = userRole === 'rt_chair' || userRole === 'staff' || userRole === 'treasurer';
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;

  const handleToggleChannelAdminOnly = async (channelId: string, nextAdminOnly: boolean) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/siaga/channels/${channelId}`, {
        method: 'PATCH',
        body: JSON.stringify({ pttAdminOnly: nextAdminOnly }),
      });
      setNotice(
        nextAdminOnly
          ? 'Kanal disetel ke Mode Siaran Pengurus RT (Warga hanya mendengar).'
          : 'Kanal dibuka untuk semua anggota aktif.',
      );
      onGroupsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah mode kanal Walkie-Talkie.');
    } finally {
      setBusy(false);
    }
  };

  const [tab, setTab] = useState<'groups' | 'devices' | 'audit'>(canAdminister ? 'groups' : 'devices');
  const [members, setMembers] = useState<SiagaGroupMemberDetail[]>([]);
  const [availableToAdd, setAvailableToAdd] = useState<
    Array<{ membershipId: string; userId: string; fullName: string; role: string }>
  >([]);
  const [devices, setDevices] = useState<SiagaDevice[]>([]);
  const [bridges, setBridges] = useState<SiagaBridgeNode[]>([]);
  const [auditLogs, setAuditLogs] = useState<SiagaAuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Group Modal
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupType, setNewGroupType] = useState('ronda_security');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupPttSec, setNewGroupPttSec] = useState('30');

  // Add Member Modal
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [selectedAddUserId, setSelectedAddUserId] = useState('');
  const [selectedAddRole, setSelectedAddRole] = useState('member');

  // Edit Member Permissions Modal + Confirm
  const [editingMember, setEditingMember] = useState<SiagaGroupMemberDetail | null>(null);
  const [editRole, setEditRole] = useState('member');
  const [editCanPtt, setEditCanPtt] = useState(true);
  const [editCanBridge, setEditCanBridge] = useState(false);
  const [editCanOverride, setEditCanOverride] = useState(false);
  const [editMuted, setEditMuted] = useState(false);

  // Revoke Device Confirm
  const [revokeTarget, setRevokeTarget] = useState<SiagaDevice | null>(null);

  // Bridge Config Modal
  const [bridgeTarget, setBridgeTarget] = useState<SiagaDevice | null>(null);
  const [bridgeEnabled, setBridgeEnabled] = useState(true);
  const [bridgeMode, setBridgeMode] = useState('online_gateway');
  const [batteryPolicy, setBatteryPolicy] = useState('above_30_pct');
  const [maxHopLimit, setMaxHopLimit] = useState('2');

  const [busy, setBusy] = useState(false);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'groups' && activeGroup) {
        const res = await apiJson<{
          members: SiagaGroupMemberDetail[];
          availableToAdd: Array<{ membershipId: string; userId: string; fullName: string; role: string }>;
        }>(`/api/v1/siaga/groups/${activeGroup.id}/members`);
        setMembers(res.members ?? []);
        setAvailableToAdd(res.availableToAdd ?? []);
      } else if (tab === 'devices') {
        const [devRes, bridgeRes] = await Promise.all([
          apiJson<{ devices: SiagaDevice[] }>('/api/v1/siaga/devices'),
          apiJson<{ bridges: SiagaBridgeNode[] }>('/api/v1/siaga/bridges'),
        ]);
        setDevices(devRes.devices ?? []);
        setBridges(bridgeRes.bridges ?? []);
      } else if (tab === 'audit' && canAdminister) {
        const res = await apiJson<{ logs: SiagaAuditLog[] }>('/api/v1/siaga/audit-logs');
        setAuditLogs(res.logs ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data tata kelola Siaga.');
    } finally {
      setLoading(false);
    }
  }, [activeGroup, canAdminister, tab]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson('/api/v1/siaga/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: newGroupName.trim(),
          groupType: newGroupType,
          description: newGroupDesc.trim(),
          pttMaxDurationSec: Number(newGroupPttSec) || 30,
          bridgeEnabled: true,
        }),
      });
      setCreateGroupOpen(false);
      setNewGroupName('');
      setNewGroupDesc('');
      setNotice('Grup Siaga baru berhasil dibuat.');
      onGroupsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat grup baru.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !selectedAddUserId) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/groups/${activeGroup.id}/members`, {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: selectedAddUserId,
          groupRole: selectedAddRole,
        }),
      });
      setAddMemberOpen(false);
      setSelectedAddUserId('');
      setNotice('Anggota berhasil ditambahkan ke grup Siaga.');
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan anggota.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMemberPermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !editingMember) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/groups/${activeGroup.id}/members/${editingMember.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          groupRole: editRole,
          canPtt: editCanPtt,
          canActAsBridge: editCanBridge,
          canOverridePtt: editCanOverride,
          isMutedByAdmin: editMuted,
        }),
      });
      setEditingMember(null);
      setNotice('Hak akses anggota grup diperbarui.');
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui hak akses.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevokeDevice = async () => {
    if (!revokeTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/devices/${revokeTarget.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Dicabut melalui panel perangkat RuangRT Siaga' }),
      });
      setRevokeTarget(null);
      setNotice('Perangkat telah dicabut kepercayaannya.');
      await loadTabData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencabut perangkat.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBridge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bridgeTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson('/api/v1/siaga/bridges/register', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: bridgeTarget.id,
          isBridgeEnabled: bridgeEnabled,
          bridgeMode,
          batterySaverPolicy: batteryPolicy,
          maxHopLimit: Number(maxHopLimit) || 2,
        }),
      });
      setBridgeTarget(null);
      setNotice('Konfigurasi perangkat Bridge berhasil disimpan.');
      await loadTabData();
      onGroupsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan Bridge.');
    } finally {
      setBusy(false);
    }
  };

  if (createGroupOpen) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCreateGroupOpen(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Tata Kelola Siaga</span>
          </button>
          <h2 className="text-lg font-bold text-[#173C35] tracking-tight">Buat Grup RuangRT Siaga Baru</h2>
        </div>

        {error && (
          <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateGroup} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Nama Grup</label>
            <input
              type="text"
              required
              minLength={3}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Contoh: Tim Ronda Malam Blok A"
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Jenis Grup</label>
              <select
                value={newGroupType}
                onChange={(e) => setNewGroupType(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
              >
                <option value="ronda_security">Tim Ronda &amp; Keamanan</option>
                <option value="emergency_response">Tanggap Darurat</option>
                <option value="neighborhood_rt">Lingkungan RT/RW</option>
                <option value="custom">Grup Khusus</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Maks. Durasi PTT (Detik)</label>
              <input
                type="number"
                min={10}
                max={60}
                value={newGroupPttSec}
                onChange={(e) => setNewGroupPttSec(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Deskripsi (Opsional)</label>
            <textarea
              rows={3}
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateGroupOpen(false)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Simpan Grup
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
        <div className="flex items-center gap-2">
          {canAdminister && (
            <button
              type="button"
              onClick={() => setTab('groups')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'groups'
                  ? 'bg-[#173C35] text-white'
                  : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F5F7F4]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Grup & Anggota</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('devices')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              tab === 'devices'
                ? 'bg-[#173C35] text-white'
                : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F5F7F4]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Perangkat & Bridge</span>
          </button>
          {canAdminister && (
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'audit'
                  ? 'bg-[#173C35] text-white'
                  : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F5F7F4]'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Log Audit Siaga</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-xs text-[#DC2626]">
          {error}
        </div>
      )}
      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {/* TAB 1: GROUPS & MEMBERS */}
      {tab === 'groups' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#173C35]">Grup Komunikasi Lingkungan</h2>
                <p className="text-xs text-[#64748B]">
                  Anggota hanya dapat berbicara di walkie-talkie dan melihat pesan grup yang mereka ikuti.
                </p>
              </div>
              {canAdminister && (
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen(true)}
                  className="min-h-[40px] px-3.5 rounded-lg bg-[#173C35] hover:bg-[#1f5148] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Grup Baru</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {groups.map((g) => {
                const selected = activeGroup?.id === g.id;
                if (createGroupOpen) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCreateGroupOpen(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Tata Kelola Siaga</span>
          </button>
          <h2 className="text-lg font-bold text-[#173C35] tracking-tight">Buat Grup RuangRT Siaga Baru</h2>
        </div>

        {error && (
          <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateGroup} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Nama Grup</label>
            <input
              type="text"
              required
              minLength={3}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Contoh: Tim Ronda Malam Blok A"
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Jenis Grup</label>
              <select
                value={newGroupType}
                onChange={(e) => setNewGroupType(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
              >
                <option value="ronda_security">Tim Ronda &amp; Keamanan</option>
                <option value="emergency_response">Tanggap Darurat</option>
                <option value="neighborhood_rt">Lingkungan RT/RW</option>
                <option value="custom">Grup Khusus</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Maks. Durasi PTT (Detik)</label>
              <input
                type="number"
                min={10}
                max={60}
                value={newGroupPttSec}
                onChange={(e) => setNewGroupPttSec(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Deskripsi (Opsional)</label>
            <textarea
              rows={3}
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateGroupOpen(false)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Simpan Grup
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGroup(g.id)}
                    className={`rukunin-card-interactive rukunin-card-action rukunin-motif-siaga text-left p-4 rounded-2xl border ${
                      selected
                        ? 'border-[#2E765D] bg-[#F5F7F4]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <p className="text-sm font-bold text-[#173C35] truncate">{g.name}</p>
                    <p className="text-[11px] text-[#2E765D] font-medium mt-0.5">
                      {GROUP_TYPE_LABELS[g.groupType] ?? g.groupType} · Maks PTT {g.pttMaxDurationSec} dtk
                    </p>
                    {g.description && (
                      <p className="mt-1.5 text-xs text-[#64748B] line-clamp-2">{g.description}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {activeGroup && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#173C35]">
                  Pengaturan Kanal Walkie-Talkie: {activeGroup.name}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Mode Channel membatasi bicara Walkie-Talkie hanya untuk Pengurus RT sementara warga mendengar.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeGroup.channels.map((ch) => {
                  const adminOnly = ch.pttAdminOnly !== false;
                  return (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#173C35] truncate">
                          {ch.channelCode} · {ch.name}
                        </p>
                        <p className="text-[11px] text-[#475569] mt-0.5">
                          {adminOnly ? 'Channel Broadcast Pengurus Only' : 'Terbuka Semua Anggota'}
                        </p>
                      </div>
                      {canAdminister && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleChannelAdminOnly(ch.id, !adminOnly)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                            adminOnly
                              ? 'bg-[#173C35] text-white hover:bg-[#1f5148]'
                              : 'border border-[#E2E8F0] bg-white text-[#173C35] hover:bg-[#F1F5F9]'
                          }`}
                        >
                          {adminOnly ? 'Buka ke Warga' : 'Kunci Pengurus'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeGroup && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#173C35]">
                    Anggota Grup: {activeGroup.name}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Kelola peran koordinator ronda, hak bicara PTT, dan izin perangkat Bridge.
                  </p>
                </div>
                {canAdminister && availableToAdd.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAddUserId(availableToAdd[0]?.userId ?? '');
                      setSelectedAddRole('member');
                      setAddMemberOpen(true);
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-[#2E765D] text-[#173C35] hover:bg-[#ECFDF5] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Tambah Anggota</span>
                  </button>
                )}
              </div>

              {loading ? (
                <ListRowsSkeleton rows={3} label="Memuat anggota grup..." />
              ) : (
                <div className="rukunin-table-wrap">
                  <div className="overflow-x-auto">
                    <table className="rukunin-table rukunin-table-compact min-w-[540px]">
                      <thead>
                        <tr>
                          <th>Nama Anggota</th>
                          <th className="w-[140px]">Peran Grup</th>
                          <th>Hak Akses</th>
                          {canAdminister && <th className="w-[110px] text-right">Aksi</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <p className="font-semibold text-[#1F2937]">{m.fullName}</p>
                              <p className="text-[11px] text-[#64748B]">{m.email}</p>
                            </td>
                            <td className="text-[#173C35] font-medium whitespace-nowrap">
                              {GROUP_ROLE_LABELS[m.groupRole] ?? m.groupRole}
                            </td>
                            <td className="text-[#475569]">
                              {m.isMutedByAdmin
                                ? 'Dibisukan Admin'
                                : [
                                    m.canPtt ? 'PTT' : 'Dengar Saja',
                                    m.canOverridePtt ? 'Prioritas Darurat' : null,
                                    m.canActAsBridge ? 'Bridge' : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </td>
                            {canAdminister && (
                              <td className="text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMember(m);
                                    setEditRole(m.groupRole);
                                    setEditCanPtt(m.canPtt);
                                    setEditCanBridge(m.canActAsBridge);
                                    setEditCanOverride(m.canOverridePtt);
                                    setEditMuted(m.isMutedByAdmin);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E765D]/35 bg-[#F5F7F4] px-3 py-1.5 text-xs font-semibold text-[#173C35] hover:bg-[#E7F2EC] transition-colors whitespace-nowrap"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#2E765D]" />
                                  <span>Atur Izin</span>
                                </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DEVICES & BRIDGE NODES */}
      {tab === 'devices' && (
        <div className="space-y-5">
          {/* Transparent Hybrid PWA Capability Notice */}
          <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 flex items-start gap-3 text-xs text-[#334155]">
            <Cpu className="w-4 h-4 text-[#173C35] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#173C35]">Konektivitas Hybrid Web & Android Native</p>
              <p className="mt-1 leading-relaxed text-[#475569]">
                Perangkat Web/PWA menjalankan Walkie-Talkie online, sinyal SOS, peta lokasi, dan antrean
                pesan offline (store-and-forward) melalui browser. Komunikasi radio lokal tanpa internet
                (Wi-Fi Direct / BLE P2P & Bridge Relay lokal) beroperasi pada aplikasi pendamping Android
                Native dengan identitas perangkat dan kebijakan Bridge yang dikelola bersama di halaman ini.
              </p>
            </div>
          </div>

          {/* Registered Devices */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#173C35]">Perangkat Terdaftar</h2>
              <p className="text-xs text-[#64748B]">
                Cabut kepercayaan perangkat yang hilang agar tidak dapat mengakses saluran RuangRT Siaga.
              </p>
            </div>

            {loading ? (
              <ListRowsSkeleton rows={3} label="Memuat daftar perangkat..." />
            ) : devices.length === 0 ? (
              <EmptyState
                title="Belum ada perangkat terdaftar"
                description="Perangkat browser atau Android Anda akan tercatat otomatis saat membuka RuangRT Siaga."
              />
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {devices.map((d) => {
                  const existingBridge = bridges.find((b) => b.deviceId === d.id);
                  const isRevoked = d.trustStatus === 'revoked';
                  if (createGroupOpen) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCreateGroupOpen(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Tata Kelola Siaga</span>
          </button>
          <h2 className="text-lg font-bold text-[#173C35] tracking-tight">Buat Grup RuangRT Siaga Baru</h2>
        </div>

        {error && (
          <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateGroup} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Nama Grup</label>
            <input
              type="text"
              required
              minLength={3}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Contoh: Tim Ronda Malam Blok A"
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Jenis Grup</label>
              <select
                value={newGroupType}
                onChange={(e) => setNewGroupType(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
              >
                <option value="ronda_security">Tim Ronda &amp; Keamanan</option>
                <option value="emergency_response">Tanggap Darurat</option>
                <option value="neighborhood_rt">Lingkungan RT/RW</option>
                <option value="custom">Grup Khusus</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Maks. Durasi PTT (Detik)</label>
              <input
                type="number"
                min={10}
                max={60}
                value={newGroupPttSec}
                onChange={(e) => setNewGroupPttSec(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Deskripsi (Opsional)</label>
            <textarea
              rows={3}
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateGroupOpen(false)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Simpan Grup
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
                    <div
                      key={d.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#173C35]">
                          {d.deviceName}{' '}
                          <span className="font-normal text-[#64748B]">
                            ({d.platform === 'android' ? 'Android Native' : 'Web / PWA'})
                          </span>
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          {d.ownerName ? `${d.ownerName} · ` : ''}
                          Aktif {formatRelativeTimeId(d.lastSeenAt)} · Status:{' '}
                          <span className={isRevoked ? 'text-[#DC2626] font-semibold' : 'text-[#2E765D] font-semibold'}>
                            {isRevoked ? 'Dicabut' : 'Terpercaya'}
                          </span>
                          {existingBridge?.isBridgeEnabled ? ' · Bridge Aktif' : ''}
                        </p>
                      </div>

                      {!isRevoked && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setBridgeTarget(d);
                              setBridgeEnabled(existingBridge ? existingBridge.isBridgeEnabled : true);
                              setBridgeMode(existingBridge?.bridgeMode ?? 'online_gateway');
                              setBatteryPolicy(existingBridge?.batterySaverPolicy ?? 'above_30_pct');
                              setMaxHopLimit(String(existingBridge?.maxHopLimit ?? 2));
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F5F7F4] text-[#173C35] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Radio className="w-3.5 h-3.5 text-[#2E765D]" />
                            <span>Atur Bridge</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevokeTarget(d)}
                            className="min-h-[36px] px-3 rounded-lg border border-[#FECACA] hover:bg-red-50 text-[#DC2626] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Cabut</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Bridge Nodes Summary */}
          {bridges.length > 0 && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#173C35]">Node Perantara (Bridge) Lingkungan</h3>
              <div className="divide-y divide-[#F1F5F9]">
                {bridges.map((b) => (
                  <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#1F2937]">
                        {b.deviceName} · {b.ownerName}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {BRIDGE_MODE_LABELS[b.bridgeMode] ?? b.bridgeMode} ·{' '}
                        {BATTERY_POLICY_LABELS[b.batterySaverPolicy] ?? b.batterySaverPolicy} · Maks{' '}
                        {b.maxHopLimit} hop
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className={b.isBridgeEnabled ? 'text-[#2E765D] font-semibold' : 'text-[#64748B]'}>
                        {b.isBridgeEnabled ? 'Aktif (Siaga)' : 'Nonaktif'}
                      </p>
                      <p className="text-[11px] text-[#64748B]">{b.forwardedCount} paket diteruskan</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SIAGA AUDIT LOGS */}
      {tab === 'audit' && canAdminister && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#173C35]">Log Audit Keamanan RuangRT Siaga</h2>
            <p className="text-xs text-[#64748B]">
              Catatan aktivitas operasional Siaga (SOS, status, perangkat, grup, bridge) terpisah dari log akuntansi kas.
            </p>
          </div>
          {loading ? (
            <ListRowsSkeleton rows={4} label="Memuat log audit..." />
          ) : auditLogs.length === 0 ? (
            <EmptyState
              title="Belum ada log audit Siaga"
              description="Aktivitas keamanan dan darurat RuangRT Siaga akan tercatat otomatis di sini."
            />
          ) : (
            <div className="rukunin-table-wrap">
              <div className="overflow-x-auto">
                <table className="rukunin-table rukunin-table-compact min-w-[540px]">
                  <thead>
                    <tr>
                      <th className="w-[165px]">Waktu</th>
                      <th className="w-[150px]">Aktor</th>
                      <th>Aktivitas</th>
                      <th className="w-[130px]">Entitas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="text-[#52605A] whitespace-nowrap tabular-nums">
                          {formatDateTimeId(log.createdAt)}
                        </td>
                        <td className="font-medium text-[#1F2937]">
                          {log.actorName || 'Sistem'}
                        </td>
                        <td className="font-mono text-[11px] text-[#173C35]">
                          {log.action}
                        </td>
                        <td className="text-[#475569]">{log.entityType}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Member Modal */}

      {/* Add Member Modal */}
      <Modal
        open={addMemberOpen}
        title={`Tambah Anggota ke ${activeGroup?.name ?? 'Grup'}`}
        onClose={() => setAddMemberOpen(false)}
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Pilih Anggota RT</label>
            <select
              value={selectedAddUserId}
              onChange={(e) => setSelectedAddUserId(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              {availableToAdd.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Peran di Grup</label>
            <select
              value={selectedAddRole}
              onChange={(e) => setSelectedAddRole(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              <option value="member">Anggota Warga</option>
              <option value="coordinator">Koordinator Ronda</option>
              <option value="group_admin">Admin Grup</option>
              <option value="listener_only">Pendengar Saja</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddMemberOpen(false)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Tambahkan
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Member Permissions Modal */}
      <Modal
        open={Boolean(editingMember)}
        title={`Atur Izin: ${editingMember?.fullName ?? ''}`}
        onClose={() => setEditingMember(null)}
      >
        <form onSubmit={handleSaveMemberPermissions} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Peran Grup</label>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              <option value="member">Anggota Warga</option>
              <option value="coordinator">Koordinator Ronda</option>
              <option value="group_admin">Admin Grup</option>
              <option value="listener_only">Pendengar Saja</option>
            </select>
          </div>
          <div className="space-y-2.5 text-xs text-[#334155]">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={editCanPtt}
                onChange={(e) => setEditCanPtt(e.target.checked)}
                className="accent-[#2E765D] w-4 h-4"
              />
              <span>Izinkan berbicara di Walkie-Talkie (PTT)</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={editCanOverride}
                onChange={(e) => setEditCanOverride(e.target.checked)}
                className="accent-[#2E765D] w-4 h-4"
              />
              <span>Izinkan prioritas darurat (Override PTT)</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={editCanBridge}
                onChange={(e) => setEditCanBridge(e.target.checked)}
                className="accent-[#2E765D] w-4 h-4"
              />
              <span>Izinkan perangkat bertindak sebagai Bridge Relay</span>
            </label>
            <label className="flex items-center gap-2.5 text-[#DC2626]">
              <input
                type="checkbox"
                checked={editMuted}
                onChange={(e) => setEditMuted(e.target.checked)}
                className="accent-[#DC2626] w-4 h-4"
              />
              <span>Bisukan anggota sementara (Mute oleh Admin)</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Simpan Perubahan
            </button>
          </div>
        </form>
      </Modal>

      {/* Bridge Configuration Modal */}
      <Modal
        open={Boolean(bridgeTarget)}
        title={`Konfigurasi Bridge: ${bridgeTarget?.deviceName ?? ''}`}
        onClose={() => setBridgeTarget(null)}
      >
        <form onSubmit={handleSaveBridge} className="space-y-4">
          <label className="flex items-center gap-2.5 text-xs font-medium text-[#173C35]">
            <input
              type="checkbox"
              checked={bridgeEnabled}
              onChange={(e) => setBridgeEnabled(e.target.checked)}
              className="accent-[#2E765D] w-4 h-4"
            />
            <span>Aktifkan perangkat ini sebagai node perantara (Bridge)</span>
          </label>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Mode Operasi Bridge</label>
            <select
              value={bridgeMode}
              onChange={(e) => setBridgeMode(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              <option value="online_gateway">Gateway Internet (Online)</option>
              <option value="offline_store_forward">Store & Forward Offline</option>
              <option value="dual">Dual Mode (Hybrid)</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Kebijakan Baterai</label>
              <select
                value={batteryPolicy}
                onChange={(e) => setBatteryPolicy(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
              >
                <option value="above_30_pct">Aktif jika baterai &gt; 30%</option>
                <option value="above_50_pct">Aktif jika baterai &gt; 50%</option>
                <option value="always_on_charging">Hanya saat mengisi daya</option>
                <option value="manual_only">Manual oleh pemilik</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Batas Lompatan (Hop)</label>
              <input
                type="number"
                min={1}
                max={3}
                value={maxHopLimit}
                onChange={(e) => setMaxHopLimit(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBridgeTarget(null)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Simpan Bridge
            </button>
          </div>
        </form>
      </Modal>

      {/* Revoke Device ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Cabut Kepercayaan Perangkat?"
        description={`Perangkat "${revokeTarget?.deviceName ?? ''}" akan segera kehilangan akses RuangRT Siaga dan mode Bridge-nya dinonaktifkan.`}
        confirmLabel="Ya, Cabut Perangkat"
        danger
        loading={busy}
        onConfirm={() => void handleConfirmRevokeDevice()}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
};
