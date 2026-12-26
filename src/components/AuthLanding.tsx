import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Maximize2,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';

interface AuthLandingProps {
  defaultEventId: string;
  defaultEventTitle?: string;
  portalQrCode?: string;
  portalQrLabel?: string;
  onSignInAdmin: () => Promise<void>;
  onLoginAdminPassword: (username: string, password: string) => Promise<void>;
  onLoginOfficer: (eventId: string, officerId: string, pin: string) => Promise<void>;
  onOpenPortal: (options?: { eventId?: string; code?: string; autoCamera?: boolean }) => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const AuthLanding: React.FC<AuthLandingProps> = ({
  defaultEventId,
  defaultEventTitle,
  portalQrCode,
  portalQrLabel,
  onSignInAdmin,
  onLoginAdminPassword,
  onLoginOfficer,
  isSigningIn,
  notice,
}) => {
  const [roleTab, setRoleTab] = useState<'peserta' | 'panitia'>('peserta');
  const [committeeMode, setCommitteeMode] = useState<'officer' | 'admin'>('officer');

  // Officer PIN state
  const [officerId, setOfficerId] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [officerBusy, setOfficerBusy] = useState(false);

  // Admin ID & Password state (zero Gmail required!)
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);

  const [localError, setLocalError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrFullscreen, setQrFullscreen] = useState(false);

  const cleanEventId = defaultEventId.trim().toLowerCase();
  const cleanQrCode = (portalQrCode || '').trim();
  const displayLabel = (portalQrLabel || '').trim() || (defaultEventTitle || '').trim() || 'Scan QR Peserta';

  const portalUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    if (cleanEventId) params.set('event', cleanEventId);
    if (cleanQrCode) params.set('qr', cleanQrCode);
    params.set('portal', '1');
    return `${base}?${params.toString()}`;
  }, [cleanEventId, cleanQrCode]);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(portalUrl, {
      width: 640,
      margin: 2,
      color: { dark: '#1E3A5F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [portalUrl]);

  const handleOfficerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!cleanEventId) {
      setLocalError(
        'Belum ada acara aktif. Masuk sebagai Admin terlebih dahulu untuk menyiapkan acara.'
      );
      return;
    }
    setOfficerBusy(true);
    try {
      await onLoginOfficer(cleanEventId, officerId, pin);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ID Panitia atau PIN salah.');
    } finally {
      setOfficerBusy(false);
    }
  };

  const handleAdminPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!adminUser.trim() || !adminPass) {
      setLocalError('Masukkan ID Admin dan Password.');
      return;
    }
    setAdminBusy(true);
    try {
      await onLoginAdminPassword(adminUser.trim(), adminPass);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ID Admin atau Password salah.');
    } finally {
      setAdminBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-10 text-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <h1 className="font-serif text-4xl font-bold tracking-tight text-[#1E3A5F]">
            Sertifikat<span className="text-[#9A742B]">.in</span>
          </h1>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Clean 2-role switcher */}
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'peserta'}
              onClick={() => {
                setRoleTab('peserta');
                setLocalError(null);
              }}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                roleTab === 'peserta'
                  ? 'bg-white text-[#1E3A5F] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Peserta
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'panitia'}
              onClick={() => {
                setRoleTab('panitia');
                setLocalError(null);
              }}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                roleTab === 'panitia'
                  ? 'bg-white text-[#1E3A5F] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Panitia
            </button>
          </div>

          <div className="p-6 sm:p-8">
            {roleTab === 'peserta' ? (
              <div className="flex flex-col items-center text-center">
                <div className="flex h-64 w-64 items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-sm">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={displayLabel}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Loader2 className="h-7 w-7 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                  )}
                </div>

                <p className="mt-5 text-base font-bold text-[#1E3A5F]">{displayLabel}</p>

                {cleanQrCode && (
                  <p className="mt-1 font-mono text-xs font-semibold tracking-wider text-slate-500">
                    {cleanQrCode}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setQrFullscreen(true)}
                  disabled={!qrDataUrl}
                  className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Maximize2 className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
                  Layar Penuh
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Clean switch between Panitia (ID/PIN) & Admin (ID/Password) — both without Gmail */}
                <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCommitteeMode('officer');
                      setLocalError(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      committeeMode === 'officer'
                        ? 'bg-white text-[#1E3A5F] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Panitia
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCommitteeMode('admin');
                      setLocalError(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      committeeMode === 'admin'
                        ? 'bg-white text-[#1E3A5F] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Admin
                  </button>
                </div>

                {committeeMode === 'officer' ? (
                  <form onSubmit={(e) => void handleOfficerSubmit(e)} className="space-y-3.5">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Login Panitia</h2>
                      <p className="mt-1 text-xs text-slate-600">
                        Masuk memakai <strong>ID Panitia &amp; PIN</strong> tanpa perlu Gmail.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">ID Panitia</label>
                      <input
                        type="text"
                        value={officerId}
                        onChange={(e) => setOfficerId(e.target.value.toUpperCase())}
                        placeholder="Contoh: P01"
                        autoComplete="username"
                        required
                        className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm uppercase focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">PIN</label>
                      <div className="relative mt-1">
                        <input
                          type={showPin ? 'text' : 'password'}
                          value={pin}
                          onChange={(e) => setPin(e.target.value)}
                          placeholder="Masukkan PIN panitia"
                          autoComplete="current-password"
                          required
                          className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-11 font-mono text-sm focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin((v) => !v)}
                          aria-label={showPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                          title={showPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 transition-colors hover:text-[#1E3A5F]"
                        >
                          {showPin ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={officerBusy || !officerId.trim() || !pin.trim()}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#162C49] disabled:opacity-55"
                    >
                      {officerBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                      )}
                      Masuk sebagai Panitia
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <form onSubmit={(e) => void handleAdminPasswordSubmit(e)} className="space-y-3.5">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">Login Admin</h2>
                        <p className="mt-1 text-xs text-slate-600">
                          Masuk memakai <strong>ID Admin &amp; Password</strong> tanpa perlu Gmail.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">ID Admin</label>
                        <input
                          type="text"
                          value={adminUser}
                          onChange={(e) => setAdminUser(e.target.value)}
                          placeholder="Contoh: admin atau develop"
                          autoComplete="username"
                          required
                          className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Password</label>
                        <div className="relative mt-1">
                          <input
                            type={showAdminPass ? 'text' : 'password'}
                            value={adminPass}
                            onChange={(e) => setAdminPass(e.target.value)}
                            placeholder="Masukkan password admin"
                            autoComplete="current-password"
                            required
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-11 font-mono text-sm focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminPass((v) => !v)}
                            aria-label={showAdminPass ? 'Sembunyikan password' : 'Lihat password'}
                            title={showAdminPass ? 'Sembunyikan password' : 'Lihat password'}
                            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 transition-colors hover:text-[#1E3A5F]"
                          >
                            {showAdminPass ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={adminBusy || !adminUser.trim() || !adminPass}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#162C49] disabled:opacity-55"
                      >
                        {adminBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        )}
                        Masuk sebagai Admin
                      </button>
                    </form>

                    <div className="border-t border-slate-100 pt-3 text-center">
                      <button
                        type="button"
                        onClick={() => void onSignInAdmin()}
                        disabled={isSigningIn}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-[#1E3A5F] hover:underline disabled:opacity-50"
                      >
                        {isSigningIn && <Loader2 className="h-3 w-3 animate-spin" />}
                        Atau masuk dengan Google (cadangan)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(localError || notice) && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <span>{localError || notice}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen QR Kiosk Overlay for Laptop / Tablet */}
      {qrFullscreen && qrDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR Code Layar Penuh"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-6 text-center"
        >
          <button
            type="button"
            onClick={() => setQrFullscreen(false)}
            className="absolute right-5 top-5 inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Tutup
          </button>

          <h2 className="font-serif text-3xl font-bold tracking-tight text-[#1E3A5F] sm:text-4xl">
            Sertifikat<span className="text-[#9A742B]">.in</span>
          </h2>

          <div className="mt-6 flex items-center justify-center rounded-2xl border-2 border-[#1E3A5F]/15 bg-white p-4 shadow-sm">
            <img
              src={qrDataUrl}
              alt={displayLabel}
              className="h-[min(64vw,440px)] w-[min(64vw,440px)] object-contain"
            />
          </div>

          <p className="mt-6 text-xl font-bold text-[#1E3A5F] sm:text-2xl">{displayLabel}</p>
          {cleanQrCode && (
            <p className="mt-1.5 font-mono text-sm font-semibold tracking-wider text-slate-500">
              {cleanQrCode}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
