import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, MapPin, Trash2 } from 'lucide-react';

export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

interface HouseLocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (coords: LatLngPoint | null) => void;
  title?: string;
  helperText?: string;
  heightClass?: string;
}

const DEFAULT_CENTER: [number, number] = [-6.2, 106.816666];

export const HouseLocationPicker: React.FC<HouseLocationPickerProps> = ({
  latitude,
  longitude,
  onChange,
  title = 'Titik Lokasi Rumah di Peta',
  helperText = 'Klik peta tepat di lokasi rumah, geser pin, atau isi Latitude/Longitude.',
  heightClass = 'h-56 sm:h-64',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const skipAutoCenterRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');

  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  useEffect(() => {
    if (hasCoords) {
      setLatText(latitude!.toFixed(7));
      setLngText(longitude!.toFixed(7));
    } else {
      setLatText('');
      setLngText('');
    }
  }, [hasCoords, latitude, longitude]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialLat = hasCoords ? latitude! : DEFAULT_CENTER[0];
    const initialLng = hasCoords ? longitude! : DEFAULT_CENTER[1];
    const map = L.map(el, {
      center: [initialLat, initialLng],
      zoom: hasCoords ? 17 : 13,
      zoomControl: true,
      zoomAnimation: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      setGeoError(null);
      skipAutoCenterRef.current = true;
      onChangeRef.current({
        latitude: Number(e.latlng.lat.toFixed(7)),
        longitude: Number(e.latlng.lng.toFixed(7)),
      });
    });

    mapRef.current = map;

    const rafId = window.requestAnimationFrame(() => {
      mapRef.current?.invalidateSize({ animate: false });
    });
    const timerId = window.setTimeout(() => {
      mapRef.current?.invalidateSize({ animate: false });
    }, 180);

    const observer = new ResizeObserver(() => {
      mapRef.current?.invalidateSize({ animate: false });
    });
    observer.observe(el);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!hasCoords) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      skipAutoCenterRef.current = false;
      return;
    }

    const latLng: [number, number] = [latitude!, longitude!];
    if (!markerRef.current) {
      // Exact 32x40 SVG pin whose pointed tip sits strictly at (16, 40) matching iconAnchor [16, 40]
      const pinIcon = L.divIcon({
        className: 'ruangrt-house-pin',
        html: `<div style="width:32px;height:40px;display:block;line-height:0;pointer-events:auto;">
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" style="display:block;overflow:visible;">
            <ellipse cx="16" cy="39" rx="5" ry="2" fill="rgba(0,0,0,0.28)" />
            <path d="M16 1C8.82 1 3 6.82 3 14c0 9.45 13 25 13 25s13-15.55 13-25C29 6.82 23.18 1 16 1z" fill="#173C35" stroke="#FFFFFF" stroke-width="2.2" />
            <circle cx="16" cy="14" r="5" fill="#FFFFFF" />
          </svg>
        </div>`,
        iconSize: [32, 40],
        iconAnchor: [16, 40],
        popupAnchor: [0, -38],
      });
      const marker = L.marker(latLng, { icon: pinIcon, draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        skipAutoCenterRef.current = true;
        onChangeRef.current({
          latitude: Number(pos.lat.toFixed(7)),
          longitude: Number(pos.lng.toFixed(7)),
        });
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(latLng);
    }

    if (!skipAutoCenterRef.current) {
      map.setView(latLng, Math.max(map.getZoom(), 17), { animate: false });
    }
    skipAutoCenterRef.current = false;
  }, [hasCoords, latitude, longitude]);

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Perangkat/browser tidak mendukung GPS. Silakan klik langsung pada peta.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(7));
        const lng = Number(pos.coords.longitude.toFixed(7));
        skipAutoCenterRef.current = false;
        onChange({ latitude: lat, longitude: lng });
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], 18, { animate: false });
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi browser atau klik peta secara manual.'
            : 'Gagal mendapatkan sinyal GPS saat ini. Anda bisa klik peta secara manual.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const applyManualCoordinates = (nextLatRaw: string, nextLngRaw: string) => {
    setLatText(nextLatRaw);
    setLngText(nextLngRaw);
    const cleanedLat = nextLatRaw.trim().replace(',', '.');
    const cleanedLng = nextLngRaw.trim().replace(',', '.');
    if (!cleanedLat && !cleanedLng) {
      onChange(null);
      setGeoError(null);
      return;
    }
    const parsedLat = Number(cleanedLat);
    const parsedLng = Number(cleanedLng);
    if (
      cleanedLat &&
      cleanedLng &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180
    ) {
      setGeoError(null);
      skipAutoCenterRef.current = false;
      onChange({
        latitude: Number(parsedLat.toFixed(7)),
        longitude: Number(parsedLng.toFixed(7)),
      });
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#173C35] inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#2E765D]" />
            <span>{title}</span>
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5">{helperText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={locating}
            onClick={handleUseCurrentGps}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E765D] hover:bg-[#245f4b] disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{locating ? 'Mencari GPS...' : 'Ambil Lokasi GPS'}</span>
          </button>
          {hasCoords && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Hapus Pin</span>
            </button>
          )}
        </div>
      </div>

      {geoError && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3 py-2 text-[11px] text-[#DC2626]">
          {geoError}
        </div>
      )}

      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-lg border border-[#CBD5E1] overflow-hidden z-0 cursor-crosshair`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-[#52605A] mb-1">Latitude</label>
          <input
            type="text"
            inputMode="decimal"
            value={latText}
            onChange={(e) => applyManualCoordinates(e.target.value, lngText)}
            placeholder="Contoh: -6.2000000"
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums focus:border-[#2E765D] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#52605A] mb-1">Longitude</label>
          <input
            type="text"
            inputMode="decimal"
            value={lngText}
            onChange={(e) => applyManualCoordinates(latText, e.target.value)}
            placeholder="Contoh: 106.8166660"
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums focus:border-[#2E765D] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52605A]">
        {hasCoords ? (
          <>
            <span className="font-mono tabular-nums">
              Pin aktif: <strong className="text-[#173C35]">{latitude!.toFixed(7)}, {longitude!.toFixed(7)}</strong>
            </span>
            <a
              href={`https://www.google.com/maps?q=${latitude},${longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#2E765D] hover:underline"
            >
              <span>Cek di Google Maps</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </>
        ) : (
          <span>Klik pada peta atau isi Latitude &amp; Longitude (opsional).</span>
        )}
      </div>
    </div>
  );
};

export interface HouseholdMapPinItem {
  id: string;
  houseCode: string;
  addressDetail: string | null;
  primaryName: string;
  latitude: number;
  longitude: number;
}

export const HousesOverviewMap: React.FC<{
  pins: HouseholdMapPinItem[];
  focusedHouseId?: string | null;
}> = ({ pins, focusedHouseId }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const map = L.map(el, {
      center: pins[0] ? [pins[0].latitude, pins[0].longitude] : DEFAULT_CENTER,
      zoom: 16,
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
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    if (pins.length === 0) return;

    const escape = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    for (const p of pins) {
      const isFocused = focusedHouseId === p.id;
      const fill = isFocused ? '#2E765D' : '#173C35';
      // Anchor exact bottom tip of pin at coordinate (0,0) with zero double offset
      const icon = L.divIcon({
        className: 'ruangrt-house-overview-pin',
        html: `<div style="position:relative;width:0;height:0;">
          <div style="position:absolute;left:0;bottom:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
            <span style="padding:2px 7px;border-radius:9999px;background:${fill};color:#fff;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.28);white-space:nowrap;margin-bottom:2px;">${escape(p.houseCode)}</span>
            <span style="width:10px;height:10px;border-radius:9999px;background:${fill};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></span>
          </div>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 5],
        popupAnchor: [0, -28],
      });
      const marker = L.marker([p.latitude, p.longitude], { icon }).addTo(layer);
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.4;">
          <strong>${escape(p.houseCode)}</strong><br/>
          <span>${escape(p.primaryName)}</span>
          ${p.addressDetail ? `<br/><span style="color:#64748B;">${escape(p.addressDetail)}</span>` : ''}
          <br/><a href="https://www.google.com/maps?q=${p.latitude},${p.longitude}" target="_blank" rel="noopener noreferrer" style="color:#2E765D;font-weight:600;">Buka Google Maps ↗</a>
        </div>`,
      );
      if (isFocused) {
        marker.openPopup();
      }
    }

    const focused = focusedHouseId ? pins.find((p) => p.id === focusedHouseId) : null;
    if (focused) {
      map.setView([focused.latitude, focused.longitude], 18, { animate: false });
    } else if (pins.length === 1) {
      map.setView([pins[0].latitude, pins[0].longitude], 17, { animate: false });
    } else {
      const bounds = L.latLngBounds(pins.map((p) => [p.latitude, p.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 18, animate: false });
    }
  }, [pins, focusedHouseId]);

  return (
    <div
      ref={containerRef}
      className="w-full h-72 sm:h-96 rounded-xl border border-[#E2E8F0] overflow-hidden z-0"
    />
  );
};
