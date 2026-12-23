# Security Specification — Cetak Sertifikat Lomba

## Data Invariants
1. Every document write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
2. Only the bootstrapped owner email (`leptop.b480@gmail.com`, verified) or an existing event owner/active admin can create/update event metadata, import participants, delete participants, change template settings/assets, reset print status, or approve/deactivate committee members.
3. A user requesting to join an event (`members/{uid}`) can ONLY create their own document with `role == 'panitia'`, `active == false`, and `uid == request.auth.uid` (unless they are the event owner or bootstrapped admin).
4. Member `email` (PII) is readable only by the member themselves (`request.auth.uid == memberUid`) or an active event admin/owner.
5. An active committee member (`members/{uid}.active == true`) can read participants and record a certificate print (`isPrinted: true`, `printCount: +1`, `printedAt == request.time`, `printedByUid == request.auth.uid`). They CANNOT alter participant names, barcodes, categories, or awards.
6. Event `totalParticipants` and `printedCount` are non-negative integers; active committee members may only increment `printedCount` by 1 during a print action.
7. All document IDs (`eventId`, `memberUid`, `barcodeKey`, `assetId`) are strictly validated against `^[a-zA-Z0-9_\-]+$` and bounded in length.
8. All strings, numbers, and timestamps are strictly bounded and validated using `request.time`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/events/lomba-2026/participants/PSR001` -> DENIED.
2. Unverified email (`email_verified: false`) pretending to be `leptop.b480@gmail.com` creating an event -> DENIED.
3. Self-escalation: user creates `/events/lomba-2026/members/{selfUid}` with `role: 'admin'` or `active: true` -> DENIED.
4. Shadow field injection: creating a participant with extra `isWinner: true` field -> DENIED.
5. Cross-user PII read: active `panitia` reading another member's `/members/{otherUid}` doc containing `email` -> DENIED.
6. Non-admin participant mutation: active `panitia` updating `name` or `award` on a participant -> DENIED.
7. Spoofed print attribution: active `panitia` setting `printedByUid` to someone else's UID -> DENIED.
8. Client-forged timestamp: setting `printedAt` to a past/future timestamp instead of `request.time` -> DENIED.
9. Value poisoning: setting `name` to a 1MB string or `printCount` to a string -> DENIED.
10. ID poisoning: targeting document ID with invalid characters or length > 128 -> DENIED.
11. Counter manipulation: active `panitia` setting `printedCount` to `99999` instead of `existing().printedCount + 1` -> DENIED.
12. Unauthorized template overwrite: active `panitia` (non-admin) overwriting `/events/lomba-2026/assets/templateBg` -> DENIED.
