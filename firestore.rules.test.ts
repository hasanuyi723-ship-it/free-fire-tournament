// Phase 0 Security Test Runner Specification for T A TOUR Firestore Rules
// Verifies that all "Dirty Dozen" adversarial payloads yield PERMISSION_DENIED.

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Match Creation',
    operation: 'create',
    path: '/matches/m-unauth',
    auth: null,
    payload: {id: 'm-unauth', title: 'Fake Match'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-Admin Creating Match',
    operation: 'create',
    path: '/matches/m-player',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    payload: {id: 'm-player', title: 'Unauthorized Match', visibility: 'public'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    operation: 'update',
    path: '/settings/global',
    auth: {uid: 'spoof-uid', email: 'wwkojubayer90@gmail.com', email_verified: false},
    payload: {whatsappNumber: '01700000000'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection on Payment Request',
    operation: 'create',
    path: '/paymentRequests/pr-ghost',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    payload: {
      id: 'pr-ghost',
      ownerUid: 'player-123',
      userId: 'usr-1',
      username: 'hacker',
      userTaId: '#250099',
      method: 'bKash',
      amount: 500,
      trxId: 'BK99999AA',
      status: 'Pending',
      smsMatched: false,
      isAdminVerified: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Oversized / Invalid Path ID Poisoning',
    operation: 'create',
    path: `/matches/${'a'.repeat(180)}`,
    auth: {uid: 'admin-uid', email: 'wwkojubayer90@gmail.com', email_verified: true},
    payload: {id: 'bad'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-Owner Payment Request Read',
    operation: 'get',
    path: '/paymentRequests/pr-victim',
    auth: {uid: 'attacker-uid', email: 'attacker@gmail.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Blanket PaymentRequests List Scraping',
    operation: 'list',
    path: '/paymentRequests',
    auth: {uid: 'attacker-uid', email: 'attacker@gmail.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Self-Balance Escalation Attack',
    operation: 'update',
    path: '/users/player-123',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    payload: {walletBalance: 999999, winningBalance: 999999},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Player Self-Verifying Payment Request',
    operation: 'create',
    path: '/paymentRequests/pr-selfverify',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    payload: {
      id: 'pr-selfverify',
      ownerUid: 'player-123',
      userId: 'usr-1',
      username: 'player1',
      userTaId: '#250017',
      method: 'bKash',
      amount: 1000,
      trxId: 'FAKE12345',
      status: 'Verified',
      smsMatched: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Player Reading Admin SMS Logs or Config',
    operation: 'list',
    path: '/smsLogs',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Duplicate TrxRegistry Overwrite Attempt',
    operation: 'update',
    path: '/trxRegistry/BK89A21X11',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    payload: {
      trxId: 'BK89A21X11',
      requestId: 'pr-override',
      ownerUid: 'player-123',
      method: 'bKash',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Negative Amount Poisoning on Payment Request',
    operation: 'create',
    path: '/paymentRequests/pr-neg',
    auth: {uid: 'player-123', email: 'player@gmail.com', email_verified: true},
    payload: {
      id: 'pr-neg',
      ownerUid: 'player-123',
      userId: 'usr-1',
      username: 'player1',
      userTaId: '#250017',
      method: 'Nagad',
      amount: -500,
      trxId: 'NG1234567',
      status: 'Pending',
      smsMatched: false,
    },
    expected: 'PERMISSION_DENIED',
  },
];
