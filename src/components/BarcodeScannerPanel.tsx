import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertCircle, Camera, CameraOff, Keyboard, Loader2, Search } from 'lucide-react';
import type { Participant } from '../types';

type ScannerMode = 'usb' | 'camera' | 'manual';

interface BarcodeScannerPanelProps {
  onScanCode: (code: string) => Promise<void>;
  onSearchByName: (query: string) => Promise<Participant[]>;
  onSelectParticipant: (participant: Participant) => void;
  disabled?: boolean;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.ITF,
];

export const BarcodeScannerPanel: React.FC<BarcodeScannerPanelProps> = ({
  onScanCode,
  onSearchByName,
  onSelectParticipant,
  disabled,
}) => {
  const [mode, setMode] = useState<ScannerMode>('usb');
  const [codeInput, setCodeInput] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Participant[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const usbInputRef = useRef<HTMLInputElement | null>(null);
  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onScanCodeRef = useRef(onScanCode);
  onScanCodeRef.current = onScanCode;

  useEffect(() => {
    if (mode === 'usb' && !disabled) {
      const t = setTimeout(() => usbInputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [mode, disabled]);

  const stopCamera = useCallback(async () => {
    const instance = qrScannerRef.current;
    if (!instance) {
      setCameraActive(false);
      return;
    }
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // ignore stop race
    }
    qrScannerRef.current = null;
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (mode !== 'camera') {
      void stopCamera();
    }
    return () => {
      void stopCamera();
    };
  }, [mode, stopCamera]);

  const startCamera = useCallback(
    async (preferredId?: string) => {
      setCameraError(null);
      await stopCamera();

      try {
        const available = await Html5Qrcode.getCameras();
        if (!available || available.length === 0) {
          setCameraError('Tidak ada kamera terdeteksi pada perangkat ini.');
          return;
        }
        setCameras(available);

        let cameraIdToUse = preferredId || selectedCameraId;
        if (!cameraIdToUse || !available.some((c) => c.id === cameraIdToUse)) {
          const rear = available.find((c) => /back|rear|belakang|environment/i.test(c.label));
          cameraIdToUse = rear?.id || available[0].id;
        }
        setSelectedCameraId(cameraIdToUse);

        const scanner = new Html5Qrcode('qr-camera-region', {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        qrScannerRef.current = scanner;

        await scanner.start(
          cameraIdToUse,
          {
            fps: 10,
            qrbox: { width: 250, height: 170 },
            aspectRatio: 1.4,
          },
          (decodedText) => {
            const cleaned = decodedText.trim();
            if (!cleaned) return;
            const now = Date.now();
            if (lastScanRef.current.code === cleaned && now - lastScanRef.current.at < 2200) {
              return;
            }
            lastScanRef.current = { code: cleaned, at: now };
            void onScanCodeRef.current(cleaned);
          },
          () => {
            // frame miss
          }
        );

        setCameraActive(true);
      } catch (err) {
        const msg =
          err instanceof Error && /permission|denied|notallowed/i.test(err.message)
            ? 'Izin kamera ditolak browser. Aktifkan izin kamera pada bilah alamat, lalu coba lagi.'
            : 'Gagal menyalakan kamera. Pastikan tidak sedang dipakai aplikasi lain.';
        setCameraError(msg);
        setCameraActive(false);
      }
    },
    [selectedCameraId, stopCamera]
  );

  const handleUsbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim();
    if (!cleaned) return;
    setIsLookingUp(true);
    try {
      await onScanCode(cleaned);
    } finally {
      setIsLookingUp(false);
      setCodeInput('');
      usbInputRef.current?.focus();
    }
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setHasSearched(true);
    try {
      const results = await onSearchByName(q);
      setSearchResults(results);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Pemindai Kartu Peserta</h2>
        <div
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          role="tablist"
          aria-label="Mode pemindai"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'usb'}
            onClick={() => setMode('usb')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'usb'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            Scanner USB
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'camera'}
            onClick={() => setMode('camera')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'camera'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Kamera
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'manual'}
            onClick={() => setMode('manual')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'manual'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Cari Nama
          </button>
        </div>
      </div>

      {mode === 'usb' && (
        <form onSubmit={(e) => void handleUsbSubmit(e)} className="mt-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={usbInputRef}
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              disabled={disabled || isLookingUp}
              placeholder="Arahkan scanner barcode ke kartu atau ketik kode..."
              autoComplete="off"
              className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-slate-50"
              aria-label="Input kode barcode peserta"
            />
            <button
              type="submit"
              disabled={disabled || isLookingUp || !codeInput.trim()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isLookingUp && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Cari Kode
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            Pencarian barcode langsung ke indeks database cloud — tetap instan meski ada 10.000+
            peserta.
          </p>
        </form>
      )}

      {mode === 'camera' && (
        <div className="mt-4 space-y-3">
          <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-900/5">
            <div
              id="qr-camera-region"
              className={`w-full ${cameraActive ? 'min-h-[240px]' : 'h-[168px] flex items-center justify-center'}`}
            />
            {!cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50 px-4 text-center">
                <Camera className="h-7 w-7 text-slate-400" aria-hidden="true" />
                <p className="text-xs text-slate-600">
                  Kamera mendukung QR code maupun barcode garis (Code 128, Code 39, EAN-13).
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => void startCamera()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Mulai Kamera
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Hentikan Kamera
              </button>
            )}

            {cameras.length > 1 && (
              <select
                value={selectedCameraId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedCameraId(nextId);
                  if (cameraActive) void startCamera(nextId);
                }}
                aria-label="Pilih kamera"
                className="h-10 min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.id} value={cam.id}>
                    {cam.label || `Kamera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {mode === 'manual' && (
        <div className="mt-4 space-y-3">
          <form onSubmit={(e) => void handleManualSearch(e)} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                disabled={disabled}
                placeholder="Ketik awalan nama peserta…"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
                aria-label="Cari nama peserta"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !searchQuery.trim()}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cari'}
            </button>
          </form>

          {searchResults.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500">
              {hasSearched
                ? 'Tidak ditemukan peserta dengan awalan nama tersebut.'
                : 'Ketik minimal beberapa huruf awal nama lalu tekan Cari.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {searchResults.map((p) => (
                <li key={p.barcodeKey}>
                  <button
                    type="button"
                    onClick={() => onSelectParticipant(p)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{p.barcode}</span>
                        {p.institution && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{p.institution}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-medium whitespace-nowrap ${
                        p.isPrinted ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {p.isPrinted ? 'Dicetak' : 'Belum'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
