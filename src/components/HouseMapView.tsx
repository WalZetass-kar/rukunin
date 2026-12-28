import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  ExternalLink,
  Home,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { OCCUPANCY_LABELS } from '../lib/format.ts';
import { HouseLocationPicker, type LatLngPoint } from './HouseLocationPicker.tsx';
import { ListRowsSkeleton } from './Skeletons.tsx';
import { EmptyState, FloatingToast, Modal, StatusLabel } from './UIPrimitives.tsx';

interface ResidentItem {
  id: string;
  householdId: string;
  fullName: string;
  nik: string | null;
  noKk: string | null;
  phone: string | null;
  relationship: string | null;
  isPrimaryPayer: boolean;
  status: string;
}

interface HouseholdItem {
  id: string;
  tenantId: string;
  houseCode: string;
  addressDetail: string | null;
  latitude: string | null;
  longitude: string | null;
  occupancyStatus: string;
  residents: ResidentItem[];
}

interface PendingJoinLocItem {
  id: string;
  fullName: string;
  phone: string | null;
  requestedHouseCode: string | null;
  requestedAddressDetail?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  status: string;
}

interface HouseMapViewProps {
  tenantId: string;
  tenantName: string;
  tenantCode: string;
  role: string;
}

const DEFAULT_CENTER: [number, number] = [-6.2, 106.816666];

export const HouseMapView: React.FC<HouseMapViewProps> = ({
  tenantId,
  tenantName,
  tenantCode,
  role,
}) => {
  const canEditLocation = role === 'rt_chair' || role === 'treasurer';

  const [households, setHouseholds] = useState<HouseholdItem[]>([]);
  const [pendingJoins, setPendingJoins] = useState<PendingJoinLocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [pinFilter, setPinFilter] = useState<'all' | 'pinned' | 'unpinned'>('all');
  const [showPendingPins, setShowPendingPins] = useState(true);
  const [selectedHouseId, setSelectedHouseId] = useState<string | null>(null);

  const [editingHouse, setEditingHouse] = useState<HouseholdItem | null>(null);
  const [draftLocation, setDraftLocation] = useState<LatLngPoint | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const hasFittedInitialRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hhRes, jrRes] = await Promise.all([
        apiJson<{ households: HouseholdItem[] }>('/api/v1/households'),
        canEditLocation
          ? apiJson<{ joinRequests: PendingJoinLocItem[] }>('/api/v1/join-requests').catch(() => ({
              joinRequests: [],
            }))
          : Promise.resolve({ joinRequests: [] }),
      ]);
      // Strict per-RT guard: only retain records belonging to the active tenantId
      const scopedHouses = (hhRes.households ?? []).filter(
        (h) => !h.tenantId || h.tenantId === tenantId,
      );
      setHouseholds(scopedHouses);
      setPendingJoins(
        (jrRes.joinRequests ?? []).filter(
          (jr) => jr.status === 'pending' && Boolean(jr.latitude) && Boolean(jr.longitude),
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat peta rumah warga.');
    } finally {
      setLoading(false);
    }
  }, [canEditLocation, tenantId]);

  useEffect(() => {
    hasFittedInitialRef.current = false;
    setSelectedHouseId(null);
    void loadData();
  }, [loadData]);

  const parsedHouses = useMemo(() => {
    return households.map((h) => {
      const lat = h.latitude ? Number(h.latitude) : NaN;
      const lng = h.longitude ? Number(h.longitude) : NaN;
      const hasPin =
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;
      return {
        ...h,
        lat: hasPin ? lat : null,
        lng: hasPin ? lng : null,
        hasPin,
      };
    });
  }, [households]);

  const stats = useMemo(() => {
    const pinned = parsedHouses.filter((h) => h.hasPin).length;
    return {
      total: parsedHouses.length,
      pinned,
      unpinned: parsedHouses.length - pinned,
    };
  }, [parsedHouses]);

  const filteredHouses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parsedHouses.filter((h) => {
      if (pinFilter === 'pinned' && !h.hasPin) return false;
      if (pinFilter === 'unpinned' && h.hasPin) return false;
      if (!q) return true;
      const houseHit =
        h.houseCode.toLowerCase().includes(q) ||
        (h.addressDetail ?? '').toLowerCase().includes(q);
      const residentHit = h.residents.some(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          (r.nik ?? '').toLowerCase().includes(q) ||
          (r.noKk ?? '').toLowerCase().includes(q) ||
          (r.phone ?? '').toLowerCase().includes(q),
      );
      return houseHit || residentHit;
    });
  }, [parsedHouses, pinFilter, search]);

  const selectedHouse = useMemo(
    () => parsedHouses.find((h) => h.id === selectedHouseId) ?? null,
    [parsedHouses, selectedHouseId],
  );

  // Initialize single large Leaflet map cleanly
  useEffect(() => {
    const el = mapContainerRef.current;
    if (loading || !el || mapRef.current) return;

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom: 15,
      zoomControl: true,
      zoomAnimation: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    const rafId = window.requestAnimationFrame(() => {
      mapRef.current?.invalidateSize({ animate: false });
    });
    const observer = new ResizeObserver(() => {
      mapRef.current?.invalidateSize({ animate: false });
    });
    observer.observe(el);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [loading]);

  // Render filtered RT pins onto the large map
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const escape = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const boundsPts: [number, number][] = [];

    for (const h of filteredHouses) {
      if (!h.hasPin || h.lat === null || h.lng === null) continue;
      boundsPts.push([h.lat, h.lng]);
      const isSelected = selectedHouseId === h.id;
      const fill = isSelected ? '#2E765D' : '#173C35';
      const primary = h.residents.find((r) => r.isPrimaryPayer) ?? h.residents[0];

      const icon = L.divIcon({
        className: 'ruangrt-house-bigmap-pin',
        html: `<div style="position:relative;width:0;height:0;">
          <div style="position:absolute;left:0;bottom:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:auto;cursor:pointer;">
            <span style="padding:3px 8px;border-radius:9999px;background:${fill};color:#fff;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.3);white-space:nowrap;margin-bottom:2px;">${escape(h.houseCode)}</span>
            <span style="width:12px;height:12px;border-radius:9999px;background:${fill};border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.38);"></span>
          </div>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 6],
        popupAnchor: [0, -30],
      });

      const marker = L.marker([h.lat, h.lng], { icon }).addTo(layer);
      const residentNames =
        h.residents.length > 0
          ? h.residents.map((r) => `${escape(r.fullName)}${r.nik ? ` (${escape(r.nik)})` : ''}`).join('<br/>')
          : 'Belum ada warga tercatat';
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45;min-width:190px;">
          <div style="font-weight:700;color:#173C35;font-size:13px;">${escape(h.houseCode)}</div>
          ${h.addressDetail ? `<div style="color:#475569;margin-bottom:4px;">${escape(h.addressDetail)}</div>` : ''}
          <div style="border-top:1px solid #E2E8F0;padding-top:4px;margin-top:4px;color:#1F2937;">
            <strong>Penghuni:</strong><br/>${residentNames}
          </div>
          ${primary?.phone ? `<div style="margin-top:4px;color:#475569;">HP: ${escape(primary.phone)}</div>` : ''}
          <div style="margin-top:6px;">
            <a href="https://www.google.com/maps?q=${h.lat},${h.lng}" target="_blank" rel="noopener noreferrer" style="color:#2E765D;font-weight:700;">Buka Google Maps ↗</a>
          </div>
        </div>`,
      );
      marker.on('click', () => {
        setSelectedHouseId(h.id);
      });
      if (isSelected) {
        marker.openPopup();
      }
    }

    if (showPendingPins && !search.trim()) {
      for (const jr of pendingJoins) {
        const lat = jr.latitude ? Number(jr.latitude) : NaN;
        const lng = jr.longitude ? Number(jr.longitude) : NaN;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        boundsPts.push([lat, lng]);
        const icon = L.divIcon({
          className: 'ruangrt-pending-pin',
          html: `<div style="position:relative;width:0;height:0;">
            <div style="position:absolute;left:0;bottom:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:auto;cursor:pointer;">
              <span style="padding:2px 7px;border-radius:9999px;background:#D97706;color:#fff;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.28);white-space:nowrap;margin-bottom:2px;">Calon: ${escape(jr.requestedHouseCode || jr.fullName)}</span>
              <span style="width:10px;height:10px;border-radius:9999px;background:#D97706;border:2px solid #fff;"></span>
            </div>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 5],
          popupAnchor: [0, -28],
        });
        const marker = L.marker([lat, lng], { icon }).addTo(layer);
        marker.bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <div style="color:#B45309;font-weight:700;">Pengajuan Warga Baru (Pending)</div>
            <div><strong>${escape(jr.fullName)}</strong></div>
            <div>Rumah diajukan: ${escape(jr.requestedHouseCode || '-')}</div>
            ${jr.requestedAddressDetail ? `<div>Alamat: ${escape(jr.requestedAddressDetail)}</div>` : ''}
            <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener noreferrer" style="color:#2E765D;font-weight:600;">Cek Google Maps ↗</a>
          </div>`,
        );
      }
    }

    if (selectedHouse && selectedHouse.hasPin && selectedHouse.lat !== null && selectedHouse.lng !== null) {
      map.setView([selectedHouse.lat, selectedHouse.lng], Math.max(map.getZoom(), 18), { animate: false });
      hasFittedInitialRef.current = true;
    } else if (!hasFittedInitialRef.current && boundsPts.length > 0) {
      if (boundsPts.length === 1) {
        map.setView(boundsPts[0], 17, { animate: false });
      } else {
        map.fitBounds(L.latLngBounds(boundsPts), { padding: [40, 40], maxZoom: 18, animate: false });
      }
      hasFittedInitialRef.current = true;
    }
  }, [filteredHouses, pendingJoins, selectedHouse, selectedHouseId, showPendingPins, search]);

  const handleFitAllPins = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts = filteredHouses
      .filter((h) => h.hasPin && h.lat !== null && h.lng !== null)
      .map((h) => [h.lat!, h.lng!] as [number, number]);
    if (pts.length === 0) return;
    setSelectedHouseId(null);
    if (pts.length === 1) {
      map.setView(pts[0], 17, { animate: false });
    } else {
      map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 18, animate: false });
    }
  };

  const openPinEditor = (house: HouseholdItem) => {
    const lat = house.latitude ? Number(house.latitude) : NaN;
    const lng = house.longitude ? Number(house.longitude) : NaN;
    setEditingHouse(house);
    setDraftLocation(
      Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null,
    );
  };

  const handleSaveEditedPin = async () => {
    if (!editingHouse || savingPin) return;
    setSavingPin(true);
    setError(null);
    try {
      await apiJson(`/api/v1/households/${editingHouse.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          latitude: draftLocation?.latitude ?? null,
          longitude: draftLocation?.longitude ?? null,
        }),
      });
      setNotice(
        draftLocation
          ? `Pin lokasi rumah ${editingHouse.houseCode} berhasil diperbarui.`
          : `Pin lokasi rumah ${editingHouse.houseCode} dihapus.`,
      );
      setSelectedHouseId(editingHouse.id);
      setEditingHouse(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan lokasi rumah.');
    } finally {
      setSavingPin(false);
    }
  };

  if (loading && households.length === 0) {
    return <ListRowsSkeleton rows={5} label="Memuat peta lokasi rumah warga..." />;
  }

  return (
    <div className="space-y-5">
      {/* Header khusus RT aktif */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F1EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#173C35] mb-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2E765D]" />
            <span>Khusus Wilayah: {tenantName} ({tenantCode})</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173C35] tracking-tight">
            Peta Lokasi Rumah Warga
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B]">
            Cari warga berdasarkan Nama, NIK, Nomor KK, atau Nomor Rumah untuk menemukan titik lokasi tepat di peta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleFitAllPins}
            className="min-h-[40px] px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4] inline-flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5 text-[#2E765D]" />
            <span>Pusatkan Semua Pin</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="min-h-[40px] px-3.5 rounded-lg bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {/* Search & Filter Bar */}
      <div className="rukunin-stagger-item rukunin-stagger-1 rukunin-toolbar rukunin-motif-community p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama warga, NIK (16 digit), Nomor KK, blok rumah, atau alamat..."
              className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-9 py-2 text-sm focus:bg-white focus:border-[#2E765D] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#173C35]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Semua (${stats.total})` },
                { id: 'pinned', label: `Sudah Bertitik (${stats.pinned})` },
                { id: 'unpinned', label: `Belum Ada Pin (${stats.unpinned})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPinFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  pinFilter === opt.id
                    ? 'bg-[#173C35] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7F4]'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {pendingJoins.length > 0 && (
              <label className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-[#D97706]/30 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-[#B45309] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPendingPins}
                  onChange={(e) => setShowPendingPins(e.target.checked)}
                  className="accent-[#D97706]"
                />
                <span>Calon Warga ({pendingJoins.length})</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {households.length === 0 ? (
        <EmptyState
          title="Belum ada data rumah di RT ini"
          description="Tambahkan rumah & data warga atau setujui pengajuan warga agar tampil pada peta."
        />
      ) : (
        <div className="rukunin-stagger-item rukunin-stagger-2 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Large Interactive Map */}
          <div className="lg:col-span-8 rukunin-card-info rounded-2xl border bg-white p-3 space-y-3">
            <div
              ref={mapContainerRef}
              className="relative isolate w-full h-[360px] sm:h-[460px] lg:h-[580px] rounded-xl border border-[#E2E8F0] overflow-hidden z-0"
            />

            {selectedHouse && (
              <div className="rounded-xl border border-[#2E765D]/30 bg-[#F5F7F4] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#173C35]">{selectedHouse.houseCode}</span>
                    <StatusLabel status={selectedHouse.occupancyStatus} />
                    {selectedHouse.hasPin ? (
                      <span className="text-[11px] font-mono text-[#2E765D] tabular-nums">
                        {selectedHouse.lat!.toFixed(6)}, {selectedHouse.lng!.toFixed(6)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[#B45309]">Belum ada titik lokasi</span>
                    )}
                  </div>
                  <p className="text-xs text-[#52605A]">
                    {selectedHouse.addressDetail || 'Alamat detail belum diisi'}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {selectedHouse.residents.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1 rounded-md bg-white border border-[#E2E8F0] px-2 py-0.5 text-[11px] text-[#1F2937]"
                      >
                        <strong>{r.fullName}</strong>
                        {r.nik && <span className="font-mono text-[#64748B]">· NIK {r.nik}</span>}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedHouse.hasPin && (
                    <a
                      href={`https://www.google.com/maps?q=${selectedHouse.lat},${selectedHouse.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E765D] hover:bg-[#245f4b] px-3 py-2 text-xs font-semibold text-white"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {canEditLocation && (
                    <button
                      type="button"
                      onClick={() => openPinEditor(selectedHouse)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#173C35]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{selectedHouse.hasPin ? 'Ubah Pin' : 'Atur Pin'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Searchable Sidebar List of Residents & Houses */}
          <div className="lg:col-span-4 rukunin-card-info rounded-2xl border bg-white flex flex-col max-h-[650px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#52605A] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2E765D]" />
                <span>Daftar Rumah ({filteredHouses.length})</span>
              </span>
              <span className="text-[11px] text-[#64748B]">Klik untuk fokus peta</span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
              {filteredHouses.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#64748B]">
                  Tidak ada warga atau rumah yang cocok dengan pencarian &ldquo;{search}&rdquo; di {tenantName}.
                </div>
              ) : (
                filteredHouses.map((h) => {
                  const isSelected = selectedHouseId === h.id;
                  const primary = h.residents.find((r) => r.isPrimaryPayer) ?? h.residents[0];
                  return (
                    <div
                      key={h.id}
                      onClick={() => setSelectedHouseId(h.id)}
                      className={`p-3.5 cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#E8F1EE]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Home className="w-3.5 h-3.5 text-[#2E765D] shrink-0" />
                            <p className="text-sm font-bold text-[#173C35] truncate">{h.houseCode}</p>
                          </div>
                          <p className="text-xs font-medium text-[#1F2937] mt-0.5 truncate">
                            {primary?.fullName ?? 'Belum ada warga'}
                            {h.residents.length > 1 ? ` (+${h.residents.length - 1} anggota)` : ''}
                          </p>
                          {h.residents.some((r) => r.nik) && (
                            <p className="text-[11px] font-mono text-[#64748B] truncate mt-0.5">
                              NIK: {h.residents.filter((r) => r.nik).map((r) => r.nik).join(', ')}
                            </p>
                          )}
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {h.addressDetail || OCCUPANCY_LABELS[h.occupancyStatus] || h.occupancyStatus}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {h.hasPin ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F1EE] px-2 py-0.5 text-[10px] font-semibold text-[#173C35]">
                              <MapPin className="w-2.5 h-2.5 text-[#2E765D]" />
                              Ada Pin
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-[#B45309]">
                              Belum Pin
                            </span>
                          )}
                          {canEditLocation && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openPinEditor(h);
                              }}
                              className="text-[11px] font-semibold text-[#2E765D] hover:underline"
                            >
                              {h.hasPin ? 'Ubah Pin' : 'Atur Pin'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editingHouse)}
        onClose={() => setEditingHouse(null)}
        title={`Atur Titik Lokasi — ${editingHouse?.houseCode ?? ''}`}
        subtitle={`Wilayah ${tenantName} (${tenantCode})`}
        maxWidth="max-w-2xl"
      >
        {editingHouse && (
          <div className="space-y-4">
            <HouseLocationPicker
              latitude={draftLocation?.latitude ?? null}
              longitude={draftLocation?.longitude ?? null}
              onChange={setDraftLocation}
              title={`Lokasi Rumah ${editingHouse.houseCode}`}
              helperText="Klik peta tepat di rumah warga, geser pin, atau isi Latitude & Longitude."
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setEditingHouse(null)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingPin}
                onClick={handleSaveEditedPin}
                className="px-5 py-2 rounded-lg bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46] disabled:opacity-50"
              >
                {savingPin ? 'Menyimpan...' : 'Simpan Lokasi Rumah'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
