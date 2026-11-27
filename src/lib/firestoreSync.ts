import {signInWithPopup, signOut, type User as FirebaseUser} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AdminSettings,
  DuplicateAlertItem,
  PaymentRequestItem,
  SmsConnectionStatus,
  SmsForwarderStatusPayload,
  SmsLogItem,
  TournamentMatch,
  UserProfile,
  VerificationMode,
  WalletTransaction,
} from '../types';
import {OperationType, auth, db, googleProvider, handleFirestoreError} from './firebase';

const ADMIN_EMAILS = new Set(['wwkojubayer90@gmail.com', 'wwjubayer43@gmail.com']);
const VALID_SUB_CATS = new Set([
  'br-solo',
  'br-duo',
  'br-esports',
  'cs-4v4',
  'cs-1v1',
  'cs-headshot',
  'lw-1v1',
  'lw-2v2',
  'lw-1hp',
  'lw-losetowin',
]);

export function isFirebaseAdminUser(fbUser: FirebaseUser | null): boolean {
  if (!fbUser || !fbUser.email || !fbUser.emailVerified) return false;
  return ADMIN_EMAILS.has(fbUser.email.toLowerCase());
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function sanitizeMatchPayload(match: TournamentMatch, authorUid: string) {
  const subCategoryId = VALID_SUB_CATS.has(match.subCategoryId) ? match.subCategoryId : 'br-solo';
  const modeId =
    match.modeId === 'br' || match.modeId === 'cs' || match.modeId === 'lw'
      ? match.modeId
      : subCategoryId.startsWith('br')
        ? 'br'
        : subCategoryId.startsWith('cs')
          ? 'cs'
          : 'lw';

  const base: Record<string, unknown> = {
    id: sanitizeId(match.id),
    code: String(match.code || '#0000').slice(0, 24),
    modeId,
    subCategoryId,
    subCategoryLabel: String(match.subCategoryLabel || 'Match').slice(0, 64),
    title: String(match.title || 'Tournament Match').slice(0, 240) || 'Tournament Match',
    scheduleLabel: String(match.scheduleLabel || '').slice(0, 64),
    startsAtMs: Math.max(0, Number(match.startsAtMs) || 0),
    winPrize: Math.max(0, Number(match.winPrize) || 0),
    perKill: Math.max(0, Number(match.perKill) || 0),
    entryFee: Math.max(0, Number(match.entryFee) || 0),
    entryType: ['Solo', 'Duo', 'Squad', '1v1', '2v2', '4v4'].includes(match.entryType)
      ? match.entryType
      : 'Solo',
    map: String(match.map || 'Bermuda').slice(0, 48),
    pov: match.pov === 'FPP' ? 'FPP' : 'TPP',
    maxSlots: Math.min(100, Math.max(2, Number(match.maxSlots) || 48)),
    filledBaseCount: Math.min(100, Math.max(0, Number(match.filledBaseCount) || 0)),
    slots: Array.isArray(match.slots) ? match.slots.slice(0, 100) : [],
    roomId: String(match.roomId || 'LOCKED').slice(0, 64),
    roomPass: String(match.roomPass || 'LOCKED').slice(0, 64),
    roomVisibleBeforeMins: Math.min(120, Math.max(0, Number(match.roomVisibleBeforeMins ?? 10))),
    status: ['upcoming', 'live', 'completed'].includes(match.status) ? match.status : 'upcoming',
    prizeTiers: Array.isArray(match.prizeTiers) ? match.prizeTiers.slice(0, 16) : [],
    rules: Array.isArray(match.rules)
      ? match.rules.slice(0, 30).map((r) => String(r))
      : [],
    visibility: 'public',
    authorUid: sanitizeId(authorUid),
  };

  if (match.device && ['MOBILE', 'PC', 'ALL'].includes(match.device)) {
    base.device = match.device;
  }
  if (Array.isArray(match.positionPrizes)) {
    base.positionPrizes = match.positionPrizes.slice(0, 10).map((n) => Math.max(0, Number(n) || 0));
  }
  if (typeof match.prizePoolDetails === 'string' && match.prizePoolDetails.length > 0) {
    base.prizePoolDetails = match.prizePoolDetails.slice(0, 600);
  }
  if (Array.isArray(match.results)) {
    base.results = match.results.slice(0, 100);
  }

  return base;
}

function sanitizeSettingsPayload(settings: AdminSettings, updatedByUid: string) {
  const wa = String(settings.whatsappNumber || '01711000250').trim();
  const safeWa = wa.length >= 10 ? wa.slice(0, 24) : '01711000250';
  const safeRules: Record<string, string[]> = {};
  const entries = Object.entries(settings.categoryRules || {}).slice(0, 20);
  for (const [k, v] of entries) {
    if (Array.isArray(v)) {
      safeRules[k] = v.slice(0, 30).map((item) => String(item));
    }
  }

  return {
    whatsappNumber: safeWa,
    bkashNumber: String(settings.bkashNumber || '').slice(0, 24),
    nagadNumber: String(settings.nagadNumber || '').slice(0, 24),
    rocketNumber: String(settings.rocketNumber || '').slice(0, 24),
    welcomeNotice: String(settings.welcomeNotice || '').slice(0, 2000),
    videos: {
      addMoneyUrl: String(settings.videos?.addMoneyUrl || '').slice(0, 512),
      roomIdUrl: String(settings.videos?.roomIdUrl || '').slice(0, 512),
      joinMatchUrl: String(settings.videos?.joinMatchUrl || '').slice(0, 512),
    },
    categoryRules: safeRules,
    visibility: 'public',
    updatedBy: sanitizeId(updatedByUid),
    updatedAt: serverTimestamp(),
  };
}

export async function syncMatchToFirestore(match: TournamentMatch): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const matchId = sanitizeId(match.id);
  const path = `matches/${matchId}`;
  const docRef = doc(db, 'matches', matchId);

  try {
    const existingSnap = await getDoc(docRef);
    const payload = sanitizeMatchPayload(match, currentUser.uid);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      // Preserve immutable authorUid & createdAt
      payload.authorUid = existingData.authorUid || currentUser.uid;
      await updateDoc(docRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMatchFromFirestore(matchId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const safeId = sanitizeId(matchId);
  const path = `matches/${safeId}`;
  try {
    await deleteDoc(doc(db, 'matches', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncSettingsToFirestore(settings: AdminSettings): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const path = 'settings/global';
  const docRef = doc(db, 'settings', 'global');
  try {
    const payload = sanitizeSettingsPayload(settings, currentUser.uid);
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncPlayerJoinToFirestore(match: TournamentMatch): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const safeId = sanitizeId(match.id);
  const path = `matches/${safeId}`;
  const docRef = doc(db, 'matches', safeId);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    await updateDoc(docRef, {
      slots: Array.isArray(match.slots) ? match.slots.slice(0, 100) : [],
      filledBaseCount: Math.min(100, Math.max(0, Number(match.filledBaseCount) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncUserProfileToFirestore(user: UserProfile, targetOwnerUid?: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;
  const isAdmin = isFirebaseAdminUser(currentUser);
  const docId = sanitizeId(targetOwnerUid || user.id);
  const path = `users/${docId}`;
  const docRef = doc(db, 'users', docId);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      if (!isAdmin && docId !== currentUser.uid) return;
      await setDoc(docRef, {
        id: docId,
        ownerUid: sanitizeId(targetOwnerUid || currentUser.uid),
        taId: String(user.taId || '#000000').slice(0, 24),
        username: String(user.username || 'Player').slice(0, 32),
        email: String(user.email || currentUser.email || '').slice(0, 160),
        phone: String(user.phone || '').slice(0, 24),
        walletBalance: Math.max(0, Number(user.walletBalance) || 0),
        winningBalance: Math.max(0, Number(user.winningBalance) || 0),
        ffIgn: String(user.ffIgn || '').slice(0, 48),
        ffUid: String(user.ffUid || '').slice(0, 24),
        totalKills: Math.max(0, Number(user.totalKills) || 0),
        matchesPlayed: Math.max(0, Number(user.matchesPlayed) || 0),
        totalWon: Math.max(0, Number(user.totalWon) || 0),
        dailyWithdrawUsed: Math.min(10, Math.max(0, Number(user.dailyWithdrawUsed ?? 0))),
        banned: Boolean(user.banned),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (isAdmin) {
      await updateDoc(docRef, {
        username: String(user.username || 'Player').slice(0, 32),
        walletBalance: Math.max(0, Number(user.walletBalance) || 0),
        winningBalance: Math.max(0, Number(user.winningBalance) || 0),
        ffIgn: String(user.ffIgn || '').slice(0, 48),
        ffUid: String(user.ffUid || '').slice(0, 24),
        totalKills: Math.max(0, Number(user.totalKills) || 0),
        matchesPlayed: Math.max(0, Number(user.matchesPlayed) || 0),
        totalWon: Math.max(0, Number(user.totalWon) || 0),
        dailyWithdrawUsed: Math.min(10, Math.max(0, Number(user.dailyWithdrawUsed ?? 0))),
        banned: Boolean(user.banned),
        updatedAt: serverTimestamp(),
      });
    } else if (docId === currentUser.uid) {
      await updateDoc(docRef, {
        username: String(user.username || 'Player').slice(0, 32),
        ffIgn: String(user.ffIgn || '').slice(0, 48),
        ffUid: String(user.ffUid || '').slice(0, 24),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushSnapshotCatalogToFirestore(
  matches: TournamentMatch[],
  settings: AdminSettings,
): Promise<number> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return 0;

  await syncSettingsToFirestore(settings);
  let count = 0;
  for (const m of matches) {
    await syncMatchToFirestore(m);
    count += 1;
  }
  return count;
}

export async function syncPaymentRequestCreateBatchToFirestore(
  reqItem: PaymentRequestItem,
  ownerUidOverride?: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const ownerUid = sanitizeId(ownerUidOverride || currentUser.uid);
  const requestId = sanitizeId(reqItem.id);
  const cleanTrxId = String(reqItem.trxId || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 32);
  if (!/^[A-Z0-9]{5,32}$/.test(cleanTrxId)) return;

  const path = `paymentRequests/${requestId}`;
  try {
    const trxRef = doc(db, 'trxRegistry', cleanTrxId);
    const reqRef = doc(db, 'paymentRequests', requestId);

    const batch = writeBatch(db);
    batch.set(trxRef, {
      trxId: cleanTrxId,
      requestId,
      ownerUid,
      method: reqItem.method === 'Nagad' ? 'Nagad' : 'bKash',
      createdAt: serverTimestamp(),
    });

    const reqDoc: Record<string, unknown> = {
      id: requestId,
      ownerUid,
      userId: String(reqItem.userId || ownerUid).slice(0, 128),
      username: String(reqItem.username || 'Player').slice(0, 32) || 'Player',
      userTaId: String(reqItem.userTaId || '#000000').slice(0, 24) || '#000000',
      method: reqItem.method === 'Nagad' ? 'Nagad' : 'bKash',
      amount: Math.min(50000, Math.max(10, Math.round(Number(reqItem.amount) || 10))),
      trxId: cleanTrxId,
      status: 'Pending',
      smsMatched: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (reqItem.senderNumber) {
      reqDoc.senderNumber = String(reqItem.senderNumber).slice(0, 24);
    }

    batch.set(reqRef, reqDoc);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAdminPaymentUpdateToFirestore(
  reqItem: PaymentRequestItem,
  fallbackOwnerUid?: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const requestId = sanitizeId(reqItem.id);
  const cleanTrxId = String(reqItem.trxId || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 32);
  if (!/^[A-Z0-9]{5,32}$/.test(cleanTrxId)) return;

  const path = `paymentRequests/${requestId}`;
  const reqRef = doc(db, 'paymentRequests', requestId);

  try {
    const snap = await getDoc(reqRef);
    const optionalFields: Record<string, unknown> = {};
    if (reqItem.senderNumber) optionalFields.senderNumber = String(reqItem.senderNumber).slice(0, 24);
    if (reqItem.smsLogId) optionalFields.smsLogId = String(reqItem.smsLogId).slice(0, 128);
    if (typeof reqItem.matchedSmsAmount === 'number') {
      optionalFields.matchedSmsAmount = Math.max(0, Number(reqItem.matchedSmsAmount));
    }
    if (typeof reqItem.smsAmountMismatch === 'boolean') {
      optionalFields.smsAmountMismatch = reqItem.smsAmountMismatch;
    }
    if (reqItem.verifiedVia) optionalFields.verifiedVia = String(reqItem.verifiedVia).slice(0, 48);
    if (reqItem.reviewNote) optionalFields.reviewNote = String(reqItem.reviewNote).slice(0, 240);

    if (snap.exists()) {
      const existingData = snap.data();
      await updateDoc(reqRef, {
        id: existingData.id || requestId,
        ownerUid: existingData.ownerUid,
        userId: existingData.userId,
        username: String(reqItem.username || existingData.username || 'Player').slice(0, 32),
        userTaId: String(reqItem.userTaId || existingData.userTaId || '#000000').slice(0, 24),
        method: existingData.method,
        amount: existingData.amount,
        trxId: existingData.trxId,
        status: reqItem.status,
        smsMatched: Boolean(reqItem.smsMatched),
        ...optionalFields,
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      const ownerUid = sanitizeId(fallbackOwnerUid || reqItem.userId || currentUser.uid);
      const trxRef = doc(db, 'trxRegistry', cleanTrxId);
      const trxSnap = await getDoc(trxRef);
      if (!trxSnap.exists()) {
        await setDoc(trxRef, {
          trxId: cleanTrxId,
          requestId,
          ownerUid,
          method: reqItem.method === 'Nagad' ? 'Nagad' : 'bKash',
          createdAt: serverTimestamp(),
        });
      }
      await setDoc(reqRef, {
        id: requestId,
        ownerUid,
        userId: String(reqItem.userId || ownerUid).slice(0, 128),
        username: String(reqItem.username || 'Player').slice(0, 32),
        userTaId: String(reqItem.userTaId || '#000000').slice(0, 24),
        method: reqItem.method === 'Nagad' ? 'Nagad' : 'bKash',
        amount: Math.min(50000, Math.max(10, Math.round(Number(reqItem.amount) || 10))),
        trxId: cleanTrxId,
        status: reqItem.status,
        smsMatched: Boolean(reqItem.smsMatched),
        ...optionalFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSmsLogToFirestore(log: SmsLogItem): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const smsId = sanitizeId(log.id);
  const cleanTrxId = String(log.trxId || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 32);
  if (!/^[A-Z0-9]{5,32}$/.test(cleanTrxId)) return;

  const path = `smsLogs/${smsId}`;
  const docRef = doc(db, 'smsLogs', smsId);
  try {
    const snap = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      id: smsId,
      provider: log.provider === 'Nagad' ? 'Nagad' : 'bKash',
      trxId: cleanTrxId,
      amount: Math.min(100000, Math.max(1, Number(log.amount) || 1)),
      maskedSender: String(log.maskedSender || '****').slice(0, 32),
      sanitizedSummary: String(log.sanitizedSummary || '').slice(0, 240),
      matchStatus: log.matchStatus,
      receivedAt: String(log.receivedAt || new Date().toISOString()).slice(0, 64),
    };
    if (log.matchedRequestId) {
      payload.matchedRequestId = String(log.matchedRequestId).slice(0, 128);
    }

    if (snap.exists()) {
      const existingData = snap.data();
      await updateDoc(docRef, {
        ...payload,
        createdAt: existingData.createdAt,
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDuplicateAlertToFirestore(alert: DuplicateAlertItem): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const alertId = sanitizeId(alert.id);
  const path = `duplicateAlerts/${alertId}`;
  const docRef = doc(db, 'duplicateAlerts', alertId);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) return;
    const payload: Record<string, unknown> = {
      id: alertId,
      type: alert.type === 'duplicate_sms' ? 'duplicate_sms' : 'duplicate_player_request',
      provider: String(alert.provider || 'bKash').slice(0, 24),
      trxId: String(alert.trxId || '').slice(0, 32),
      amount: Math.max(0, Number(alert.amount) || 0),
      message: String(alert.message || '').slice(0, 240),
      createdAt: serverTimestamp(),
    };
    if (alert.userId) payload.userId = String(alert.userId).slice(0, 128);
    if (alert.username) payload.username = String(alert.username).slice(0, 32);
    if (alert.userTaId) payload.userTaId = String(alert.userTaId).slice(0, 24);
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAdminSmsConfigToFirestore(
  cfg: SmsForwarderStatusPayload,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isFirebaseAdminUser(currentUser)) return;

  const path = 'adminConfig/smsForwarder';
  const docRef = doc(db, 'adminConfig', 'smsForwarder');
  try {
    // STRICT SECURITY: NEVER store webhookToken or credentials in Firestore
    const payload: Record<string, unknown> = {
      id: 'smsForwarder',
      connectionStatus: cfg.connectionStatus,
      verificationMode: cfg.verificationMode === 'official_api' ? 'official_api' : 'demo',
      bkashFilterEnabled: Boolean(cfg.bkashFilter?.enabled),
      nagadFilterEnabled: Boolean(cfg.nagadFilter?.enabled),
      updatedBy: sanitizeId(currentUser.uid),
      updatedAt: serverTimestamp(),
    };
    if (cfg.lastConnectedAt) payload.lastConnectedAt = String(cfg.lastConnectedAt).slice(0, 64);
    if (cfg.lastSmsAt) payload.lastSmsAt = String(cfg.lastSmsAt).slice(0, 64);
    if (cfg.lastError) payload.lastError = String(cfg.lastError).slice(0, 240);
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface LiveSubscriptionCallbacks {
  fbUser: FirebaseUser;
  onMatches: (matches: TournamentMatch[]) => void;
  onSettings: (settings: AdminSettings) => void;
  onWalletRequests?: (txs: WalletTransaction[]) => void;
  onPaymentRequests?: (requests: PaymentRequestItem[]) => void;
  onUserBalanceUpdate?: (balances: {walletBalance: number; winningBalance: number; totalWon: number}) => void;
  onAdminSmsConfig?: (cfg: {
    connectionStatus: SmsConnectionStatus;
    verificationMode: VerificationMode;
    bkashFilterEnabled: boolean;
    nagadFilterEnabled: boolean;
    lastConnectedAt?: string;
    lastSmsAt?: string;
    lastError?: string;
  }) => void;
}

export function subscribeToLiveCloudData({
  fbUser,
  onMatches,
  onSettings,
  onWalletRequests,
  onPaymentRequests,
  onUserBalanceUpdate,
  onAdminSmsConfig,
}: LiveSubscriptionCallbacks): () => void {
  const unsubs: Unsubscribe[] = [];

  let hasSeenCloudMatches = false;
  const matchesQuery = query(collection(db, 'matches'), where('visibility', '==', 'public'));
  unsubs.push(
    onSnapshot(
      matchesQuery,
      (snapshot) => {
        if (snapshot.empty) {
          if (hasSeenCloudMatches) {
            onMatches([]);
          }
          return;
        }
        hasSeenCloudMatches = true;
        const list: TournamentMatch[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: d.id || docSnap.id,
            code: d.code,
            modeId: d.modeId,
            subCategoryId: d.subCategoryId,
            subCategoryLabel: d.subCategoryLabel,
            title: d.title,
            scheduleLabel: d.scheduleLabel,
            startsAtMs: d.startsAtMs,
            winPrize: d.winPrize,
            perKill: d.perKill,
            entryFee: d.entryFee,
            entryType: d.entryType,
            map: d.map,
            pov: d.pov,
            device: d.device,
            maxSlots: d.maxSlots,
            filledBaseCount: d.filledBaseCount,
            slots: Array.isArray(d.slots) ? d.slots : [],
            roomId: d.roomId,
            roomPass: d.roomPass,
            roomVisibleBeforeMins: d.roomVisibleBeforeMins ?? 10,
            status: d.status,
            prizeTiers: Array.isArray(d.prizeTiers) ? d.prizeTiers : [],
            positionPrizes: Array.isArray(d.positionPrizes) ? d.positionPrizes : undefined,
            prizePoolDetails: d.prizePoolDetails,
            rules: Array.isArray(d.rules) ? d.rules : [],
            results: Array.isArray(d.results) ? d.results : undefined,
          });
        });
        list.sort((a, b) => (b.startsAtMs || 0) - (a.startsAtMs || 0));
        onMatches(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'matches');
      },
    ),
  );

  const settingsRef = doc(db, 'settings', 'global');
  unsubs.push(
    onSnapshot(
      settingsRef,
      (docSnap) => {
        if (!docSnap.exists()) return;
        const d = docSnap.data();
        onSettings({
          whatsappNumber: d.whatsappNumber || '01711000250',
          bkashNumber: d.bkashNumber || '01711000250',
          nagadNumber: d.nagadNumber || '01811000250',
          rocketNumber: d.rocketNumber || '01911000250',
          welcomeNotice: d.welcomeNotice || '',
          videos: {
            addMoneyUrl: d.videos?.addMoneyUrl || '',
            roomIdUrl: d.videos?.roomIdUrl || '',
            joinMatchUrl: d.videos?.joinMatchUrl || '',
          },
          categoryRules: d.categoryRules || {},
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/global');
      },
    ),
  );

  if (onWalletRequests) {
    const reqQuery = isFirebaseAdminUser(fbUser)
      ? collection(db, 'walletRequests')
      : query(collection(db, 'walletRequests'), where('ownerUid', '==', fbUser.uid));
    unsubs.push(
      onSnapshot(
        reqQuery,
        (snapshot) => {
          if (snapshot.empty) return;
          const items: WalletTransaction[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            items.push({
              id: d.id || docSnap.id,
              userId: d.userId,
              type: d.type,
              amount: d.amount,
              method: d.method,
              accountNumber: d.accountNumber,
              trxId: d.trxId,
              note: d.note,
              status: d.status,
              createdAt:
                typeof d.createdAt === 'string'
                  ? d.createdAt
                  : d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
              username: d.username,
              userTaId: d.userTaId,
            });
          });
          onWalletRequests(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, 'walletRequests');
        },
      ),
    );
  }

  if (onPaymentRequests) {
    const payQuery = isFirebaseAdminUser(fbUser)
      ? collection(db, 'paymentRequests')
      : query(collection(db, 'paymentRequests'), where('ownerUid', '==', fbUser.uid));
    unsubs.push(
      onSnapshot(
        payQuery,
        (snapshot) => {
          const items: PaymentRequestItem[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            items.push({
              id: d.id || docSnap.id,
              userId: d.userId,
              username: d.username,
              userTaId: d.userTaId,
              method: d.method === 'Nagad' ? 'Nagad' : 'bKash',
              amount: Number(d.amount) || 0,
              trxId: d.trxId,
              senderNumber: d.senderNumber,
              status: d.status,
              smsMatched: Boolean(d.smsMatched),
              smsLogId: d.smsLogId,
              matchedSmsAmount: d.matchedSmsAmount,
              smsAmountMismatch: d.smsAmountMismatch,
              verifiedVia: d.verifiedVia,
              reviewNote: d.reviewNote,
              createdAt:
                typeof d.createdAt === 'string'
                  ? d.createdAt
                  : d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
              updatedAt:
                typeof d.updatedAt === 'string'
                  ? d.updatedAt
                  : d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            });
          });
          if (items.length > 0) {
            items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
            onPaymentRequests(items);
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, 'paymentRequests');
        },
      ),
    );
  }

  if (onUserBalanceUpdate) {
    const userDocRef = doc(db, 'users', fbUser.uid);
    unsubs.push(
      onSnapshot(
        userDocRef,
        (docSnap) => {
          if (!docSnap.exists()) return;
          const d = docSnap.data();
          onUserBalanceUpdate({
            walletBalance: Number(d.walletBalance) || 0,
            winningBalance: Number(d.winningBalance) || 0,
            totalWon: Number(d.totalWon) || 0,
          });
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
        },
      ),
    );
  }

  if (onAdminSmsConfig && isFirebaseAdminUser(fbUser)) {
    const cfgRef = doc(db, 'adminConfig', 'smsForwarder');
    unsubs.push(
      onSnapshot(
        cfgRef,
        (docSnap) => {
          if (!docSnap.exists()) return;
          const d = docSnap.data();
          onAdminSmsConfig({
            connectionStatus: d.connectionStatus || 'Disconnected',
            verificationMode: d.verificationMode === 'official_api' ? 'official_api' : 'demo',
            bkashFilterEnabled: Boolean(d.bkashFilterEnabled),
            nagadFilterEnabled: Boolean(d.nagadFilterEnabled),
            lastConnectedAt: d.lastConnectedAt,
            lastSmsAt: d.lastSmsAt,
            lastError: d.lastError,
          });
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, 'adminConfig/smsForwarder');
        },
      ),
    );
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}
