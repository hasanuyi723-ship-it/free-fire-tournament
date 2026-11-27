export type MainModeId = 'br' | 'cs' | 'lw';

export type SubCategoryId =
  | 'br-solo'
  | 'br-duo'
  | 'br-esports'
  | 'cs-4v4'
  | 'cs-1v1'
  | 'cs-headshot'
  | 'lw-1v1'
  | 'lw-2v2'
  | 'lw-1hp'
  | 'lw-losetowin';

export type NavTab = 'results' | 'play' | 'my-matches' | 'profile';

export type Lang = 'en' | 'bn';

export interface UserProfile {
  id: string;
  taId: string;
  username: string;
  email: string;
  phone: string;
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
  isAdmin?: boolean;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: 'deposit' | 'withdraw' | 'entry_fee' | 'winning' | 'transfer' | 'refund';
  amount: number;
  method?: string;
  accountNumber?: string;
  trxId?: string;
  note: string;
  status: 'Completed' | 'Pending' | 'Rejected';
  createdAt: string;
  username?: string;
  userTaId?: string;
}

export interface MatchSlot {
  slotNumber: number;
  userId: string;
  username: string;
  ffIgn: string;
  ffUid: string;
  partnerIgn?: string;
  squadName?: string;
  joinedAt: string;
  prizeSent?: boolean;
  prizeAmount?: number;
  kills?: number;
  position?: number;
}

export interface PrizeTier {
  rank: string;
  amount: number;
}

export interface LeaderboardEntry {
  rank: number;
  playerName: string;
  kills: number;
  winning: number;
}

export interface GlobalRankPlayer {
  rank: number;
  username: string;
  matchesPlayed: number;
  earnings: number;
  avatarText?: string;
}

export interface TournamentMatch {
  id: string;
  code: string;
  modeId: MainModeId;
  subCategoryId: SubCategoryId;
  subCategoryLabel: string;
  title: string;
  scheduleLabel: string;
  startsAtMs: number;
  winPrize: number;
  perKill: number;
  entryFee: number;
  entryType: 'Solo' | 'Duo' | 'Squad' | '1v1' | '2v2' | '4v4';
  map: string;
  pov: 'TPP' | 'FPP';
  device?: 'MOBILE' | 'PC' | 'ALL';
  maxSlots: number;
  filledBaseCount: number;
  slots: MatchSlot[];
  roomId: string;
  roomPass: string;
  roomVisibleBeforeMins: number;
  status: 'upcoming' | 'live' | 'completed';
  prizeTiers: PrizeTier[];
  positionPrizes?: number[];
  prizePoolDetails?: string;
  rules: string[];
  results?: LeaderboardEntry[];
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  read: boolean;
}

export interface SupportMessage {
  id: string;
  sender: 'user' | 'support';
  text: string;
  timeLabel: string;
}

export interface AdminVideoLinks {
  addMoneyUrl: string;
  roomIdUrl: string;
  joinMatchUrl: string;
}

export interface AdminSettings {
  whatsappNumber: string;
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  welcomeNotice: string;
  videos: AdminVideoLinks;
  categoryRules: Record<string, string[]>;
}

export type PaymentGatewayMethod = 'bKash' | 'Nagad';
export type PaymentRequestStatus = 'Pending' | 'Verified' | 'Rejected';
export type SmsConnectionStatus = 'Connected' | 'Disconnected' | 'Error';
export type VerificationMode = 'demo' | 'official_api';

export interface PaymentRequestItem {
  id: string;
  userId: string;
  username: string;
  userTaId: string;
  method: PaymentGatewayMethod;
  amount: number;
  trxId: string;
  senderNumber?: string;
  status: PaymentRequestStatus;
  smsMatched: boolean;
  smsLogId?: string;
  matchedSmsAmount?: number;
  smsAmountMismatch?: boolean;
  verifiedVia?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SmsLogItem {
  id: string;
  provider: PaymentGatewayMethod;
  trxId: string;
  amount: number;
  maskedSender: string;
  sanitizedSummary: string;
  matchStatus: 'Unmatched' | 'Matched' | 'Verified' | 'AmountMismatch' | 'Duplicate';
  matchedRequestId?: string;
  receivedAt: string;
}

export interface DuplicateAlertItem {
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

export interface SmsProviderFilter {
  enabled: boolean;
  senders: string[];
  keywords: string[];
}

export interface SmsForwarderStatusPayload {
  webhookUrl: string;
  webhookToken: string;
  connectionStatus: SmsConnectionStatus;
  lastConnectedAt: string | null;
  lastSmsAt: string | null;
  lastError: string | null;
  totalSmsReceived: number;
  bkashFilter: SmsProviderFilter;
  nagadFilter: SmsProviderFilter;
  verificationMode: VerificationMode;
  officialApiConfigured: {
    bkash: boolean;
    nagad: boolean;
  };
  smsLogs: SmsLogItem[];
}

export interface AdminPaymentsPayload {
  summary: {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
    duplicateAlerts: number;
  };
  requests: PaymentRequestItem[];
  duplicateAlerts: DuplicateAlertItem[];
  smsLogs: SmsLogItem[];
}

export interface AdminOverviewPayload {
  users: UserProfile[];
  matches: TournamentMatch[];
  transactions: WalletTransaction[];
  adminSettings: AdminSettings;
}

export interface BootstrapPayload {
  user: UserProfile | null;
  matches: TournamentMatch[];
  transactions: WalletTransaction[];
  paymentRequests: PaymentRequestItem[];
  notifications: NotificationItem[];
  supportMessages: SupportMessage[];
  adminSettings: AdminSettings;
  leaderboard: {
    weekly: GlobalRankPlayer[];
    monthly: GlobalRankPlayer[];
    allTime: GlobalRankPlayer[];
  };
}
