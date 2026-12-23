import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { CertificateConfig, EventDoc, Participant, PrintQueueItem } from '../types';
import { generateCertificateDataUrl } from '../lib/certificateRenderer';

interface PrintQueuePanelProps {
  event: EventDoc;
  portalQrCode?: string;
  portalQrLabel?: string;
  queueItems: PrintQueueItem[];
  downloadedCount: number;
  isLoading: boolean;
  isAdmin: boolean;
  certConfig: CertificateConfig;
  onRefreshStats: () => Promise<void>;
  onLookupFullParticipant: (barcodeKey: string) => Promise<Participant | null>;
  onPrintQueuedCertificate: (dataUrl: string, participant: Participant) => void;
  onRemoveFromQueue: (item: PrintQueueItem) => void;
}

export const PrintQueuePanel: React.FC<PrintQueuePanelProps> = ({
  event,
  portalQrCode = '',
  portalQrLabel = '',
  queueItems,
  downloadedCount,
  isLoading,
  isAdmin,
  certConfig,
  onRefreshStats,
  onLookupFullParticipant,
  onPrintQueuedCertificate,
  onRemoveFromQueue,
}) => {
  const [printingKey, setPrintingKey] = useState<string | null>(null);
  const [copiedPortal, setCopiedPortal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [portalQrUrl, setPortalQrUrl] = useState<string | null>(null);

  const portalParams = new URLSearchParams();
  portalParams.set('event', event.eventId);
  if (portalQrCode.trim()) portalParams.set('qr', portalQrCode.trim());
  portalParams.set('portal', '1');
  const portalUrl = `${window.location.origin}${window.location.pathname}?${portalParams.toString()}`;

  useEffect(() => {
    if (!showQrModal) return;
    void QRCode.toDataURL(portalUrl, {
      width: 520,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).then(setPortalQrUrl);
  }, [showQrModal, portalUrl]);

  const handleCopyPortal = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = portalUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedPortal(true);
    setTimeout(() => setCopiedPortal(false), 2500);
  };

  const handlePrintItem = async (item: PrintQueueItem) => {
    setPrintingKey(item.barcodeKey);
    try {
      const fullParticipant =
        (await onLookupFullParticipant(item.barcodeKey)) || {
          barcodeKey: item.barcodeKey,
          eventId: item.eventId,
          barcode: item.barcode,
          name: item.name,
          nameLower: item.name.toLowerCase(),
          institution: item.institution,
          category: item.category,
          award: item.award,
          certificateNumber: item.certificateNumber,
          isPrinted: false,
          printCount: 0,
          printedAt: '',
          printedAtDate: null,
          printedByUid: '',
          printedByOfficerId: '',
          printedByName: '',
          printedBy: '',
          isDownloaded: false,
          downloadCount: 0,
          downloadedAt: '',
          downloadedAtDate: null,
          isInPrintQueue: true,
          printQueueStatus: 'waiting',
          printQueuedAt: item.requestedAt,
          printQueuedAtDate: item.requestedAtDate,
        };
      const dataUrl = await generateCertificateDataUrl(certConfig, fullParticipant);
      onPrintQueuedCertificate(dataUrl, fullParticipant);
    } finally {
      setPrintingKey(null);
    }
  };

  const total = Math.max(0, event.totalParticipants);
  const printed = Math.max(0, event.printedCount);
  const pending = Math.max(0, total - printed);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Antrian Cetak</h1>
          <p className="mt-1 text-sm text-slate-600">
            Daftar permintaan cetak dari HP peserta masuk otomatis secara <em>real-time</em>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <QrCode className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
            QR Portal Peserta
          </button>
          <button
            type="button"
            onClick={() => void onRefreshStats()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Perbarui Ringkasan
          </button>
        </div>
      </div>

      {/* 4-Metric Real-Time Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Antrian Cetak</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1E3A5F] tabular-nums">
            {queueItems.length.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Sudah Dicetak</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {printed.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Belum Dicetak</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {pending.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Sudah Unduh PDF</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#9A742B] tabular-nums">
            {Math.max(downloadedCount, event.downloadedCount).toLocaleString('id-ID')}
          </p>
        </div>
      </div>

      {/* Shareable Participant Portal Link */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">
              Tautan Portal Peserta (Tanpa Login)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Bagikan ke peserta atau cetak QR-nya agar peserta bisa langsung unduh PDF / masuk
              antrian cetak dari HP sendiri.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyPortal()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 text-xs font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
            >
              {copiedPortal ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Salin Tautan
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Queue List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Urutan Menunggu Cetak ({queueItems.length.toLocaleString('id-ID')})
          </h2>
          {queueItems.length > 0 && (
            <button
              type="button"
              disabled={printingKey !== null}
              onClick={() => void handlePrintItem(queueItems[0])}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-55 whitespace-nowrap shrink-0"
            >
              {printingKey === queueItems[0].barcodeKey ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Cetak Teratas ({queueItems[0].barcode})
            </button>
          )}
        </div>

        {queueItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Printer className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Antrian cetak sedang kosong.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Saat peserta menekan <strong>Masuk Antrian Cetak</strong> dari HP mereka, nama mereka
              langsung muncul di sini otomatis.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">#</th>
                  <th className="px-4 py-3 whitespace-nowrap">Kode</th>
                  <th className="px-4 py-3 whitespace-nowrap">Nama Peserta</th>
                  <th className="px-4 py-3 whitespace-nowrap">Instansi &amp; Predikat</th>
                  <th className="px-4 py-3 whitespace-nowrap">Jam Masuk</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queueItems.map((item, idx) => (
                  <tr key={item.barcodeKey} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {item.barcode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      {item.certificateNumber && (
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {item.certificateNumber}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {[item.institution, item.award || item.category].filter(Boolean).join(' · ') ||
                        '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {item.requestedAt || '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={printingKey !== null}
                          onClick={() => void handlePrintItem(item)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1E3A5F] px-3 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-55"
                        >
                          {printingKey === item.barcodeKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Cetak
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onRemoveFromQueue(item)}
                            className="inline-flex h-8 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-red-700 hover:bg-red-50"
                            title="Hapus dari antrian"
                            aria-label={`Hapus antrian ${item.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* QR Poster Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QR Code Portal Peserta"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">QR Portal Peserta</h2>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Cetak atau tampilkan di layar meja panitia agar peserta bisa scan langsung dari HP.
            </p>
            <div className="my-5 flex flex-col items-center">
              {portalQrUrl ? (
                <img
                  src={portalQrUrl}
                  alt="QR Code Portal Peserta"
                  className="h-56 w-56 rounded-lg border border-slate-200 bg-white p-2"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
                  <Loader2 className="h-6 w-6 animate-spin text-[#1E3A5F]" />
                </div>
              )}
              {(portalQrLabel.trim() || portalQrCode.trim()) && (
                <div className="mt-3 text-center">
                  {portalQrLabel.trim() && (
                    <p className="text-xs font-bold text-[#1E3A5F]">{portalQrLabel.trim()}</p>
                  )}
                  {portalQrCode.trim() && (
                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
                      {portalQrCode.trim()}
                    </p>
                  )}
                </div>
              )}
            </div>
            <p className="truncate rounded-md bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600">
              {portalUrl}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPortal()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedPortal ? 'Tersalin' : 'Salin Link'}
              </button>
              {portalQrUrl && (
                <a
                  href={portalQrUrl}
                  download={`QR_Portal_${event.eventId}.png`}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 text-xs font-semibold text-white hover:bg-[#162C49]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh QR
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
