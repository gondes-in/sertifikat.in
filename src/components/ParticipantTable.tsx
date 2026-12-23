import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { EventDoc, Participant } from '../types';

export type ParticipantFilter = 'all' | 'queue' | 'pending' | 'printed' | 'downloaded';

interface ParticipantTableProps {
  event: EventDoc;
  queueCount: number;
  downloadedCount: number;
  items: Participant[];
  filter: ParticipantFilter;
  pageNumber: number;
  hasMore: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  onChangeFilter: (next: ParticipantFilter) => void;
  onNextPage: () => void;
  onPrevPage: () => void;
  onRefresh: () => void;
  onSearchServer: (text: string) => Promise<void>;
  onClearSearch: () => void;
  isSearchActive: boolean;
  onSelectForPrint: (participant: Participant) => void;
  onOpenBarcodeCard: (participants: Participant[]) => void;
  onRequestResetStatus: (participant: Participant) => void;
  onRequestDelete: (participant: Participant) => void;
  onGoToImport: () => void;
  onSeedDemoParticipants?: () => Promise<void>;
  onExportCsv?: () => Promise<void>;
  isExporting?: boolean;
}

export const ParticipantTable: React.FC<ParticipantTableProps> = ({
  event,
  queueCount,
  downloadedCount,
  items,
  filter,
  pageNumber,
  hasMore,
  isLoading,
  isAdmin,
  onChangeFilter,
  onNextPage,
  onPrevPage,
  onRefresh,
  onSearchServer,
  onClearSearch,
  isSearchActive,
  onSelectForPrint,
  onOpenBarcodeCard,
  onRequestResetStatus,
  onRequestDelete,
  onGoToImport,
  onSeedDemoParticipants,
  onExportCsv,
  isExporting = false,
}) => {
  const [queryText, setQueryText] = useState('');
  const [seedingDemo, setSeedingDemo] = useState(false);

  const total = Math.max(0, event.totalParticipants);
  const printed = Math.max(0, event.printedCount);
  const pending = Math.max(0, total - printed);
  const downloaded = Math.max(downloadedCount, event.downloadedCount);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryText.trim();
    if (!cleaned) {
      onClearSearch();
      return;
    }
    await onSearchServer(cleaned);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Data Peserta</h1>
          <p className="mt-1 text-sm text-slate-600">
            Menampilkan 50 peserta per halaman agar tetap ringan di skala 10.000+ data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenBarcodeCard(items)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
              Kartu Barcode Halaman Ini ({items.length})
            </button>
          )}
          {onExportCsv && (
            <button
              type="button"
              onClick={() => void onExportCsv()}
              disabled={isExporting || total === 0}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
              )}
              Ekspor CSV
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onGoToImport}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
              Impor CSV
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Real-time 4-metric KPI summary strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Antrian Cetak</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1E3A5F] tabular-nums">
            {queueCount.toLocaleString('id-ID')}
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
            {downloaded.toLocaleString('id-ID')}
          </p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex w-full gap-2 sm:max-w-md">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Cari kode barcode tepat atau awalan nama…"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
              aria-label="Cari peserta"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
          >
            Cari
          </button>
          {isSearchActive && (
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                onClearSearch();
              }}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          )}
        </form>

        <div className="inline-flex flex-wrap items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'queue', label: 'Antrian Cetak' },
              { id: 'pending', label: 'Belum Cetak' },
              { id: 'printed', label: 'Sudah Cetak' },
              { id: 'downloaded', label: 'Unduh PDF' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setQueryText('');
                onChangeFilter(item.id);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === item.id && !isSearchActive
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Data Grid */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-md bg-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {total === 0
                ? 'Belum ada data peserta di acara ini.'
                : 'Tidak ada peserta yang cocok dengan pencarian atau filter.'}
            </p>
            {total === 0 && isAdmin && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoToImport}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-sm font-semibold text-white hover:bg-[#162C49]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Impor CSV Peserta Sekarang
                </button>
                {onSeedDemoParticipants && (
                  <button
                    type="button"
                    disabled={seedingDemo}
                    onClick={() => {
                      setSeedingDemo(true);
                      void onSeedDemoParticipants().finally(() => setSeedingDemo(false));
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1E3A5F]/30 bg-white px-4 text-sm font-semibold text-[#1E3A5F] hover:bg-slate-50 disabled:opacity-60"
                  >
                    {seedingDemo ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                    Buat 3 Peserta Contoh (PST001–PST003)
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Kode Barcode</th>
                  <th className="px-4 py-3 whitespace-nowrap">Nama Peserta</th>
                  <th className="px-4 py-3 whitespace-nowrap">Instansi &amp; Kategori</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status Cetak</th>
                  <th className="px-4 py-3 whitespace-nowrap">Unduh PDF</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((p) => (
                  <tr key={p.barcodeKey} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {p.barcode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.name}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {[p.award, p.certificateNumber].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {[p.institution, p.category].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {p.printQueueStatus === 'waiting' ? (
                        <div className="flex flex-col">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A5F]">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            Antrian Cetak
                          </span>
                          {p.printQueuedAt && (
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {p.printQueuedAt}
                            </span>
                          )}
                        </div>
                      ) : p.isPrinted ? (
                        <div className="flex flex-col">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Dicetak ({p.printCount}x)
                          </span>
                          {(p.printedAt || p.printedBy) && (
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {p.printedAt}
                              {p.printedAt && p.printedBy ? ' · ' : ''}
                              {p.printedBy}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Belum Dicetak
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {p.isDownloaded ? (
                        <div className="flex flex-col">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A742B]">
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Sudah ({p.downloadCount}x)
                          </span>
                          {p.downloadedAt && (
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {p.downloadedAt}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Belum</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectForPrint(p)}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-[#1E3A5F] px-2.5 text-xs font-semibold text-white hover:bg-[#162C49]"
                          title="Pratinjau & cetak sertifikat"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Cetak
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBarcodeCard([p])}
                          className="inline-flex h-8 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-slate-700 hover:bg-slate-50"
                          title="Lihat kartu barcode & QR"
                          aria-label={`Kartu barcode ${p.name}`}
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {isAdmin && p.isPrinted && (
                          <button
                            type="button"
                            onClick={() => onRequestResetStatus(p)}
                            className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Reset
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onRequestDelete(p)}
                            className="inline-flex h-8 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-red-700 hover:bg-red-50"
                            title="Hapus peserta"
                            aria-label={`Hapus ${p.name}`}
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

        {/* Pagination footer */}
        {!isSearchActive && (pageNumber > 1 || hasMore) && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">Halaman {pageNumber}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrevPage}
                disabled={pageNumber <= 1 || isLoading}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={onNextPage}
                disabled={!hasMore || isLoading}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
