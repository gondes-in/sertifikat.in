import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Clock,
  FolderPlus,
  Loader2,
  LogOut,
  Users,
} from 'lucide-react';
import type { EventDoc, MemberDoc } from '../types';
import { isBootstrappedAdminEmail, sanitizeEventSlug } from '../lib/firestoreService';

interface EventGateProps {
  user: User;
  ownedEvents: EventDoc[];
  initialEventId: string;
  pendingMember: MemberDoc | null;
  pendingEventTitle: string | null;
  isBusy: boolean;
  error: string | null;
  onSelectEvent: (eventId: string) => Promise<void>;
  onCreateEvent: (eventId: string, title: string, officerId: string) => Promise<void>;
  onRequestJoin: (eventId: string, officerId: string, displayName: string) => Promise<void>;
  onCheckPendingStatus: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const EventGate: React.FC<EventGateProps> = ({
  user,
  ownedEvents,
  initialEventId,
  pendingMember,
  pendingEventTitle,
  isBusy,
  error,
  onSelectEvent,
  onCreateEvent,
  onRequestJoin,
  onCheckPendingStatus,
  onSignOut,
}) => {
  const [joinEventId, setJoinEventId] = useState(initialEventId);
  const [officerId, setOfficerId] = useState('');
  const [officerName, setOfficerName] = useState(user.displayName || '');

  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [adminOfficerId, setAdminOfficerId] = useState('ADMIN01');

  const isSuperAdmin = isBootstrappedAdminEmail(user.email);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = sanitizeEventSlug(newSlug || newTitle);
    await onCreateEvent(slug, newTitle.trim(), adminOfficerId.trim().toUpperCase() || 'ADMIN01');
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    await onRequestJoin(
      sanitizeEventSlug(joinEventId),
      officerId.trim().toUpperCase(),
      officerName.trim()
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-serif text-lg font-bold tracking-tight text-[#1E3A5F]">
            Sertifikat<span className="text-[#9A742B]">.in</span>
          </span>
          <span className="text-xs font-medium text-slate-500">· Panitia</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="hidden text-slate-600 sm:inline">{user.email}</span>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Keluar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Waiting for admin approval */}
        {pendingMember && !pendingMember.active && (
          <section className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-white p-6 text-center">
            <Clock className="mx-auto h-9 w-9 text-amber-600" aria-hidden="true" />
            <h1 className="mt-3 text-lg font-bold text-slate-900">
              Menunggu Persetujuan Admin
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Permintaan akses Anda sebagai{' '}
              <span className="font-mono font-semibold text-slate-900">
                {pendingMember.officerId}
              </span>{' '}
              ({pendingMember.displayName}) untuk acara{' '}
              <strong>{pendingEventTitle || initialEventId}</strong> sudah terkirim. Minta Admin
              menekan tombol <strong>Setujui</strong> pada menu <strong>Tim &amp; Data CSV</strong>.
            </p>
            <button
              type="button"
              onClick={() => void onCheckPendingStatus()}
              disabled={isBusy}
              className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-5 text-sm font-semibold text-white hover:bg-[#162C49] disabled:opacity-60"
            >
              {isBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Cek Status Akses
            </button>
          </section>
        )}

        {/* Existing events for owner / bootstrapped admin */}
        {ownedEvents.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">Acara Anda</h2>
            <p className="mt-1 text-sm text-slate-600">
              Pilih acara untuk langsung membuka meja scan &amp; cetak sertifikat.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ownedEvents.map((ev) => (
                <button
                  key={ev.eventId}
                  type="button"
                  onClick={() => void onSelectEvent(ev.eventId)}
                  disabled={isBusy}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-[#1E3A5F] hover:bg-white disabled:opacity-60"
                >
                  <p className="font-mono text-[11px] font-medium text-[#9A742B]">{ev.eventId}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{ev.title}</p>
                  <p className="mt-2 text-xs text-slate-600 tabular-nums">
                    {ev.printedCount.toLocaleString('id-ID')} /{' '}
                    {ev.totalParticipants.toLocaleString('id-ID')} tercetak
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className={`grid grid-cols-1 gap-6 ${isSuperAdmin ? 'max-w-xl mx-auto' : 'lg:grid-cols-2'}`}>
          {/* Join existing event as committee officer (non-admin only) */}
          {!isSuperAdmin && (
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Masuk sebagai Petugas Panitia
              </h2>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Masukkan <strong>Kode Acara</strong> dari Admin beserta <strong>ID Panitia</strong>{' '}
              dan nama Anda.
            </p>

            <form onSubmit={(e) => void handleJoin(e)} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Kode Acara</label>
                <input
                  type="text"
                  value={joinEventId}
                  onChange={(e) => setJoinEventId(e.target.value)}
                  placeholder="Contoh: lomba-sains-2026"
                  required
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">ID Panitia</label>
                  <input
                    type="text"
                    value={officerId}
                    onChange={(e) => setOfficerId(e.target.value.toUpperCase())}
                    placeholder="Contoh: PAN01"
                    required
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm uppercase focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Nama Petugas</label>
                  <input
                    type="text"
                    value={officerName}
                    onChange={(e) => setOfficerName(e.target.value)}
                    placeholder="Nama lengkap"
                    required
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isBusy || !joinEventId.trim() || !officerId.trim() || !officerName.trim()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49] disabled:opacity-50"
              >
                {isBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Masuk / Minta Akses Acara
              </button>
            </form>
          </section>
          )}

          {/* Create new event */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <FolderPlus className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Buat Acara Lomba Baru</h2>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              {isSuperAdmin
                ? 'Sebagai pemilik utama, buat acara baru untuk mulai impor 10.000+ peserta dan mengunggah template sertifikat.'
                : 'Buat ruang acara terpisah sebagai Admin untuk mengelola peserta dan petugas panitia Anda sendiri.'}
            </p>

            <form onSubmit={(e) => void handleCreate(e)} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nama Acara Lomba</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (!newSlug) {
                      setNewSlug(sanitizeEventSlug(e.target.value));
                    }
                  }}
                  placeholder="Contoh: Olimpiade Nasional 2026"
                  required
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kode Acara (unik)
                  </label>
                  <input
                    type="text"
                    value={newSlug}
                    onChange={(e) => setNewSlug(sanitizeEventSlug(e.target.value))}
                    placeholder="olimpiade-2026"
                    required
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">ID Admin Anda</label>
                  <input
                    type="text"
                    value={adminOfficerId}
                    onChange={(e) => setAdminOfficerId(e.target.value.toUpperCase())}
                    placeholder="ADMIN01"
                    required
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm uppercase focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isBusy || !newTitle.trim() || !newSlug.trim()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
              >
                {isBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Buat Acara Baru
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
