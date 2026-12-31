import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Home, MapPin, Pencil, Plus, Search, SlidersHorizontal, Trash2, UserPlus, Users } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { OCCUPANCY_LABELS } from '../lib/format.ts';
import { TablePageSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, Modal, MoneyDisplay, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';
import {
  HouseLocationPicker,
  HousesOverviewMap,
  type HouseholdMapPinItem,
  type LatLngPoint,
} from './HouseLocationPicker.tsx';

const OCCUPANCY_FILTER_OPTIONS = [
  { id: 'all', label: 'Semua Hunian' },
  { id: 'occupied', label: 'Dihuni' },
  { id: 'vacant', label: 'Kosong' },
  { id: 'inactive', label: 'Nonaktif' },
];

const ARREARS_FILTER_OPTIONS = [
  { id: 'all', label: 'Semua Status Tagihan' },
  { id: 'has_arrears', label: 'Ada Tunggakan' },
  { id: 'clear', label: 'Bebas Tunggakan' },
];

interface ResidentItem {
  id: string;
  householdId: string;
  fullName: string;
  nik: string | null;
  noKk: string | null;
  birthPlace: string | null;
  birthDate: string | null;
  gender: string | null;
  occupation: string | null;
  residencyStatus: string | null;
  phone: string | null;
  relationship: string | null;
  isPrimaryPayer: boolean;
  status: string;
}

const RESIDENCY_STATUS_LABELS: Record<string, string> = {
  tetap: 'Warga Tetap',
  kontrak: 'Kontrak / Sewa',
  kos: 'Indekos',
  sementara: 'Sementara',
};

interface HouseholdItem {
  id: string;
  houseCode: string;
  addressDetail: string | null;
  latitude: string | null;
  longitude: string | null;
  occupancyStatus: string;
  outstandingAmount: string;
  residents: ResidentItem[];
}

type PendingAction =
  | { kind: 'add_house' }
  | { kind: 'add_resident' }
  | { kind: 'change_occupancy'; house: HouseholdItem; nextStatus: string }
  | { kind: 'delete_house'; house: HouseholdItem }
  | { kind: 'delete_resident'; resident: ResidentItem };

export const HouseholdsView: React.FC = () => {
  const [households, setHouseholds] = useState<HouseholdItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [arrearsFilter, setArrearsFilter] = useState('all');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftStatus, setDraftStatus] = useState('all');
  const [draftArrears, setDraftArrears] = useState('all');

  const [viewPage, setViewPage] = useState<'list' | 'house_form' | 'resident_form'>('list');

  const [houseCode, setHouseCode] = useState('');
  const [addressDetail, setAddressDetail] = useState('');
  const [occupancyStatus, setOccupancyStatus] = useState('occupied');
  const [houseLocation, setHouseLocation] = useState<LatLngPoint | null>(null);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [focusedMapHouseId, setFocusedMapHouseId] = useState<string | null>(null);
  const [primaryName, setPrimaryName] = useState('');
  const [primaryNik, setPrimaryNik] = useState('');
  const [primaryNoKk, setPrimaryNoKk] = useState('');
  const [primaryBirthPlace, setPrimaryBirthPlace] = useState('');
  const [primaryBirthDate, setPrimaryBirthDate] = useState('');
  const [primaryGender, setPrimaryGender] = useState('Laki-laki');
  const [primaryOccupation, setPrimaryOccupation] = useState('');
  const [primaryResidencyStatus, setPrimaryResidencyStatus] = useState('tetap');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedHouse, setSelectedHouse] = useState<HouseholdItem | null>(null);
  const [resHouseId, setResHouseId] = useState('');
  const [resName, setResName] = useState('');
  const [resNik, setResNik] = useState('');
  const [resNoKk, setResNoKk] = useState('');
  const [resBirthPlace, setResBirthPlace] = useState('');
  const [resBirthDate, setResBirthDate] = useState('');
  const [resGender, setResGender] = useState('Laki-laki');
  const [resOccupation, setResOccupation] = useState('');
  const [resResidencyStatus, setResResidencyStatus] = useState('tetap');
  const [resPhone, setResPhone] = useState('');
  const [resRel, setResRel] = useState('Anggota Keluarga');
  const [resPrimary, setResPrimary] = useState(false);
  const [resStatus, setResStatus] = useState('active');

  const [editHouseTarget, setEditHouseTarget] = useState<HouseholdItem | null>(null);
  const [editResidentTarget, setEditResidentTarget] = useState<ResidentItem | null>(null);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const openAddHousePage = () => {
    setEditHouseTarget(null);
    setHouseCode('');
    setAddressDetail('');
    setOccupancyStatus('occupied');
    setHouseLocation(null);
    setPrimaryName('');
    setPrimaryNik('');
    setPrimaryNoKk('');
    setPrimaryBirthPlace('');
    setPrimaryBirthDate('');
    setPrimaryGender('Laki-laki');
    setPrimaryOccupation('');
    setPrimaryResidencyStatus('tetap');
    setPrimaryPhone('');
    setError(null);
    setViewPage('house_form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditHouseModal = (house: HouseholdItem) => {
    setEditHouseTarget(house);
    setHouseCode(house.houseCode);
    setAddressDetail(house.addressDetail ?? '');
    setOccupancyStatus(house.occupancyStatus);
    const lat = house.latitude ? Number(house.latitude) : NaN;
    const lng = house.longitude ? Number(house.longitude) : NaN;
    setHouseLocation(Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null);
    setError(null);
    setViewPage('house_form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAddResidentPage = (house?: HouseholdItem) => {
    setEditResidentTarget(null);
    setResHouseId(house?.id ?? households[0]?.id ?? '');
    setResName('');
    setResNik('');
    setResNoKk('');
    setResBirthPlace('');
    setResBirthDate('');
    setResGender('Laki-laki');
    setResOccupation('');
    setResResidencyStatus('tetap');
    setResPhone('');
    setResRel('Anggota Keluarga');
    setResPrimary(false);
    setResStatus('active');
    setSelectedHouse(null);
    setError(null);
    setViewPage('resident_form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditResidentModal = (resident: ResidentItem) => {
    setEditResidentTarget(resident);
    setResHouseId(resident.householdId);
    setResName(resident.fullName);
    setResNik(resident.nik ?? '');
    setResNoKk(resident.noKk ?? '');
    setResBirthPlace(resident.birthPlace ?? '');
    setResBirthDate(resident.birthDate ? resident.birthDate.slice(0, 10) : '');
    setResGender(resident.gender ?? 'Laki-laki');
    setResOccupation(resident.occupation ?? '');
    setResResidencyStatus(resident.residencyStatus ?? 'tetap');
    setResPhone(resident.phone ?? '');
    setResRel(resident.relationship || 'Anggota Keluarga');
    setResPrimary(resident.isPrimaryPayer);
    setResStatus(resident.status || 'active');
    setSelectedHouse(null);
    setError(null);
    setViewPage('resident_form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveHousePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editHouseTarget) {
      setSaving(true);
      setError(null);
      try {
        await apiJson(`/api/v1/households/${editHouseTarget.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            houseCode,
            addressDetail: addressDetail || null,
            occupancyStatus,
            latitude: houseLocation?.latitude ?? null,
            longitude: houseLocation?.longitude ?? null,
          }),
        });
        setEditHouseTarget(null);
        setViewPage('list');
        await loadData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memperbarui data rumah.');
      } finally {
        setSaving(false);
      }
      return;
    }
    setPendingAction({ kind: 'add_house' });
  };

  const handleSaveResidentPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editResidentTarget) {
      setSaving(true);
      setError(null);
      try {
        await apiJson(`/api/v1/residents/${editResidentTarget.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: resName,
            nik: resNik || null,
            noKk: resNoKk || null,
            birthPlace: resBirthPlace || null,
            birthDate: resBirthDate || null,
            gender: resGender,
            occupation: resOccupation || null,
            residencyStatus: resResidencyStatus,
            phone: resPhone || null,
            relationship: resRel,
            isPrimaryPayer: resPrimary,
            status: resStatus,
          }),
        });
        setEditResidentTarget(null);
        setViewPage('list');
        await loadData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memperbarui data warga.');
      } finally {
        setSaving(false);
      }
      return;
    }
    setPendingAction({ kind: 'add_resident' });
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ households: HouseholdItem[] }>('/api/v1/households');
      setHouseholds(res.households);
      if (selectedHouse) {
        const updated = res.households.find((h) => h.id === selectedHouse.id) ?? null;
        setSelectedHouse(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data rumah dan warga.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return households.filter((h) => {
      if (statusFilter !== 'all' && h.occupancyStatus !== statusFilter) return false;
      const outNum = Number(h.outstandingAmount);
      if (arrearsFilter === 'has_arrears' && outNum <= 0) return false;
      if (arrearsFilter === 'clear' && outNum > 0) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        h.houseCode.toLowerCase().includes(q) ||
        (h.addressDetail ?? '').toLowerCase().includes(q) ||
        h.residents.some(
          (r) =>
            r.fullName.toLowerCase().includes(q) ||
            (r.nik ?? '').includes(q) ||
            (r.noKk ?? '').includes(q),
        )
      );
    });
  }, [households, search, statusFilter, arrearsFilter]);

  const {
    page: housePage,
    setPage: setHousePage,
    totalPages: houseTotalPages,
    totalItems: houseTotalItems,
    pageItems: pagedHouseholds,
  } = usePagination(filtered, 10);

  useEffect(() => {
    setHousePage(1);
  }, [search, statusFilter, arrearsFilter, setHousePage]);

  const openFilterModal = () => {
    setDraftStatus(statusFilter);
    setDraftArrears(arrearsFilter);
    setShowFilterModal(true);
  };

  const applyFilters = () => {
    setStatusFilter(draftStatus);
    setArrearsFilter(draftArrears);
    setShowFilterModal(false);
  };

  const resetFilters = () => {
    setStatusFilter('all');
    setArrearsFilter('all');
    setDraftStatus('all');
    setDraftArrears('all');
    setShowFilterModal(false);
  };

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (arrearsFilter !== 'all' ? 1 : 0);

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setSaving(true);
    setError(null);
    try {
      if (pendingAction.kind === 'add_house') {
        await apiJson('/api/v1/households', {
          method: 'POST',
          body: JSON.stringify({
            houseCode,
            addressDetail,
            occupancyStatus,
            latitude: houseLocation?.latitude ?? null,
            longitude: houseLocation?.longitude ?? null,
            primaryResidentName: primaryName,
            primaryResidentNik: primaryNik || null,
            primaryResidentNoKk: primaryNoKk || null,
            primaryResidentBirthPlace: primaryBirthPlace || null,
            primaryResidentBirthDate: primaryBirthDate || null,
            primaryResidentGender: primaryGender,
            primaryResidentOccupation: primaryOccupation || null,
            primaryResidentResidencyStatus: primaryResidencyStatus,
            primaryResidentPhone: primaryPhone || null,
          }),
        });
        setViewPage('list');
      } else if (pendingAction.kind === 'add_resident') {
        const targetHouseId = resHouseId || selectedHouse?.id;
        if (!targetHouseId) throw new Error('Pilih rumah tangga tujuan terlebih dahulu.');
        await apiJson('/api/v1/residents', {
          method: 'POST',
          body: JSON.stringify({
            householdId: targetHouseId,
            fullName: resName,
            nik: resNik || null,
            noKk: resNoKk || null,
            birthPlace: resBirthPlace || null,
            birthDate: resBirthDate || null,
            gender: resGender,
            occupation: resOccupation || null,
            residencyStatus: resResidencyStatus,
            phone: resPhone || null,
            relationship: resRel,
            isPrimaryPayer: resPrimary,
          }),
        });
        setViewPage('list');
      } else if (pendingAction.kind === 'change_occupancy') {
        await apiJson(`/api/v1/households/${pendingAction.house.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ occupancyStatus: pendingAction.nextStatus }),
        });
      } else if (pendingAction.kind === 'delete_house') {
        await apiJson(`/api/v1/households/${pendingAction.house.id}`, {
          method: 'DELETE',
        });
        if (selectedHouse?.id === pendingAction.house.id) {
          setSelectedHouse(null);
        }
      } else if (pendingAction.kind === 'delete_resident') {
        await apiJson(`/api/v1/residents/${pendingAction.resident.id}`, {
          method: 'DELETE',
        });
      }
      setPendingAction(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses perubahan data warga.');
      setPendingAction(null);
    } finally {
      setSaving(false);
    }
  };

  const confirmConfig = (() => {
    if (!pendingAction) return null;
    if (pendingAction.kind === 'add_house') {
      return {
        title: 'Tambahkan Rumah Tangga Baru?',
        description: `Rumah "${houseCode}" akan didaftarkan dengan status ${OCCUPANCY_LABELS[occupancyStatus] ?? occupancyStatus}${primaryName ? ` dan kepala keluarga ${primaryName}` : ''}.`,
        confirmLabel: 'Simpan Rumah',
      };
    }
    if (pendingAction.kind === 'add_resident') {
      const targetHouse = households.find((h) => h.id === (resHouseId || selectedHouse?.id));
      return {
        title: 'Tambahkan Anggota Warga?',
        description: `Warga atas nama "${resName}" (${resRel}) akan ditambahkan ke rumah ${targetHouse?.houseCode ?? '-'}.`,
        confirmLabel: 'Tambahkan Warga',
      };
    }
    if (pendingAction.kind === 'delete_house') {
      return {
        title: `Hapus Rumah ${pendingAction.house.houseCode}?`,
        description: `Rumah ${pendingAction.house.houseCode} beserta daftar anggota di dalamnya akan dihapus. Pastikan tidak ada tagihan atau riwayat pembayaran aktif.`,
        confirmLabel: 'Ya, Hapus Rumah',
        danger: true,
      };
    }
    if (pendingAction.kind === 'delete_resident') {
      return {
        title: `Hapus Warga ${pendingAction.resident.fullName}?`,
        description: 'Data warga akan dihapus dari rumah tangga ini.',
        confirmLabel: 'Ya, Hapus Warga',
        danger: true,
      };
    }
    return {
      title: 'Ubah Status Hunian Rumah?',
      description: `Status hunian rumah ${pendingAction.house.houseCode} akan diubah menjadi "${OCCUPANCY_LABELS[pendingAction.nextStatus] ?? pendingAction.nextStatus}".`,
      confirmLabel: 'Ubah Status',
      danger: false,
    };
  })();

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35]">Rumah Tangga & Warga</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Tagihan iuran RT diterbitkan per rumah tangga. Warga tanpa ponsel tetap dapat dicatat secara manual.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {households.length > 0 && (
            <button
              type="button"
              onClick={() => openAddResidentPage()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#173C35] bg-white px-3.5 py-2 text-sm font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Warga</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddHousePage}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#173C35] px-4 py-2 text-sm font-medium text-white hover:bg-[#1f4f46] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Rumah</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {viewPage === 'house_form' && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-lg font-bold text-[#173C35]">
                {editHouseTarget ? `Edit Rumah ${editHouseTarget.houseCode}` : 'Tambah Rumah & Kepala Keluarga'}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Lengkapi nomor blok rumah dan identitas kependudukan penanggung jawab (NIK & No. KK 16 digit opsional).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewPage('list')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4] self-start"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Daftar</span>
            </button>
          </div>

          <form onSubmit={handleSaveHousePage} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Nomor Rumah / Blok *</label>
                <input
                  type="text"
                  required
                  value={houseCode}
                  onChange={(e) => setHouseCode(e.target.value)}
                  placeholder="Contoh: Blok C-05"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Status Hunian</label>
                <select
                  value={occupancyStatus}
                  onChange={(e) => setOccupancyStatus(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none bg-white"
                >
                  <option value="occupied">Dihuni (Masuk tagihan rutin)</option>
                  <option value="vacant">Kosong</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Alamat Ringkas</label>
                <input
                  type="text"
                  value={addressDetail}
                  onChange={(e) => setAddressDetail(e.target.value)}
                  placeholder="Contoh: Jl. Kenanga III No. 5"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
            </div>

            <HouseLocationPicker
              latitude={houseLocation?.latitude ?? null}
              longitude={houseLocation?.longitude ?? null}
              onChange={setHouseLocation}
              title="Titik Lokasi Rumah di Peta (Opsional)"
              helperText="Tandai letak rumah pada peta supaya pengurus RT mudah menemukan lokasi warga."
            />

            {!editHouseTarget && (
              <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#173C35]">Data Kepala Keluarga / Penanggung Jawab (Opsional)</h3>
                  <p className="text-xs text-[#64748B]">Kosongkan Nama Lengkap jika rumah masih kosong tanpa penghuni.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      value={primaryName}
                      onChange={(e) => setPrimaryName(e.target.value)}
                      placeholder="Sesuai KTP"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">NIK (16 Digit)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={primaryNik}
                      onChange={(e) => setPrimaryNik(e.target.value.replace(/\D/g, ''))}
                      placeholder="3275xxxxxxxxxxxx"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Nomor KK (16 Digit)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={primaryNoKk}
                      onChange={(e) => setPrimaryNoKk(e.target.value.replace(/\D/g, ''))}
                      placeholder="3275xxxxxxxxxxxx"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Jenis Kelamin</label>
                    <select
                      value={primaryGender}
                      onChange={(e) => setPrimaryGender(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                    >
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Tempat Lahir</label>
                    <input
                      type="text"
                      value={primaryBirthPlace}
                      onChange={(e) => setPrimaryBirthPlace(e.target.value)}
                      placeholder="Contoh: Bandung"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Lahir</label>
                    <input
                      type="date"
                      value={primaryBirthDate}
                      onChange={(e) => setPrimaryBirthDate(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Nomor HP / WhatsApp</label>
                    <input
                      type="tel"
                      value={primaryPhone}
                      onChange={(e) => setPrimaryPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Pekerjaan</label>
                    <input
                      type="text"
                      value={primaryOccupation}
                      onChange={(e) => setPrimaryOccupation(e.target.value)}
                      placeholder="Contoh: Karyawan Swasta"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] mb-1">Status Kependudukan</label>
                    <select
                      value={primaryResidencyStatus}
                      onChange={(e) => setPrimaryResidencyStatus(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                    >
                      <option value="tetap">Warga Tetap</option>
                      <option value="kontrak">Kontrak / Sewa</option>
                      <option value="kos">Indekos</option>
                      <option value="sementara">Sementara</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#E2E8F0] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setViewPage('list')}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#173C35] text-white text-sm font-semibold hover:bg-[#1f4f46]"
              >
                {saving ? 'Menyimpan...' : editHouseTarget ? 'Simpan Perubahan Rumah' : 'Simpan Rumah'}
              </button>
            </div>
          </form>
        </div>
      )}

      {viewPage === 'resident_form' && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-lg font-bold text-[#173C35]">
                {editResidentTarget ? `Edit Data Warga: ${editResidentTarget.fullName}` : 'Tambah Data Warga Baru'}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Formulir kependudukan lengkap RT mencakup NIK, Nomor KK, kontak darurat/tagihan, dan status domisili.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewPage('list')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4] self-start"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Daftar</span>
            </button>
          </div>

          <form onSubmit={handleSaveResidentPage} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {!editResidentTarget && (
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Rumah / Blok *</label>
                  <select
                    required
                    value={resHouseId}
                    onChange={(e) => setResHouseId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                  >
                    {households.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.houseCode}{h.addressDetail ? ` — ${h.addressDetail}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="Nama sesuai KTP"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">NIK (16 Digit)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={resNik}
                  onChange={(e) => setResNik(e.target.value.replace(/\D/g, ''))}
                  placeholder="3275xxxxxxxxxxxx"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Nomor KK (16 Digit)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={resNoKk}
                  onChange={(e) => setResNoKk(e.target.value.replace(/\D/g, ''))}
                  placeholder="3275xxxxxxxxxxxx"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Jenis Kelamin</label>
                <select
                  value={resGender}
                  onChange={(e) => setResGender(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Tempat Lahir</label>
                <input
                  type="text"
                  value={resBirthPlace}
                  onChange={(e) => setResBirthPlace(e.target.value)}
                  placeholder="Contoh: Surabaya"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Lahir</label>
                <input
                  type="date"
                  value={resBirthDate}
                  onChange={(e) => setResBirthDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Hubungan di Keluarga</label>
                <select
                  value={resRel}
                  onChange={(e) => setResRel(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                >
                  <option value="Kepala Keluarga">Kepala Keluarga</option>
                  <option value="Pasangan">Pasangan</option>
                  <option value="Anak">Anak</option>
                  <option value="Anggota Keluarga">Anggota Keluarga</option>
                  <option value="Penyewa">Penyewa</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Status Kependudukan</label>
                <select
                  value={resResidencyStatus}
                  onChange={(e) => setResResidencyStatus(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                >
                  <option value="tetap">Warga Tetap</option>
                  <option value="kontrak">Kontrak / Sewa</option>
                  <option value="kos">Indekos</option>
                  <option value="sementara">Sementara</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Pekerjaan</label>
                <input
                  type="text"
                  value={resOccupation}
                  onChange={(e) => setResOccupation(e.target.value)}
                  placeholder="Contoh: Wiraswasta"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Nomor HP / WhatsApp</label>
                <input
                  type="tel"
                  value={resPhone}
                  onChange={(e) => setResPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>
              {editResidentTarget && (
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Status Keaktifan</label>
                  <select
                    value={resStatus}
                    onChange={(e) => setResStatus(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                  >
                    <option value="active">Aktif</option>
                    <option value="moved">Pindah</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
              <input
                type="checkbox"
                checked={resPrimary}
                onChange={(e) => setResPrimary(e.target.checked)}
                className="rounded border-[#E2E8F0] text-[#173C35]"
              />
              <span>Penanggung jawab utama tagihan rumah (Nomor WA dipakai untuk pengingat tagihan)</span>
            </label>

            <div className="pt-4 border-t border-[#E2E8F0] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setViewPage('list')}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#2E765D] text-white text-sm font-semibold hover:bg-[#245f4b]"
              >
                {saving ? 'Menyimpan...' : editResidentTarget ? 'Simpan Perubahan Warga' : 'Tambahkan Warga'}
              </button>
            </div>
          </form>
        </div>
      )}

      {viewPage === 'list' && (
        <>

      {/* Compact Search & Filter Trigger */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor rumah, alamat, atau nama warga..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setFocusedMapHouseId(null);
            setMapModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#173C35] hover:bg-[#F5F7F4] whitespace-nowrap shrink-0"
        >
          <MapPin className="w-4 h-4 text-[#2E765D]" />
          <span>Peta Rumah</span>
        </button>
        <button
          type="button"
          onClick={openFilterModal}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeFilterCount > 0
              ? 'border-[#173C35] bg-[#173C35]/5 text-[#173C35]'
              : 'border-[#E2E8F0] bg-white text-[#1F2937] hover:bg-[#F5F7F4]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
        </button>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs">
          <span className="text-[#475569]">
            Menampilkan <strong className="text-[#173C35] font-mono-tabular">{filtered.length}</strong> rumah ·{' '}
            <strong className="text-[#173C35]">
              {[
                statusFilter !== 'all'
                  ? OCCUPANCY_FILTER_OPTIONS.find((s) => s.id === statusFilter)?.label
                  : null,
                arrearsFilter !== 'all'
                  ? ARREARS_FILTER_OPTIONS.find((a) => a.id === arrearsFilter)?.label
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </strong>
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="font-medium text-[#2E765D] hover:underline"
          >
            Reset Filter
          </button>
        </div>
      )}

      {loading ? (
        <TablePageSkeleton rows={6} label="Memuat daftar rumah tangga..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada rumah tangga sesuai filter"
          description={
            activeFilterCount > 0 || search.trim()
              ? 'Tidak ada rumah tangga yang cocok dengan filter atau kata kunci saat ini.'
              : 'Tambahkan data rumah pertama agar dapat menerbitkan tagihan iuran bulanan.'
          }
          actionLabel={activeFilterCount > 0 ? 'Reset Filter' : 'Tambah Rumah Pertama'}
          onAction={activeFilterCount > 0 ? resetFilters : openAddHousePage}
        />
      ) : (
        <>
          <div className="hidden md:block rukunin-table-wrap">
            <div className="overflow-x-auto">
              <table className="rukunin-table min-w-[740px]">
                <thead>
                  <tr>
                    <th className="w-[180px]">Nomor Rumah</th>
                    <th>Penanggung Jawab / Warga</th>
                    <th className="w-[140px]">Status Hunian</th>
                    <th className="w-[150px] text-right">Tunggakan</th>
                    <th className="w-[210px] text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedHouseholds.map((h) => {
                    const primary = h.residents.find((r) => r.isPrimaryPayer) ?? h.residents[0];
                    return (
                      <tr key={h.id}>
                        <td>
                          <div className="font-semibold text-[#173C35]">{h.houseCode}</div>
                          <div className="text-xs text-[#64748B]">{h.addressDetail || '-'}</div>
                          {h.latitude && h.longitude && (
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedMapHouseId(h.id);
                                setMapModalOpen(true);
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E765D] hover:underline"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>Lihat Pin Lokasi</span>
                            </button>
                          )}
                        </td>
                        <td>
                          <div className="font-medium text-[#1F2937]">{primary?.fullName ?? 'Belum ada warga'}</div>
                          <div className="text-xs text-[#64748B]">
                            {h.residents.length} anggota tercatat
                            {primary?.phone ? ` · ${primary.phone}` : ''}
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <StatusLabel status={h.occupancyStatus} />
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <MoneyDisplay
                            amount={h.outstandingAmount}
                            className={Number(h.outstandingAmount) > 0 ? 'font-semibold text-[#DC2626]' : 'text-[#64748B]'}
                          />
                        </td>
                        <td className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditHouseModal(h)}
                              title="Edit rumah"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedHouse(h)}
                              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] whitespace-nowrap"
                            >
                              Warga ({h.residents.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingAction({ kind: 'delete_house', house: h })}
                              title="Hapus rumah"
                              className="inline-flex items-center rounded-lg border border-[#DC2626]/30 p-1.5 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {pagedHouseholds.map((h) => {
              const primary = h.residents.find((r) => r.isPrimaryPayer) ?? h.residents[0];
              return (
                <div
                  key={h.id}
                  onClick={() => setSelectedHouse(h)}
                  className="rukunin-card-interactive rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-4 active:bg-[#F5F7F4]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#173C35]">{h.houseCode}</p>
                      <p className="text-xs text-[#64748B]">
                        {primary?.fullName ?? 'Belum ada warga'} · {h.residents.length} warga
                      </p>
                    </div>
                    <StatusLabel status={h.occupancyStatus} />
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between text-xs">
                    <span className="text-[#64748B]">Sisa tagihan</span>
                    <MoneyDisplay
                      amount={h.outstandingAmount}
                      className={Number(h.outstandingAmount) > 0 ? 'font-semibold text-[#DC2626]' : 'text-[#2E765D]'}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    {h.latitude && h.longitude && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFocusedMapHouseId(h.id);
                          setMapModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#2E765D]"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Lokasi</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditHouseModal(h);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#173C35]"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingAction({ kind: 'delete_house', house: h });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DC2626]/30 px-2.5 py-1 text-xs font-medium text-[#DC2626]"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationBar
            page={housePage}
            totalPages={houseTotalPages}
            totalItems={houseTotalItems}
            pageSize={10}
            itemLabel="rumah / warga"
            onPageChange={setHousePage}
          />
        </>
      )}
        </>
      )}

      {/* Modal: Household Detail & Residents */}
      <Modal
        open={Boolean(selectedHouse)}
        onClose={() => setSelectedHouse(null)}
        title={selectedHouse ? `Rumah ${selectedHouse.houseCode}` : ''}
        subtitle={selectedHouse?.addressDetail || 'Detail anggota keluarga dan status hunian'}
        maxWidth="max-w-xl"
      >
        {selectedHouse && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F5F7F4] p-3.5">
              <div className="flex items-center gap-2 text-sm">
                <Home className="w-4 h-4 text-[#173C35]" />
                <span className="font-medium text-[#1F2937]">
                  Status: {OCCUPANCY_LABELS[selectedHouse.occupancyStatus] ?? selectedHouse.occupancyStatus}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {(['occupied', 'vacant', 'inactive'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      if (selectedHouse.occupancyStatus !== st) {
                        setPendingAction({ kind: 'change_occupancy', house: selectedHouse, nextStatus: st });
                      }
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-medium border ${
                      selectedHouse.occupancyStatus === st
                        ? 'bg-[#173C35] text-white border-[#173C35]'
                        : 'bg-white text-[#475569] border-[#E2E8F0]'
                    }`}
                  >
                    {OCCUPANCY_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1F2937] mb-2.5">
                <Users className="w-4 h-4 text-[#2E765D]" />
                <span>Daftar Warga Terdaftar ({selectedHouse.residents.length})</span>
              </div>
              {selectedHouse.residents.length === 0 ? (
                <p className="text-xs text-[#64748B] py-3">Belum ada anggota keluarga tercatat di rumah ini.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {selectedHouse.residents.map((r) => (
                    <div key={r.id} className="p-3 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-medium text-[#1F2937]">
                          {r.fullName}
                          {r.isPrimaryPayer && (
                            <span className="ml-2 text-xs font-medium text-[#2E765D]">· Penanggung Jawab Tagihan</span>
                          )}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {r.relationship || 'Warga'} · {RESIDENCY_STATUS_LABELS[r.residencyStatus || 'tetap'] ?? 'Warga Tetap'}
                          {r.phone ? ` · ${r.phone}` : ' · Tanpa HP'}
                        </p>
                        {(r.nik || r.noKk) && (
                          <p className="text-[11px] font-mono-tabular text-[#64748B] mt-0.5">
                            {r.nik ? `NIK: ${r.nik}` : ''}
                            {r.nik && r.noKk ? ' · ' : ''}
                            {r.noKk ? `KK: ${r.noKk}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <StatusLabel status={r.status} />
                        <button
                          type="button"
                          onClick={() => openEditResidentModal(r)}
                          title="Edit warga"
                          className="p-1.5 rounded-md border border-[#E2E8F0] text-[#173C35] hover:bg-[#F5F7F4]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingAction({ kind: 'delete_resident', resident: r })}
                          title="Hapus warga"
                          className="p-1.5 rounded-md border border-[#DC2626]/30 text-[#DC2626] hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B]">
                Formulir lengkap mencakup NIK, Nomor KK, tanggal lahir, & status domisili.
              </span>
              <button
                type="button"
                onClick={() => openAddResidentPage(selectedHouse)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2E765D] text-white text-xs font-semibold hover:bg-[#245f4b] whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tambah Anggota Warga</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Filter Popup */}
      <Modal
        open={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        title="Filter Rumah Tangga"
        subtitle="Pilih status hunian atau status tunggakan rumah tangga."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-2">Status Hunian</label>
            <div className="grid grid-cols-2 gap-2">
              {OCCUPANCY_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftStatus(opt.id)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                    draftStatus === opt.id
                      ? 'border-[#173C35] bg-[#173C35] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7F4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-2">Status Tunggakan</label>
            <div className="space-y-2">
              {ARREARS_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftArrears(opt.id)}
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                    draftArrears === opt.id
                      ? 'border-[#173C35] bg-[#173C35] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7F4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F5F7F4]"
            >
              Reset Filter
            </button>
            <button
              type="button"
              onClick={applyFilters}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46]"
            >
              Terapkan Filter
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmConfig)}
        title={confirmConfig?.title ?? ''}
        description={confirmConfig?.description ?? ''}
        confirmLabel={confirmConfig?.confirmLabel ?? 'Konfirmasi'}
        danger={confirmConfig?.danger ?? false}
        loading={saving}
        onConfirm={executeConfirmedAction}
        onCancel={() => setPendingAction(null)}
      />

      <Modal
        open={mapModalOpen}
        onClose={() => setMapModalOpen(false)}
        title="Peta Sebaran Rumah Warga"
        maxWidth="max-w-3xl"
      >
        {(() => {
          const pins: HouseholdMapPinItem[] = households
            .map((h) => {
              const lat = h.latitude ? Number(h.latitude) : NaN;
              const lng = h.longitude ? Number(h.longitude) : NaN;
              if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
              const primary = h.residents.find((r) => r.isPrimaryPayer) ?? h.residents[0];
              return {
                id: h.id,
                houseCode: h.houseCode,
                addressDetail: h.addressDetail,
                primaryName: primary?.fullName ?? 'Belum ada warga',
                latitude: lat,
                longitude: lng,
              };
            })
            .filter((p): p is HouseholdMapPinItem => Boolean(p));

          if (pins.length === 0) {
            return (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-medium text-[#173C35]">Belum ada rumah dengan titik koordinat.</p>
                <p className="text-xs text-[#64748B]">
                  Warga dapat menandai lokasi rumahnya saat pendaftaran atau dari menu Profil Warga, maupun Anda atur di Edit Rumah.
                </p>
              </div>
            );
          }

          const focused = focusedMapHouseId ? pins.find((p) => p.id === focusedMapHouseId) : null;
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605A]">
                <span>
                  Menampilkan <strong>{pins.length}</strong> rumah bertitik lokasi dari {households.length} rumah terdaftar.
                </span>
                {focused && (
                  <a
                    href={`https://www.google.com/maps?q=${focused.latitude},${focused.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#2E765D] hover:underline"
                  >
                    <span>Buka {focused.houseCode} di Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <HousesOverviewMap pins={pins} focusedHouseId={focusedMapHouseId} />
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
