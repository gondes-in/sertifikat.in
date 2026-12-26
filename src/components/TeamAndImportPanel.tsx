import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CsvOfficerInput,
  CsvParticipantInput,
  EventDoc,
  MemberDoc,
  OfficerDoc,
} from '../types';

interface TeamAndImportPanelProps {
  view: 'officers' | 'settings';
  event: EventDoc;
  defaultEventId: string;
  portalQrCode: string;
  portalQrLabel: string;
  currentMember: MemberDoc;
  officers: OfficerDoc[];
  isLoadingOfficers: boolean;
  onSetDefaultEvent: () => Promise<void>;
  onRenameEvent: (newTitle: string) => Promise<void>;
  onSavePortalQr: (qrCode: string, qrLabel: string) => Promise<void>;
  onRefreshOfficers: () => Promise<void>;
  onAddOfficer: (input: CsvOfficerInput) => Promise<void>;
  onImportOfficersCsv: (rows: CsvOfficerInput[]) => Promise<void>;
  onToggleOfficer: (officer: OfficerDoc, active: boolean) => void;
  onDeleteOfficer: (officer: OfficerDoc) => void;
  onImportCsvRows: (
    rows: CsvParticipantInput[],
    onProgress: (done: number, total: number) => void
  ) => Promise<void>;
  onExportCsv: () => Promise<void>;
  onRecountTotals: () => Promise<void>;
  isExporting: boolean;
}

type CsvColumnKey =
  | 'barcode'
  | 'name'
  | 'institution'
  | 'category'
  | 'award'
  | 'certificateNumber';

const CSV_FIELDS: Array<{ key: CsvColumnKey; label: string; required?: boolean }> = [
  { key: 'barcode', label: 'Kode / Barcode', required: true },
  { key: 'name', label: 'Nama Peserta', required: true },
  { key: 'institution', label: 'Asal Instansi / Sekolah' },
  { key: 'category', label: 'Kategori Lomba' },
  { key: 'award', label: 'Predikat / Juara' },
  { key: 'certificateNumber', label: 'Nomor Sertifikat' },
];

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function autoDetectCsvMapping(headers: string[]): Record<CsvColumnKey, string> {
  const find = (patterns: string[], fallback = ''): string => {
    for (const p of patterns) {
      const exact = headers.find((h) => normalizeHeader(h) === p);
      if (exact) return exact;
    }
    for (const p of patterns) {
      const partial = headers.find((h) => normalizeHeader(h).includes(p));
      if (partial) return partial;
    }
    return fallback;
  };
  return {
    barcode: find(
      ['kodebarcode', 'barcode', 'kodepeserta', 'idpeserta', 'qrcode', 'kode', 'nopeserta', 'nim', 'nis', 'id'],
      headers[0] || ''
    ),
    name: find(['namapeserta', 'namalengkap', 'nama', 'peserta', 'name', 'fullname'], headers[1] || ''),
    institution: find(['asalinstansi', 'asalsekolah', 'instansi', 'sekolah', 'universitas', 'asal', 'institution']),
    category: find(['kategorilomba', 'cabanglomba', 'kategori', 'lomba', 'bidang', 'category']),
    award: find(['predikat', 'juara', 'peringkat', 'penghargaan', 'sebagai', 'peran', 'award']),
    certificateNumber: find(['nosertifikat', 'nomorsertifikat', 'nomor', 'certno']),
  };
}

export const TeamAndImportPanel: React.FC<TeamAndImportPanelProps> = ({
  view,
  event,
  defaultEventId,
  portalQrCode,
  portalQrLabel,
  currentMember,
  officers,
  isLoadingOfficers,
  onSetDefaultEvent,
  onRenameEvent,
  onSavePortalQr,
  onRefreshOfficers,
  onAddOfficer,
  onImportOfficersCsv,
  onToggleOfficer,
  onDeleteOfficer,
  onImportCsvRows,
  onExportCsv,
  onRecountTotals,
  isExporting,
}) => {
  const isAdmin = currentMember.role === 'admin';
  const [copiedLink, setCopiedLink] = useState(false);
  const [settingDefault, setSettingDefault] = useState(false);

  // Inline event rename state
  const [eventTitleDraft, setEventTitleDraft] = useState(event.title);
  const [savingTitle, setSavingTitle] = useState(false);
  useEffect(() => {
    setEventTitleDraft(event.title);
  }, [event.title]);

  // Live Customizable Peserta QR state
  const [qrCodeDraft, setQrCodeDraft] = useState(portalQrCode);
  const [qrLabelDraft, setQrLabelDraft] = useState(portalQrLabel);
  const [savingQr, setSavingQr] = useState(false);
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');

  useEffect(() => {
    setQrCodeDraft(portalQrCode);
  }, [portalQrCode]);

  useEffect(() => {
    setQrLabelDraft(portalQrLabel);
  }, [portalQrLabel]);

  const previewTargetUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('event', event.eventId);
    if (qrCodeDraft.trim()) params.set('qr', qrCodeDraft.trim());
    params.set('portal', '1');
    return `${base}?${params.toString()}`;
  }, [event.eventId, qrCodeDraft]);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(previewTargetUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1E3A5F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrPreviewUrl(url);
      })
      .catch(() => {
        if (active) setQrPreviewUrl('');
      });
    return () => {
      active = false;
    };
  }, [previewTargetUrl]);

  // Manual Officer creation state
  const [newOfficerId, setNewOfficerId] = useState('');
  const [newOfficerName, setNewOfficerName] = useState('');
  const [newOfficerPin, setNewOfficerPin] = useState('');
  const [showNewOfficerPin, setShowNewOfficerPin] = useState(false);
  const [officerFormError, setOfficerFormError] = useState<string | null>(null);
  const [addingOfficer, setAddingOfficer] = useState(false);
  const [importingOfficers, setImportingOfficers] = useState(false);

  const isDefaultEvent = defaultEventId === event.eventId;

  const handleAddOfficerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfficerFormError(null);
    setAddingOfficer(true);
    try {
      await onAddOfficer({
        officerId: newOfficerId,
        displayName: newOfficerName,
        pin: newOfficerPin,
        active: true,
      });
      setNewOfficerId('');
      setNewOfficerName('');
      setNewOfficerPin('');
    } catch (err) {
      setOfficerFormError(err instanceof Error ? err.message : 'Gagal menambahkan akun panitia.');
    } finally {
      setAddingOfficer(false);
    }
  };

  const handlePickOfficersCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOfficerFormError(null);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const fields = results.meta.fields || [];
        const findCol = (patterns: string[]) =>
          fields.find((f) => patterns.some((p) => normalizeHeader(f).includes(p))) || '';
        const idCol = findCol(['idpanitia', 'officerid', 'id', 'kode']);
        const nameCol = findCol(['nama', 'name', 'petugas']);
        const pinCol = findCol(['pin', 'password', 'sandi', 'pass']);
        const activeCol = findCol(['aktif', 'active', 'status']);
        if (!idCol || !nameCol || !pinCol) {
          setOfficerFormError(
            'CSV panitia wajib memiliki kolom: ID_Panitia, Nama, dan PIN (contoh: PAN01,Budi,1234).'
          );
          return;
        }
        const rows: CsvOfficerInput[] = results.data.map((r) => {
          const rawActive = activeCol ? String(r[activeCol] ?? '').toLowerCase() : 'true';
          return {
            officerId: String(r[idCol] ?? ''),
            displayName: String(r[nameCol] ?? ''),
            pin: String(r[pinCol] ?? ''),
            active: rawActive !== 'false' && rawActive !== '0' && rawActive !== 'nonaktif',
          };
        });
        setImportingOfficers(true);
        void onImportOfficersCsv(rows)
          .catch((err) =>
            setOfficerFormError(
              err instanceof Error ? err.message : 'Gagal mengimpor CSV akun panitia.'
            )
          )
          .finally(() => setImportingOfficers(false));
      },
      error: (err) => setOfficerFormError(`Gagal membaca CSV: ${err.message}`),
    });
    e.target.value = '';
  };

  const handleDownloadSampleOfficerCsv = () => {
    const sample = '\uFEFFID_Panitia,Nama,PIN,Aktif\nPAN01,Budi Santoso,1234,true\nPAN02,Siti Aminah,5678,true\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Template_Akun_Panitia.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // CSV Import state
  const [csvFileName, setCsvFileName] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRawRows, setCsvRawRows] = useState<Array<Record<string, string>>>([]);
  const [csvMap, setCsvMap] = useState<Record<CsvColumnKey, string>>({
    barcode: '',
    name: '',
    institution: '',
    category: '',
    award: '',
    certificateNumber: '',
  });
  const [csvError, setCsvError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);

  const shareUrl = `${window.location.origin}${window.location.pathname}?event=${encodeURIComponent(
    event.eventId
  )}`;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handlePickCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);
    setCsvFileName(file.name);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const fields = results.meta.fields || [];
        if (fields.length === 0 || results.data.length === 0) {
          setCsvError('File CSV kosong atau tidak memiliki baris judul kolom.');
          return;
        }
        setCsvHeaders(fields);
        setCsvRawRows(results.data);
        setCsvMap(autoDetectCsvMapping(fields));
      },
      error: (err) => {
        setCsvError(`Gagal membaca CSV: ${err.message}`);
      },
    });
    e.target.value = '';
  };

  const handleRunImport = async () => {
    if (!csvMap.barcode || !csvMap.name) {
      setCsvError('Pilih kolom Kode/Barcode dan Nama Peserta terlebih dahulu.');
      return;
    }
    setCsvError(null);
    setIsImporting(true);
    setImportProgress({ done: 0, total: csvRawRows.length });

    const mapped: CsvParticipantInput[] = csvRawRows.map((r) => ({
      barcode: String(r[csvMap.barcode] ?? ''),
      name: String(r[csvMap.name] ?? ''),
      institution: csvMap.institution ? String(r[csvMap.institution] ?? '') : '',
      category: csvMap.category ? String(r[csvMap.category] ?? '') : '',
      award: csvMap.award ? String(r[csvMap.award] ?? '') : '',
      certificateNumber: csvMap.certificateNumber ? String(r[csvMap.certificateNumber] ?? '') : '',
    }));

    try {
      await onImportCsvRows(mapped, (done, total) => setImportProgress({ done, total }));
      setCsvRawRows([]);
      setCsvHeaders([]);
      setCsvFileName('');
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Gagal mengimpor data CSV.');
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {view === 'officers' ? 'Akun Panitia' : 'Pengaturan & QR'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {view === 'officers'
              ? 'Kelola akun login panitia tanpa Gmail (ID & PIN) atau impor lewat CSV.'
              : 'Ubah nama acara, atur barcode live menu Peserta, dan impor data peserta CSV.'}
          </p>
        </div>

        {view === 'settings' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onExportCsv()}
              disabled={isExporting || event.totalParticipants === 0}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
              )}
              Ekspor Rekap CSV
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void onRecountTotals()}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Hitung Ulang Total
              </button>
            )}
          </div>
        )}
      </div>

      {/* Event Name & Global Auto-Connect (Settings view) */}
      {view === 'settings' && (
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        {isAdmin && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!eventTitleDraft.trim()) return;
              setSavingTitle(true);
              void onRenameEvent(eventTitleDraft.trim()).finally(() => setSavingTitle(false));
            }}
            className="flex flex-col gap-2 border-b border-slate-100 pb-5 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700">Nama Acara</label>
              <input
                type="text"
                value={eventTitleDraft}
                onChange={(e) => setEventTitleDraft(e.target.value)}
                maxLength={120}
                required
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingTitle || !eventTitleDraft.trim() || eventTitleDraft.trim() === event.title}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {savingTitle && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Simpan Nama Acara
            </button>
          </form>
        )}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <Link2 className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Koneksi Otomatis Semua Laptop &amp; HP
              </h2>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Kode acara:{' '}
              <span className="font-mono font-semibold text-slate-900">{event.eventId}</span>.{' '}
              {isDefaultEvent ? (
                <span className="font-semibold text-emerald-700">
                  Sedang menjadi acara aktif utama — siapa pun yang membuka Sertifikat.in otomatis
                  tersambung ke acara ini.
                </span>
              ) : (
                'Jadikan acara ini sebagai acara aktif utama agar siapa pun yang membuka aplikasi langsung terhubung.'
              )}
            </p>
          </div>
          {isAdmin && !isDefaultEvent && (
            <button
              type="button"
              disabled={settingDefault}
              onClick={() => {
                setSettingDefault(true);
                void onSetDefaultEvent().finally(() => setSettingDefault(false));
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {settingDefault && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Jadikan Acara Aktif Utama
            </button>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-700"
            aria-label="Tautan aplikasi"
          />
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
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
      </section>
      )}

      {/* Admin Live Customizable QR Code / Barcode for Peserta Screen */}
      {view === 'settings' && isAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="flex-1 space-y-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <QrCode className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Barcode / QR Menu Peserta (Live)
                  </h2>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Ubah nama atau kode barcode di bawah. Semua laptop &amp; tablet yang sedang
                  membuka menu <strong>Peserta</strong> otomatis ikut berubah secara langsung.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSavingQr(true);
                  void onSavePortalQr(qrCodeDraft, qrLabelDraft).finally(() => setSavingQr(false));
                }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama / Judul di Bawah Barcode
                  </label>
                  <input
                    type="text"
                    value={qrLabelDraft}
                    onChange={(e) => setQrLabelDraft(e.target.value)}
                    placeholder={event.title || 'Contoh: Scan Sertifikat Lomba'}
                    maxLength={120}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kode Barcode (Mengubah Isi QR)
                  </label>
                  <input
                    type="text"
                    value={qrCodeDraft}
                    onChange={(e) => setQrCodeDraft(e.target.value)}
                    placeholder="Contoh: SESI-PAGI-01"
                    maxLength={80}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={savingQr}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-60"
                  >
                    {savingQr && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Simpan &amp; Perbarui Barcode Live
                  </button>
                </div>
              </form>
            </div>

            <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center sm:w-44 shrink-0">
              <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5">
                {qrPreviewUrl ? (
                  <img
                    src={qrPreviewUrl}
                    alt="Pratinjau Barcode Peserta"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                )}
              </div>
              <p className="mt-2 line-clamp-2 text-[11px] font-semibold text-[#1E3A5F]">
                {qrLabelDraft.trim() || event.title || 'Scan QR Peserta'}
              </p>
              {qrCodeDraft.trim() && (
                <p className="mt-0.5 font-mono text-[10px] text-slate-500 truncate max-w-full">
                  {qrCodeDraft.trim()}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Non-Gmail Committee Officer Accounts (PIN Login) */}
      {view === 'officers' && isAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">
                  Akun Panitia Tanpa Gmail (ID &amp; PIN)
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Tambah atau impor CSV akun panitia agar petugas cukup login memakai{' '}
                <strong>ID Panitia + PIN</strong> tanpa akun Gmail.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={addingOfficer}
                onClick={() => {
                  setOfficerFormError(null);
                  setAddingOfficer(true);
                  void onAddOfficer({
                    officerId: 'P01',
                    displayName: 'Panitia 01',
                    pin: 'P01',
                    active: true,
                  })
                    .catch((err) =>
                      setOfficerFormError(
                        err instanceof Error ? err.message : 'Gagal membuat akun contoh.'
                      )
                    )
                    .finally(() => setAddingOfficer(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1E3A5F]/30 bg-[#1E3A5F]/5 px-3 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F]/10 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Buat Contoh: P01 (PIN: P01)
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleOfficerCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Contoh CSV
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 text-xs font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0">
                {importingOfficers ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Impor CSV Panitia
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handlePickOfficersCsv}
                  disabled={importingOfficers}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => void onRefreshOfficers()}
                disabled={isLoadingOfficers}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingOfficers ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Muat Ulang
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleAddOfficerSubmit(e)}
            className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-4"
          >
            <input
              type="text"
              value={newOfficerId}
              onChange={(e) => setNewOfficerId(e.target.value.toUpperCase())}
              placeholder="ID Panitia (PAN01)"
              required
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs uppercase focus:border-[#1E3A5F] focus:outline-none"
            />
            <input
              type="text"
              value={newOfficerName}
              onChange={(e) => setNewOfficerName(e.target.value)}
              placeholder="Nama Petugas"
              required
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
            <div className="relative">
              <input
                type={showNewOfficerPin ? 'text' : 'password'}
                value={newOfficerPin}
                onChange={(e) => setNewOfficerPin(e.target.value)}
                placeholder="PIN (min 3 karakter)"
                required
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 font-mono text-xs focus:border-[#1E3A5F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewOfficerPin((v) => !v)}
                aria-label={showNewOfficerPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                title={showNewOfficerPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-500 transition-colors hover:text-[#1E3A5F]"
              >
                {showNewOfficerPin ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
            <button
              type="submit"
              disabled={addingOfficer}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-60"
            >
              {addingOfficer ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Tambah Panitia
            </button>
          </form>

          {officerFormError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />
              <span>{officerFormError}</span>
            </div>
          )}

          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">ID Panitia</th>
                  <th className="px-4 py-2.5">Nama Petugas</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {officers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      Belum ada akun panitia tanpa Gmail. Tambahkan di form atas atau impor CSV.
                    </td>
                  </tr>
                ) : (
                  officers.map((o) => (
                    <tr key={o.officerId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {o.officerId}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{o.displayName}</td>
                      <td className="px-4 py-3">
                        {o.active ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Aktif
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-700">Nonaktif</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleOfficer(o, !o.active)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              o.active
                                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                : 'bg-[#1E3A5F] text-white hover:bg-[#162C49]'
                            }`}
                          >
                            {o.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteOfficer(o)}
                            className="rounded-md border border-slate-300 bg-white p-1.5 text-red-700 hover:bg-red-50"
                            title="Hapus akun panitia"
                            aria-label={`Hapus ${o.officerId}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Bulk CSV Import (Admin only) */}
      {view === 'settings' && isAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">
                  Impor Peserta Massal dari CSV / Google Sheets
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Di Google Sheets, klik <strong>File → Download → Comma-separated values (.csv)</strong>
                , lalu unggah file di sini. Mendukung 10.000+ baris sekaligus.
              </p>
            </div>
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0">
              <Upload className="h-4 w-4" aria-hidden="true" />
              Pilih File CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handlePickCsv}
                disabled={isImporting}
                className="sr-only"
              />
            </label>
          </div>

          {csvError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>{csvError}</span>
            </div>
          )}

          {csvHeaders.length > 0 && (
            <div className="mt-5 space-y-4 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  File: <strong className="text-slate-900">{csvFileName}</strong>
                </span>
                <span className="font-mono tabular-nums">
                  {csvRawRows.length.toLocaleString('id-ID')} baris siap diimpor
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CSV_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-800">
                      {field.label}
                      {field.required && <span className="ml-1 text-red-700">*</span>}
                    </label>
                    <select
                      value={csvMap[field.key]}
                      onChange={(e) => setCsvMap({ ...csvMap, [field.key]: e.target.value })}
                      disabled={isImporting}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#1E3A5F] focus:outline-none"
                    >
                      <option value="">— Tidak dipakai —</option>
                      {csvHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {importProgress && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-700 tabular-nums">
                    <span>Mengimpor ke database cloud…</span>
                    <span>
                      {importProgress.done.toLocaleString('id-ID')} /{' '}
                      {importProgress.total.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-[#1E3A5F] transition-all duration-150"
                      style={{
                        width: `${Math.round(
                          (importProgress.done / Math.max(1, importProgress.total)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => {
                    setCsvHeaders([]);
                    setCsvRawRows([]);
                    setCsvFileName('');
                  }}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => void handleRunImport()}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-60"
                >
                  {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Mulai Impor {csvRawRows.length.toLocaleString('id-ID')} Peserta
                </button>
              </div>
            </div>
          )}
        </section>
      )}

    </div>
  );
};
