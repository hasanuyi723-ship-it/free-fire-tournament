import type {
  AdminOverviewPayload,
  AdminPaymentsPayload,
  AdminSettings,
  AdminVideoLinks,
  BootstrapPayload,
  NotificationItem,
  PaymentGatewayMethod,
  PaymentRequestItem,
  SmsConnectionStatus,
  SmsForwarderStatusPayload,
  SmsProviderFilter,
  SubCategoryId,
  SupportMessage,
  TournamentMatch,
  UserProfile,
  VerificationMode,
  WalletTransaction,
} from '../types';

const TOKEN_KEY = 'ta_tour_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: () => apiFetch<BootstrapPayload>('/api/bootstrap'),

  login: async (identifier: string, password: string) => {
    const res = await apiFetch<{token: string; user: UserProfile}>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({identifier, password}),
    });
    setStoredToken(res.token);
    return res;
  },

  register: async (payload: {
    username: string;
    email: string;
    phone: string;
    password: string;
  }) => {
    const res = await apiFetch<{token: string; user: UserProfile}>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    return res;
  },

  googleSync: async (payload: {idToken: string; displayName?: string}) => {
    const res = await apiFetch<{token: string; user: UserProfile}>('/api/auth/google-sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    return res;
  },

  logout: async () => {
    await apiFetch('/api/auth/logout', {method: 'POST'}).catch(() => {});
    setStoredToken(null);
  },

  adminAuthStatus: () =>
    apiFetch<{isAdmin: boolean; adminEmail: string; passcodeConfigured: boolean}>(
      '/api/admin/auth-status',
    ),

  adminUnlock: async (payload: {idToken?: string; passcode?: string; claimFirstRun?: boolean}) => {
    const res = await apiFetch<{ok: boolean; token: string; user: UserProfile}>('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    return res;
  },

  updateProfile: (payload: {username: string; ffIgn: string; ffUid: string}) =>
    apiFetch<{user: UserProfile}>('/api/profile/update', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitPaymentRequest: (payload: {
    amount: number;
    method: PaymentGatewayMethod;
    trxId: string;
    senderNumber?: string;
  }) =>
    apiFetch<{
      user: UserProfile;
      transaction: WalletTransaction;
      paymentRequest: PaymentRequestItem;
    }>('/api/payments/request', {
      method: 'POST',
      body: JSON.stringify({
        amount: payload.amount,
        method: payload.method,
        trxId: payload.trxId,
        accountNumber: payload.senderNumber,
      }),
    }),

  getMyPaymentRequests: () =>
    apiFetch<{paymentRequests: PaymentRequestItem[]}>('/api/payments/my'),

  deposit: (payload: {amount: number; method: string; accountNumber?: string; trxId: string}) =>
    apiFetch<{
      user: UserProfile;
      transaction: WalletTransaction;
      paymentRequest: PaymentRequestItem;
    }>('/api/wallet/deposit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  withdraw: (payload: {amount: number; method: string; accountNumber: string}) =>
    apiFetch<{user: UserProfile; transaction: WalletTransaction}>('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  transferBalance: (amount: number) =>
    apiFetch<{user: UserProfile; transaction: WalletTransaction}>('/api/wallet/transfer', {
      method: 'POST',
      body: JSON.stringify({amount}),
    }),

  spinDailyWheel: () =>
    apiFetch<{
      user: UserProfile;
      rewardLabel: string;
      rewardAmount: number;
      transaction?: WalletTransaction;
    }>('/api/daily-spin', {
      method: 'POST',
    }),

  joinMatch: (
    matchId: string,
    payload: {ffIgn: string; ffUid: string; partnerIgn?: string; squadName?: string},
  ) =>
    apiFetch<{user: UserProfile; match: TournamentMatch; transaction: WalletTransaction}>(
      `/api/matches/${matchId}/join`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  sendSupportMessage: (text: string) =>
    apiFetch<{messages: SupportMessage[]}>('/api/support/message', {
      method: 'POST',
      body: JSON.stringify({text}),
    }),

  recordMatchReminder: (matchId: string) =>
    apiFetch<{
      created: boolean;
      notification: NotificationItem;
      notifications: NotificationItem[];
    }>('/api/notifications/match-reminder', {
      method: 'POST',
      body: JSON.stringify({matchId}),
    }),

  markNotificationsRead: () =>
    apiFetch<{notifications: NotificationItem[]}>('/api/notifications/read', {
      method: 'POST',
    }),

  adminOverview: () => apiFetch<AdminOverviewPayload>('/api/admin/overview'),

  adminCreateMatch: (payload: {
    subCategoryId: SubCategoryId;
    title: string;
    scheduleLabel: string;
    startsAtMs: number;
    entryFee: number;
    perKill: number;
    winPrize: number;
    maxSlots: number;
    roomId: string;
    roomPass: string;
    positionPrizes: number[];
    entryType: string;
    pov: 'TPP' | 'FPP';
    map: string;
    device: 'MOBILE' | 'PC' | 'ALL';
    prizePoolDetails: string;
  }) =>
    apiFetch<{match: TournamentMatch}>('/api/admin/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateMatch: (
    matchId: string,
    payload: Partial<{
      title: string;
      scheduleLabel: string;
      startsAtMs: number;
      entryFee: number;
      perKill: number;
      winPrize: number;
      maxSlots: number;
      roomId: string;
      roomPass: string;
      map: string;
      pov: 'TPP' | 'FPP';
      status: 'upcoming' | 'live' | 'completed';
    }>,
  ) =>
    apiFetch<{match: TournamentMatch}>(`/api/admin/matches/${matchId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeleteMatch: (matchId: string) =>
    apiFetch<{ok: boolean}>(`/api/admin/matches/${matchId}`, {
      method: 'DELETE',
    }),

  adminGivePrize: (
    matchId: string,
    entries: Array<{userId?: string; playerName: string; kills: number; position: number; extraPrize?: number}>,
  ) =>
    apiFetch<{match: TournamentMatch}>(`/api/admin/matches/${matchId}/give-prize`, {
      method: 'POST',
      body: JSON.stringify({entries}),
    }),

  adminSendPlayerPrize: (
    matchId: string,
    payload: {
      userId?: string;
      slotNumber?: number;
      playerName: string;
      kills: number;
      position: number;
      extraPrize?: number;
    },
  ) =>
    apiFetch<{match: TournamentMatch; totalWinning: number}>(
      `/api/admin/matches/${matchId}/send-player-prize`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  adminWalletAction: (txId: string, action: 'approve' | 'reject') =>
    apiFetch<{transaction: WalletTransaction}>(`/api/admin/wallet-requests/${txId}/action`, {
      method: 'POST',
      body: JSON.stringify({action}),
    }),

  adminRefund: (playerId: string, amount: number) =>
    apiFetch<{user: UserProfile; transaction: WalletTransaction}>('/api/admin/refund', {
      method: 'POST',
      body: JSON.stringify({playerId, amount}),
    }),

  adminBanPlayer: (playerId: string, ban: boolean) =>
    apiFetch<{user: UserProfile}>('/api/admin/ban', {
      method: 'POST',
      body: JSON.stringify({playerId, ban}),
    }),

  adminSaveRules: (subCategoryId: SubCategoryId, rules: string[]) =>
    apiFetch<{adminSettings: AdminSettings}>('/api/admin/rules', {
      method: 'POST',
      body: JSON.stringify({subCategoryId, rules}),
    }),

  adminSaveNotice: (welcomeNotice: string) =>
    apiFetch<{adminSettings: AdminSettings}>('/api/admin/notice', {
      method: 'POST',
      body: JSON.stringify({welcomeNotice}),
    }),

  adminSaveVideos: (videos: AdminVideoLinks) =>
    apiFetch<{adminSettings: AdminSettings}>('/api/admin/videos', {
      method: 'POST',
      body: JSON.stringify(videos),
    }),

  uploadVideo: async (file: File): Promise<{url: string}> => {
    const token = getStoredToken();
    const headers: Record<string, string> = {
      'Content-Type': file.type && file.type.startsWith('video/') ? file.type : 'video/mp4',
      'x-video-filename': encodeURIComponent(file.name || 'video.mp4'),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch('/api/admin/upload-video', {
      method: 'POST',
      headers,
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Upload failed (${res.status})`);
    }
    return data as {url: string};
  },

  updateAdminSettings: (
    payload: Pick<AdminSettings, 'whatsappNumber' | 'bkashNumber' | 'nagadNumber' | 'rocketNumber'>,
  ) =>
    apiFetch<{adminSettings: AdminSettings}>('/api/admin/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminGetSmsForwarder: () => apiFetch<SmsForwarderStatusPayload>('/api/admin/sms-forwarder'),

  adminUpdateSmsForwarderConfig: (payload: {
    verificationMode?: VerificationMode;
    bkashFilter?: SmsProviderFilter;
    nagadFilter?: SmsProviderFilter;
  }) =>
    apiFetch<SmsForwarderStatusPayload>('/api/admin/sms-forwarder/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminRegenerateWebhookToken: () =>
    apiFetch<{webhookUrl: string; webhookToken: string; connectionStatus: SmsConnectionStatus}>(
      '/api/admin/sms-forwarder/regenerate-token',
      {method: 'POST'},
    ),

  adminTestSmsForwarder: () =>
    apiFetch<{
      ok: boolean;
      httpStatus?: number;
      latencyMs?: number;
      connectionStatus: SmsConnectionStatus;
      lastConnectedAt?: string;
      webhookUrl?: string;
      error?: string;
    }>('/api/admin/sms-forwarder/test', {method: 'POST'}),

  adminDemoSimulateSms: (payload: {from: string; message: string}) =>
    apiFetch<{ok: boolean; smsLog?: unknown; matchedRequest?: PaymentRequestItem | null; error?: string}>(
      '/api/admin/sms-forwarder/demo-simulate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  adminGetPayments: () => apiFetch<AdminPaymentsPayload>('/api/admin/payments'),

  adminReviewPayment: (
    id: string,
    payload: {action: 'approve' | 'reject'; reviewNote?: string},
  ) =>
    apiFetch<{paymentRequest: PaymentRequestItem; user: UserProfile | null}>(
      `/api/admin/payments/${id}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  getApkInfo: () =>
    apiFetch<{
      ready: boolean;
      appName: string;
      packageName: string;
      versionName: string;
      minAndroid: string;
      targetAndroid: string;
      signingScheme: string;
      currentOrigin: string;
      sharedUrl: string;
      downloadUrl: string;
      sizeBytes: number;
      sha256: string;
      filename: string;
      builtAt: string;
    }>('/api/admin/apk/info'),

  buildAndroidApk: (payload?: {targetUrl?: string; fallbackUrl?: string; appName?: string}) =>
    apiFetch<{
      ok: boolean;
      filename: string;
      packageName: string;
      versionName: string;
      targetUrl: string;
      sizeBytes: number;
      sha256: string;
      builtAt: string;
      downloadUrl: string;
    }>('/api/admin/apk/build', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  downloadAdminApk: async (targetUrl: string, filename = 'T-A-TOUR-v1.0.0.apk') => {
    const token = getStoredToken();
    const res = await fetch(`/api/admin/apk/download?url=${encodeURIComponent(targetUrl)}`, {
      headers: token ? {Authorization: `Bearer ${token}`} : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Download failed (${res.status})`);
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  },
};
