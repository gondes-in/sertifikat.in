import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import Papa from 'papaparse';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  PASSWORD_ADMIN_EMAILS,
} from './firebase';
import type {
  AppConfigDoc,
  CertificateConfig,
  CsvOfficerInput,
  CsvParticipantInput,
  EventDoc,
  MemberDoc,
  OfficerDoc,
  Participant,
  PrintQueueItem,
  PrintQueueStatus,
  TemplateAssetId,
} from '../types';
import { DEFAULT_CERT_CONFIG } from './certificateRenderer';

export function formatIndonesianTimestamp(date: Date | null | undefined): string {
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function sanitizeId(raw: string, maxLen = 80): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned;
}

export function sanitizeEventSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function sanitizeOfficerId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '')
    .slice(0, 24);
}

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return lower === BOOTSTRAPPED_ADMIN_EMAIL || PASSWORD_ADMIN_EMAILS.includes(lower);
}

function toDate(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function mapAppConfigDoc(data: Record<string, unknown>): AppConfigDoc {
  return {
    defaultEventId: String(data.defaultEventId || ''),
    defaultEventTitle: String(data.defaultEventTitle || ''),
    portalQrCode: String(data.portalQrCode || ''),
    portalQrLabel: String(data.portalQrLabel || ''),
    updatedBy: String(data.updatedBy || ''),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapOfficerDoc(id: string, data: Record<string, unknown>): OfficerDoc {
  return {
    eventId: String(data.eventId || ''),
    officerId: String(data.officerId || id),
    displayName: String(data.displayName || id),
    role: 'panitia',
    active: Boolean(data.active),
    tokenHash: String(data.tokenHash || ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapEventDoc(id: string, data: Record<string, unknown>): EventDoc {
  return {
    eventId: id,
    title: String(data.title || id),
    ownerId: String(data.ownerId || ''),
    totalParticipants: Number(data.totalParticipants || 0),
    printedCount: Number(data.printedCount || 0),
    downloadedCount: Number(data.downloadedCount || 0),
    printQueueCount: Number(data.printQueueCount || 0),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapMemberDoc(id: string, data: Record<string, unknown>): MemberDoc {
  return {
    uid: String(data.uid || id),
    officerId: String(data.officerId || 'PAN01'),
    displayName: String(data.displayName || 'Panitia'),
    email: String(data.email || ''),
    role: data.role === 'admin' ? 'admin' : 'panitia',
    active: Boolean(data.active),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapParticipantDoc(id: string, data: Record<string, unknown>): Participant {
  const printedAtDate = toDate(data.printedAt);
  const downloadedAtDate = toDate(data.downloadedAt);
  const printQueuedAtDate = toDate(data.printQueuedAt);
  const officerId = String(data.printedByOfficerId || '');
  const officerName = String(data.printedByName || '');
  const rawQueueStatus = String(data.printQueueStatus || 'none');
  const printQueueStatus: PrintQueueStatus =
    rawQueueStatus === 'waiting' || rawQueueStatus === 'printed' ? rawQueueStatus : 'none';
  return {
    barcodeKey: id,
    eventId: String(data.eventId || ''),
    barcode: String(data.barcode || id),
    name: String(data.name || 'Tanpa Nama'),
    nameLower: String(data.nameLower || '').toLowerCase(),
    institution: String(data.institution || ''),
    category: String(data.category || ''),
    award: String(data.award || ''),
    certificateNumber: String(data.certificateNumber || ''),
    isPrinted: Boolean(data.isPrinted),
    printCount: Number(data.printCount || 0),
    printedAt: formatIndonesianTimestamp(printedAtDate),
    printedAtDate,
    printedByUid: String(data.printedByUid || ''),
    printedByOfficerId: officerId,
    printedByName: officerName,
    printedBy: officerId ? `${officerId}${officerName ? ` (${officerName})` : ''}` : officerName,
    isDownloaded: Boolean(data.isDownloaded),
    downloadCount: Number(data.downloadCount || 0),
    downloadedAt: formatIndonesianTimestamp(downloadedAtDate),
    downloadedAtDate,
    isInPrintQueue: Boolean(data.isInPrintQueue),
    printQueueStatus,
    printQueuedAt: formatIndonesianTimestamp(printQueuedAtDate),
    printQueuedAtDate,
  };
}

function mapPrintQueueDoc(id: string, data: Record<string, unknown>): PrintQueueItem {
  const requestedAtDate = toDate(data.requestedAt);
  const printedAtDate = toDate(data.printedAt);
  const officerId = String(data.printedByOfficerId || '');
  const officerName = String(data.printedByName || '');
  return {
    barcodeKey: id,
    eventId: String(data.eventId || ''),
    barcode: String(data.barcode || id),
    name: String(data.name || 'Tanpa Nama'),
    institution: String(data.institution || ''),
    category: String(data.category || ''),
    award: String(data.award || ''),
    certificateNumber: String(data.certificateNumber || ''),
    status: data.status === 'printed' ? 'printed' : 'waiting',
    requestedAt: formatIndonesianTimestamp(requestedAtDate),
    requestedAtDate,
    printedAt: formatIndonesianTimestamp(printedAtDate),
    printedByUid: String(data.printedByUid || ''),
    printedByOfficerId: officerId,
    printedByName: officerName,
    printedBy: officerId ? `${officerId}${officerName ? ` (${officerName})` : ''}` : officerName,
  };
}

function settingsPayloadFromConfig(config: CertificateConfig) {
  return {
    theme: config.theme,
    eventName: String(config.eventName || '').slice(0, 160),
    organizer: String(config.organizer || '').slice(0, 160),
    heading: String(config.heading || '').slice(0, 120),
    subtitle: String(config.subtitle || '').slice(0, 160),
    bodyPrefix: String(config.bodyPrefix || '').slice(0, 240),
    cityAndDate: String(config.cityAndDate || '').slice(0, 120),
    signatory1Name: String(config.signatory1Name || '').slice(0, 120),
    signatory1Title: String(config.signatory1Title || '').slice(0, 120),
    signatory2Name: String(config.signatory2Name || '').slice(0, 120),
    signatory2Title: String(config.signatory2Title || '').slice(0, 120),
    showQrCode: Boolean(config.showQrCode),
    showCertificateNumber: Boolean(config.showCertificateNumber),
    showInstitution: Boolean(config.showInstitution),
    showAward: Boolean(config.showAward),
    showBuiltinTextOnCustom: Boolean(config.showBuiltinTextOnCustom),
    nameY: Math.max(0, Math.min(100, Number(config.nameY) || 46)),
    nameFontSize: Math.max(20, Math.min(200, Number(config.nameFontSize) || 102)),
    nameColor: String(config.nameColor || '#0F172A').slice(0, 16),
    institutionY: Math.max(0, Math.min(100, Number(config.institutionY) || 54)),
    detailY: Math.max(0, Math.min(100, Number(config.detailY) || 63)),
    qrSize: Math.max(60, Math.min(400, Number(config.qrSize) || 170)),
    qrX: Math.max(0, Math.min(100, Number(config.qrX) || 10)),
    qrY: Math.max(0, Math.min(100, Number(config.qrY) || 82)),
    hasCustomBg: Boolean(config.hasCustomBg || config.customBgDataUrl),
    updatedAt: serverTimestamp(),
  };
}

// ---------- Events ----------

export async function listOwnedEvents(user: User): Promise<EventDoc[]> {
  const path = 'events';
  try {
    const q = isBootstrappedAdminEmail(user.email)
      ? query(collection(db, path), limit(25))
      : query(collection(db, path), where('ownerId', '==', user.uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapEventDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getEventDoc(eventId: string): Promise<EventDoc | null> {
  const path = `events/${eventId}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId));
    if (!snap.exists()) return null;
    return mapEventDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeEvent(
  eventId: string,
  onUpdate: (event: EventDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `events/${eventId}`;
  return onSnapshot(
    doc(db, 'events', eventId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
      } else {
        onUpdate(mapEventDoc(snap.id, snap.data() as Record<string, unknown>));
      }
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function createEventWithOwner(
  eventId: string,
  title: string,
  user: User,
  officerId = 'ADMIN01'
): Promise<EventDoc> {
  const slug = sanitizeEventSlug(eventId);
  if (!slug) throw new Error('Kode Acara tidak valid. Gunakan huruf, angka, dan tanda hubung.');

  const eventRef = doc(db, 'events', slug);
  const existing = await getDoc(eventRef);
  if (existing.exists()) {
    throw new Error(`Kode Acara "${slug}" sudah dipakai. Pilih kode lain.`);
  }

  const cleanOfficerId = sanitizeOfficerId(officerId) || 'ADMIN01';
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Admin').slice(0, 80);

  try {
    await setDoc(eventRef, {
      title: title.trim().slice(0, 120) || slug,
      ownerId: user.uid,
      totalParticipants: 0,
      printedCount: 0,
      downloadedCount: 0,
      printQueueCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${slug}`);
  }

  try {
    await setDoc(doc(db, 'events', slug, 'members', user.uid), {
      uid: user.uid,
      officerId: cleanOfficerId,
      displayName,
      email: (user.email || '').slice(0, 160),
      role: 'admin',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${slug}/members/${user.uid}`);
  }

  try {
    const initialConfig: CertificateConfig = {
      ...DEFAULT_CERT_CONFIG,
      eventName: title.trim().slice(0, 160) || DEFAULT_CERT_CONFIG.eventName,
    };
    await setDoc(
      doc(db, 'events', slug, 'settings', 'certificate'),
      settingsPayloadFromConfig(initialConfig)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${slug}/settings/certificate`);
  }

  // Auto-set default active competition on /config/app when bootstrapped admin creates the first event
  if (isBootstrappedAdminEmail(user.email)) {
    try {
      const cfg = await getAppConfig();
      if (!cfg?.defaultEventId) {
        await saveAppConfig(slug, title.trim().slice(0, 120) || slug);
      }
    } catch {
      // non-fatal
    }
  }

  return (await getEventDoc(slug))!;
}

export async function updateEventTitle(eventId: string, title: string): Promise<void> {
  const cleanTitle = title.trim().slice(0, 120);
  if (!cleanTitle) throw new Error('Nama acara tidak boleh kosong.');
  const path = `events/${eventId}`;
  try {
    await updateDoc(doc(db, 'events', eventId), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Global Auto-Connect App Config ----------

export async function getAppConfig(): Promise<AppConfigDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    if (!snap.exists()) return null;
    return mapAppConfigDoc(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function subscribeAppConfig(
  onUpdate: (cfg: AppConfigDoc | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'config', 'app'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapAppConfigDoc(snap.data() as Record<string, unknown>));
    },
    () => {
      onUpdate(null);
    }
  );
}

export async function saveAppConfig(
  defaultEventId: string,
  defaultEventTitle: string,
  options?: { portalQrCode?: string; portalQrLabel?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Hanya Admin utama yang bisa mengubah pengaturan aplikasi.');
  const slug = sanitizeEventSlug(defaultEventId);
  const path = 'config/app';
  const payload: Record<string, unknown> = {
    defaultEventId: slug,
    defaultEventTitle: defaultEventTitle.trim().slice(0, 120) || slug,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (options?.portalQrCode !== undefined) {
    payload.portalQrCode = options.portalQrCode.trim().slice(0, 80);
  }
  if (options?.portalQrLabel !== undefined) {
    payload.portalQrLabel = options.portalQrLabel.trim().slice(0, 120);
  }
  try {
    await setDoc(doc(db, 'config', 'app'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Admin-Managed Officer Accounts (No Gmail Required!) ----------

export async function hashOfficerPin(
  eventId: string,
  officerId: string,
  pin: string
): Promise<string> {
  const cleanEvent = sanitizeEventSlug(eventId);
  const cleanOfficer = sanitizeOfficerId(officerId);
  const cleanPin = pin.trim();
  const payload = `${cleanEvent}:${cleanOfficer}:${cleanPin}`;
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function listOfficers(eventId: string): Promise<OfficerDoc[]> {
  const path = `events/${eventId}/officers`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapOfficerDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.officerId.localeCompare(b.officerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertOfficer(eventId: string, input: CsvOfficerInput): Promise<OfficerDoc> {
  const cleanId = sanitizeOfficerId(input.officerId);
  if (cleanId.length < 2) {
    throw new Error('ID Panitia minimal 2 karakter (huruf/angka, contoh: PAN01).');
  }
  const cleanName = input.displayName.trim().slice(0, 80);
  if (!cleanName) throw new Error('Nama Panitia wajib diisi.');
  const cleanPin = input.pin.trim();
  if (cleanPin.length < 3) {
    throw new Error('PIN minimal 3 karakter.');
  }

  const active = input.active !== false;
  const newTokenHash = await hashOfficerPin(eventId, cleanId, cleanPin);
  const officerRef = doc(db, 'events', eventId, 'officers', cleanId);
  const existingSnap = await getDoc(officerRef);
  const oldData = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : null;
  const oldTokenHash = typeof oldData?.tokenHash === 'string' ? oldData.tokenHash : '';

  const batch = writeBatch(db);
  if (existingSnap.exists()) {
    batch.update(officerRef, {
      displayName: cleanName,
      active,
      tokenHash: newTokenHash,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(officerRef, {
      eventId,
      officerId: cleanId,
      displayName: cleanName,
      role: 'panitia',
      active,
      tokenHash: newTokenHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (oldTokenHash && oldTokenHash !== newTokenHash) {
    batch.delete(doc(db, 'events', eventId, 'officerLogins', oldTokenHash));
  }

  batch.set(doc(db, 'events', eventId, 'officerLogins', newTokenHash), {
    eventId,
    officerId: cleanId,
    displayName: cleanName,
    role: 'panitia',
    active,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/officers/${cleanId}`);
  }

  const fresh = await getDoc(officerRef);
  return mapOfficerDoc(fresh.id, fresh.data() as Record<string, unknown>);
}

export async function importOfficersBatch(
  eventId: string,
  rows: CsvOfficerInput[]
): Promise<{ imported: number; skipped: number }> {
  let imported = 0;
  let skipped = 0;
  for (const row of rows) {
    const id = sanitizeOfficerId(row.officerId);
    const name = row.displayName.trim();
    const pin = row.pin.trim();
    if (id.length < 2 || !name || pin.length < 3) {
      skipped++;
      continue;
    }
    await upsertOfficer(eventId, { ...row, officerId: id, displayName: name, pin });
    imported++;
  }
  return { imported, skipped };
}

export async function toggleOfficerActive(
  eventId: string,
  officer: OfficerDoc,
  active: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'events', eventId, 'officers', officer.officerId), {
    active,
    updatedAt: serverTimestamp(),
  });
  if (officer.tokenHash) {
    batch.update(doc(db, 'events', eventId, 'officerLogins', officer.tokenHash), {
      active,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}/officers/${officer.officerId}`);
  }
}

export async function deleteOfficerAccount(eventId: string, officer: OfficerDoc): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'events', eventId, 'officers', officer.officerId));
  if (officer.tokenHash) {
    batch.delete(doc(db, 'events', eventId, 'officerLogins', officer.tokenHash));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}/officers/${officer.officerId}`);
  }
}

/**
 * Login committee officer using ID Panitia + PIN (ZERO Gmail required!).
 */
export async function loginOfficerWithPin(
  eventId: string,
  rawOfficerId: string,
  rawPin: string
): Promise<MemberDoc> {
  const slug = sanitizeEventSlug(eventId);
  const cleanId = sanitizeOfficerId(rawOfficerId);
  const cleanPin = rawPin.trim();
  if (!slug) throw new Error('Kode Acara belum tersedia. Hubungi Admin utama.');
  if (cleanId.length < 2 || !cleanPin) {
    throw new Error('Isi ID Panitia dan PIN terlebih dahulu.');
  }

  const tokenHash = await hashOfficerPin(slug, cleanId, cleanPin);
  const snap = await getDoc(doc(db, 'events', slug, 'officerLogins', tokenHash));
  if (!snap.exists()) {
    throw new Error('ID Panitia atau PIN salah.');
  }
  const data = snap.data() as Record<string, unknown>;
  if (!data.active) {
    throw new Error(`Akun panitia ${cleanId} sedang dinonaktifkan oleh Admin.`);
  }

  return {
    uid: `officer:${cleanId}`,
    officerId: cleanId,
    displayName: String(data.displayName || cleanId),
    email: '',
    role: 'panitia',
    active: true,
    createdAt: null,
    updatedAt: toDate(data.updatedAt),
  };
}

// ---------- Google Members (Admin/Owner) ----------

export async function getMemberDoc(eventId: string, uid: string): Promise<MemberDoc | null> {
  const path = `events/${eventId}/members/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'members', uid));
    if (!snap.exists()) return null;
    return mapMemberDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function requestJoinEvent(
  eventId: string,
  officerId: string,
  displayName: string,
  user: User
): Promise<MemberDoc> {
  const path = `events/${eventId}/members/${user.uid}`;
  const cleanId = sanitizeOfficerId(officerId);
  if (cleanId.length < 2) {
    throw new Error('ID Panitia minimal 2 karakter (huruf/angka, contoh: PAN01).');
  }
  const cleanName = displayName.trim().slice(0, 80);
  if (!cleanName) throw new Error('Nama Panitia wajib diisi.');

  try {
    await setDoc(doc(db, 'events', eventId, 'members', user.uid), {
      uid: user.uid,
      officerId: cleanId,
      displayName: cleanName,
      email: (user.email || '').slice(0, 160),
      role: 'panitia',
      active: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return (await getMemberDoc(eventId, user.uid))!;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMembers(eventId: string): Promise<MemberDoc[]> {
  const path = `events/${eventId}/members`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapMemberDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.officerId.localeCompare(b.officerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateMemberDoc(
  eventId: string,
  memberUid: string,
  patch: Pick<MemberDoc, 'officerId' | 'displayName' | 'role' | 'active'>
): Promise<void> {
  const path = `events/${eventId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'events', eventId, 'members', memberUid), {
      officerId: sanitizeOfficerId(patch.officerId) || 'PAN01',
      displayName: patch.displayName.trim().slice(0, 80) || 'Panitia',
      role: patch.role,
      active: Boolean(patch.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMemberDoc(eventId: string, memberUid: string): Promise<void> {
  const path = `events/${eventId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- High-Scale Participants (10,000+ ready) ----------

/**
 * O(1) barcode lookup directly by Firestore document ID = 1 read unit & ~50ms latency.
 */
export async function lookupParticipantByBarcode(
  eventId: string,
  rawBarcode: string
): Promise<Participant | null> {
  const key = sanitizeId(rawBarcode, 80);
  if (!key) return null;
  const path = `events/${eventId}/participants/${key}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'participants', key));
    if (snap.exists()) {
      return mapParticipantDoc(snap.id, snap.data() as Record<string, unknown>);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function searchParticipantsByName(
  eventId: string,
  searchText: string,
  maxResults = 25
): Promise<Participant[]> {
  const lower = searchText.trim().toLowerCase();
  if (!lower) return [];
  const path = `events/${eventId}/participants`;
  try {
    const q = query(
      collection(db, path),
      where('eventId', '==', eventId),
      where('nameLower', '>=', lower),
      where('nameLower', '<=', lower + '\uf8ff'),
      orderBy('nameLower'),
      orderBy(documentId()),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapParticipantDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchParticipantsPage(
  eventId: string,
  options: {
    filter: 'all' | 'queue' | 'printed' | 'pending' | 'downloaded';
    pageSize?: number;
    cursor?: QueryDocumentSnapshot | null;
  }
): Promise<{
  items: Participant[];
  lastCursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const pageSize = options.pageSize ?? 50;
  const path = `events/${eventId}/participants`;
  try {
    const constraints = [where('eventId', '==', eventId)];
    if (options.filter === 'printed') {
      constraints.push(where('isPrinted', '==', true));
    } else if (options.filter === 'pending') {
      constraints.push(where('isPrinted', '==', false));
    } else if (options.filter === 'downloaded') {
      constraints.push(where('isDownloaded', '==', true));
    } else if (options.filter === 'queue') {
      constraints.push(where('printQueueStatus', '==', 'waiting'));
    }
    const q = options.cursor
      ? query(
          collection(db, path),
          ...constraints,
          orderBy('nameLower'),
          orderBy(documentId()),
          startAfter(options.cursor),
          limit(pageSize + 1)
        )
      : query(
          collection(db, path),
          ...constraints,
          orderBy('nameLower'),
          orderBy(documentId()),
          limit(pageSize + 1)
        );
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const slice = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: slice.map((d) => mapParticipantDoc(d.id, d.data() as Record<string, unknown>)),
      lastCursor: slice.length > 0 ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Atomic print record: updates participant doc, clears waiting queue ticket if present,
 * and increments event printedCount ONLY on first print.
 */
export async function markParticipantPrinted(
  eventId: string,
  participant: Participant,
  officer: { uid: string; officerId: string; displayName: string }
): Promise<Participant> {
  const uid = auth.currentUser?.uid || officer.uid;
  const batch = writeBatch(db);
  const pRef = doc(db, 'events', eventId, 'participants', participant.barcodeKey);
  const eRef = doc(db, 'events', eventId);
  const qRef = doc(db, 'events', eventId, 'printQueue', participant.barcodeKey);

  // Check if a print queue ticket exists before batching its status update
  let hasQueueDoc = false;
  try {
    const qSnap = await getDoc(qRef);
    hasQueueDoc = qSnap.exists();
  } catch {
    hasQueueDoc = false;
  }

  batch.update(pRef, {
    isPrinted: true,
    printCount: increment(1),
    printedAt: serverTimestamp(),
    printedByUid: uid,
    printedByOfficerId: officer.officerId.slice(0, 24),
    printedByName: officer.displayName.slice(0, 80),
    isInPrintQueue: false,
    printQueueStatus: hasQueueDoc ? 'printed' : 'none',
    updatedAt: serverTimestamp(),
  });

  if (hasQueueDoc) {
    batch.update(qRef, {
      status: 'printed',
      printedAt: serverTimestamp(),
      printedByUid: uid,
      printedByOfficerId: officer.officerId.slice(0, 24),
      printedByName: officer.displayName.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  }

  if (!participant.isPrinted) {
    batch.update(eRef, {
      printedCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/participants/${participant.barcodeKey}`);
  }

  return (await lookupParticipantByBarcode(eventId, participant.barcodeKey)) || participant;
}

/**
 * Public Participant Portal: strictly record PDF download (+1 only, immutable identity).
 */
export async function recordParticipantDownload(
  eventId: string,
  participant: Participant
): Promise<Participant> {
  const path = `events/${eventId}/participants/${participant.barcodeKey}`;
  try {
    await updateDoc(doc(db, 'events', eventId, 'participants', participant.barcodeKey), {
      isDownloaded: true,
      downloadCount: increment(1),
      downloadedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return (await lookupParticipantByBarcode(eventId, participant.barcodeKey)) || {
    ...participant,
    isDownloaded: true,
    downloadCount: participant.downloadCount + 1,
    downloadedAt: formatIndonesianTimestamp(new Date()),
  };
}

/**
 * Public Participant Portal: enqueue participant's certificate into the live committee Print Queue.
 */
export async function requestParticipantPrintQueue(
  eventId: string,
  participant: Participant
): Promise<PrintQueueItem> {
  const qRef = doc(db, 'events', eventId, 'printQueue', participant.barcodeKey);
  const pRef = doc(db, 'events', eventId, 'participants', participant.barcodeKey);

  let existingQueue: PrintQueueItem | null = null;
  try {
    const snap = await getDoc(qRef);
    if (snap.exists()) {
      existingQueue = mapPrintQueueDoc(snap.id, snap.data() as Record<string, unknown>);
    }
  } catch {
    existingQueue = null;
  }

  if (existingQueue && existingQueue.status === 'waiting') {
    return existingQueue;
  }

  const batch = writeBatch(db);
  if (!existingQueue) {
    batch.set(qRef, {
      eventId,
      barcodeKey: participant.barcodeKey,
      barcode: participant.barcode,
      name: participant.name,
      institution: participant.institution,
      category: participant.category,
      award: participant.award,
      certificateNumber: participant.certificateNumber,
      status: 'waiting',
      requestedAt: serverTimestamp(),
      printedAt: null,
      printedByUid: '',
      printedByOfficerId: '',
      printedByName: '',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(qRef, {
      status: 'waiting',
      requestedAt: serverTimestamp(),
      printedAt: null,
      printedByUid: '',
      printedByOfficerId: '',
      printedByName: '',
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(pRef, {
    isInPrintQueue: true,
    printQueueStatus: 'waiting',
    printQueuedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/printQueue/${participant.barcodeKey}`);
  }

  const fresh = await getDoc(qRef);
  return mapPrintQueueDoc(fresh.id, fresh.data() as Record<string, unknown>);
}

export function subscribeMyPrintTicket(
  eventId: string,
  barcodeKey: string,
  onUpdate: (ticket: PrintQueueItem | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'events', eventId, 'printQueue', barcodeKey),
    (snap) => {
      if (!snap.exists()) onUpdate(null);
      else onUpdate(mapPrintQueueDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    () => {
      // silent if ticket not created yet
    }
  );
}

export function subscribePrintQueueWaiting(
  eventId: string,
  onUpdate: (items: PrintQueueItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `events/${eventId}/printQueue`;
  const q = query(
    collection(db, path),
    where('eventId', '==', eventId),
    where('status', '==', 'waiting'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapPrintQueueDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (a.requestedAtDate?.getTime() || 0) - (b.requestedAtDate?.getTime() || 0));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function removePrintQueueTicket(
  eventId: string,
  barcodeKey: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'events', eventId, 'printQueue', barcodeKey));
  batch.update(doc(db, 'events', eventId, 'participants', barcodeKey), {
    isInPrintQueue: false,
    printQueueStatus: 'none',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}/printQueue/${barcodeKey}`);
  }
}

export async function resetParticipantPrintStatus(
  eventId: string,
  participant: Participant
): Promise<void> {
  const batch = writeBatch(db);
  const pRef = doc(db, 'events', eventId, 'participants', participant.barcodeKey);
  const eRef = doc(db, 'events', eventId);

  batch.update(pRef, {
    isPrinted: false,
    printedAt: null,
    printedByUid: '',
    printedByOfficerId: '',
    printedByName: '',
    isInPrintQueue: false,
    printQueueStatus: 'none',
    updatedAt: serverTimestamp(),
  });

  if (participant.isPrinted) {
    batch.update(eRef, {
      printedCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/participants/${participant.barcodeKey}`);
  }
}

export async function deleteParticipantDoc(
  eventId: string,
  participant: Participant
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'events', eventId, 'participants', participant.barcodeKey));
  const patch: Record<string, unknown> = {
    totalParticipants: increment(-1),
    updatedAt: serverTimestamp(),
  };
  if (participant.isPrinted) {
    patch.printedCount = increment(-1);
  }
  batch.update(doc(db, 'events', eventId), patch);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}/participants/${participant.barcodeKey}`);
  }
}

export async function recountEventTotals(eventId: string): Promise<{
  totalParticipants: number;
  printedCount: number;
  downloadedCount: number;
  printQueueCount: number;
}> {
  const colRef = collection(db, 'events', eventId, 'participants');
  const qColRef = collection(db, 'events', eventId, 'printQueue');
  try {
    const [totalSnap, printedSnap, downloadedSnap, queueSnap] = await Promise.all([
      getCountFromServer(query(colRef, where('eventId', '==', eventId))),
      getCountFromServer(query(colRef, where('eventId', '==', eventId), where('isPrinted', '==', true))),
      getCountFromServer(query(colRef, where('eventId', '==', eventId), where('isDownloaded', '==', true))),
      getCountFromServer(query(qColRef, where('eventId', '==', eventId), where('status', '==', 'waiting'))),
    ]);
    const totalParticipants = totalSnap.data().count;
    const printedCount = printedSnap.data().count;
    const downloadedCount = downloadedSnap.data().count;
    const printQueueCount = queueSnap.data().count;
    await updateDoc(doc(db, 'events', eventId), {
      totalParticipants,
      printedCount,
      downloadedCount,
      printQueueCount,
      updatedAt: serverTimestamp(),
    });
    return { totalParticipants, printedCount, downloadedCount, printQueueCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function fetchDownloadedCount(eventId: string): Promise<number> {
  try {
    const colRef = collection(db, 'events', eventId, 'participants');
    const snap = await getCountFromServer(
      query(colRef, where('eventId', '==', eventId), where('isDownloaded', '==', true))
    );
    return snap.data().count;
  } catch {
    return 0;
  }
}

/**
 * Bulk import up to 10,000+ rows in chunked writeBatches (400 docs each).
 */
export async function importParticipantsBatch(
  eventId: string,
  rows: CsvParticipantInput[],
  onProgress: (done: number, total: number) => void
): Promise<{ imported: number; skipped: number; totalParticipants: number; printedCount: number }> {
  const CHUNK_SIZE = 400;
  let imported = 0;
  let skipped = 0;

  // Deduplicate by sanitized barcodeKey within the uploaded file
  const uniqueMap = new Map<string, CsvParticipantInput>();
  for (const row of rows) {
    const key = sanitizeId(row.barcode, 80);
    const name = row.name.trim().slice(0, 160);
    if (!key || !name) {
      skipped++;
      continue;
    }
    uniqueMap.set(key, {
      barcode: row.barcode.trim().slice(0, 80),
      name,
      institution: row.institution.trim().slice(0, 160),
      category: row.category.trim().slice(0, 120),
      award: row.award.trim().slice(0, 120),
      certificateNumber: row.certificateNumber.trim().slice(0, 100),
    });
  }

  const entries = Array.from(uniqueMap.entries());
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const [key, item] of chunk) {
      const ref = doc(db, 'events', eventId, 'participants', key);
      batch.set(ref, {
        eventId,
        barcode: item.barcode,
        name: item.name,
        nameLower: item.name.toLowerCase(),
        institution: item.institution,
        category: item.category,
        award: item.award,
        certificateNumber: item.certificateNumber,
        isPrinted: false,
        printCount: 0,
        printedAt: null,
        printedByUid: '',
        printedByOfficerId: '',
        printedByName: '',
        isDownloaded: false,
        downloadCount: 0,
        downloadedAt: null,
        isInPrintQueue: false,
        printQueueStatus: 'none',
        printQueuedAt: null,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      imported += chunk.length;
      onProgress(imported, entries.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/participants`);
    }
  }

  const counts = await recountEventTotals(eventId);
  return { imported, skipped, ...counts };
}

/**
 * Adds 3 realistic sample participants (PST001-PST003) for quick testing.
 */
export async function seedDemoParticipants(eventId: string) {
  const sampleRows: CsvParticipantInput[] = [
    {
      barcode: 'PST001',
      name: 'Budi Santoso',
      institution: 'SMAN 1 Jakarta',
      category: 'Matematika',
      award: 'Juara 1',
      certificateNumber: '001/SERT/2026',
    },
    {
      barcode: 'PST002',
      name: 'Siti Rahmawati',
      institution: 'SMAN 3 Bandung',
      category: 'Fisika',
      award: 'Peserta Terbaik',
      certificateNumber: '002/SERT/2026',
    },
    {
      barcode: 'PST003',
      name: 'Ahmad Fauzi',
      institution: 'MAN 2 Yogyakarta',
      category: 'Informatika',
      award: 'Peserta',
      certificateNumber: '003/SERT/2026',
    },
  ];
  return importParticipantsBatch(eventId, sampleRows, () => {});
}

export async function exportParticipantsCsv(
  eventId: string,
  onProgress?: (count: number) => void
): Promise<string> {
  const BATCH = 500;
  let cursor: QueryDocumentSnapshot | null = null;
  const rows: Array<Record<string, string | number>> = [];

  while (true) {
    const page = await fetchParticipantsPage(eventId, {
      filter: 'all',
      pageSize: BATCH,
      cursor,
    });
    for (const p of page.items) {
      rows.push({
        Kode_Barcode: p.barcode,
        Nama_Peserta: p.name,
        Asal_Instansi: p.institution,
        Kategori_Lomba: p.category,
        Predikat: p.award,
        No_Sertifikat: p.certificateNumber,
        Status_Cetak: p.isPrinted ? 'Sudah Dicetak' : 'Belum Dicetak',
        Jumlah_Cetak: p.printCount,
        Waktu_Cetak: p.printedAt,
        Dicetak_Oleh: p.printedBy,
        Status_Unduh_PDF: p.isDownloaded ? 'Sudah Unduh' : 'Belum Unduh',
        Jumlah_Unduh: p.downloadCount,
        Waktu_Unduh: p.downloadedAt,
        Status_Antrian:
          p.printQueueStatus === 'waiting'
            ? 'Menunggu Antrian'
            : p.printQueueStatus === 'printed'
              ? 'Selesai Dicetak'
              : '-',
      });
    }
    onProgress?.(rows.length);
    if (!page.hasMore || !page.lastCursor) break;
    cursor = page.lastCursor;
  }

  const csv = Papa.unparse(rows);
  // Prepend UTF-8 BOM so Microsoft Excel & Google Sheets open Indonesian characters cleanly
  return '\uFEFF' + csv;
}

// ---------- Certificate Settings & Assets ----------

export async function loadCertificateSettings(
  eventId: string
): Promise<Partial<CertificateConfig> | null> {
  const path = `events/${eventId}/settings/certificate`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'settings', 'certificate'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      theme: (data.theme as CertificateConfig['theme']) || DEFAULT_CERT_CONFIG.theme,
      eventName: String(data.eventName ?? DEFAULT_CERT_CONFIG.eventName),
      organizer: String(data.organizer ?? DEFAULT_CERT_CONFIG.organizer),
      heading: String(data.heading ?? DEFAULT_CERT_CONFIG.heading),
      subtitle: String(data.subtitle ?? DEFAULT_CERT_CONFIG.subtitle),
      bodyPrefix: String(data.bodyPrefix ?? DEFAULT_CERT_CONFIG.bodyPrefix),
      cityAndDate: String(data.cityAndDate ?? DEFAULT_CERT_CONFIG.cityAndDate),
      signatory1Name: String(data.signatory1Name ?? DEFAULT_CERT_CONFIG.signatory1Name),
      signatory1Title: String(data.signatory1Title ?? DEFAULT_CERT_CONFIG.signatory1Title),
      signatory2Name: String(data.signatory2Name ?? DEFAULT_CERT_CONFIG.signatory2Name),
      signatory2Title: String(data.signatory2Title ?? DEFAULT_CERT_CONFIG.signatory2Title),
      showQrCode: Boolean(data.showQrCode),
      showCertificateNumber: Boolean(data.showCertificateNumber),
      showInstitution: Boolean(data.showInstitution),
      showAward: Boolean(data.showAward),
      showBuiltinTextOnCustom: Boolean(data.showBuiltinTextOnCustom),
      nameY: Number(data.nameY ?? DEFAULT_CERT_CONFIG.nameY),
      nameFontSize: Number(data.nameFontSize ?? DEFAULT_CERT_CONFIG.nameFontSize),
      nameColor: String(data.nameColor ?? DEFAULT_CERT_CONFIG.nameColor),
      institutionY: Number(data.institutionY ?? DEFAULT_CERT_CONFIG.institutionY),
      detailY: Number(data.detailY ?? DEFAULT_CERT_CONFIG.detailY),
      qrSize: Number(data.qrSize ?? DEFAULT_CERT_CONFIG.qrSize),
      qrX: Number(data.qrX ?? DEFAULT_CERT_CONFIG.qrX),
      qrY: Number(data.qrY ?? DEFAULT_CERT_CONFIG.qrY),
      hasCustomBg: Boolean(data.hasCustomBg),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCertificateSettings(
  eventId: string,
  config: CertificateConfig
): Promise<void> {
  const path = `events/${eventId}/settings/certificate`;
  try {
    await setDoc(doc(db, 'events', eventId, 'settings', 'certificate'), settingsPayloadFromConfig(config));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadTemplateAsset(
  eventId: string,
  assetId: TemplateAssetId
): Promise<string | null> {
  const path = `events/${eventId}/assets/${assetId}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'assets', assetId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return typeof data.dataUrl === 'string' ? data.dataUrl : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTemplateAsset(
  eventId: string,
  assetId: TemplateAssetId,
  dataUrl: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Anda belum masuk.');
  const path = `events/${eventId}/assets/${assetId}`;
  try {
    await setDoc(doc(db, 'events', eventId, 'assets', assetId), {
      dataUrl,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTemplateAsset(
  eventId: string,
  assetId: TemplateAssetId
): Promise<void> {
  const path = `events/${eventId}/assets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'assets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
