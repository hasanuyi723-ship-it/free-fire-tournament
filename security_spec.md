# Security Specification — T A TOUR Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched under `/databases/{database}/documents` is denied for all reads and writes.
2. **Verified Identity Gate**: Every client write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Path Variable Hardening**: Every single-document operation validates document IDs via `isValidId(id)` (`size <= 128`, `^[a-zA-Z0-9_\\-]+$`).
4. **Admin Authority**: Only verified bootstrapped admin (`wwkojubayer90@gmail.com` with `email_verified == true`) or verified UIDs in `/admins/{uid}` can manage matches, global settings, `/smsLogs`, `/duplicateAlerts`, `/adminConfig`, or verify/reject `/paymentRequests`.
5. **PII & Secret Isolation**: User profiles (`/users/{userId}`), wallet transactions (`/walletRequests`), and payment requests (`/paymentRequests`) are readable ONLY by the document owner (`ownerUid == request.auth.uid`) or an admin. `/smsLogs`, `/duplicateAlerts`, and `/adminConfig` are strictly Admin-only and never readable by players. Webhook tokens are never stored in public Firestore collections.
6. **Temporal Integrity & Immortality**: `createdAt` and `updatedAt` must match `request.time`; `createdAt`, `id`, `trxId`, and `ownerUid` / `authorUid` are immutable after creation.
7. **Duplicate TrxID & Terminal State Locking**: `/paymentRequests/{requestId}` creation by a player requires atomic batch creation of `/trxRegistry/{trxId}` (`existsAfter`), preventing duplicate Transaction ID reuse. Once a payment request reaches `'Verified'` or `'Rejected'`, non-admins cannot modify it. Non-admins cannot self-approve payments (`status == 'Pending'` & `smsMatched == false` on create).
8. **Volumetric Array & String Guards**: Every string checks `.size()` bounds and arrays strictly enforce `.size() <= MAX`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Match Creation**: `{ "auth": null, "op": "create", "path": "/matches/m-evil" }` -> `PERMISSION_DENIED`
2. **Non-Admin Creating Match**: `{ "auth": { "uid": "player1", "email": "hacker@gmail.com", "email_verified": true }, "op": "create", "path": "/matches/m-evil" }` -> `PERMISSION_DENIED`
3. **Email Spoofing Admin Bypass**: `{ "auth": { "uid": "spoof", "email": "wwkojubayer90@gmail.com", "email_verified": false }, "op": "update", "path": "/settings/global" }` -> `PERMISSION_DENIED`
4. **Shadow Ghost Field Injection**: Client sends `{ ..., "isSuperUser": true }` inside `/paymentRequests/pr-1` -> `PERMISSION_DENIED`
5. **Oversized ID Poisoning**: Request targeting `/matches/` + `'a'.repeat(300)` -> `PERMISSION_DENIED`
6. **Non-Owner PII Read**: `player2` executes `getDoc('/users/player1')` or `getDoc('/paymentRequests/pr-player1')` -> `PERMISSION_DENIED`
7. **Unauthorized Query Scraping**: `player2` runs `list` on `/users` or `/paymentRequests` without `ownerUid == player2` filter -> `PERMISSION_DENIED`
8. **Self-Balance Escalation**: `player1` updates `/users/player1` changing `walletBalance: 999999` -> `PERMISSION_DENIED`
9. **Player Self-Verifying Payment Request**: `player1` creates or updates `/paymentRequests/pr-1` with `status: 'Verified'` or `smsMatched: true` -> `PERMISSION_DENIED`
10. **Player Reading Admin SMS Logs / Config**: `player1` runs `get`/`list` on `/smsLogs`, `/duplicateAlerts`, or `/adminConfig` -> `PERMISSION_DENIED`
11. **Duplicate / Non-Atomic TrxID Reuse**: `player1` creates `/paymentRequests/pr-dup` without atomic new `/trxRegistry/{trxId}` or tries to overwrite existing `/trxRegistry/{trxId}` -> `PERMISSION_DENIED`
12. **Type/Value Poisoning on Match Slot Join or Payment Amount**: Non-admin submits `amount: -500` or `slots: "not-a-list"` -> `PERMISSION_DENIED`
