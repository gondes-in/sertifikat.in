import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { Printer, X } from 'lucide-react';
import type { Participant } from '../types';

interface CardAssets {
  key: string;
  qrUrl: string;
  barcodeUrl: string;
}

interface BarcodeCardModalProps {
  participants: Participant[] | null;
  eventName: string;
  organizer: string;
  onClose: () => void;
  onPrintCards: (participants: Participant[]) => void;
}

function generateBarcodeDataUrl(value: string): string {
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, value || '000000', {
      format: 'CODE128',
      displayValue: true,
      font: 'monospace',
      fontSize: 16,
      height: 54,
      width: 2,
      margin: 6,
      lineColor: '#0F172A',
      background: '#FFFFFF',
    });
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export const BarcodeCardModal: React.FC<BarcodeCardModalProps> = ({
  participants,
  eventName,
  organizer,
  onClose,
  onPrintCards,
}) => {
  const [assets, setAssets] = useState<Record<string, CardAssets>>({});

  useEffect(() => {
    if (!participants || participants.length === 0) return;
    let cancelled = false;

    const load = async () => {
      const next: Record<string, CardAssets> = {};
      for (const p of participants.slice(0, 60)) {
        const code = p.barcode || p.barcodeKey;
        try {
          const qrUrl = await QRCode.toDataURL(code, {
            width: 240,
            margin: 1,
            color: { dark: '#0F172A', light: '#FFFFFF' },
          });
          const barcodeUrl = generateBarcodeDataUrl(code);
          next[p.barcodeKey] = { key: p.barcodeKey, qrUrl, barcodeUrl };
        } catch {
          // skip
        }
      }
      if (!cancelled) setAssets(next);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [participants]);

  if (!participants || participants.length === 0) return null;
  const isSingle = participants.length === 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Kartu Barcode Peserta"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isSingle
                ? 'Kartu Barcode Peserta'
                : `Kartu Barcode Peserta (${participants.length} kartu)`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Memuat QR Code dan Barcode Code 128 yang siap dipindai panitia.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPrintCards(participants)}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Cetak Kartu
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto bg-slate-50 p-6">
          <div
            className={`grid gap-4 ${
              isSingle ? 'mx-auto max-w-md grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {participants.slice(0, 60).map((p) => {
              const asset = assets[p.barcodeKey];
              return (
                <article
                  key={p.barcodeKey}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold tracking-wide text-[#9A742B]">
                        {organizer || 'Panitia Pelaksana'}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-600">
                        {eventName || 'Kartu Peserta Lomba'}
                      </p>
                    </div>
                    {asset?.qrUrl && (
                      <img
                        src={asset.qrUrl}
                        alt={`QR Code ${p.name}`}
                        className="h-16 w-16 shrink-0 rounded border border-slate-100"
                      />
                    )}
                  </div>
                  <div className="mt-3">
                    <h3 className="text-base font-bold leading-snug text-slate-900">{p.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {[p.institution, p.category, p.award].filter(Boolean).join(' · ') ||
                        'Peserta Lomba'}
                    </p>
                  </div>
                  {asset?.barcodeUrl && (
                    <div className="mt-4 flex justify-center border-t border-slate-100 pt-3">
                      <img
                        src={asset.barcodeUrl}
                        alt={`Barcode ${p.barcode}`}
                        className="h-16 max-w-full object-contain"
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const PrintableCardsSheet: React.FC<{
  participants: Participant[];
  eventName: string;
  organizer: string;
}> = ({ participants, eventName, organizer }) => {
  const [assets, setAssets] = useState<Record<string, CardAssets>>({});

  useEffect(() => {
    let cancelled = false;
    const build = async () => {
      const next: Record<string, CardAssets> = {};
      for (const p of participants.slice(0, 60)) {
        const code = p.barcode || p.barcodeKey;
        try {
          const qrUrl = await QRCode.toDataURL(code, { width: 220, margin: 1 });
          const barcodeUrl = generateBarcodeDataUrl(code);
          next[p.barcodeKey] = { key: p.barcodeKey, qrUrl, barcodeUrl };
        } catch {
          // skip
        }
      }
      if (!cancelled) setAssets(next);
    };
    void build();
    return () => {
      cancelled = true;
    };
  }, [participants]);

  return (
    <div className="grid grid-cols-2 gap-4 bg-white p-2">
      {participants.slice(0, 60).map((p) => {
        const asset = assets[p.barcodeKey];
        return (
          <div
            key={p.barcodeKey}
            className="break-inside-avoid rounded-lg border border-slate-300 bg-white p-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#9A742B]">
                  {organizer || 'Panitia'}
                </p>
                <p className="truncate text-[11px] text-slate-600">{eventName}</p>
              </div>
              {asset?.qrUrl && <img src={asset.qrUrl} alt="" className="h-14 w-14 shrink-0" />}
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900">{p.name}</p>
            <p className="text-[11px] text-slate-600">
              {[p.institution, p.category, p.award].filter(Boolean).join(' · ') || 'Peserta'}
            </p>
            {asset?.barcodeUrl && (
              <div className="mt-2 flex justify-center border-t border-slate-100 pt-2">
                <img src={asset.barcodeUrl} alt="" className="h-12 max-w-full object-contain" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
