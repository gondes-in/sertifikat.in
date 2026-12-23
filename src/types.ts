export type AppTab = 'queue' | 'scan' | 'participants' | 'template' | 'officers' | 'settings';

export type PrintQueueStatus = 'none' | 'waiting' | 'printed';

export interface EventDoc {
  eventId: string;
  title: string;
  ownerId: string;
  totalParticipants: number;
  printedCount: number;
  downloadedCount: number;
  printQueueCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AppConfigDoc {
  defaultEventId: string;
  defaultEventTitle: string;
  portalQrCode?: string;
  portalQrLabel?: string;
  updatedBy: string;
  updatedAt: Date | null;
}

export interface OfficerDoc {
  eventId: string;
  officerId: string;
  displayName: string;
  role: 'panitia';
  active: boolean;
  tokenHash: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CsvOfficerInput {
  officerId: string;
  displayName: string;
  pin: string;
  active?: boolean;
}

export interface MemberDoc {
  uid: string;
  officerId: string;
  displayName: string;
  email: string;
  role: 'admin' | 'panitia';
  active: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface Participant {
  barcodeKey: string; // Firestore document ID
  eventId: string;
  barcode: string;
  name: string;
  nameLower: string;
  institution: string;
  category: string;
  award: string;
  certificateNumber: string;
  isPrinted: boolean;
  printCount: number;
  printedAt: string; // formatted Indonesian timestamp for UI
  printedAtDate: Date | null;
  printedByUid: string;
  printedByOfficerId: string;
  printedByName: string;
  printedBy: string; // display label e.g. "PAN01 (Budi)"
  isDownloaded: boolean;
  downloadCount: number;
  downloadedAt: string;
  downloadedAtDate: Date | null;
  isInPrintQueue: boolean;
  printQueueStatus: PrintQueueStatus;
  printQueuedAt: string;
  printQueuedAtDate: Date | null;
}

export interface PrintQueueItem {
  barcodeKey: string;
  eventId: string;
  barcode: string;
  name: string;
  institution: string;
  category: string;
  award: string;
  certificateNumber: string;
  status: 'waiting' | 'printed';
  requestedAt: string;
  requestedAtDate: Date | null;
  printedAt: string;
  printedByUid: string;
  printedByOfficerId: string;
  printedByName: string;
  printedBy: string;
}

export type CertificateThemeId = 'klasik' | 'modern' | 'akademik' | 'custom';

export interface CertificateConfig {
  theme: CertificateThemeId;
  eventName: string;
  organizer: string;
  heading: string;
  subtitle: string;
  bodyPrefix: string;
  cityAndDate: string;
  signatory1Name: string;
  signatory1Title: string;
  signatory2Name: string;
  signatory2Title: string;
  showQrCode: boolean;
  showCertificateNumber: boolean;
  showInstitution: boolean;
  showAward: boolean;
  showBuiltinTextOnCustom: boolean;
  customBgDataUrl: string | null;
  logoDataUrl: string | null;
  signature1DataUrl: string | null;
  signature2DataUrl: string | null;
  hasCustomBg: boolean;
  nameY: number;
  nameFontSize: number;
  nameColor: string;
  institutionY: number;
  detailY: number;
  qrSize: number;
  qrX: number;
  qrY: number;
}

export type TemplateAssetId = 'templateBg' | 'logo' | 'signature1' | 'signature2';

export interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
}

export type PrintPayload =
  | { type: 'certificate'; dataUrl: string; participantName: string }
  | { type: 'cards'; participants: Participant[]; eventName: string; organizer: string };

export interface CsvParticipantInput {
  barcode: string;
  name: string;
  institution: string;
  category: string;
  award: string;
  certificateNumber: string;
}
