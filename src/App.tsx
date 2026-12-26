import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  KeyRound,
  LayoutTemplate,
  ListOrdered,
  Loader2,
  LogOut,
  Menu,
  QrCode,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type {
  AppTab,
  CertificateConfig,
  ConfirmDialogState,
  CsvOfficerInput,
  CsvParticipantInput,
  EventDoc,
  MemberDoc,
  OfficerDoc,
  Participant,
  PrintPayload,
  PrintQueueItem,
  TemplateAssetId,
} from './types';
import {
  auth,
  signInWithAdminPassword,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  createEventWithOwner,
  deleteOfficerAccount,
  deleteParticipantDoc,
  deleteTemplateAsset,
  exportParticipantsCsv,
  fetchDownloadedCount,
  fetchParticipantsPage,
  formatIndonesianTimestamp,
  getEventDoc,
  getMemberDoc,
  importOfficersBatch,
  importParticipantsBatch,
  isBootstrappedAdminEmail,
  listOfficers,
  listOwnedEvents,
  loadCertificateSettings,
  loadTemplateAsset,
  loginOfficerWithPin,
  lookupParticipantByBarcode,
  markParticipantPrinted,
  recountEventTotals,
  removePrintQueueTicket,
  requestJoinEvent,
  resetParticipantPrintStatus,
  sanitizeEventSlug,
  saveAppConfig,
  saveCertificateSettings,
  saveTemplateAsset,
  searchParticipantsByName,
  seedDemoParticipants,
  subscribeAppConfig,
  subscribeEvent,
  subscribePrintQueueWaiting,
  toggleOfficerActive,
  updateEventTitle,
  upsertOfficer,
} from './lib/firestoreService';
import { DEFAULT_CERT_CONFIG } from './lib/certificateRenderer';
import { AuthLanding } from './components/AuthLanding';
import { ParticipantPortal } from './components/ParticipantPortal';
import { EventGate } from './components/EventGate';
import { PrintQueuePanel } from './components/PrintQueuePanel';
import { ScanPrintDesk } from './components/ScanPrintDesk';
import { ParticipantTable, type ParticipantFilter } from './components/ParticipantTable';
import { TemplateEditor } from './components/TemplateEditor';
import { TeamAndImportPanel } from './components/TeamAndImportPanel';
import { ConfirmModal } from './components/ConfirmModal';
import { BarcodeCardModal, PrintableCardsSheet } from './components/BarcodeCardModal';

const STORAGE_LAST_EVENT = 'sertifikat_lomba_last_event';
const STORAGE_OFFICER_SESSION = 'sertifikat_in_officer_session';

const CLOSED_CONFIRM: ConfirmDialogState = {
  isOpen: false,
  title: '',
  description: '',
  confirmLabel: 'Konfirmasi',
  onConfirm: () => {},
};

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof QrCode; adminOnly?: boolean }> = [
  { id: 'queue', label: 'Antrian Cetak', icon: ListOrdered },
  { id: 'scan', label: 'Scan & Cetak', icon: QrCode },
  { id: 'participants', label: 'Data & Laporan', icon: Users },
  { id: 'template', label: 'Template', icon: LayoutTemplate },
  { id: 'officers', label: 'Akun Panitia', icon: KeyRound, adminOnly: true },
  { id: 'settings', label: 'Pengaturan & QR', icon: Settings, adminOnly: true },
];

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
          <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center">
            <h1 className="text-lg font-bold text-slate-900">Terjadi Kendala Aplikasi</h1>
            <p className="mt-2 text-xs text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#1E3A5F] px-4 text-xs font-semibold text-white"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getInitialEventFromUrl(): string {
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('event');
    if (fromQuery) return sanitizeEventSlug(fromQuery);
    return localStorage.getItem(STORAGE_LAST_EVENT) || '';
  } catch {
    return '';
  }
}

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (code === 'auth/popup-blocked') {
    return 'Jendela login Google diblokir browser. Izinkan pop-up atau buka aplikasi di tab baru.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Jendela login ditutup sebelum selesai. Klik masuk kembali.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain aplikasi belum diizinkan pada Firebase Authentication (Authorized Domains).';
  }
  return err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
}

function isInitialPortalMode(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('portal') === '1';
  } catch {
    return false;
  }
}

function MainApp() {
  // Public participant portal toggle (no login required)
  const [portalMode, setPortalMode] = useState<boolean>(() => isInitialPortalMode());
  const [portalInitialCode, setPortalInitialCode] = useState<string>('');
  const [portalAutoCamera, setPortalAutoCamera] = useState<boolean>(false);

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Public global active event pointer & live customizable Peserta QR
  const [defaultEventId, setDefaultEventId] = useState<string>(() => getInitialEventFromUrl());
  const [defaultEventTitle, setDefaultEventTitle] = useState<string>('');
  const [portalQrCode, setPortalQrCode] = useState<string>('');
  const [portalQrLabel, setPortalQrLabel] = useState<string>('');

  // Event & Membership gate
  const [ownedEvents, setOwnedEvents] = useState<EventDoc[]>([]);
  const [activeEvent, setActiveEvent] = useState<EventDoc | null>(null);
  const [currentMember, setCurrentMember] = useState<MemberDoc | null>(null);
  const [pendingMember, setPendingMember] = useState<MemberDoc | null>(null);
  const [pendingEventId, setPendingEventId] = useState<string>(() => getInitialEventFromUrl());
  const [pendingEventTitle, setPendingEventTitle] = useState<string | null>(null);
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  // Workspace state
  const [activeTab, setActiveTab] = useState<AppTab>('queue');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Live print queue & downloaded count
  const [queueItems, setQueueItems] = useState<PrintQueueItem[]>([]);
  const [downloadedCount, setDownloadedCount] = useState(0);
  const [isLoadingQueueStats, setIsLoadingQueueStats] = useState(false);

  // Certificate config & synced template assets
  const [certConfig, setCertConfig] = useState<CertificateConfig>(DEFAULT_CERT_CONFIG);

  // Scan desk state
  const [activeParticipant, setActiveParticipant] = useState<Participant | null>(null);
  const [recentHistory, setRecentHistory] = useState<
    Array<{ participant: Participant; time: string; action: string }>
  >([]);

  // Paginated participant table state (50 rows/page for 10,000+ scale)
  const [tableItems, setTableItems] = useState<Participant[]>([]);
  const [tableFilter, setTableFilter] = useState<ParticipantFilter>('all');
  const [tablePage, setTablePage] = useState(1);
  const [cursorStack, setCursorStack] = useState<Array<QueryDocumentSnapshot | null>>([null]);
  const [lastCursor, setLastCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMorePages, setHasMorePages] = useState(false);
  const [isLoadingTable, setIsLoadingTable] = useState(false);
  const [isSearchActive, setIsSearchActive] = useState(false);

  // Admin-managed officers (non-Gmail) & export
  const [officers, setOfficers] = useState<OfficerDoc[]>([]);
  const [isLoadingOfficers, setIsLoadingOfficers] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [bootstrappingAdmin, setBootstrappingAdmin] = useState(false);

  // Modals & printing
  const [confirmState, setConfirmState] = useState<ConfirmDialogState>(CLOSED_CONFIRM);
  const [barcodeModalParticipants, setBarcodeModalParticipants] = useState<Participant[] | null>(
    null
  );
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);

  // Auto-dismiss transient banner
  useEffect(() => {
    if (!statusBanner) return;
    const t = setTimeout(() => setStatusBanner(null), 4500);
    return () => clearTimeout(t);
  }, [statusBanner]);

  // Load event settings & template images once on event activation
  const loadEventTemplateAssets = useCallback(async (eventId: string) => {
    const [settings, bg, logo, sig1, sig2] = await Promise.all([
      loadCertificateSettings(eventId).catch(() => null),
      loadTemplateAsset(eventId, 'templateBg').catch(() => null),
      loadTemplateAsset(eventId, 'logo').catch(() => null),
      loadTemplateAsset(eventId, 'signature1').catch(() => null),
      loadTemplateAsset(eventId, 'signature2').catch(() => null),
    ]);
    setCertConfig((prev) => ({
      ...prev,
      ...(settings || {}),
      customBgDataUrl: bg,
      logoDataUrl: logo,
      signature1DataUrl: sig1,
      signature2DataUrl: sig2,
      hasCustomBg: Boolean(bg || settings?.hasCustomBg),
    }));
  }, []);

  const openEventWorkspace = useCallback(
    async (eventId: string, signedInUser: User) => {
      setGateBusy(true);
      setGateError(null);
      try {
        const ev = await getEventDoc(eventId);
        if (!ev) {
          setGateError(`Acara "${eventId}" tidak ditemukan. Periksa kembali Kode Acara.`);
          return;
        }
        const member = await getMemberDoc(eventId, signedInUser.uid);
        const isSuperOrOwner =
          isBootstrappedAdminEmail(signedInUser.email) || ev.ownerId === signedInUser.uid;

        if (member && member.active) {
          setCurrentMember(member);
          setActiveEvent(ev);
          setPendingMember(null);
        } else if (isSuperOrOwner) {
          // Ensure owner/superadmin always has an active profile object in memory
          const adminMember: MemberDoc = member || {
            uid: signedInUser.uid,
            officerId: 'ADMIN01',
            displayName: signedInUser.displayName || signedInUser.email?.split('@')[0] || 'Admin',
            email: signedInUser.email || '',
            role: 'admin',
            active: true,
            createdAt: null,
            updatedAt: null,
          };
          setCurrentMember(adminMember);
          setActiveEvent(ev);
          setPendingMember(null);
        } else if (member && !member.active) {
          setPendingMember(member);
          setPendingEventId(eventId);
          setPendingEventTitle(ev.title);
          return;
        } else {
          setPendingEventId(eventId);
          setPendingEventTitle(ev.title);
          setGateError('Isi ID Panitia dan Nama Petugas lalu klik Masuk / Minta Akses Acara.');
          return;
        }

        if (isSuperOrOwner && ev.totalParticipants === 0) {
          const seedFlag = `sertifikat_in_seeded_demo_${eventId}`;
          let alreadySeeded = false;
          try {
            alreadySeeded = localStorage.getItem(seedFlag) === '1';
          } catch {
            alreadySeeded = true;
          }
          if (!alreadySeeded) {
            try {
              await seedDemoParticipants(eventId);
              localStorage.setItem(seedFlag, '1');
              const refreshedEv = await getEventDoc(eventId);
              if (refreshedEv) setActiveEvent(refreshedEv);
              setStatusBanner(
                '2 peserta contoh (PST001 Budi Santoso & PST002 Siti Rahmawati) otomatis ditambahkan untuk uji coba.'
              );
            } catch {
              // non-fatal; Admin can also add via button in Data & Laporan
            }
          }
        }

        try {
          localStorage.setItem(STORAGE_LAST_EVENT, eventId);
        } catch {
          // ignore
        }
        await loadEventTemplateAssets(eventId);
      } catch (err) {
        setGateError(err instanceof Error ? err.message : 'Gagal membuka acara.');
      } finally {
        setGateBusy(false);
      }
    },
    [loadEventTemplateAssets]
  );

  // Live real-time listener on global app config (/config/app) so EVERY laptop/tablet updates QR & default event instantly
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('event');
    const urlSlug = fromUrl ? sanitizeEventSlug(fromUrl) : '';
    if (urlSlug) {
      setDefaultEventId(urlSlug);
      setPendingEventId(urlSlug);
    }
    const unsub = subscribeAppConfig((cfg) => {
      if (!cfg) return;
      if (!urlSlug && cfg.defaultEventId) {
        setDefaultEventId(cfg.defaultEventId);
        setPendingEventId(cfg.defaultEventId);
      }
      setDefaultEventTitle(cfg.defaultEventTitle || '');
      setPortalQrCode(cfg.portalQrCode || '');
      setPortalQrLabel(cfg.portalQrLabel || '');
    });
    return unsub;
  }, []);

  // Firebase Auth listener + non-Gmail officer session restore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (signedInUser) => {
      setUser(signedInUser);
      setAuthReady(true);
      if (signedInUser) {
        try {
          localStorage.removeItem(STORAGE_OFFICER_SESSION);
        } catch {
          // ignore
        }
        void (async () => {
          setBootstrappingAdmin(true);
          setGateError(null);
          try {
            const events = await listOwnedEvents(signedInUser);
            setOwnedEvents(events);
            const fromUrl = new URLSearchParams(window.location.search).get('event');
            const cachedSlug = localStorage.getItem(STORAGE_LAST_EVENT) || '';
            let initialSlug = fromUrl
              ? sanitizeEventSlug(fromUrl)
              : cachedSlug || (events[0]?.eventId || '');

            if (initialSlug && !fromUrl) {
              const checkEv = await getEventDoc(initialSlug);
              if (!checkEv) {
                initialSlug = events[0]?.eventId || '';
              }
            }

            // Auto-create starter event for bootstrapped Admin on very first login so ALL Admin menus open immediately
            if (!initialSlug && isBootstrappedAdminEmail(signedInUser.email)) {
              const starterSlug = 'acara-utama';
              const existingStarter = await getEventDoc(starterSlug);
              const ev = existingStarter
                ? existingStarter
                : await createEventWithOwner(starterSlug, 'Acara Sertifikat Utama', signedInUser, 'ADMIN01');
              setOwnedEvents([ev]);
              initialSlug = ev.eventId;
              setDefaultEventId(ev.eventId);
              setDefaultEventTitle(ev.title);
            }

            if (initialSlug) {
              await openEventWorkspace(initialSlug, signedInUser);
            }
          } catch (err) {
            setGateError(
              err instanceof Error
                ? 'Akun ini belum memiliki izin Admin pada database. Pastikan email akun terdaftar sebagai Admin.'
                : 'Gagal memuat data acara.'
            );
          } finally {
            setBootstrappingAdmin(false);
          }
        })();
      } else {
        // Check if this laptop has a saved non-Gmail Panitia session (zero PIN stored!)
        try {
          const raw = localStorage.getItem(STORAGE_OFFICER_SESSION);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              eventId?: string;
              officerId?: string;
              displayName?: string;
            };
            if (parsed.eventId && parsed.officerId) {
              void (async () => {
                const ev = await getEventDoc(parsed.eventId!);
                if (ev) {
                  setActiveEvent(ev);
                  setCurrentMember({
                    uid: `officer:${parsed.officerId}`,
                    officerId: parsed.officerId!,
                    displayName: parsed.displayName || parsed.officerId!,
                    email: '',
                    role: 'panitia',
                    active: true,
                    createdAt: null,
                    updatedAt: null,
                  });
                  await loadEventTemplateAssets(ev.eventId);
                } else {
                  localStorage.removeItem(STORAGE_OFFICER_SESSION);
                }
              })();
              return;
            }
          }
        } catch {
          // ignore corrupt session
        }
        setActiveEvent(null);
        setCurrentMember(null);
        setPendingMember(null);
        setOwnedEvents([]);
      }
    });
    return unsub;
  }, [openEventWorkspace, loadEventTemplateAssets]);

  // Real-time lightweight listener on 1 single event doc (totalParticipants & printedCount)
  useEffect(() => {
    if (!activeEvent?.eventId) return;
    const unsub = subscribeEvent(activeEvent.eventId, (updated) => {
      if (updated) setActiveEvent(updated);
    });
    return unsub;
  }, [activeEvent?.eventId]);

  // Real-time waiting Print Queue listener (only active waiting tickets!)
  useEffect(() => {
    if (!activeEvent?.eventId || !currentMember) {
      setQueueItems([]);
      return;
    }
    const unsub = subscribePrintQueueWaiting(
      activeEvent.eventId,
      (list) => setQueueItems(list),
      () => {}
    );
    return unsub;
  }, [activeEvent?.eventId, currentMember]);

  const refreshDownloadedStats = useCallback(async (eventId: string) => {
    setIsLoadingQueueStats(true);
    try {
      const count = await fetchDownloadedCount(eventId);
      setDownloadedCount(count);
    } finally {
      setIsLoadingQueueStats(false);
    }
  }, []);

  useEffect(() => {
    if (!activeEvent?.eventId || !currentMember) return;
    if (activeTab === 'queue' || activeTab === 'participants') {
      void refreshDownloadedStats(activeEvent.eventId);
    }
  }, [activeEvent?.eventId, currentMember, activeTab, refreshDownloadedStats]);

  // Load paginated participants when viewing Data Peserta tab
  const loadPage = useCallback(
    async (
      eventId: string,
      filter: ParticipantFilter,
      cursor: QueryDocumentSnapshot | null,
      pageNum: number
    ) => {
      setIsLoadingTable(true);
      setIsSearchActive(false);
      try {
        const res = await fetchParticipantsPage(eventId, { filter, pageSize: 50, cursor });
        setTableItems(res.items);
        setLastCursor(res.lastCursor);
        setHasMorePages(res.hasMore);
        setTablePage(pageNum);
      } catch (err) {
        setStatusBanner(err instanceof Error ? err.message : 'Gagal memuat daftar peserta.');
      } finally {
        setIsLoadingTable(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeEvent?.eventId || activeTab !== 'participants') return;
    setCursorStack([null]);
    void loadPage(activeEvent.eventId, tableFilter, null, 1);
  }, [activeEvent?.eventId, activeTab, tableFilter, loadPage]);

  const refreshOfficers = useCallback(async () => {
    if (!activeEvent?.eventId || currentMember?.role !== 'admin') return;
    setIsLoadingOfficers(true);
    try {
      const list = await listOfficers(activeEvent.eventId);
      setOfficers(list);
    } finally {
      setIsLoadingOfficers(false);
    }
  }, [activeEvent?.eventId, currentMember?.role]);

  useEffect(() => {
    if (activeTab === 'officers' && currentMember?.role === 'admin' && activeEvent?.eventId) {
      void refreshOfficers();
    }
  }, [activeTab, currentMember?.role, activeEvent?.eventId, refreshOfficers]);

  const handleExportCsv = useCallback(async () => {
    if (!activeEvent?.eventId) return;
    setIsExporting(true);
    try {
      const csv = await exportParticipantsCsv(activeEvent.eventId);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Rekap_Sertifikat_${activeEvent.eventId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusBanner('Rekap CSV berhasil diunduh dan siap dibuka di Excel / Google Sheets.');
    } finally {
      setIsExporting(false);
    }
  }, [activeEvent?.eventId]);

  // Auth actions
  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLoginAdminPassword = async (username: string, password: string) => {
    setAuthNotice(null);
    try {
      await signInWithAdminPassword(username, password);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'Fitur login ID & Password belum diaktifkan di Firebase Console. Buka project gen-lang-client-0931584066 → Authentication → Sign-in method → aktifkan Email/Password.'
        );
      }
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password'
      ) {
        throw new Error(
          'ID Admin atau Password belum cocok. Pastikan akun pacegondes@sertifikat.in sudah dibuat di Firebase Console → Authentication → Users.'
        );
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('Terlalu banyak percobaan login. Tunggu sebentar lalu coba lagi.');
      }
      throw new Error(err instanceof Error ? err.message : 'Gagal masuk sebagai Admin.');
    }
  };

  const handleLoginOfficer = async (eventId: string, officerId: string, pin: string) => {
    const ev = await getEventDoc(eventId);
    if (!ev) {
      throw new Error(`Acara "${eventId}" tidak ditemukan.`);
    }
    const officerMember = await loginOfficerWithPin(ev.eventId, officerId, pin);
    try {
      localStorage.setItem(
        STORAGE_OFFICER_SESSION,
        JSON.stringify({
          eventId: ev.eventId,
          officerId: officerMember.officerId,
          displayName: officerMember.displayName,
        })
      );
      localStorage.setItem(STORAGE_LAST_EVENT, ev.eventId);
    } catch {
      // ignore
    }
    setActiveEvent(ev);
    setCurrentMember(officerMember);
    setActiveTab('queue');
    await loadEventTemplateAssets(ev.eventId);
  };

  const handleSignOut = async () => {
    try {
      localStorage.removeItem(STORAGE_OFFICER_SESSION);
    } catch {
      // ignore
    }
    if (auth.currentUser) {
      await signOutUser();
    }
    setActiveEvent(null);
    setCurrentMember(null);
    setPendingMember(null);
    setTableItems([]);
    setActiveParticipant(null);
    setRecentHistory([]);
  };

  // Event gate actions
  const handleCreateEvent = async (slug: string, title: string, officerId: string) => {
    if (!user) return;
    setGateBusy(true);
    setGateError(null);
    try {
      const ev = await createEventWithOwner(slug, title, user, officerId);
      setOwnedEvents((prev) => [ev, ...prev]);
      await openEventWorkspace(ev.eventId, user);
      setActiveTab('settings');
      setStatusBanner(`Acara "${ev.title}" siap digunakan. Impor CSV peserta atau unggah template.`);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Gagal membuat acara.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleRequestJoin = async (slug: string, officerId: string, displayName: string) => {
    if (!user) return;
    setGateBusy(true);
    setGateError(null);
    try {
      const ev = await getEventDoc(slug);
      if (!ev) {
        setGateError(`Acara "${slug}" tidak ditemukan.`);
        return;
      }
      const existing = await getMemberDoc(slug, user.uid);
      if (existing?.active || isBootstrappedAdminEmail(user.email) || ev.ownerId === user.uid) {
        await openEventWorkspace(slug, user);
        return;
      }
      if (existing && !existing.active) {
        setPendingMember(existing);
        setPendingEventId(slug);
        setPendingEventTitle(ev.title);
        return;
      }
      const created = await requestJoinEvent(slug, officerId, displayName, user);
      setPendingMember(created);
      setPendingEventId(slug);
      setPendingEventTitle(ev.title);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Gagal meminta akses acara.');
    } finally {
      setGateBusy(false);
    }
  };

  // Printing helper
  const triggerPrint = useCallback((payload: PrintPayload) => {
    setPrintPayload(payload);
    document.body.classList.add('printing-active');
    if (payload.type === 'certificate') {
      document.body.classList.add('printing-certificate');
      document.body.classList.remove('printing-cards');
    } else {
      document.body.classList.add('printing-cards');
      document.body.classList.remove('printing-certificate');
    }
    const cleanup = () => {
      document.body.classList.remove('printing-active', 'printing-certificate', 'printing-cards');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 320);
  }, []);

  const executeMarkPrinted = async (participant: Participant) => {
    if (!activeEvent || !currentMember) return;
    const updated = await markParticipantPrinted(activeEvent.eventId, participant, currentMember);
    setActiveParticipant(updated);
    setTableItems((prev) =>
      prev.map((item) => (item.barcodeKey === updated.barcodeKey ? updated : item))
    );
    setRecentHistory((prev) => [
      {
        participant: updated,
        time: formatIndonesianTimestamp(new Date()).split(' ')[1] || '',
        action: 'Dicetak',
      },
      ...prev.slice(0, 14),
    ]);
    setStatusBanner(`"${updated.name}" tercatat sudah dicetak oleh ${currentMember.officerId}.`);
  };

  const requestMarkPrinted = useCallback(
    (participant: Participant) => {
      if (!activeEvent || !currentMember) return;
      setConfirmState({
        isOpen: true,
        title: participant.isPrinted ? 'Catat Cetak Ulang?' : 'Catat Sudah Dicetak?',
        description: `Simpan catatan cetak sertifikat untuk peserta ini ke database cloud.`,
        details: [
          `Peserta: ${participant.name} (${participant.barcode})`,
          `Petugas: ${currentMember.officerId} (${currentMember.displayName})`,
          participant.isPrinted
            ? `Jumlah cetak akan bertambah menjadi ${participant.printCount + 1}x`
            : 'Status berubah menjadi Sudah Dicetak',
        ],
        confirmLabel: 'Simpan Catatan',
        tone: 'primary',
        onConfirm: () => executeMarkPrinted(participant),
      });
    },
    [activeEvent, currentMember] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handlePrintCertificate = useCallback(
    (dataUrl: string, participant: Participant) => {
      triggerPrint({ type: 'certificate', dataUrl, participantName: participant.name });
      setTimeout(() => requestMarkPrinted(participant), 900);
    },
    [triggerPrint, requestMarkPrinted]
  );

  // Public Portal Peserta renders immediately without requiring login
  if (portalMode) {
    return (
      <ParticipantPortal
        initialEventId={pendingEventId || defaultEventId}
        initialCode={portalInitialCode}
        autoStartCamera={portalAutoCamera}
        portalQrLabel={portalQrLabel}
        onGoToCommitteeLogin={() => {
          setPortalInitialCode('');
          setPortalAutoCamera(false);
          setPortalMode(false);
        }}
      />
    );
  }

  // Loading & auth gates
  if (!authReady || (user && bootstrappingAdmin && !activeEvent)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-slate-600">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
          {bootstrappingAdmin ? 'Menyiapkan menu Admin…' : 'Memeriksa sesi…'}
        </div>
      </div>
    );
  }

  // Neither Google Admin nor non-Gmail Officer is logged in → show clean Sertifikat.in screen
  if (!user && !(activeEvent && currentMember)) {
    return (
      <AuthLanding
        defaultEventId={defaultEventId}
        defaultEventTitle={defaultEventTitle}
        portalQrCode={portalQrCode}
        portalQrLabel={portalQrLabel}
        onSignInAdmin={handleSignIn}
        onLoginAdminPassword={handleLoginAdminPassword}
        onLoginOfficer={handleLoginOfficer}
        onOpenPortal={(opts) => {
          if (opts?.eventId) setPendingEventId(sanitizeEventSlug(opts.eventId));
          setPortalInitialCode(opts?.code || '');
          setPortalAutoCamera(Boolean(opts?.autoCamera));
          setPortalMode(true);
        }}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  if (user && (!activeEvent || !currentMember)) {
    return (
      <EventGate
        user={user}
        ownedEvents={ownedEvents}
        initialEventId={pendingEventId || defaultEventId}
        pendingMember={pendingMember}
        pendingEventTitle={pendingEventTitle}
        isBusy={gateBusy}
        error={gateError}
        onSelectEvent={(slug) => openEventWorkspace(slug, user)}
        onCreateEvent={handleCreateEvent}
        onRequestJoin={handleRequestJoin}
        onCheckPendingStatus={() => openEventWorkspace(pendingEventId, user)}
        onSignOut={handleSignOut}
      />
    );
  }

  if (!activeEvent || !currentMember) return null;

  const isAdmin = currentMember.role === 'admin';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const activeNavLabel = visibleNavItems.find((n) => n.id === activeTab)?.label || '';

  return (
    <>
      <div className="no-print flex min-h-screen bg-[#F8FAFC] text-slate-900">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="flex h-16 items-center border-b border-slate-200 px-5">
            <span className="font-serif text-xl font-bold tracking-tight text-[#1E3A5F] whitespace-nowrap">
              Sertifikat<span className="text-[#9A742B]">.in</span>
            </span>
          </div>

          <nav className="flex-1 space-y-1 p-3" aria-label="Menu utama">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'queue' && queueItems.length > 0 && (
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        active ? 'text-white/90' : 'text-[#1E3A5F]'
                      }`}
                    >
                      {queueItems.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-3 border-t border-slate-200 p-4">
            <div className="text-xs">
              <p className="truncate font-semibold text-slate-800">{activeEvent.title}</p>
              <p className="mt-0.5 text-slate-500 tabular-nums">
                {activeEvent.printedCount.toLocaleString('id-ID')} /{' '}
                {activeEvent.totalParticipants.toLocaleString('id-ID')} dicetak
              </p>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEvent(null);
                    setCurrentMember(null);
                  }}
                  className="mt-1.5 text-[11px] font-medium text-[#1E3A5F] hover:underline"
                >
                  Ganti acara
                </button>
              )}
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {currentMember.displayName}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500">
                  {currentMember.officerId} · {isAdmin ? 'Admin' : 'Panitia'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50/70 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-50 flex w-64 flex-col bg-white shadow-xl">
              <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
                <span className="font-serif text-xl font-bold tracking-tight text-[#1E3A5F]">
                  Sertifikat<span className="text-[#9A742B]">.in</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                  aria-label="Tutup menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        active ? 'bg-[#1E3A5F] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Keluar ({currentMember.officerId})
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main area */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate font-semibold text-slate-900">{activeNavLabel}</span>
                <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="hidden max-w-[240px] truncate text-xs text-slate-500 sm:inline">
                  {activeEvent.title}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void loadEventTemplateAssets(activeEvent.eventId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sinkron Template</span>
              </button>
              {activeTab !== 'scan' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('scan')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 text-xs font-semibold text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  Mulai Scan
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 sm:p-6">
            {statusBanner && (
              <div
                role="status"
                className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
              >
                <span>{statusBanner}</span>
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  className="text-emerald-700 hover:text-emerald-900"
                  aria-label="Tutup pemberitahuan"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {activeTab === 'queue' && (
              <PrintQueuePanel
                event={activeEvent}
                portalQrCode={portalQrCode}
                portalQrLabel={portalQrLabel}
                queueItems={queueItems}
                downloadedCount={downloadedCount}
                isLoading={isLoadingQueueStats}
                isAdmin={isAdmin}
                certConfig={certConfig}
                onRefreshStats={() => refreshDownloadedStats(activeEvent.eventId)}
                onLookupFullParticipant={(key) =>
                  lookupParticipantByBarcode(activeEvent.eventId, key)
                }
                onPrintQueuedCertificate={handlePrintCertificate}
                onRemoveFromQueue={(item) =>
                  setConfirmState({
                    isOpen: true,
                    title: 'Hapus dari Antrian Cetak?',
                    description: `Keluarkan "${item.name}" (${item.barcode}) dari daftar antrian menunggu cetak?`,
                    confirmLabel: 'Hapus Antrian',
                    tone: 'danger',
                    onConfirm: async () => {
                      await removePrintQueueTicket(activeEvent.eventId, item.barcodeKey);
                      setStatusBanner(`"${item.name}" dihapus dari antrian cetak.`);
                    },
                  })
                }
              />
            )}

            {activeTab === 'scan' && (
              <ScanPrintDesk
                certConfig={certConfig}
                activeParticipant={activeParticipant}
                onLookupBarcode={(code) => lookupParticipantByBarcode(activeEvent.eventId, code)}
                onSearchByName={(q) => searchParticipantsByName(activeEvent.eventId, q, 20)}
                onSetActiveParticipant={setActiveParticipant}
                onPrintCertificate={handlePrintCertificate}
                onRequestMarkPrinted={requestMarkPrinted}
                onOpenBarcodeCard={(p) => setBarcodeModalParticipants([p])}
                recentHistory={recentHistory}
              />
            )}

            {activeTab === 'participants' && (
              <ParticipantTable
                event={activeEvent}
                queueCount={queueItems.length}
                downloadedCount={downloadedCount}
                items={tableItems}
                filter={tableFilter}
                pageNumber={tablePage}
                hasMore={hasMorePages}
                isLoading={isLoadingTable}
                isAdmin={isAdmin}
                isSearchActive={isSearchActive}
                onChangeFilter={(f) => setTableFilter(f)}
                onNextPage={() => {
                  if (!lastCursor) return;
                  const nextStack = [...cursorStack, lastCursor];
                  setCursorStack(nextStack);
                  void loadPage(activeEvent.eventId, tableFilter, lastCursor, tablePage + 1);
                }}
                onPrevPage={() => {
                  if (tablePage <= 1) return;
                  const nextStack = cursorStack.slice(0, -1);
                  const prevCursor = nextStack[nextStack.length - 1] ?? null;
                  setCursorStack(nextStack.length ? nextStack : [null]);
                  void loadPage(activeEvent.eventId, tableFilter, prevCursor, tablePage - 1);
                }}
                onRefresh={() => {
                  setCursorStack([null]);
                  void loadPage(activeEvent.eventId, tableFilter, null, 1);
                }}
                onSearchServer={async (text) => {
                  setIsLoadingTable(true);
                  setIsSearchActive(true);
                  try {
                    const exact = await lookupParticipantByBarcode(activeEvent.eventId, text);
                    if (exact) {
                      setTableItems([exact]);
                    } else {
                      const matches = await searchParticipantsByName(activeEvent.eventId, text, 50);
                      setTableItems(matches);
                    }
                    setHasMorePages(false);
                    setTablePage(1);
                  } finally {
                    setIsLoadingTable(false);
                  }
                }}
                onClearSearch={() => {
                  setCursorStack([null]);
                  void loadPage(activeEvent.eventId, tableFilter, null, 1);
                }}
                onSelectForPrint={(p) => {
                  setActiveParticipant(p);
                  setActiveTab('scan');
                }}
                onOpenBarcodeCard={(list) => setBarcodeModalParticipants(list)}
                onRequestResetStatus={(p) =>
                  setConfirmState({
                    isOpen: true,
                    title: 'Reset Status Cetak?',
                    description: `Ubah status "${p.name}" menjadi Belum Dicetak?`,
                    confirmLabel: 'Reset Status',
                    tone: 'danger',
                    onConfirm: async () => {
                      await resetParticipantPrintStatus(activeEvent.eventId, p);
                      setStatusBanner(`Status "${p.name}" berhasil direset.`);
                      void loadPage(activeEvent.eventId, tableFilter, cursorStack[cursorStack.length - 1] ?? null, tablePage);
                    },
                  })
                }
                onRequestDelete={(p) =>
                  setConfirmState({
                    isOpen: true,
                    title: 'Hapus Peserta?',
                    description: `Hapus "${p.name}" (${p.barcode}) dari acara ini secara permanen?`,
                    confirmLabel: 'Hapus Peserta',
                    tone: 'danger',
                    onConfirm: async () => {
                      await deleteParticipantDoc(activeEvent.eventId, p);
                      setStatusBanner(`Peserta "${p.name}" dihapus.`);
                      void loadPage(activeEvent.eventId, tableFilter, cursorStack[cursorStack.length - 1] ?? null, tablePage);
                    },
                  })
                }
                onGoToImport={() => setActiveTab('settings')}
                onExportCsv={handleExportCsv}
                isExporting={isExporting}
                onSeedDemoParticipants={async () => {
                  try {
                    await seedDemoParticipants(activeEvent.eventId);
                    setCursorStack([null]);
                    await loadPage(activeEvent.eventId, tableFilter, null, 1);
                    setStatusBanner('2 peserta contoh (PST001–PST002) berhasil ditambahkan.');
                  } catch (err) {
                    setStatusBanner(
                      err instanceof Error ? err.message : 'Gagal membuat peserta contoh.'
                    );
                  }
                }}
              />
            )}

            {activeTab === 'template' && (
              <TemplateEditor
                config={certConfig}
                previewParticipant={activeParticipant || tableItems[0] || null}
                isAdmin={isAdmin}
                onChange={setCertConfig}
                onRequestSaveSettings={() =>
                  setConfirmState({
                    isOpen: true,
                    title: 'Simpan & Sinkronkan Pengaturan Template?',
                    description:
                      'Seluruh laptop panitia akan otomatis memakai desain, posisi nama, dan QR yang sama.',
                    confirmLabel: 'Simpan Sekarang',
                    tone: 'primary',
                    onConfirm: async () => {
                      await saveCertificateSettings(activeEvent.eventId, certConfig);
                      setStatusBanner('Pengaturan template sertifikat berhasil disinkronkan ke cloud.');
                    },
                  })
                }
                onUploadCloudAsset={async (assetId: TemplateAssetId, dataUrl: string) => {
                  await saveTemplateAsset(activeEvent.eventId, assetId, dataUrl);
                  if (assetId === 'templateBg') {
                    await saveCertificateSettings(activeEvent.eventId, {
                      ...certConfig,
                      theme: 'custom',
                      hasCustomBg: true,
                    });
                  }
                  setStatusBanner('Gambar template berhasil disimpan & disinkronkan ke semua laptop.');
                }}
                onDeleteCloudAsset={async (assetId: TemplateAssetId) => {
                  await deleteTemplateAsset(activeEvent.eventId, assetId);
                  setStatusBanner('Gambar template dihapus dari cloud.');
                }}
              />
            )}

            {(activeTab === 'officers' || activeTab === 'settings') && isAdmin && (
              <TeamAndImportPanel
                view={activeTab}
                event={activeEvent}
                defaultEventId={defaultEventId}
                portalQrCode={portalQrCode}
                portalQrLabel={portalQrLabel}
                currentMember={currentMember}
                officers={officers}
                isLoadingOfficers={isLoadingOfficers}
                onSetDefaultEvent={async () => {
                  await saveAppConfig(activeEvent.eventId, activeEvent.title, {
                    portalQrCode,
                    portalQrLabel,
                  });
                  setDefaultEventId(activeEvent.eventId);
                  setDefaultEventTitle(activeEvent.title);
                  setStatusBanner(
                    `Acara "${activeEvent.title}" ditetapkan sebagai acara aktif utama. Siapa pun yang membuka Sertifikat.in otomatis tersambung ke acara ini.`
                  );
                }}
                onRenameEvent={async (newTitle: string) => {
                  await updateEventTitle(activeEvent.eventId, newTitle);
                  if ((defaultEventId || activeEvent.eventId) === activeEvent.eventId) {
                    await saveAppConfig(activeEvent.eventId, newTitle, {
                      portalQrCode,
                      portalQrLabel,
                    });
                    setDefaultEventTitle(newTitle);
                  }
                  setStatusBanner(`Nama acara berhasil diperbarui menjadi "${newTitle}".`);
                }}
                onSavePortalQr={async (nextQrCode: string, nextQrLabel: string) => {
                  const targetEventId = defaultEventId || activeEvent.eventId;
                  const targetTitle = defaultEventTitle || activeEvent.title;
                  await saveAppConfig(targetEventId, targetTitle, {
                    portalQrCode: nextQrCode,
                    portalQrLabel: nextQrLabel,
                  });
                  setPortalQrCode(nextQrCode.trim());
                  setPortalQrLabel(nextQrLabel.trim());
                  setStatusBanner(
                    'Barcode / QR menu Peserta berhasil diperbarui secara live di semua perangkat.'
                  );
                }}
                onRefreshOfficers={refreshOfficers}
                onAddOfficer={async (input: CsvOfficerInput) => {
                  const created = await upsertOfficer(activeEvent.eventId, input);
                  await refreshOfficers();
                  setStatusBanner(`Akun panitia ${created.officerId} (${created.displayName}) siap digunakan.`);
                }}
                onImportOfficersCsv={async (rows: CsvOfficerInput[]) => {
                  const res = await importOfficersBatch(activeEvent.eventId, rows);
                  await refreshOfficers();
                  setStatusBanner(
                    `Berhasil mengimpor ${res.imported} akun panitia (${res.skipped} dilewati).`
                  );
                }}
                onToggleOfficer={(officer, active) =>
                  setConfirmState({
                    isOpen: true,
                    title: active
                      ? `Aktifkan Panitia ${officer.officerId}?`
                      : `Nonaktifkan Panitia ${officer.officerId}?`,
                    description: active
                      ? `${officer.displayName} dapat kembali login dengan ID & PIN.`
                      : `${officer.displayName} tidak dapat mencetak sertifikat selama dinonaktifkan.`,
                    confirmLabel: active ? 'Aktifkan' : 'Nonaktifkan',
                    tone: active ? 'primary' : 'danger',
                    onConfirm: async () => {
                      await toggleOfficerActive(activeEvent.eventId, officer, active);
                      await refreshOfficers();
                      setStatusBanner(`Status panitia ${officer.officerId} diperbarui.`);
                    },
                  })
                }
                onDeleteOfficer={(officer) =>
                  setConfirmState({
                    isOpen: true,
                    title: `Hapus Panitia ${officer.officerId}?`,
                    description: `Hapus akun panitia ${officer.displayName} secara permanen?`,
                    confirmLabel: 'Hapus',
                    tone: 'danger',
                    onConfirm: async () => {
                      await deleteOfficerAccount(activeEvent.eventId, officer);
                      await refreshOfficers();
                      setStatusBanner(`Akun panitia ${officer.officerId} dihapus.`);
                    },
                  })
                }
                onImportCsvRows={async (rows: CsvParticipantInput[], onProgress) => {
                  const res = await importParticipantsBatch(activeEvent.eventId, rows, onProgress);
                  setStatusBanner(
                    `Berhasil mengimpor ${res.imported.toLocaleString('id-ID')} peserta (${res.skipped} dilewati). Total peserta sekarang: ${res.totalParticipants.toLocaleString('id-ID')}.`
                  );
                }}
                onExportCsv={handleExportCsv}
                onRecountTotals={async () => {
                  const res = await recountEventTotals(activeEvent.eventId);
                  setDownloadedCount(res.downloadedCount);
                  setStatusBanner(
                    `Statistik diperbarui: ${res.printedCount.toLocaleString('id-ID')} dicetak, ${res.downloadedCount.toLocaleString('id-ID')} unduh PDF, ${res.printQueueCount.toLocaleString('id-ID')} antrian (dari ${res.totalParticipants.toLocaleString('id-ID')} peserta).`
                  );
                }}
                isExporting={isExporting}
              />
            )}
          </main>
        </div>
      </div>

      <ConfirmModal state={confirmState} onClose={() => setConfirmState(CLOSED_CONFIRM)} />

      <BarcodeCardModal
        participants={barcodeModalParticipants}
        eventName={certConfig.eventName}
        organizer={certConfig.organizer}
        onClose={() => setBarcodeModalParticipants(null)}
        onPrintCards={(list) => {
          triggerPrint({
            type: 'cards',
            participants: list,
            eventName: certConfig.eventName,
            organizer: certConfig.organizer,
          });
        }}
      />

      <div id="print-surface" aria-hidden="true">
        {printPayload?.type === 'certificate' && (
          <img
            src={printPayload.dataUrl}
            alt={`Sertifikat ${printPayload.participantName}`}
            className="cert-print-image"
          />
        )}
        {printPayload?.type === 'cards' && (
          <PrintableCardsSheet
            participants={printPayload.participants}
            eventName={printPayload.eventName}
            organizer={printPayload.organizer}
          />
        )}
      </div>
    </>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MainApp />
    </AppErrorBoundary>
  );
}
