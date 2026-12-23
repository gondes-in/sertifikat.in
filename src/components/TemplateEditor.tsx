import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CloudUpload, ImagePlus, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import type { CertificateConfig, CertificateThemeId, Participant, TemplateAssetId } from '../types';
import {
  CERT_HEIGHT,
  CERT_WIDTH,
  DEFAULT_CERT_CONFIG,
  renderCertificateToCanvas,
} from '../lib/certificateRenderer';
import { compressImageToDataUrl } from '../lib/imageCompress';

interface TemplateEditorProps {
  config: CertificateConfig;
  previewParticipant: Participant | null;
  isAdmin: boolean;
  onChange: (next: CertificateConfig) => void;
  onRequestSaveSettings: () => void;
  onUploadCloudAsset: (assetId: TemplateAssetId, dataUrl: string) => Promise<void>;
  onDeleteCloudAsset: (assetId: TemplateAssetId) => Promise<void>;
}

const BUILTIN_THEMES: Array<{ id: CertificateThemeId; label: string; desc: string }> = [
  { id: 'custom', label: 'Gambar Anda', desc: 'Unggah JPG/PNG A4' },
  { id: 'klasik', label: 'Klasik Resmi', desc: 'Navy & emas antik' },
  { id: 'modern', label: 'Modern Minimalis', desc: 'Slate & garis bersih' },
  { id: 'akademik', label: 'Akademik Elegan', desc: 'Hijau zamrud' },
];

const PLACEHOLDER_PREVIEW: Pick<
  Participant,
  'barcode' | 'name' | 'institution' | 'category' | 'award' | 'certificateNumber'
> = {
  barcode: 'PSR-0001',
  name: 'Nama Lengkap Peserta',
  institution: 'Asal Sekolah / Instansi',
  category: 'Kategori Lomba',
  award: 'Juara 1',
  certificateNumber: '001/SERT/2026',
};

export const TemplateEditor: React.FC<TemplateEditorProps> = ({
  config,
  previewParticipant,
  isAdmin,
  onChange,
  onRequestSaveSettings,
  onUploadCloudAsset,
  onDeleteCloudAsset,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<TemplateAssetId | null>(null);
  const sample = previewParticipant || PLACEHOLDER_PREVIEW;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    void renderCertificateToCanvas(canvas, config, sample);
  }, [config, sample]);

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    assetId: TemplateAssetId
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingKey(assetId);

    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        assetId === 'templateBg'
          ? { maxWidth: 2000, maxChars: 680_000, preferPng: false }
          : { maxWidth: 800, maxChars: 280_000, preferPng: true }
      );

      if (isAdmin) {
        await onUploadCloudAsset(assetId, dataUrl);
      }

      if (assetId === 'templateBg') {
        onChange({ ...config, theme: 'custom', customBgDataUrl: dataUrl, hasCustomBg: true });
      } else if (assetId === 'logo') {
        onChange({ ...config, logoDataUrl: dataUrl });
      } else if (assetId === 'signature1') {
        onChange({ ...config, signature1DataUrl: dataUrl });
      } else {
        onChange({ ...config, signature2DataUrl: dataUrl });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploadingKey(null);
      e.target.value = '';
    }
  };

  const handleRemoveAsset = async (assetId: TemplateAssetId) => {
    setUploadError(null);
    setUploadingKey(assetId);
    try {
      if (isAdmin) await onDeleteCloudAsset(assetId);
      if (assetId === 'templateBg') {
        onChange({ ...config, customBgDataUrl: null, hasCustomBg: false });
      } else if (assetId === 'logo') {
        onChange({ ...config, logoDataUrl: null });
      } else if (assetId === 'signature1') {
        onChange({ ...config, signature1DataUrl: null });
      } else {
        onChange({ ...config, signature2DataUrl: null });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal menghapus gambar.');
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Template Sertifikat</h1>
          <p className="mt-1 text-sm text-slate-600">
            Unggah gambar template sertifikat Anda sekali, geser posisi nama &amp; QR, lalu
            simpan ke cloud agar semua laptop panitia memakai desain yang sama persis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onRequestSaveSettings}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
            >
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              Simpan &amp; Sinkronkan
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_CERT_CONFIG, customBgDataUrl: config.customBgDataUrl, hasCustomBg: config.hasCustomBg })}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset Posisi
          </button>
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-5">
          {/* Theme & custom image upload */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Desain Sertifikat</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {BUILTIN_THEMES.map((t) => {
                const active = config.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChange({ ...config, theme: t.id })}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-semibold">{t.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{t.desc}</p>
                  </button>
                );
              })}
            </div>

            {config.theme === 'custom' && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white hover:bg-[#162C49] whitespace-nowrap">
                    {uploadingKey === 'templateBg' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {config.customBgDataUrl ? 'Ganti Gambar Template' : 'Unggah Template JPG/PNG'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleUpload(e, 'templateBg')}
                      disabled={uploadingKey !== null}
                      className="sr-only"
                    />
                  </label>
                  {config.customBgDataUrl && isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveAsset('templateBg')}
                      disabled={uploadingKey !== null}
                      className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus
                    </button>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Gambar otomatis dioptimalkan agar tetap tajam dicetak A4 lanskap dan langsung
                  tersinkron ke semua laptop panitia.
                </p>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={config.showBuiltinTextOnCustom}
                    onChange={(e) =>
                      onChange({ ...config, showBuiltinTextOnCustom: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-[#1E3A5F]"
                  />
                  Tambahkan judul acara &amp; tanda tangan bawaan di atas gambar
                </label>
              </div>
            )}
          </section>

          {/* Calibration sliders */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Atur Posisi Teks &amp; QR</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Posisi Nama (Y)</span>
                  <span className="font-mono tabular-nums">{config.nameY}%</span>
                </label>
                <input
                  type="range"
                  min={15}
                  max={80}
                  value={config.nameY}
                  onChange={(e) => onChange({ ...config, nameY: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Ukuran Nama</span>
                  <span className="font-mono tabular-nums">{config.nameFontSize}px</span>
                </label>
                <input
                  type="range"
                  min={48}
                  max={160}
                  value={config.nameFontSize}
                  onChange={(e) => onChange({ ...config, nameFontSize: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Posisi Instansi</span>
                  <span className="font-mono tabular-nums">{config.institutionY}%</span>
                </label>
                <input
                  type="range"
                  min={22}
                  max={88}
                  value={config.institutionY}
                  onChange={(e) => onChange({ ...config, institutionY: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Posisi Predikat</span>
                  <span className="font-mono tabular-nums">{config.detailY}%</span>
                </label>
                <input
                  type="range"
                  min={28}
                  max={92}
                  value={config.detailY}
                  onChange={(e) => onChange({ ...config, detailY: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Posisi QR (X)</span>
                  <span className="font-mono tabular-nums">{config.qrX}%</span>
                </label>
                <input
                  type="range"
                  min={4}
                  max={96}
                  value={config.qrX}
                  onChange={(e) => onChange({ ...config, qrX: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Posisi QR (Y)</span>
                  <span className="font-mono tabular-nums">{config.qrY}%</span>
                </label>
                <input
                  type="range"
                  min={6}
                  max={92}
                  value={config.qrY}
                  onChange={(e) => onChange({ ...config, qrY: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>Ukuran QR</span>
                  <span className="font-mono tabular-nums">{config.qrSize}px</span>
                </label>
                <input
                  type="range"
                  min={80}
                  max={300}
                  value={config.qrSize}
                  onChange={(e) => onChange({ ...config, qrSize: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Warna Teks Nama
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={config.nameColor}
                    onChange={(e) => onChange({ ...config, nameColor: e.target.value })}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                  <span className="font-mono text-xs text-slate-600">{config.nameColor}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.showQrCode}
                  onChange={(e) => onChange({ ...config, showQrCode: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#1E3A5F]"
                />
                Tampilkan QR
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.showCertificateNumber}
                  onChange={(e) =>
                    onChange({ ...config, showCertificateNumber: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[#1E3A5F]"
                />
                Nomor sertifikat
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.showInstitution}
                  onChange={(e) => onChange({ ...config, showInstitution: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#1E3A5F]"
                />
                Asal instansi
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.showAward}
                  onChange={(e) => onChange({ ...config, showAward: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#1E3A5F]"
                />
                Predikat / juara
              </label>
            </div>
          </section>

          {/* Optional text fields when using built-in themes */}
          {(config.theme !== 'custom' || config.showBuiltinTextOnCustom) && (
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Teks &amp; Tanda Tangan</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Nama Acara</label>
                  <input
                    type="text"
                    value={config.eventName}
                    onChange={(e) => onChange({ ...config, eventName: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Penyelenggara</label>
                  <input
                    type="text"
                    value={config.organizer}
                    onChange={(e) => onChange({ ...config, organizer: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Judul</label>
                  <input
                    type="text"
                    value={config.heading}
                    onChange={(e) => onChange({ ...config, heading: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Subjudul</label>
                  <input
                    type="text"
                    value={config.subtitle}
                    onChange={(e) => onChange({ ...config, subtitle: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kota &amp; Tanggal</label>
                  <input
                    type="text"
                    value={config.cityAndDate}
                    onChange={(e) => onChange({ ...config, cityAndDate: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Penandatangan 1</label>
                  <input
                    type="text"
                    value={config.signatory1Name}
                    onChange={(e) => onChange({ ...config, signatory1Name: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Jabatan 1</label>
                  <input
                    type="text"
                    value={config.signatory1Title}
                    onChange={(e) => onChange({ ...config, signatory1Title: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleUpload(e, 'logo')}
                    className="sr-only"
                  />
                </label>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  TTD 1
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleUpload(e, 'signature1')}
                    className="sr-only"
                  />
                </label>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  TTD 2
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleUpload(e, 'signature2')}
                    className="sr-only"
                  />
                </label>
              </div>
            </section>
          )}
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900">Pratinjau Langsung</h2>
            <span className="text-xs text-slate-500">
              {previewParticipant ? `Contoh: ${previewParticipant.name}` : 'Contoh teks pratinjau'}
            </span>
          </div>
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-sm">
            <canvas
              ref={canvasRef}
              width={CERT_WIDTH}
              height={CERT_HEIGHT}
              className="block h-auto w-full"
              aria-label="Pratinjau template sertifikat"
            />
          </div>
        </section>
      </div>
    </div>
  );
};
