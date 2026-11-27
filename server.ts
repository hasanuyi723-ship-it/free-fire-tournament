import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';
import {buildSignedApk, isApkBuilderReady} from './server/apkBuilder';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'tatour-db.json');
const VIDEOS_DIR = path.join(DATA_DIR, 'videos');

const CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');
const ADMIN_EMAIL = (process.env.ADMIN_LOGIN_EMAIL || 'wwjubayer43@gmail.com').trim().toLowerCase();
const DEFAULT_ADMIN_PASSWORD_HASH =
  'fa1383e4a2f58f73b136ea609a0f10ba:9d1ee9a94ea2b7180f597dd24bcab849998f9cc972ed3e5c9b916683969410eb776a4f60a5d398d47dd818b04611286ebd224fcab4773a43f2d7ef8fab8d8dea';

interface StoredUser {
  id: string;
  taId: string;
  username: string;
  email: string;
  phone: string;
  passwordHash: string;
  walletBalance: number;
  winningBalance: number;
  ffIgn: string;
  ffUid: string;
  totalKills: number;
  matchesPlayed: number;
  totalWon: number;
  dailyWithdrawUsed?: number;
  lastDailySpinAt?: string;
  banned?: boolean;
  role?: 'admin' | 'player';
  createdAt: string;
}

interface AdminSettingsRecord {
  whatsappNumber: string;
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  welcomeNotice: string;
  videos: {
    addMoneyUrl: string;
    roomIdUrl: string;
    joinMatchUrl: string;
  };
  categoryRules: Record<string, string[]>;
}

interface SmsProviderFilter {
  enabled: boolean;
  senders: string[];
  keywords: string[];
}

interface SmsForwarderState {
  webhookToken: string;
  connectionStatus: 'Connected' | 'Disconnected' | 'Error';
  lastConnectedAt: string | null;
  lastSmsAt: string | null;
  lastError: string | null;
  totalSmsReceived: number;
  verificationMode: 'demo' | 'official_api';
  bkashFilter: SmsProviderFilter;
  nagadFilter: SmsProviderFilter;
}

interface SmsLogRecord {
  id: string;
  provider: 'bKash' | 'Nagad';
  trxId: string;
  amount: number;
  maskedSender: string;
  sanitizedSummary: string;
  matchStatus: 'Unmatched' | 'Matched' | 'Verified' | 'AmountMismatch' | 'Duplicate';
  matchedRequestId?: string;
  receivedAt: string;
}

interface PaymentRequestRecord {
  id: string;
  userId: string;
  username: string;
  userTaId: string;
  method: 'bKash' | 'Nagad';
  amount: number;
  trxId: string;
  senderNumber?: string;
  status: 'Pending' | 'Verified' | 'Rejected';
  smsMatched: boolean;
  smsLogId?: string;
  matchedSmsAmount?: number;
  smsAmountMismatch?: boolean;
  verifiedVia?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

interface DuplicateAlertRecord {
  id: string;
  type: 'duplicate_player_request' | 'duplicate_sms';
  provider: string;
  trxId: string;
  amount: number;
  userId?: string;
  username?: string;
  userTaId?: string;
  message: string;
  createdAt: string;
}

interface StoredDb {
  users: StoredUser[];
  sessions: Record<string, string>;
  adminSessions?: Record<string, boolean>;
  adminPasscodeHash?: string;
  matches: any[];
  transactions: any[];
  notifications: any[];
  supportMessages: Record<string, any[]>;
  adminSettings?: AdminSettingsRecord;
  deletedMatchIds?: string[];
  smsForwarder?: SmsForwarderState;
  smsLogs?: SmsLogRecord[];
  paymentRequests?: PaymentRequestRecord[];
  duplicateAlerts?: DuplicateAlertRecord[];
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const DEFAULT_RULES_BR = [
  '১. ম্যাচ শুরুর ১০ মিনিট আগে রুম আইডি ও পাসওয়ার্ড "Room" বাটনে দেওয়া হবে।',
  '২. আইডি-পাসওয়ার্ড নেওয়া থেকে ম্যাচ স্টার্ট হওয়া পর্যন্ত পুরো সময়টা স্ক্রিন রেকর্ড (Screen Record) রাখা বাধ্যতামূলক।',
  '৩. ম্যাচ এ কোনো হ্যাক, টিম-আপ, বা এমুলেটর পিসি ব্যবহার করলে রিওয়ার্ড দেওয়া হবে না এবং আইডি ব্যান করা হবে।',
  '৪. নির্দিষ্ট স্লট ছাড়া অন্য স্লটে বসলে কিক করা হতে পারে ও রিফান্ড পাওয়া যাবে না।',
  '৫. ম্যাচ শেষে ১৫-৩০ মিনিটের মধ্যে আপনার ওয়ালেটে প্রাইজমানি অটোমেটিক যুক্ত হয়ে যাবে।',
];

const DEFAULT_RULES_CS = [
  '১. Clash Squad ম্যাচে কোনো গ্রেনেড, ফ্ল্যাশব্যাং বা ডাবল ভেক্টর ব্যবহার করা যাবে না (যদি না কাস্টমে অন থাকে)।',
  '২. ৪v৪ ম্যাচে স্কোয়াড লিডারের UID এবং IGN সঠিক হতে হবে।',
  '৩. হেডশট অনলি ম্যাচে বডি শট কিল গণনা করা হবে না।',
  '৪. ভিডিও প্রুফ ছাড়া কোনো প্রকার রিফান্ড দাবি গ্রহণযোগ্য হবে না।',
];

const DEFAULT_RULES_LW = [
  '১. Lone Wolf 1v1 / 2v2 ম্যাচে নির্দিষ্ট সময়ের মধ্যে রুমে জয়েন করতে হবে।',
  '২. Lose To Win ম্যাচে নির্ধারিত রাউন্ড নিয়ম অনুসরণ করতে হবে।',
  '৩. অযথা মাইক অন করে চিল্লাচিল্লি বা বিশৃঙ্খলা করলে ম্যাচ থেকে বহিষ্কার করা হবে।',
];

const DEFAULT_CATEGORY_RULES: Record<string, string[]> = {
  'br-solo': DEFAULT_RULES_BR,
  'br-duo': DEFAULT_RULES_BR,
  'br-esports': DEFAULT_RULES_BR,
  'cs-4v4': DEFAULT_RULES_CS,
  'cs-1v1': DEFAULT_RULES_CS,
  'cs-headshot': DEFAULT_RULES_CS,
  'lw-1v1': DEFAULT_RULES_LW,
  'lw-2v2': DEFAULT_RULES_LW,
  'lw-1hp': DEFAULT_RULES_LW,
  'lw-losetowin': DEFAULT_RULES_LW,
};

const DEFAULT_WELCOME_NOTICE = `অযথা ভয়েস অন করে চিল্লাচিল্লি বা বিশৃঙ্খলা করবেন না। এটি টুর্নামেন্টের পরিবেশ নষ্ট করে।

৬. ভিডিও রেকর্ড (Screen Record) বাধ্যতামূলক:
আইডি-পাসওয়ার্ড নেওয়া থেকে শুরু করে ম্যাচ স্টার্ট হওয়া পর্যন্ত পুরো সময়টা ভিডিও করে রাখবেন। ভিডিও প্রুফ ছাড়া কোনো প্রকার রিফান্ড (Refund) দাবি করলে তা গ্রহণযোগ্য হবে না।

সবার জন্য শুভকামনা রইলো! নিয়ম মেনে খেলুন এবং জয়ী হোন।`;

const DEFAULT_ADMIN_SETTINGS: AdminSettingsRecord = {
  whatsappNumber: '01711000250',
  bkashNumber: '01711000250',
  nagadNumber: '01811000250',
  rocketNumber: '01911000250',
  welcomeNotice: DEFAULT_WELCOME_NOTICE,
  videos: {
    addMoneyUrl: '',
    roomIdUrl: '',
    joinMatchUrl: '',
  },
  categoryRules: DEFAULT_CATEGORY_RULES,
};

function computeLeaderboard(users: StoredUser[]) {
  const ranked = users
    .filter((u) => u.role !== 'admin' && !u.banned && (u.totalWon > 0 || u.matchesPlayed > 0))
    .sort((a, b) => b.totalWon - a.totalWon || b.matchesPlayed - a.matchesPlayed)
    .slice(0, 20)
    .map((u, idx) => ({
      rank: idx + 1,
      username: u.ffIgn || u.username,
      matchesPlayed: u.matchesPlayed,
      earnings: u.totalWon,
    }));

  return {
    weekly: ranked,
    monthly: ranked,
    allTime: ranked,
  };
}

function createSeedDatabase(): StoredDb {
  const adminUser: StoredUser = {
    id: 'usr-admin-tatour',
    taId: '#100001',
    username: 'T A Admin',
    email: ADMIN_EMAIL,
    phone: '+8801711000250',
    passwordHash: DEFAULT_ADMIN_PASSWORD_HASH,
    walletBalance: 0,
    winningBalance: 0,
    ffIgn: 'TA_ADMIN',
    ffUid: '1000000001',
    totalKills: 0,
    matchesPlayed: 0,
    totalWon: 0,
    dailyWithdrawUsed: 0,
    role: 'admin',
    createdAt: new Date().toISOString(),
  };

  return {
    users: [adminUser],
    sessions: {},
    adminSessions: {},
    matches: [],
    transactions: [],
    notifications: [],
    supportMessages: {},
    adminSettings: {...DEFAULT_ADMIN_SETTINGS},
    smsForwarder: createDefaultSmsForwarderState(),
    smsLogs: [],
    paymentRequests: [],
    duplicateAlerts: [],
  };
}

function loadDb(): StoredDb {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoredDb;
    let changed = false;

    if (!Array.isArray(parsed.users)) {
      parsed.users = [];
      changed = true;
    }
    if (!parsed.sessions || typeof parsed.sessions !== 'object') {
      parsed.sessions = {};
      changed = true;
    }
    if (!Array.isArray(parsed.matches)) {
      parsed.matches = [];
      changed = true;
    }
    if (!Array.isArray(parsed.transactions)) {
      parsed.transactions = [];
      changed = true;
    }
    if (!Array.isArray(parsed.notifications)) {
      parsed.notifications = [];
      changed = true;
    }
    if (!parsed.supportMessages || typeof parsed.supportMessages !== 'object') {
      parsed.supportMessages = {};
      changed = true;
    }

    if (
      !parsed.adminSettings ||
      !parsed.adminSettings.whatsappNumber ||
      !parsed.adminSettings.welcomeNotice ||
      !parsed.adminSettings.videos ||
      !parsed.adminSettings.categoryRules
    ) {
      parsed.adminSettings = {
        ...DEFAULT_ADMIN_SETTINGS,
        ...(parsed.adminSettings || {}),
        videos: {
          ...DEFAULT_ADMIN_SETTINGS.videos,
          ...(parsed.adminSettings?.videos || {}),
        },
        categoryRules: {
          ...DEFAULT_CATEGORY_RULES,
          ...(parsed.adminSettings?.categoryRules || {}),
        },
      };
      changed = true;
    }

    for (const u of parsed.users) {
      if (u.email.toLowerCase() !== ADMIN_EMAIL && u.role === 'admin') {
        u.role = 'player';
        changed = true;
      }
    }
    let existingAdmin = parsed.users.find((u) => u.email.toLowerCase() === ADMIN_EMAIL);
    if (!existingAdmin) {
      existingAdmin = {
        id: 'usr-admin-tatour',
        taId: '#100001',
        username: 'T A Admin',
        email: ADMIN_EMAIL,
        phone: '+8801711000250',
        passwordHash: DEFAULT_ADMIN_PASSWORD_HASH,
        walletBalance: 0,
        winningBalance: 0,
        ffIgn: 'TA_ADMIN',
        ffUid: '1000000001',
        totalKills: 0,
        matchesPlayed: 0,
        totalWon: 0,
        dailyWithdrawUsed: 0,
        role: 'admin',
        createdAt: new Date().toISOString(),
      };
      parsed.users.push(existingAdmin);
      changed = true;
    } else {
      if (existingAdmin.role !== 'admin') {
        existingAdmin.role = 'admin';
        changed = true;
      }
      if (!existingAdmin.passwordHash || !existingAdmin.passwordHash.includes(':')) {
        existingAdmin.passwordHash = DEFAULT_ADMIN_PASSWORD_HASH;
        changed = true;
      }
    }

    if (parsed.adminSessions) {
      for (const tok of Object.keys(parsed.adminSessions)) {
        if (parsed.sessions[tok] !== existingAdmin.id) {
          delete parsed.adminSessions[tok];
          changed = true;
        }
      }
    }
    if (changed) {
      fs.writeFileSync(DB_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
    }
    return parsed;
  } catch {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
}

function getFirebaseProjectId(): string {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      if (cfg.projectId) return String(cfg.projectId);
    }
  } catch {
    // ignore
  }
  return 'ai-studio-applet-webapp-a5f6c';
}

let cachedGoogleCerts: {certs: Record<string, string>; expiresAt: number} | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Google Firebase verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedGoogleCerts = {certs, expiresAt: now + Math.max(60_000, ttlMs)};
  return certs;
}

interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Firebase ID token format.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8'));
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token signature algorithm.');
  }

  const certs = await getGoogleSecureTokenCerts();
  let cert = certs[header.kid];
  if (!cert) {
    cachedGoogleCerts = null;
    const freshCerts = await getGoogleSecureTokenCerts();
    cert = freshCerts[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown Firebase signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Firebase token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Firebase token missing subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase token issued-at invalid.');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Verified email required on Google account.');
  }

  return {
    uid: payload.sub,
    email: String(payload.email).trim().toLowerCase(),
    emailVerified: true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}

function createDefaultSmsForwarderState(): SmsForwarderState {
  const envToken = (process.env.SMS_WEBHOOK_TOKEN || '').trim();
  return {
    webhookToken: envToken || crypto.randomBytes(24).toString('hex'),
    connectionStatus: 'Disconnected',
    lastConnectedAt: null,
    lastSmsAt: null,
    lastError: null,
    totalSmsReceived: 0,
    verificationMode: 'demo',
    bkashFilter: {
      enabled: true,
      senders: ['bKash', '16247'],
      keywords: ['received', 'TrxID', 'Tk'],
    },
    nagadFilter: {
      enabled: true,
      senders: ['NAGAD', 'Nagad', '16167'],
      keywords: ['Money Received', 'Received', 'TxnID', 'Tk'],
    },
  };
}

function ensureSmsForwarderDefaults(db: StoredDb): boolean {
  let changed = false;
  if (!db.smsForwarder || !db.smsForwarder.webhookToken) {
    db.smsForwarder = createDefaultSmsForwarderState();
    changed = true;
  } else if (process.env.SMS_WEBHOOK_TOKEN && process.env.SMS_WEBHOOK_TOKEN.trim()) {
    const envTok = process.env.SMS_WEBHOOK_TOKEN.trim();
    if (db.smsForwarder.webhookToken !== envTok) {
      db.smsForwarder.webhookToken = envTok;
      changed = true;
    }
  }
  if (!Array.isArray(db.smsLogs)) {
    db.smsLogs = [];
    changed = true;
  }
  if (!Array.isArray(db.paymentRequests)) {
    db.paymentRequests = [];
    changed = true;
  }
  if (!Array.isArray(db.duplicateAlerts)) {
    db.duplicateAlerts = [];
    changed = true;
  }
  if (!db.adminSessions) {
    db.adminSessions = {};
    changed = true;
  }
  return changed;
}

function timingSafeEqualToken(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const h1 = crypto.createHash('sha256').update(provided).digest();
  const h2 = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function buildWebhookUrl(req: express.Request): string {
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && appUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(appUrl)) {
    return `${appUrl.replace(/\/+$/, '')}/api/webhook/sms-forwarder`;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${forwardedProto}://${host}/api/webhook/sms-forwarder`;
}

function isSensitivePinOtpSms(sender: string, message: string): boolean {
  const combined = `${sender} ${message}`;
  const sensitiveEnglish =
    /\b(otp|pin|password|passcode|verification\s*code|secret\s*code|cvv|mpin|tpin|one[\s-]*time\s*(?:pin|code|password)|do\s*not\s*share)\b/i;
  const sensitiveBengali = /ওটিপি|পিন|পাসওয়ার্ড|গোপন\s*কোড|ভেরিফিকেশন\s*কোড|কারো\s*সাথে\s*শেয়ার/;
  return sensitiveEnglish.test(combined) || sensitiveBengali.test(combined);
}

function maskPhoneNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  if (digits.length < 7) return 'Protected';
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}

interface ParsedGatewaySms {
  provider: 'bKash' | 'Nagad';
  trxId: string;
  amount: number;
  maskedSender: string;
  sanitizedSummary: string;
}

function parsePaymentSms(
  rawSender: string,
  rawMessage: string,
  config: SmsForwarderState,
): {ok: true; parsed: ParsedGatewaySms} | {ok: false; error: string} {
  const sender = rawSender.trim();
  const msg = rawMessage.trim();
  if (!msg) {
    return {ok: false, error: 'Empty SMS body.'};
  }

  const lowerAll = `${sender} ${msg}`.toLowerCase();
  const isNagad =
    lowerAll.includes('nagad') ||
    sender.includes('16167') ||
    /\btxnid\b/i.test(msg);
  const isBkash =
    lowerAll.includes('bkash') ||
    sender.includes('16247') ||
    (/\btrxid\b/i.test(msg) && !isNagad);

  let provider: 'bKash' | 'Nagad' | null = null;
  if (isBkash) provider = 'bKash';
  else if (isNagad) provider = 'Nagad';

  if (!provider) {
    return {ok: false, error: 'SMS did not match bKash or Nagad payment format.'};
  }

  const filter = provider === 'bKash' ? config.bkashFilter : config.nagadFilter;
  if (!filter.enabled) {
    return {ok: false, error: `${provider} SMS Filter is currently disabled in Admin Panel.`};
  }

  if (filter.senders.length > 0 && sender.length > 0) {
    const senderMatches = filter.senders.some((allowed) =>
      sender.toLowerCase().includes(allowed.toLowerCase()),
    );
    const bodyMentionsProvider = msg.toLowerCase().includes(provider.toLowerCase());
    if (!senderMatches && !bodyMentionsProvider) {
      return {ok: false, error: `Sender "${sender}" blocked by ${provider} filter.`};
    }
  }

  if (filter.keywords.length > 0) {
    const keywordMatches = filter.keywords.some((kw) =>
      msg.toLowerCase().includes(kw.toLowerCase()),
    );
    if (!keywordMatches) {
      return {ok: false, error: `SMS missing required ${provider} filter keywords.`};
    }
  }

  // Must indicate incoming credit ("received" or "cash in")
  if (!/(received|cash\s*in|money\s*received|credited)/i.test(msg)) {
    return {ok: false, error: 'Only incoming payment receipt SMS are accepted.'};
  }

  const trxMatch = msg.match(
    /(?:TrxID|TxnID|TxID|Transaction\s*ID)\s*[:#\-]?\s*([A-Z0-9]{5,24})/i,
  );
  if (!trxMatch || !trxMatch[1]) {
    return {ok: false, error: 'Transaction ID (TrxID/TxnID) not found in SMS.'};
  }
  const trxId = trxMatch[1].toUpperCase();

  // Match received amount before Fee/Balance
  const amtMatch =
    msg.match(/(?:received|Amount|Cash\s*In)\s*[:\-]?\s*(?:Tk|BDT|৳)\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ||
    msg.match(/(?:Tk|BDT|৳)\.?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  if (!amtMatch || !amtMatch[1]) {
    return {ok: false, error: 'Received amount not found in SMS.'};
  }
  const amount = Math.round(Number(amtMatch[1].replace(/,/g, '')));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return {ok: false, error: 'Parsed payment amount out of valid range.'};
  }

  const phoneMatch = msg.match(/(?:from|Sender)\s*[:\-]?\s*(\+?880?1[3-9]\d{8})/i);
  const maskedSender = phoneMatch?.[1]
    ? maskPhoneNumber(phoneMatch[1])
    : maskPhoneNumber(sender);

  const sanitizedSummary = `${provider} Received ৳${amount} | TrxID ${trxId} | From ${maskedSender}`;

  return {
    ok: true,
    parsed: {
      provider,
      trxId,
      amount,
      maskedSender,
      sanitizedSummary,
    },
  };
}

function getOfficialGatewayConfigStatus() {
  const bkashConfigured = Boolean(
    process.env.BKASH_API_BASE_URL &&
      process.env.BKASH_APP_KEY &&
      process.env.BKASH_APP_SECRET &&
      process.env.BKASH_USERNAME &&
      process.env.BKASH_PASSWORD,
  );
  const nagadConfigured = Boolean(
    process.env.NAGAD_API_BASE_URL &&
      process.env.NAGAD_MERCHANT_ID &&
      process.env.NAGAD_MERCHANT_PRIVATE_KEY,
  );
  return {bkash: bkashConfigured, nagad: nagadConfigured};
}

async function verifyWithOfficialGatewayApi(
  provider: 'bKash' | 'Nagad',
  trxId: string,
  expectedAmount: number,
): Promise<{verified: boolean; reason: string}> {
  const status = getOfficialGatewayConfigStatus();
  if (provider === 'bKash') {
    if (!status.bkash) {
      return {
        verified: false,
        reason: 'bKash Official Payment API credentials not configured; awaiting Admin review.',
      };
    }
    try {
      const base = String(process.env.BKASH_API_BASE_URL).replace(/\/+$/, '');
      const grantRes = await fetch(`${base}/tokenized/checkout/token/grant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          username: String(process.env.BKASH_USERNAME),
          password: String(process.env.BKASH_PASSWORD),
        },
        body: JSON.stringify({
          app_key: process.env.BKASH_APP_KEY,
          app_secret: process.env.BKASH_APP_SECRET,
        }),
      });
      const grantData = (await grantRes.json().catch(() => ({}))) as any;
      if (!grantRes.ok || !grantData.id_token) {
        return {verified: false, reason: 'bKash API token authorization failed.'};
      }
      const searchRes = await fetch(
        `${base}/tokenized/checkout/general/searchTransaction?trxID=${encodeURIComponent(trxId)}`,
        {
          headers: {
            Authorization: grantData.id_token,
            'X-APP-Key': String(process.env.BKASH_APP_KEY),
          },
        },
      );
      const searchData = (await searchRes.json().catch(() => ({}))) as any;
      const apiAmt = Math.round(Number(searchData.amount || 0));
      if (
        searchRes.ok &&
        String(searchData.transactionStatus || '').toLowerCase() === 'completed' &&
        apiAmt === Math.round(expectedAmount)
      ) {
        return {verified: true, reason: 'Verified via official bKash Payment API.'};
      }
      return {verified: false, reason: 'bKash API did not confirm completed matching transaction.'};
    } catch {
      return {verified: false, reason: 'bKash Official API unreachable.'};
    }
  }

  if (!status.nagad) {
    return {
      verified: false,
      reason: 'Nagad Official Payment API credentials not configured; awaiting Admin review.',
    };
  }
  try {
    const base = String(process.env.NAGAD_API_BASE_URL).replace(/\/+$/, '');
    const res = await fetch(
      `${base}/api/dfs/verify/payment/${encodeURIComponent(trxId)}`,
      {
        headers: {
          'X-KM-Merchant-Id': String(process.env.NAGAD_MERCHANT_ID),
        },
      },
    );
    const data = (await res.json().catch(() => ({}))) as any;
    const apiAmt = Math.round(Number(data.amount || 0));
    if (
      res.ok &&
      String(data.status || '').toLowerCase() === 'success' &&
      apiAmt === Math.round(expectedAmount)
    ) {
      return {verified: true, reason: 'Verified via official Nagad Payment API.'};
    }
    return {verified: false, reason: 'Nagad API did not confirm matching transaction.'};
  } catch {
    return {verified: false, reason: 'Nagad Official API unreachable.'};
  }
}

function finalizeVerifiedPaymentCredit(
  db: StoredDb,
  reqItem: PaymentRequestRecord,
  verifiedVia: string,
  reviewNote: string,
) {
  if (reqItem.status !== 'Pending') return;
  const owner = db.users.find((u) => u.id === reqItem.userId);
  const nowIso = new Date().toISOString();

  reqItem.status = 'Verified';
  reqItem.verifiedVia = verifiedVia;
  reqItem.reviewNote = reviewNote;
  reqItem.updatedAt = nowIso;

  if (owner) {
    owner.walletBalance += Math.round(reqItem.amount);
  }

  const existingTx = db.transactions.find(
    (t) => t.paymentRequestId === reqItem.id || (t.trxId === reqItem.trxId && t.userId === reqItem.userId),
  );
  if (existingTx) {
    existingTx.status = 'Completed';
    existingTx.note = `${reqItem.method} Verified (${reqItem.trxId})`;
  } else {
    db.transactions.unshift({
      id: `tx-${Date.now()}`,
      paymentRequestId: reqItem.id,
      userId: reqItem.userId,
      type: 'deposit',
      amount: Math.round(reqItem.amount),
      method: reqItem.method,
      accountNumber: reqItem.senderNumber,
      trxId: reqItem.trxId,
      note: `${reqItem.method} Deposit Verified (${reqItem.trxId})`,
      status: 'Completed',
      createdAt: nowIso,
    });
  }
}

async function evaluateSmsAgainstPaymentRequest(
  db: StoredDb,
  reqItem: PaymentRequestRecord,
  sms: SmsLogRecord,
): Promise<void> {
  if (reqItem.status !== 'Pending') return;
  if (sms.provider !== reqItem.method || sms.trxId !== reqItem.trxId) return;

  reqItem.smsMatched = true;
  reqItem.smsLogId = sms.id;
  reqItem.matchedSmsAmount = sms.amount;
  reqItem.updatedAt = new Date().toISOString();
  sms.matchedRequestId = reqItem.id;

  if (Math.round(sms.amount) !== Math.round(reqItem.amount)) {
    reqItem.smsAmountMismatch = true;
    reqItem.reviewNote = `Amount mismatch: SMS ৳${sms.amount} vs Request ৳${reqItem.amount}`;
    sms.matchStatus = 'AmountMismatch';
    return;
  }

  reqItem.smsAmountMismatch = false;
  const mode = db.smsForwarder?.verificationMode ?? 'official_api';

  if (mode === 'demo') {
    sms.matchStatus = 'Verified';
    finalizeVerifiedPaymentCredit(
      db,
      reqItem,
      'demo_sms_verified',
      'Demo Mode: Verified via matched SMS + TrxID + Amount',
    );
    return;
  }

  // Real/Official Mode: NEVER auto-verify solely on SMS receipt! Require Official Payment API.
  const apiResult = await verifyWithOfficialGatewayApi(
    reqItem.method,
    reqItem.trxId,
    reqItem.amount,
  );
  if (apiResult.verified) {
    sms.matchStatus = 'Verified';
    finalizeVerifiedPaymentCredit(db, reqItem, 'official_api_verified', apiResult.reason);
  } else {
    sms.matchStatus = 'Matched';
    reqItem.reviewNote = `SMS Matched (৳${sms.amount}). ${apiResult.reason}`;
  }
}

function saveDb(db: StoredDb): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

function isUserAdmin(
  user: StoredUser | null | undefined,
  token: string | null,
  db: StoredDb,
): boolean {
  if (!user || !token) return false;
  if (user.email.toLowerCase() !== ADMIN_EMAIL) return false;
  if (user.role !== 'admin') return false;
  return Boolean(db.adminSessions?.[token]);
}

function sanitizeUser(u: StoredUser, isAdminFlag = false) {
  const {passwordHash: _ph, role: _role, ...safe} = u;
  return {
    ...safe,
    banned: Boolean(safe.banned),
    dailyWithdrawUsed: safe.dailyWithdrawUsed ?? 0,
    isAdmin: isAdminFlag,
  };
}

function findPlayerByQuery(users: StoredUser[], rawQuery: string): StoredUser | undefined {
  const q = rawQuery.trim();
  const cleanDigits = q.replace(/^#/, '');
  return users.find(
    (u) =>
      u.id === q ||
      u.taId.toLowerCase() === q.toLowerCase() ||
      u.taId.replace(/^#/, '') === cleanDigits ||
      u.username.toLowerCase() === q.toLowerCase(),
  );
}

function getAuthToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function getAuthenticatedSession(req: express.Request, db: StoredDb) {
  const token = getAuthToken(req);
  const userId = token ? db.sessions[token] ?? null : null;
  const user = userId ? db.users.find((u) => u.id === userId) ?? null : null;
  const isAdmin = isUserAdmin(user, token, db);
  return {token, user, isAdmin};
}

function sanitizeMatchesForUser(matches: any[], userId: string | null) {
  const now = Date.now();
  return matches.map((m) => {
    const isJoined = userId ? m.slots.some((s: any) => s.userId === userId) : false;
    const minsLeft = Math.floor((m.startsAtMs - now) / 60000);
    const canSeeRoom =
      m.status !== 'completed' &&
      isJoined &&
      minsLeft <= (m.roomVisibleBeforeMins ?? 10);

    return {
      ...m,
      roomId: m.status === 'completed' ? 'HIDDEN' : canSeeRoom ? m.roomId : 'LOCKED',
      roomPass: m.status === 'completed' ? 'HIDDEN' : canSeeRoom ? m.roomPass : 'LOCKED',
    };
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/bootstrap', (req, res) => {
    const db = loadDb();
    if (ensureSmsForwarderDefaults(db)) saveDb(db);
    const {user, isAdmin} = getAuthenticatedSession(req, db);
    const visibleNotifications = (db.notifications ?? []).filter(
      (n) => !n.userId || (user && n.userId === user.id),
    );

    res.json({
      user: user ? sanitizeUser(user, isAdmin) : null,
      matches: sanitizeMatchesForUser(db.matches, user ? user.id : null),
      transactions: user ? db.transactions.filter((t) => t.userId === user.id) : [],
      paymentRequests: user
        ? (db.paymentRequests ?? []).filter((p) => p.userId === user.id)
        : [],
      notifications: visibleNotifications,
      supportMessages: user
        ? db.supportMessages[user.id] ?? [
            {
              id: 'sup-init',
              sender: 'support',
              text: 'স্বাগতম T A TOUR লাইভ সাপোর্টে! যেকোনো সহায়তার জন্য মেসেজ দিন।',
              timeLabel: 'Online',
            },
          ]
        : [],
      adminSettings: db.adminSettings ?? DEFAULT_ADMIN_SETTINGS,
      leaderboard: computeLeaderboard(db.users),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const {identifier, password} = req.body ?? {};
    if (!identifier || !password) {
      return res.status(400).json({error: 'Please enter email/username and password.'});
    }
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const q = String(identifier)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .trim()
      .toLowerCase();
    const rawPass = String(password).replace(/[\u200B-\u200D\uFEFF]/g, '');
    const trimmedPass = rawPass.trim();

    const user = db.users.find(
      (u) => u.email.toLowerCase() === q || u.username.toLowerCase() === q,
    );
    const isTargetAdmin =
      Boolean(user) &&
      user!.email.toLowerCase() === ADMIN_EMAIL &&
      user!.role === 'admin';
    const envAdminPassword = (process.env.ADMIN_LOGIN_PASSWORD || '').trim();
    const passwordMatches = user
      ? isTargetAdmin && envAdminPassword
        ? timingSafeEqualToken(rawPass, envAdminPassword) ||
          timingSafeEqualToken(trimmedPass, envAdminPassword)
        : verifyPassword(rawPass, user.passwordHash) ||
          verifyPassword(trimmedPass, user.passwordHash)
      : false;
    if (!user || !passwordMatches) {
      return res.status(401).json({error: 'Invalid username/email or password.'});
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = user.id;
    if (isTargetAdmin) {
      db.adminSessions = db.adminSessions || {};
      db.adminSessions[token] = true;
    }
    const isAdmin = isUserAdmin(user, token, db);
    saveDb(db);

    res.json({
      token,
      user: sanitizeUser(user, isAdmin),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const {username, email, phone, password} = req.body ?? {};
    if (!username || !email || !phone || !password) {
      return res.status(400).json({error: 'All registration fields are required.'});
    }
    const cleanUser = String(username).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone).trim();

    if (cleanUser.length < 3 || cleanUser.length > 24) {
      return res.status(400).json({error: 'Username must be between 3 and 24 characters.'});
    }
    if (String(password).length < 6) {
      return res.status(400).json({error: 'Password must be at least 6 characters.'});
    }

    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    if (
      db.users.some(
        (u) =>
          u.email.toLowerCase() === cleanEmail ||
          u.username.toLowerCase() === cleanUser.toLowerCase(),
      )
    ) {
      return res.status(409).json({error: 'Username or email already registered.'});
    }

    const numericId = Math.floor(250018 + db.users.length + Math.random() * 899);
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      taId: `#${numericId}`,
      username: cleanUser,
      email: cleanEmail,
      phone: cleanPhone.startsWith('+88') ? cleanPhone : `+88${cleanPhone}`,
      passwordHash: hashPassword(String(password)),
      walletBalance: 50,
      winningBalance: 0,
      ffIgn: cleanUser,
      ffUid: '',
      totalKills: 0,
      matchesPlayed: 0,
      totalWon: 0,
      dailyWithdrawUsed: 0,
      role: 'player',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    db.transactions.unshift({
      id: `tx-${Date.now()}`,
      userId: newUser.id,
      type: 'deposit',
      amount: 50,
      method: 'Welcome Bonus',
      note: 'T A TOUR New Player Welcome Bonus',
      status: 'Completed',
      createdAt: new Date().toISOString(),
    });
    db.supportMessages[newUser.id] = [
      {
        id: `sup-${Date.now()}`,
        sender: 'support',
        text: `স্বাগতম ${newUser.username}! T A TOUR-এ রেজিস্ট্রেশন করার জন্য আপনাকে ৫০ টাকা ওয়েলকাম বোনাস দেওয়া হয়েছে।`,
        timeLabel: 'Just now',
      },
    ];

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = newUser.id;
    saveDb(db);

    res.json({
      token,
      user: sanitizeUser(newUser, false),
    });
  });

  app.post('/api/auth/google-sync', async (req, res) => {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      return res.status(401).json({error: 'Verified Firebase ID token is required.'});
    }

    let claims: VerifiedFirebaseClaims;
    try {
      claims = await verifyFirebaseIdToken(idToken);
    } catch (err) {
      return res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid Google authentication token.',
      });
    }

    const email = claims.email;
    const displayName = String(claims.name || req.body?.displayName || '').trim();
    const isVerifiedAdmin = false;

    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    let user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      const cleanName = (displayName || email.split('@')[0] || 'Player').slice(0, 24);
      const numericId = Math.floor(250018 + db.users.length + Math.random() * 899);
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        taId: `#${numericId}`,
        username: cleanName.length >= 3 ? cleanName : `${cleanName}_ta`,
        email,
        phone: '+8801700000000',
        passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
        walletBalance: 50,
        winningBalance: 0,
        ffIgn: cleanName,
        ffUid: '',
        totalKills: 0,
        matchesPlayed: 0,
        totalWon: 0,
        dailyWithdrawUsed: 0,
        role: 'player',
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      db.transactions.unshift({
        id: `tx-${Date.now()}`,
        userId: user.id,
        type: 'deposit',
        amount: 50,
        method: 'Welcome Bonus',
        note: 'T A TOUR Google Sign-In Welcome Bonus',
        status: 'Completed',
        createdAt: new Date().toISOString(),
      });
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = user.id;
    saveDb(db);

    res.json({
      token,
      user: sanitizeUser(user, isVerifiedAdmin),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getAuthToken(req);
    if (token) {
      const db = loadDb();
      delete db.sessions[token];
      if (db.adminSessions) delete db.adminSessions[token];
      saveDb(db);
    }
    res.json({ok: true});
  });

  app.get('/api/admin/auth-status', (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const {isAdmin} = getAuthenticatedSession(req, db);
    res.json({
      isAdmin,
      adminEmail: isAdmin ? ADMIN_EMAIL : '',
      passcodeConfigured: true,
    });
  });

  app.post('/api/admin/unlock', (_req, res) => {
    return res.status(403).json({
      error: 'Admin Panel requires signing in with the authorized Admin account on the Login page.',
    });
  });

  app.post('/api/profile/update', (req, res) => {
    const db = loadDb();
    const {user, isAdmin} = getAuthenticatedSession(req, db);
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const username = String(req.body?.username || '').trim();
    const ffIgn = String(req.body?.ffIgn || '').trim();
    const ffUid = String(req.body?.ffUid || '').trim();

    if (username.length < 3 || username.length > 24) {
      return res.status(400).json({error: 'Username must be 3-24 characters.'});
    }

    user.username = username;
    if (ffIgn) user.ffIgn = ffIgn;
    if (ffUid) user.ffUid = ffUid;
    saveDb(db);

    res.json({user: sanitizeUser(user, isAdmin)});
  });

  async function handlePlayerPaymentSubmit(
    req: express.Request,
    res: express.Response,
  ) {
    const db = loadDb();
    if (ensureSmsForwarderDefaults(db)) saveDb(db);
    const {user, isAdmin} = getAuthenticatedSession(req, db);
    if (!user) return res.status(401).json({error: 'Please sign in first.'});
    if (user.banned) return res.status(403).json({error: 'Your account is restricted.'});

    const amount = Math.round(Number(req.body?.amount));
    const rawMethod = String(req.body?.method || 'bKash').trim();
    const method: 'bKash' | 'Nagad' | null =
      rawMethod.toLowerCase() === 'bkash'
        ? 'bKash'
        : rawMethod.toLowerCase() === 'nagad'
          ? 'Nagad'
          : null;
    const senderNumber = String(req.body?.accountNumber || req.body?.senderNumber || '').trim();
    const trxId = String(req.body?.trxId || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

    if (!method) {
      return res.status(400).json({error: 'Only bKash or Nagad payment methods are supported.'});
    }
    if (!Number.isFinite(amount) || amount < 10 || amount > 50000) {
      return res.status(400).json({error: 'Deposit amount must be between ৳10 and ৳50,000.'});
    }
    if (!/^[A-Z0-9]{5,32}$/.test(trxId)) {
      return res.status(400).json({error: 'Enter a valid Transaction ID (5-32 alphanumeric characters).'});
    }

    const duplicateRequest = (db.paymentRequests ?? []).find(
      (p) => p.trxId.toUpperCase() === trxId,
    );
    const duplicateTx = db.transactions.find(
      (t) => t.trxId && String(t.trxId).toUpperCase() === trxId,
    );
    if (duplicateRequest || duplicateTx) {
      db.duplicateAlerts = db.duplicateAlerts || [];
      db.duplicateAlerts.unshift({
        id: `dup-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`,
        type: 'duplicate_player_request',
        provider: method,
        trxId,
        amount,
        userId: user.id,
        username: user.username,
        userTaId: user.taId,
        message: `Player ${user.username} (${user.taId}) attempted duplicate TrxID ${trxId} (৳${amount})`,
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      return res.status(409).json({
        error: 'এই Transaction ID ইতিমধ্যে ব্যবহার করা হয়েছে। একই TrxID একাধিকবার ব্যবহার করা যাবে না।',
      });
    }

    const nowIso = new Date().toISOString();
    const reqItem: PaymentRequestRecord = {
      id: `pay-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`,
      userId: user.id,
      username: user.username,
      userTaId: user.taId,
      method,
      amount,
      trxId,
      ...(senderNumber ? {senderNumber: senderNumber.slice(0, 24)} : {}),
      status: 'Pending',
      smsMatched: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const tx = {
      id: `tx-${Date.now()}`,
      paymentRequestId: reqItem.id,
      userId: user.id,
      type: 'deposit',
      amount,
      method,
      accountNumber: senderNumber || undefined,
      trxId,
      note: `${method} Payment Request (${trxId})`,
      status: 'Pending',
      createdAt: nowIso,
    };

    db.paymentRequests = db.paymentRequests || [];
    db.paymentRequests.unshift(reqItem);
    db.transactions.unshift(tx);

    // Check if matching SMS already arrived from forwarder
    const matchingSms = (db.smsLogs ?? []).find(
      (s) => s.provider === method && s.trxId === trxId && s.matchStatus !== 'Duplicate',
    );
    if (matchingSms) {
      await evaluateSmsAgainstPaymentRequest(db, reqItem, matchingSms);
    }

    saveDb(db);
    return res.json({
      user: sanitizeUser(user, isAdmin),
      transaction: tx,
      paymentRequest: reqItem,
    });
  }

  app.post('/api/payments/request', (req, res) => {
    void handlePlayerPaymentSubmit(req, res);
  });

  app.get('/api/payments/my', (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const {user} = getAuthenticatedSession(req, db);
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const requests = (db.paymentRequests ?? []).filter((p) => p.userId === user.id);
    res.json({paymentRequests: requests});
  });

  // Legacy deposit path routes cleanly through strict Payment Request verification (no unverified instant credit!)
  app.post('/api/wallet/deposit', (req, res) => {
    void handlePlayerPaymentSubmit(req, res);
  });

  app.post('/api/wallet/withdraw', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const amount = Number(req.body?.amount);
    const method = String(req.body?.method || 'bKash');
    const accountNumber = String(req.body?.accountNumber || '').trim();

    if ((user.dailyWithdrawUsed ?? 0) >= 2) {
      return res.status(400).json({error: 'Daily withdrawal limit (2/2) reached for 24 hours.'});
    }
    if (!Number.isFinite(amount) || amount < 100) {
      return res.status(400).json({error: 'Minimum withdraw amount is ৳100.'});
    }
    if (amount > user.winningBalance) {
      return res.status(400).json({error: 'Insufficient winning balance for withdrawal.'});
    }
    if (accountNumber.length < 11) {
      return res.status(400).json({error: 'Enter a valid 11-digit mobile number.'});
    }

    user.winningBalance -= Math.round(amount);
    user.dailyWithdrawUsed = (user.dailyWithdrawUsed ?? 0) + 1;
    const tx = {
      id: `tx-${Date.now()}`,
      userId: user.id,
      type: 'withdraw',
      amount: Math.round(amount),
      method,
      accountNumber,
      note: `${method} Withdraw to ${accountNumber}`,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(tx);
    saveDb(db);

    res.json({user: sanitizeUser(user), transaction: tx});
  });

  // Transfer Balance (Winning -> Deposited)
  app.post('/api/wallet/transfer', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount < 10) {
      return res.status(400).json({error: 'Minimum transfer amount is ৳10.'});
    }
    if (amount > user.winningBalance) {
      return res.status(400).json({error: 'Insufficient winning balance to transfer.'});
    }

    const cleanAmt = Math.round(amount);
    user.winningBalance -= cleanAmt;
    user.walletBalance += cleanAmt;

    const tx = {
      id: `tx-${Date.now()}`,
      userId: user.id,
      type: 'transfer',
      amount: cleanAmt,
      note: 'Transferred Winning Balance to Deposit Wallet',
      status: 'Completed',
      createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(tx);
    saveDb(db);

    res.json({user: sanitizeUser(user), transaction: tx});
  });

  // Daily Spin
  app.post('/api/daily-spin', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    if (user.lastDailySpinAt) {
      const elapsedMs = Date.now() - new Date(user.lastDailySpinAt).getTime();
      if (elapsedMs < 24 * 60 * 60 * 1000) {
        return res.status(400).json({error: 'You already claimed your Daily Spin today. Try again tomorrow!'});
      }
    }

    const rewards = [
      {label: '৳5 Bonus Cash', amount: 5},
      {label: '৳10 Bonus Cash', amount: 10},
      {label: '৳15 Bonus Cash', amount: 15},
      {label: '৳20 Free Match Pass', amount: 20},
      {label: '৳25 Mega Bonus', amount: 25},
    ];
    const pick = rewards[Math.floor(Math.random() * rewards.length)];

    user.walletBalance += pick.amount;
    user.lastDailySpinAt = new Date().toISOString();

    const tx = {
      id: `tx-${Date.now()}`,
      userId: user.id,
      type: 'deposit',
      amount: pick.amount,
      method: 'Daily Spin',
      note: `Daily Spin Reward: ${pick.label}`,
      status: 'Completed',
      createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(tx);
    saveDb(db);

    res.json({
      user: sanitizeUser(user),
      rewardLabel: pick.label,
      rewardAmount: pick.amount,
      transaction: tx,
    });
  });

  app.post('/api/matches/:id/join', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in to join a match.'});
    if (user.banned) return res.status(403).json({error: 'You are Banned.'});

    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) return res.status(404).json({error: 'Tournament match not found.'});
    if (match.status === 'completed') {
      return res.status(400).json({error: 'This match has already ended.'});
    }

    const totalFilled = Math.max(match.filledBaseCount, match.slots.length);
    if (totalFilled >= match.maxSlots) {
      return res.status(400).json({error: 'All slots are full for this match.'});
    }
    if (match.slots.some((s: any) => s.userId === user.id)) {
      return res.status(400).json({error: 'You have already joined this match.'});
    }

    const ffIgn = String(req.body?.ffIgn || '').trim();
    const ffUid = String(req.body?.ffUid || '').trim();
    const partnerIgn = String(req.body?.partnerIgn || '').trim();
    const squadName = String(req.body?.squadName || '').trim();

    if (ffIgn.length < 2) {
      return res.status(400).json({error: 'Please enter your Free Fire In-Game Name (IGN).'});
    }
    if (!/^\d{6,14}$/.test(ffUid)) {
      return res.status(400).json({error: 'Please enter a valid Free Fire Player UID (6-14 digits).'});
    }

    const totalBalance = user.walletBalance + user.winningBalance;
    if (totalBalance < match.entryFee) {
      return res.status(400).json({error: `Insufficient balance! Need ৳${match.entryFee} to join.`});
    }

    let remainingFee = match.entryFee;
    if (user.walletBalance >= remainingFee) {
      user.walletBalance -= remainingFee;
    } else {
      remainingFee -= user.walletBalance;
      user.walletBalance = 0;
      user.winningBalance -= remainingFee;
    }

    user.ffIgn = ffIgn;
    user.ffUid = ffUid;
    user.matchesPlayed += 1;

    const nextSlotNum = totalFilled + 1;
    const newSlot = {
      slotNumber: nextSlotNum,
      userId: user.id,
      username: user.username,
      ffIgn,
      ffUid,
      ...(partnerIgn ? {partnerIgn} : {}),
      ...(squadName ? {squadName} : {}),
      joinedAt: new Date().toISOString(),
    };

    match.slots.push(newSlot);
    match.filledBaseCount = totalFilled + 1;

    const tx = {
      id: `tx-${Date.now()}`,
      userId: user.id,
      type: 'entry_fee',
      amount: match.entryFee,
      note: `Joined ${match.subCategoryLabel} (${match.code})`,
      status: 'Completed',
      createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(tx);
    saveDb(db);

    res.json({
      user: sanitizeUser(user),
      match: sanitizeMatchesForUser([match], user.id)[0],
      transaction: tx,
    });
  });

  app.post('/api/support/message', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({error: 'Message cannot be empty.'});

    if (!db.supportMessages[user.id]) {
      db.supportMessages[user.id] = [];
    }

    const userMsg = {
      id: `sup-u-${Date.now()}`,
      sender: 'user',
      text,
      timeLabel: 'Just now',
    };
    db.supportMessages[user.id].push(userMsg);

    const lower = text.toLowerCase();
    let reply =
      'ধন্যবাদ! আমাদের T A TOUR সাপোর্ট টিম আপনার মেসেজ পেয়েছে। দ্রুত সমাধানের জন্য আপনার T A ID ও ম্যাচ কোড উল্লেখ করুন।';
    if (lower.includes('room') || lower.includes('id') || lower.includes('pass') || lower.includes('পাসওয়ার্ড')) {
      reply =
        'ম্যাচ শুরুর ২ থেকে ১০ মিনিট আগে "Room" বাটনে কাস্টম রুম আইডি ও পাসওয়ার্ড অটোমেটিক দেখানো হবে। অবশ্যই ম্যাচ জয়েন করা থাকতে হবে।';
    } else if (lower.includes('deposit') || lower.includes('bkash') || lower.includes('nagad') || lower.includes('টাকা')) {
      reply =
        'ওয়ালেটে গিয়ে Add Money-তে ক্লিক করে পরিমাণ, এরপর bKash/Nagad সিলেক্ট করে নাম্বারে টাকা পাঠিয়ে Transaction ID বসিয়ে Verify করুন।';
    } else if (lower.includes('withdraw') || lower.includes('উইথড্র')) {
      reply =
        'সর্বনিম্ন ১০০ টাকা হলে bKash, Nagad বা Rocket-এ উইথড্র রিকোয়েস্ট পাঠাতে পারবেন (প্রতিদিন সর্বোচ্চ ২ বার)।';
    }

    const supportMsg = {
      id: `sup-s-${Date.now() + 1}`,
      sender: 'support',
      text: reply,
      timeLabel: 'Just now',
    };
    db.supportMessages[user.id].push(supportMsg);
    saveDb(db);

    res.json({messages: db.supportMessages[user.id]});
  });

  app.post('/api/notifications/match-reminder', (req, res) => {
    const db = loadDb();
    const {user} = getAuthenticatedSession(req, db);
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const matchId = String(req.body?.matchId || '').trim();
    const match = db.matches.find((m) => m.id === matchId);
    if (!match) return res.status(404).json({error: 'Match not found.'});

    const isJoined = Array.isArray(match.slots) && match.slots.some((s: any) => s.userId === user.id);
    if (!isJoined) {
      return res.status(403).json({error: 'You have not joined this match.'});
    }
    if (match.status === 'completed') {
      return res.status(400).json({error: 'Match already completed.'});
    }

    const msLeft = Number(match.startsAtMs || 0) - Date.now();
    if (msLeft > 10 * 60 * 1000 + 30_000 || msLeft < -5 * 60 * 1000) {
      return res.status(400).json({error: 'Match is outside the 10-minute pre-start reminder window.'});
    }

    const notifId = `notif-match-10m-${user.id}-${match.id}`;
    const existing = db.notifications.find((n) => n.id === notifId);
    if (existing) {
      const visibleNotifications = db.notifications.filter(
        (n) => !n.userId || n.userId === user.id,
      );
      return res.json({created: false, notification: existing, notifications: visibleNotifications});
    }

    const minsLeft = Math.max(1, Math.ceil(msLeft / 60000));
    const newNotif = {
      id: notifId,
      userId: user.id,
      matchId: match.id,
      title: `Match ${match.code} starts in ${minsLeft} min!`,
      body: `${match.subCategoryLabel} (${match.map}) শুরু হতে আর মাত্র ${minsLeft} মিনিট বাকি। Room বাটনে কাস্টম আইডি ও পাসওয়ার্ড চেক করুন।`,
      timeLabel: 'Just now',
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(newNotif);
    saveDb(db);

    const visibleNotifications = db.notifications.filter(
      (n) => !n.userId || n.userId === user.id,
    );
    return res.json({created: true, notification: newNotif, notifications: visibleNotifications});
  });

  app.post('/api/notifications/read', (req, res) => {
    const db = loadDb();
    const {user} = getAuthenticatedSession(req, db);
    db.notifications = db.notifications.map((n) =>
      !n.userId || (user && n.userId === user.id) ? {...n, read: true} : n,
    );
    saveDb(db);
    const visibleNotifications = db.notifications.filter(
      (n) => !n.userId || (user && n.userId === user.id),
    );
    res.json({notifications: visibleNotifications});
  });

  // Secure SMS Forwarder Webhook Endpoint (bKash & Nagad)
  app.post('/api/webhook/sms-forwarder', async (req, res) => {
    const db = loadDb();
    if (ensureSmsForwarderDefaults(db)) saveDb(db);
    const config = db.smsForwarder!;

    const authHeader = String(req.headers.authorization || '').trim();
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(
      req.headers['x-webhook-token'] || req.headers['x-api-key'] || '',
    ).trim();
    const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
    const bodyToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const providedToken = bearerToken || headerToken || queryToken || bodyToken;

    if (!timingSafeEqualToken(providedToken, config.webhookToken)) {
      config.connectionStatus = 'Error';
      config.lastError = 'Unauthorized webhook request rejected (invalid token).';
      saveDb(db);
      return res.status(401).json({ok: false, error: 'Unauthorized webhook token.'});
    }

    // Ping / Connection Health Test
    if (req.body?.ping === true) {
      const nowIso = new Date().toISOString();
      config.connectionStatus = 'Connected';
      config.lastConnectedAt = nowIso;
      config.lastError = null;
      saveDb(db);
      return res.json({
        ok: true,
        ping: true,
        connectionStatus: config.connectionStatus,
        lastConnectedAt: nowIso,
      });
    }

    const rawSender = String(req.body?.from || req.body?.sender || '').trim();
    const rawMessage = String(
      req.body?.message || req.body?.text || req.body?.body || req.body?.content || '',
    ).trim();

    // Strict Security Policy: NEVER collect or store PIN, OTP, or Password SMS
    if (isSensitivePinOtpSms(rawSender, rawMessage)) {
      return res.status(422).json({
        ok: false,
        blocked: true,
        error: 'OTP/PIN/Password SMS blocked by security filter and never stored.',
      });
    }

    const parsedResult = parsePaymentSms(rawSender, rawMessage, config);
    if (!parsedResult.ok) {
      const errMsg = 'error' in parsedResult ? parsedResult.error : 'Invalid SMS payload.';
      config.lastError = errMsg;
      config.connectionStatus = 'Error';
      saveDb(db);
      return res.status(400).json({ok: false, error: errMsg});
    }

    const parsed = parsedResult.parsed;
    const nowIso = new Date().toISOString();
    config.connectionStatus = 'Connected';
    config.lastConnectedAt = nowIso;
    config.lastSmsAt = nowIso;
    config.lastError = null;

    db.smsLogs = db.smsLogs || [];
    const existingSms = db.smsLogs.find(
      (s) => s.provider === parsed.provider && s.trxId === parsed.trxId,
    );
    if (existingSms) {
      db.duplicateAlerts = db.duplicateAlerts || [];
      const dupAlert: DuplicateAlertRecord = {
        id: `dup-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`,
        type: 'duplicate_sms',
        provider: parsed.provider,
        trxId: parsed.trxId,
        amount: parsed.amount,
        message: `Duplicate ${parsed.provider} SMS detected for TrxID ${parsed.trxId} (৳${parsed.amount})`,
        createdAt: nowIso,
      };
      db.duplicateAlerts.unshift(dupAlert);
      saveDb(db);
      return res.status(409).json({
        ok: false,
        duplicate: true,
        error: 'Duplicate SMS Transaction ID rejected.',
        alert: dupAlert,
      });
    }

    const smsLog: SmsLogRecord = {
      id: `sms-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`,
      provider: parsed.provider,
      trxId: parsed.trxId,
      amount: parsed.amount,
      maskedSender: parsed.maskedSender,
      sanitizedSummary: parsed.sanitizedSummary,
      matchStatus: 'Unmatched',
      receivedAt: nowIso,
    };
    db.smsLogs.unshift(smsLog);
    config.totalSmsReceived = (config.totalSmsReceived || 0) + 1;

    // Cross-check against Pending Payment Requests
    const pendingReq = (db.paymentRequests ?? []).find(
      (p) => p.status === 'Pending' && p.method === parsed.provider && p.trxId === parsed.trxId,
    );
    if (pendingReq) {
      await evaluateSmsAgainstPaymentRequest(db, pendingReq, smsLog);
    }

    saveDb(db);
    return res.json({
      ok: true,
      smsLog,
      matchedRequest: pendingReq || null,
      connectionStatus: config.connectionStatus,
    });
  });

  // Admin Authorization Gate for all /api/admin/* endpoints
  app.use('/api/admin', (req, res, next) => {
    if (req.path === '/auth-status' || req.path === '/unlock') {
      return next();
    }
    const db = loadDb();
    if (ensureSmsForwarderDefaults(db)) saveDb(db);
    const {user, isAdmin} = getAuthenticatedSession(req, db);
    if (!user) {
      return res.status(401).json({error: 'Please sign in first.'});
    }
    if (!isAdmin) {
      return res.status(403).json({
        error: 'Forbidden: Only authorized Admin can access Admin Panel resources.',
      });
    }
    return next();
  });

  app.get('/api/admin/sms-forwarder', (req, res) => {
    const db = loadDb();
    if (ensureSmsForwarderDefaults(db)) saveDb(db);
    const config = db.smsForwarder!;
    res.json({
      webhookUrl: buildWebhookUrl(req),
      webhookToken: config.webhookToken,
      connectionStatus: config.connectionStatus,
      lastConnectedAt: config.lastConnectedAt,
      lastSmsAt: config.lastSmsAt,
      lastError: config.lastError,
      totalSmsReceived: config.totalSmsReceived,
      bkashFilter: config.bkashFilter,
      nagadFilter: config.nagadFilter,
      verificationMode: config.verificationMode,
      officialApiConfigured: getOfficialGatewayConfigStatus(),
      smsLogs: (db.smsLogs ?? []).slice(0, 100),
    });
  });

  app.patch('/api/admin/sms-forwarder/config', (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const config = db.smsForwarder!;
    const b = req.body ?? {};

    if (b.verificationMode === 'demo' || b.verificationMode === 'official_api') {
      config.verificationMode = b.verificationMode;
    }

    const normalizeList = (val: unknown, fallback: string[]) => {
      if (Array.isArray(val)) {
        return val.map((x) => String(x).trim()).filter(Boolean).slice(0, 15);
      }
      if (typeof val === 'string') {
        return val
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 15);
      }
      return fallback;
    };

    if (b.bkashFilter && typeof b.bkashFilter === 'object') {
      config.bkashFilter = {
        enabled: Boolean(b.bkashFilter.enabled),
        senders: normalizeList(b.bkashFilter.senders, config.bkashFilter.senders),
        keywords: normalizeList(b.bkashFilter.keywords, config.bkashFilter.keywords),
      };
    }
    if (b.nagadFilter && typeof b.nagadFilter === 'object') {
      config.nagadFilter = {
        enabled: Boolean(b.nagadFilter.enabled),
        senders: normalizeList(b.nagadFilter.senders, config.nagadFilter.senders),
        keywords: normalizeList(b.nagadFilter.keywords, config.nagadFilter.keywords),
      };
    }

    saveDb(db);
    res.json({
      webhookUrl: buildWebhookUrl(req),
      webhookToken: config.webhookToken,
      connectionStatus: config.connectionStatus,
      lastConnectedAt: config.lastConnectedAt,
      lastSmsAt: config.lastSmsAt,
      lastError: config.lastError,
      totalSmsReceived: config.totalSmsReceived,
      bkashFilter: config.bkashFilter,
      nagadFilter: config.nagadFilter,
      verificationMode: config.verificationMode,
      officialApiConfigured: getOfficialGatewayConfigStatus(),
      smsLogs: (db.smsLogs ?? []).slice(0, 100),
    });
  });

  app.post('/api/admin/sms-forwarder/regenerate-token', (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const config = db.smsForwarder!;
    config.webhookToken = crypto.randomBytes(24).toString('hex');
    config.connectionStatus = 'Disconnected';
    config.lastError = null;
    saveDb(db);
    res.json({
      webhookUrl: buildWebhookUrl(req),
      webhookToken: config.webhookToken,
      connectionStatus: config.connectionStatus,
    });
  });

  app.post('/api/admin/sms-forwarder/test', async (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const config = db.smsForwarder!;
    const started = Date.now();

    try {
      const loopbackUrl = 'http://127.0.0.1:3000/api/webhook/sms-forwarder';
      const resp = await fetch(loopbackUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.webhookToken}`,
        },
        body: JSON.stringify({ping: true, sender: 'SystemTest'}),
      });
      const data = (await resp.json().catch(() => ({}))) as any;
      const latencyMs = Date.now() - started;

      if (!resp.ok || !data.ok) {
        const freshDb = loadDb();
        ensureSmsForwarderDefaults(freshDb);
        freshDb.smsForwarder!.connectionStatus = 'Error';
        freshDb.smsForwarder!.lastError = data.error || `HTTP ${resp.status}`;
        saveDb(freshDb);
        return res.status(resp.status).json({
          ok: false,
          httpStatus: resp.status,
          latencyMs,
          connectionStatus: 'Error',
          error: freshDb.smsForwarder!.lastError,
        });
      }

      return res.json({
        ok: true,
        httpStatus: resp.status,
        latencyMs,
        connectionStatus: data.connectionStatus || 'Connected',
        lastConnectedAt: data.lastConnectedAt,
        webhookUrl: buildWebhookUrl(req),
      });
    } catch (err) {
      config.connectionStatus = 'Error';
      config.lastError = err instanceof Error ? err.message : 'Loopback webhook test failed.';
      saveDb(db);
      return res.status(500).json({
        ok: false,
        connectionStatus: 'Error',
        error: config.lastError,
      });
    }
  });

  app.post('/api/admin/sms-forwarder/demo-simulate', async (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const config = db.smsForwarder!;
    if (config.verificationMode !== 'demo') {
      return res.status(400).json({
        error: 'Switch Verification Mode to Demo Mode to run experimental webhook tests.',
      });
    }

    const from = String(req.body?.from || 'bKash').trim();
    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({error: 'Sample SMS message is required.'});
    }

    const resp = await fetch('http://127.0.0.1:3000/api/webhook/sms-forwarder', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.webhookToken}`,
      },
      body: JSON.stringify({from, message}),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok) {
      return res.status(resp.status).json(data);
    }
    return res.json(data);
  });

  app.get('/api/admin/payments', (_req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const requests = db.paymentRequests ?? [];
    const alerts = db.duplicateAlerts ?? [];
    const logs = db.smsLogs ?? [];

    res.json({
      summary: {
        total: requests.length,
        pending: requests.filter((r) => r.status === 'Pending').length,
        verified: requests.filter((r) => r.status === 'Verified').length,
        rejected: requests.filter((r) => r.status === 'Rejected').length,
        duplicateAlerts: alerts.length,
      },
      requests,
      duplicateAlerts: alerts,
      smsLogs: logs,
    });
  });

  app.post('/api/admin/payments/:id/review', async (req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);
    const reqItem = (db.paymentRequests ?? []).find((p) => p.id === req.params.id);
    if (!reqItem) {
      return res.status(404).json({error: 'Payment request not found.'});
    }
    if (reqItem.status !== 'Pending') {
      return res.status(400).json({error: `Payment is already ${reqItem.status}.`});
    }

    const action = req.body?.action;
    const reviewNote = String(req.body?.reviewNote || '').trim().slice(0, 240);
    const nowIso = new Date().toISOString();

    if (action === 'approve') {
      finalizeVerifiedPaymentCredit(
        db,
        reqItem,
        'admin_manual_review',
        reviewNote || 'Approved by Admin manual review',
      );
      if (reqItem.smsLogId) {
        const linkedSms = (db.smsLogs ?? []).find((s) => s.id === reqItem.smsLogId);
        if (linkedSms) linkedSms.matchStatus = 'Verified';
      }
      saveDb(db);
      const owner = db.users.find((u) => u.id === reqItem.userId);
      return res.json({
        paymentRequest: reqItem,
        user: owner ? sanitizeUser(owner, owner.role === 'admin') : null,
      });
    }

    if (action === 'reject') {
      reqItem.status = 'Rejected';
      reqItem.reviewNote = reviewNote || 'Rejected by Admin manual review';
      reqItem.updatedAt = nowIso;
      const existingTx = db.transactions.find(
        (t) => t.paymentRequestId === reqItem.id || (t.trxId === reqItem.trxId && t.userId === reqItem.userId),
      );
      if (existingTx) {
        existingTx.status = 'Rejected';
        existingTx.note = `${reqItem.method} Rejected (${reqItem.trxId})`;
      }
      saveDb(db);
      const owner = db.users.find((u) => u.id === reqItem.userId);
      return res.json({
        paymentRequest: reqItem,
        user: owner ? sanitizeUser(owner, owner.role === 'admin') : null,
      });
    }

    return res.status(400).json({error: 'Invalid review action.'});
  });

  app.get('/api/admin/overview', (_req, res) => {
    const db = loadDb();
    ensureSmsForwarderDefaults(db);

    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const enrichedTransactions = db.transactions.map((tx) => {
      const owner = userMap.get(tx.userId);
      return {
        ...tx,
        username: owner?.username ?? 'Player',
        userTaId: owner?.taId ?? '#000000',
      };
    });

    res.json({
      users: db.users.map((u) => sanitizeUser(u, u.role === 'admin')),
      matches: db.matches,
      transactions: enrichedTransactions,
      adminSettings: db.adminSettings ?? DEFAULT_ADMIN_SETTINGS,
    });
  });

  app.post('/api/admin/matches', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const body = req.body ?? {};
    const subCategoryId = String(body.subCategoryId || 'br-duo');
    const modeId = subCategoryId.startsWith('br')
      ? 'br'
      : subCategoryId.startsWith('cs')
        ? 'cs'
        : 'lw';

    const subLabelMap: Record<string, string> = {
      'br-solo': 'BR Solo',
      'br-duo': 'BR Duo',
      'br-esports': 'BR E-Sports PRO League',
      'cs-4v4': 'CS 4v4',
      'cs-1v1': 'CS 1v1',
      'cs-headshot': 'CS Headshot Only',
      'lw-1v1': 'LW 1v1',
      'lw-2v2': 'LW 2v2',
      'lw-1hp': 'LW 1 HP',
      'lw-losetowin': 'LW Lose To Win',
    };

    const title = String(body.title || '').trim();
    if (!title) {
      return res.status(400).json({error: 'Please enter a match title.'});
    }

    const startsAtMs = body.startsAtMs ? Number(body.startsAtMs) : Date.now() + 60 * 60 * 1000;
    const scheduleLabel =
      String(body.scheduleLabel || '').trim() ||
      new Date(startsAtMs).toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

    const entryFee = Math.max(0, Math.round(Number(body.entryFee ?? 10)));
    const perKill = Math.max(0, Math.round(Number(body.perKill ?? 5)));
    const winPrize = Math.max(0, Math.round(Number(body.winPrize ?? 200)));
    const maxSlots = Math.max(2, Math.round(Number(body.maxSlots ?? 48)));
    const positionPrizes: number[] = Array.isArray(body.positionPrizes)
      ? body.positionPrizes.slice(0, 5).map((n: any) => Math.max(0, Math.round(Number(n) || 0)))
      : [winPrize, 0, 0, 0, 0];

    const prizeTiers = positionPrizes
      .map((amt, i) => ({
        rank: `${i + 1}${i === 0 ? 'st' : i === 1 ? 'nd' : i === 2 ? 'rd' : 'th'} Place`,
        amount: amt,
      }))
      .filter((t) => t.amount > 0);

    if (prizeTiers.length === 0 && winPrize > 0) {
      prizeTiers.push({rank: '1st Place (Booyah)', amount: winPrize});
    }

    const codeNum = Math.floor(141500 + Math.random() * 8000);
    const rules =
      db.adminSettings?.categoryRules?.[subCategoryId] ??
      DEFAULT_CATEGORY_RULES[subCategoryId] ??
      DEFAULT_RULES_BR;

    const newMatch = {
      id: `m-${Date.now()}`,
      code: `#${codeNum}`,
      modeId,
      subCategoryId,
      subCategoryLabel: subLabelMap[subCategoryId] || 'BR Match',
      title,
      scheduleLabel,
      startsAtMs,
      winPrize,
      perKill,
      entryFee,
      entryType: body.entryType || 'Duo',
      map: String(body.map || 'Bermuda'),
      pov: body.pov === 'FPP' ? 'FPP' : 'TPP',
      device: body.device || 'MOBILE',
      maxSlots,
      filledBaseCount: 0,
      slots: [],
      roomId: String(body.roomId || '').trim() || 'LOCKED',
      roomPass: String(body.roomPass || '').trim() || 'LOCKED',
      roomVisibleBeforeMins: 10,
      status: 'upcoming',
      prizeTiers,
      positionPrizes,
      prizePoolDetails: String(body.prizePoolDetails || '').trim(),
      rules,
    };

    db.matches.unshift(newMatch);
    saveDb(db);
    res.json({match: newMatch});
  });

  app.patch('/api/admin/matches/:id', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) return res.status(404).json({error: 'Match not found.'});

    const b = req.body ?? {};
    if (b.title !== undefined) match.title = String(b.title).trim() || match.title;
    if (b.scheduleLabel !== undefined) match.scheduleLabel = String(b.scheduleLabel).trim();
    if (b.startsAtMs !== undefined) match.startsAtMs = Number(b.startsAtMs);
    if (b.entryFee !== undefined) match.entryFee = Math.max(0, Math.round(Number(b.entryFee)));
    if (b.perKill !== undefined) match.perKill = Math.max(0, Math.round(Number(b.perKill)));
    if (b.winPrize !== undefined) match.winPrize = Math.max(0, Math.round(Number(b.winPrize)));
    if (b.maxSlots !== undefined) match.maxSlots = Math.max(2, Math.round(Number(b.maxSlots)));
    if (b.roomId !== undefined) match.roomId = String(b.roomId).trim() || 'LOCKED';
    if (b.roomPass !== undefined) match.roomPass = String(b.roomPass).trim() || 'LOCKED';
    if (b.map !== undefined) match.map = String(b.map);
    if (b.pov !== undefined) match.pov = b.pov === 'FPP' ? 'FPP' : 'TPP';
    if (b.status !== undefined && ['upcoming', 'live', 'completed'].includes(b.status)) {
      match.status = b.status;
    }

    saveDb(db);
    res.json({match});
  });

  app.delete('/api/admin/matches/:id', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const matchId = req.params.id;
    const prevLen = db.matches.length;
    db.matches = db.matches.filter((m) => m.id !== matchId);
    if (db.matches.length === prevLen) {
      return res.status(404).json({error: 'Match not found.'});
    }
    if (!db.deletedMatchIds) db.deletedMatchIds = [];
    if (!db.deletedMatchIds.includes(matchId)) {
      db.deletedMatchIds.push(matchId);
    }
    saveDb(db);
    res.json({ok: true});
  });

  app.post('/api/admin/matches/:id/send-player-prize', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) return res.status(404).json({error: 'Match not found.'});

    const body = req.body ?? {};
    const kills = Math.max(0, Math.round(Number(body.kills) || 0));
    const position = Math.max(0, Math.round(Number(body.position) || 0)); // 0 = kill only (no position prize)
    const extraPrize = Math.max(0, Math.round(Number(body.extraPrize) || 0));
    const playerName = String(body.playerName || '').trim();

    if (!playerName && !body.userId) {
      return res.status(400).json({error: 'Player name or ID is required.'});
    }

    const posPrizes: number[] = Array.isArray(match.positionPrizes)
      ? match.positionPrizes
      : match.prizeTiers?.map((t: any) => Number(t.amount) || 0) ?? [match.winPrize || 0];

    const positionPrize =
      position >= 1 && position <= posPrizes.length
        ? Number(posPrizes[position - 1] || 0)
        : position === 1
          ? Number(match.winPrize || 0)
          : 0;
    const killPrize = kills * (Number(match.perKill) || 0);
    const totalWinning = killPrize + positionPrize + extraPrize;

    const targetUser =
      (body.userId && db.users.find((u) => u.id === body.userId)) ||
      findPlayerByQuery(db.users, playerName);

    if (targetUser && totalWinning > 0) {
      targetUser.winningBalance += totalWinning;
      targetUser.totalWon += totalWinning;
      targetUser.totalKills += kills;

      db.transactions.unshift({
        id: `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        userId: targetUser.id,
        type: 'winning',
        amount: totalWinning,
        note: `Match ${match.code} ${position > 0 ? `#${position} Place + ` : ''}${kills} Kills Prize`,
        status: 'Completed',
        createdAt: new Date().toISOString(),
      });
    }

    if (Array.isArray(match.slots)) {
      const slot = match.slots.find(
        (s: any) =>
          (body.slotNumber && s.slotNumber === Number(body.slotNumber)) ||
          (body.userId && s.userId === body.userId),
      );
      if (slot) {
        slot.prizeSent = true;
        slot.prizeAmount = totalWinning;
        slot.kills = kills;
        slot.position = position;
      }
    }

    const displayName = playerName || targetUser?.ffIgn || targetUser?.username || 'Player';
    const currentResults: any[] = Array.isArray(match.results) ? [...match.results] : [];
    const effectiveRank = position > 0 ? position : currentResults.length + 1;

    const existingIdx = currentResults.findIndex(
      (r) => r.playerName.toLowerCase() === displayName.toLowerCase(),
    );
    const resultRow = {
      rank: effectiveRank,
      playerName: displayName,
      kills,
      winning: totalWinning,
    };
    if (existingIdx >= 0) {
      currentResults[existingIdx] = resultRow;
    } else {
      currentResults.push(resultRow);
    }
    currentResults.sort((a, b) => a.rank - b.rank);

    match.results = currentResults;
    match.status = 'completed';
    saveDb(db);

    res.json({match, totalWinning});
  });

  app.post('/api/admin/matches/:id/give-prize', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) return res.status(404).json({error: 'Match not found.'});

    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    if (entries.length === 0) {
      return res.status(400).json({error: 'Add at least one player result to distribute prizes.'});
    }

    const posPrizes: number[] = Array.isArray(match.positionPrizes)
      ? match.positionPrizes
      : match.prizeTiers?.map((t: any) => Number(t.amount) || 0) ?? [match.winPrize || 0];

    const leaderboardResults: any[] = [];

    for (const entry of entries) {
      const kills = Math.max(0, Math.round(Number(entry.kills) || 0));
      const pos = Math.max(1, Math.round(Number(entry.position) || 1));
      const posPrize = pos >= 1 && pos <= posPrizes.length ? Number(posPrizes[pos - 1] || 0) : 0;
      const customExtra = Math.max(0, Math.round(Number(entry.extraPrize) || 0));
      const totalWinning = kills * (Number(match.perKill) || 0) + posPrize + customExtra;

      const targetUser =
        (entry.userId && db.users.find((u) => u.id === entry.userId)) ||
        findPlayerByQuery(db.users, String(entry.playerName || ''));

      if (targetUser && totalWinning > 0) {
        targetUser.winningBalance += totalWinning;
        targetUser.totalWon += totalWinning;
        targetUser.totalKills += kills;

        db.transactions.unshift({
          id: `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          userId: targetUser.id,
          type: 'winning',
          amount: totalWinning,
          note: `Match ${match.code} #${pos} Place + ${kills} Kills Prize`,
          status: 'Completed',
          createdAt: new Date().toISOString(),
        });
      }

      leaderboardResults.push({
        rank: pos,
        playerName: String(entry.playerName || targetUser?.ffIgn || targetUser?.username || 'Player'),
        kills,
        winning: totalWinning,
      });
    }

    leaderboardResults.sort((a, b) => a.rank - b.rank);
    match.results = leaderboardResults;
    match.status = 'completed';
    saveDb(db);

    res.json({match});
  });

  app.post('/api/admin/wallet-requests/:txId/action', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const tx = db.transactions.find((t) => t.id === req.params.txId);
    if (!tx) return res.status(404).json({error: 'Transaction request not found.'});
    if (tx.status !== 'Pending') {
      return res.status(400).json({error: 'This request has already been processed.'});
    }

    const action = req.body?.action;
    const owner = db.users.find((u) => u.id === tx.userId);

    if (action === 'approve') {
      tx.status = 'Completed';
      if (tx.type === 'deposit' && owner) {
        owner.walletBalance += Number(tx.amount) || 0;
      }
    } else if (action === 'reject') {
      tx.status = 'Rejected';
      if (tx.type === 'withdraw' && owner) {
        owner.winningBalance += Number(tx.amount) || 0;
      }
    } else {
      return res.status(400).json({error: 'Invalid action.'});
    }

    saveDb(db);
    res.json({transaction: tx});
  });

  app.post('/api/admin/refund', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const playerQuery = String(req.body?.playerId || '').trim();
    const amount = Math.round(Number(req.body?.amount));

    if (!playerQuery) {
      return res.status(400).json({error: 'Please enter Player ID (e.g. 250017).'});
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({error: 'Enter a valid refund amount greater than 0.'});
    }

    const target = findPlayerByQuery(db.users, playerQuery);
    if (!target) {
      return res.status(404).json({error: `Player "${playerQuery}" not found.`});
    }

    target.walletBalance += amount;
    const tx = {
      id: `tx-${Date.now()}`,
      userId: target.id,
      type: 'refund',
      amount,
      method: 'Admin Refund',
      note: `Admin Refund to ${target.taId}`,
      status: 'Completed',
      createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(tx);
    saveDb(db);

    res.json({user: sanitizeUser(target), transaction: tx});
  });

  app.post('/api/admin/ban', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const playerQuery = String(req.body?.playerId || '').trim();
    const ban = req.body?.ban !== false;
    if (!playerQuery) {
      return res.status(400).json({error: 'Please enter Player ID.'});
    }

    const target = findPlayerByQuery(db.users, playerQuery);
    if (!target) {
      return res.status(404).json({error: `Player "${playerQuery}" not found.`});
    }

    target.banned = ban;
    saveDb(db);
    res.json({user: sanitizeUser(target)});
  });

  app.post('/api/admin/rules', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const subCategoryId = String(req.body?.subCategoryId || '').trim();
    const rulesRaw = Array.isArray(req.body?.rules) ? req.body.rules : [];
    const rules = rulesRaw.map((r: any) => String(r).trim()).filter(Boolean);

    if (!subCategoryId) {
      return res.status(400).json({error: 'Please select a category.'});
    }

    const current = db.adminSettings ?? {...DEFAULT_ADMIN_SETTINGS};
    current.categoryRules = {
      ...DEFAULT_CATEGORY_RULES,
      ...(current.categoryRules || {}),
      [subCategoryId]: rules,
    };
    db.adminSettings = current;

    for (const m of db.matches) {
      if (m.subCategoryId === subCategoryId && m.status !== 'completed') {
        m.rules = rules;
      }
    }

    saveDb(db);
    res.json({adminSettings: current});
  });

  app.post('/api/admin/notice', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const welcomeNotice = String(req.body?.welcomeNotice || '').trim();
    if (!welcomeNotice) {
      return res.status(400).json({error: 'Notice text cannot be empty.'});
    }

    const current = db.adminSettings ?? {...DEFAULT_ADMIN_SETTINGS};
    current.welcomeNotice = welcomeNotice;
    db.adminSettings = current;
    saveDb(db);
    res.json({adminSettings: current});
  });

  app.post(
    '/api/admin/upload-video',
    express.raw({type: ['video/*', 'application/octet-stream'], limit: '60mb'}),
    (req, res) => {
      const db = loadDb();
      const token = getAuthToken(req);
      const userId = token ? db.sessions[token] : null;
      const user = userId ? db.users.find((u) => u.id === userId) : null;
      if (!user) return res.status(401).json({error: 'Please sign in first.'});

      const bodyBuf = req.body;
      if (!Buffer.isBuffer(bodyBuf) || bodyBuf.length === 0) {
        return res.status(400).json({error: 'No video file received. Please pick a video from gallery.'});
      }

      const rawHeaderName = String(req.headers['x-video-filename'] || 'video.mp4');
      let decodedName = 'video.mp4';
      try {
        decodedName = decodeURIComponent(rawHeaderName);
      } catch {
        decodedName = rawHeaderName;
      }
      const extMatch = path.extname(decodedName).toLowerCase().replace(/[^a-z0-9.]/g, '');
      const allowedExts = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.3gp']);
      const ext = allowedExts.has(extMatch) ? extMatch : '.mp4';

      if (!fs.existsSync(VIDEOS_DIR)) {
        fs.mkdirSync(VIDEOS_DIR, {recursive: true});
      }
      const filename = `vid-${Date.now()}-${crypto.randomUUID().slice(0, 6)}${ext}`;
      const filePath = path.join(VIDEOS_DIR, filename);
      fs.writeFileSync(filePath, bodyBuf);

      res.json({url: `/api/videos/${filename}`});
    },
  );

  app.get('/api/videos/:filename', (req, res) => {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return res.status(400).json({error: 'Invalid video filename.'});
    }
    const resolved = path.resolve(VIDEOS_DIR, filename);
    if (!resolved.startsWith(path.resolve(VIDEOS_DIR) + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({error: 'Video not found.'});
    }
    res.sendFile(resolved);
  });

  app.post('/api/admin/videos', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const current = db.adminSettings ?? {...DEFAULT_ADMIN_SETTINGS};
    current.videos = {
      addMoneyUrl: String(req.body?.addMoneyUrl || '').trim(),
      roomIdUrl: String(req.body?.roomIdUrl || '').trim(),
      joinMatchUrl: String(req.body?.joinMatchUrl || '').trim(),
    };
    db.adminSettings = current;
    saveDb(db);
    res.json({adminSettings: current});
  });

  app.post('/api/admin/settings', (req, res) => {
    const db = loadDb();
    const token = getAuthToken(req);
    const userId = token ? db.sessions[token] : null;
    const user = userId ? db.users.find((u) => u.id === userId) : null;
    if (!user) return res.status(401).json({error: 'Please sign in first.'});

    const current = db.adminSettings ?? {...DEFAULT_ADMIN_SETTINGS};
    const whatsappNumber = String(req.body?.whatsappNumber ?? current.whatsappNumber).trim();
    const bkashNumber = String(req.body?.bkashNumber ?? current.bkashNumber).trim();
    const nagadNumber = String(req.body?.nagadNumber ?? current.nagadNumber).trim();
    const rocketNumber = String(req.body?.rocketNumber ?? current.rocketNumber).trim();

    const waDigits = whatsappNumber.replace(/[^\d]/g, '');
    if (waDigits.length < 10) {
      return res.status(400).json({error: 'Enter a valid WhatsApp number (e.g. 017XXXXXXXX).'});
    }

    const nextSettings: AdminSettingsRecord = {
      ...current,
      whatsappNumber,
      bkashNumber: bkashNumber || current.bkashNumber,
      nagadNumber: nagadNumber || current.nagadNumber,
      rocketNumber: rocketNumber || current.rocketNumber,
    };

    db.adminSettings = nextSettings;
    saveDb(db);
    res.json({adminSettings: nextSettings});
  });

  const resolveOriginFromRequest = (req: express.Request): string => {
    const xfProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    const xfHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
      .split(',')[0]
      .trim();
    const proto = xfHost.startsWith('localhost') || xfHost.startsWith('127.') ? 'http' : xfProto || 'https';
    return `${proto}://${xfHost}`;
  };

  const sanitizeApkUrl = (raw: unknown, fallback: string): string => {
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (!val) return fallback;
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin + parsed.pathname.replace(/\/+$/, '');
      }
    } catch {
      // ignore invalid URL
    }
    return fallback;
  };

  const getFallbackAppUrl = (primaryUrl: string): string => {
    if (primaryUrl.includes('ais-dev-')) {
      return primaryUrl.replace('ais-dev-', 'ais-pre-');
    }
    if (primaryUrl.includes('ais-pre-')) {
      return primaryUrl.replace('ais-pre-', 'ais-dev-');
    }
    return process.env.SHARED_APP_URL || process.env.APP_URL || primaryUrl;
  };

  app.get('/api/admin/apk/info', (req, res) => {
    const currentOrigin = resolveOriginFromRequest(req);
    const sharedUrl = getFallbackAppUrl(currentOrigin);
    const ready = isApkBuilderReady();
    let sampleInfo: {sizeBytes: number; sha256: string; filename: string; builtAt: string} | null = null;
    if (ready) {
      try {
        const built = buildSignedApk({
          targetUrl: currentOrigin,
          fallbackUrl: sharedUrl,
          appName: 'T A TOUR',
          versionName: '1.0.0',
        });
        sampleInfo = {
          sizeBytes: built.sizeBytes,
          sha256: built.sha256,
          filename: built.filename,
          builtAt: built.builtAt,
        };
      } catch {
        sampleInfo = null;
      }
    }
    res.json({
      ready,
      appName: 'T A TOUR',
      packageName: 'com.tatour.esports',
      versionName: '1.0.0',
      minAndroid: 'Android 7.0+ (API 24)',
      targetAndroid: 'Android 14 (API 34)',
      signingScheme: 'APK Signature Scheme v2 (RSA-2048)',
      currentOrigin,
      sharedUrl,
      downloadUrl: '/api/download/apk',
      sizeBytes: sampleInfo?.sizeBytes ?? 0,
      sha256: sampleInfo?.sha256 ?? '',
      filename: sampleInfo?.filename ?? 'T-A-TOUR-v1.0.0.apk',
      builtAt: sampleInfo?.builtAt ?? new Date().toISOString(),
    });
  });

  app.post('/api/admin/apk/build', (req, res) => {
    if (!isApkBuilderReady()) {
      return res.status(503).json({error: 'Android APK builder template is not available.'});
    }
    try {
      const origin = resolveOriginFromRequest(req);
      const targetUrl = sanitizeApkUrl(req.body?.targetUrl, origin);
      const fallbackUrl = sanitizeApkUrl(req.body?.fallbackUrl, getFallbackAppUrl(targetUrl));
      const appName = String(req.body?.appName || 'T A TOUR').trim().slice(0, 40) || 'T A TOUR';
      const built = buildSignedApk({
        targetUrl,
        fallbackUrl,
        appName,
        versionName: '1.0.0',
      });
      res.json({
        ok: true,
        filename: built.filename,
        packageName: built.packageName,
        versionName: built.versionName,
        targetUrl: built.targetUrl,
        sizeBytes: built.sizeBytes,
        sha256: built.sha256,
        builtAt: built.builtAt,
        downloadUrl: `/api/admin/apk/download?url=${encodeURIComponent(built.targetUrl)}`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build Android APK.',
      });
    }
  });

  app.get('/api/admin/apk/download', (req, res) => {
    if (!isApkBuilderReady()) {
      return res.status(503).json({error: 'Android APK builder template is not available.'});
    }
    try {
      const origin = resolveOriginFromRequest(req);
      const targetUrl = sanitizeApkUrl(req.query?.url, origin);
      const fallbackUrl = sanitizeApkUrl(req.query?.fallback, getFallbackAppUrl(targetUrl));
      const built = buildSignedApk({
        targetUrl,
        fallbackUrl,
        appName: 'T A TOUR',
        versionName: '1.0.0',
      });

      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
      res.setHeader('Content-Length', String(built.buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(built.buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate APK download.',
      });
    }
  });

  app.get('/api/download/apk', (req, res) => {
    if (!isApkBuilderReady()) {
      return res.status(503).json({error: 'Android APK builder template is not available.'});
    }
    try {
      const origin = resolveOriginFromRequest(req);
      const fallbackUrl = getFallbackAppUrl(origin);
      const built = buildSignedApk({
        targetUrl: origin,
        fallbackUrl,
        appName: 'T A TOUR',
        versionName: '1.0.0',
      });

      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
      res.setHeader('Content-Length', String(built.buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(built.buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate APK download.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT =
    process.env.NODE_ENV === 'production'
      ? Number(process.env.PORT) || 3000
      : Number(process.env.DEFAULT_APP_PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`T A TOUR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start T A TOUR server:', err);
  process.exit(1);
});
