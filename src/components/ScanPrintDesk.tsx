import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Printer,
  QrCode,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CertificateConfig, Participant } from '../types';
import {
  CERT_HEIGHT,
  CERT_WIDTH,
  downloadCertificatePdf,
  renderCertificateToCanvas,
} from '../lib/certificateRenderer';
import { playScanSound } from '../lib/soundFeedback';
import { BarcodeScannerPanel } from './BarcodeScannerPanel';

interface ScanPrintDeskProps {
  certConfig: CertificateConfig;
  activeParticipant: Participant | null;
  onLookupBarcode: (code: string) => Promise<Participant | null>;
  onSearchByName: (query: string) => Promise<Participant[]>;
  onSetActiveParticipant: (p: Participant | null) => void;
  onPrintCertificate: (dataUrl: string, participant: Participant) => void;
  onRequestMarkPrinted: (participant: Participant) => void;
  onOpenBarcodeCard: (participant: Participant) => void;
  recentHistory: Array<{ participant: Participant; time: string; action: string }>;
}

export const ScanPrintDesk: React.FC<ScanPrintDeskProps> = ({
  certConfig,
  activeParticipant,
  onLookupBarcode,
  onSearchByName,
  onSetActiveParticipant,
  onPrintCertificate,
  onRequestMarkPrinted,
  onOpenBarcodeCard,
  recentHistory,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scanNotice, setScanNotice] = useState<{
    kind: 'success' | 'duplicate' | 'error';
    message: string;
  } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoPrint, setAutoPrint] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const pendingAutoPrintRef = useRef<Participant | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeParticipant) return;
    let cancelled = false;
    setIsRendering(true);

    renderCertificateToCanvas(canvas, certConfig, activeParticipant)
      .then(() => {
        if (cancelled) return;
        setIsRendering(false);
        if (
          pendingAutoPrintRef.current &&
          pendingAutoPrintRef.current.barcodeKey === activeParticipant.barcodeKey
        ) {
          const target = pendingAutoPrintRef.current;
          pendingAutoPrintRef.current = null;
          if (!target.isPrinted) {
            const dataUrl = canvas.toDataURL('image/png', 1.0);
            onPrintCertificate(dataUrl, target);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeParticipant, certConfig, onPrintCertificate]);

  const handleScanCode = async (rawCode: string) => {
    try {
      const match = await onLookupBarcode(rawCode);
      if (!match) {
        onSetActiveParticipant(null);
        setScanNotice({
          kind: 'error',
          message: `Kode "${rawCode}" tidak ditemukan di database acara. Periksa kembali kartu peserta.`,
        });
        if (soundEnabled) playScanSound('error');
        return;
      }

      onSetActiveParticipant(match);
      if (match.isPrinted) {
        setScanNotice({
          kind: 'duplicate',
          message: `${match.name} sudah pernah dicetak (${match.printCount}x)${
            match.printedAt ? ` pada ${match.printedAt}` : ''
          }${match.printedBy ? ` oleh ${match.printedBy}` : ''}.`,
        });
        if (soundEnabled) playScanSound('duplicate');
      } else {
        pendingAutoPrintRef.current = autoPrint ? match : null;
        setScanNotice({
          kind: 'success',
          message: autoPrint
            ? `Data ${match.name} ditemukan. Menyiapkan dialog cetak otomatis…`
            : `Data ${match.name} ditemukan dan siap dicetak.`,
        });
        if (soundEnabled) playScanSound('success');
      }
    } catch (err) {
      setScanNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Gagal mencari data peserta.',
      });
      if (soundEnabled) playScanSound('error');
    }
  };

  const handleSelectManual = (participant: Participant) => {
    onSetActiveParticipant(participant);
    if (participant.isPrinted) {
      setScanNotice({
        kind: 'duplicate',
        message: `${participant.name} sudah pernah dicetak (${participant.printCount}x)${
          participant.printedAt ? ` pada ${participant.printedAt}` : ''
        }.`,
      });
    } else {
      setScanNotice({
        kind: 'success',
        message: `Data ${participant.name} dipilih dan siap dicetak.`,
      });
    }
  };

  const handlePrintClick = () => {
    if (!canvasRef.current || !activeParticipant) return;
    const dataUrl = canvasRef.current.toDataURL('image/png', 1.0);
    onPrintCertificate(dataUrl, activeParticipant);
  };

  const handleDownloadPdfClick = async () => {
    if (!activeParticipant) return;
    setIsExporting(true);
    try {
      await downloadCertificatePdf(certConfig, activeParticipant);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Scan &amp; Cetak Sertifikat
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pencarian barcode instan untuk antrean cepat hingga ribuan sertifikat per hari.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 select-none">
            <input
              type="checkbox"
              checked={autoPrint}
              onChange={(e) => setAutoPrint(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-[#1E3A5F]"
            />
            Otomatis cetak saat scan
          </label>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#1E3A5F]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            {soundEnabled ? 'Suara aktif' : 'Suara senyap'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-5">
          <BarcodeScannerPanel
            onScanCode={handleScanCode}
            onSearchByName={onSearchByName}
            onSelectParticipant={handleSelectManual}
          />

          {scanNotice && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
                scanNotice.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : scanNotice.kind === 'duplicate'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {scanNotice.kind === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              ) : (
                <AlertTriangle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    scanNotice.kind === 'duplicate' ? 'text-amber-700' : 'text-red-700'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="leading-relaxed">{scanNotice.message}</span>
            </div>
          )}

          {activeParticipant && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {activeParticipant.barcode}
                    {activeParticipant.certificateNumber && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{activeParticipant.certificateNumber}</span>
                      </>
                    )}
                  </p>
                  <h3 className="mt-1 text-lg font-bold leading-snug text-slate-900">
                    {activeParticipant.name}
                  </h3>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap ${
                    activeParticipant.isPrinted ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {activeParticipant.isPrinted ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Dicetak ({activeParticipant.printCount}x)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Belum Dicetak
                    </>
                  )}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-slate-100 pt-4 text-xs">
                <div>
                  <dt className="text-slate-500">Asal Instansi</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {activeParticipant.institution || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Kategori Lomba</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {activeParticipant.category || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Predikat / Juara</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {activeParticipant.award || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Waktu Cetak Terakhir</dt>
                  <dd className="mt-0.5 font-mono text-slate-800 tabular-nums">
                    {activeParticipant.printedAt || '—'}
                  </dd>
                </div>
                {activeParticipant.printedBy && (
                  <div className="col-span-2">
                    <dt className="text-slate-500">Dicetak Oleh</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {activeParticipant.printedBy}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePrintClick}
                  disabled={isRendering}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49] disabled:opacity-60 whitespace-nowrap"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  {activeParticipant.isPrinted ? 'Cetak Ulang' : 'Cetak Sertifikat'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdfClick()}
                  disabled={isExporting || isRendering}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  Unduh PDF
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenBarcodeCard(activeParticipant)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#1E3A5F]"
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  Lihat Kartu Barcode
                </button>
                <button
                  type="button"
                  onClick={() => onRequestMarkPrinted(activeParticipant)}
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline"
                >
                  {activeParticipant.isPrinted ? 'Catat Cetak Ulang' : 'Tandai Sudah Dicetak'}
                </button>
              </div>
            </section>
          )}

          {recentHistory.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-semibold text-slate-700">Riwayat Sesi Ini</h3>
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {recentHistory.slice(0, 6).map((item, idx) => (
                  <li key={`${item.participant.barcodeKey}-${idx}`} className="py-2">
                    <button
                      type="button"
                      onClick={() => onSetActiveParticipant(item.participant)}
                      className="flex w-full items-center justify-between gap-2 text-left hover:text-[#1E3A5F]"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {item.participant.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {item.action} · {item.time}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Pratinjau Sertifikat A4</h2>
              <p className="text-xs text-slate-500">Orientasi lanskap 297 × 210 mm siap cetak.</p>
            </div>
            {isRendering && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Menyiapkan…
              </span>
            )}
          </div>

          {!activeParticipant ? (
            <div className="flex aspect-[297/210] w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
              <Printer className="h-9 w-9 text-slate-400" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Belum ada peserta yang dipindai
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                Arahkan scanner barcode atau kamera ke kartu peserta untuk melihat sertifikat di
                sini dan langsung mencetaknya.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-sm">
              <canvas
                ref={canvasRef}
                width={CERT_WIDTH}
                height={CERT_HEIGHT}
                className="block h-auto w-full"
                aria-label={`Pratinjau sertifikat untuk ${activeParticipant.name}`}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
