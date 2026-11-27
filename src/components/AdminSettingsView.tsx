import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Filter,
  KeyRound,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  PhoneCall,
  Play,
  PlusSquare,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Swords,
  Trash2,
  Trophy,
  Undo2,
  Upload,
  Users,
  Video,
  Wallet,
  Webhook,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminOverviewPayload,
  AdminPaymentsPayload,
  AdminSettings,
  Lang,
  PaymentRequestItem,
  SmsForwarderStatusPayload,
  SubCategoryId,
  TournamentMatch,
  UserProfile,
  VerificationMode,
} from '../types';
import {api} from '../lib/api';
import {auth} from '../lib/firebase';
import {
  deleteMatchFromFirestore,
  isFirebaseAdminUser,
  pushSnapshotCatalogToFirestore,
  signInWithGooglePopup,
  syncAdminPaymentUpdateToFirestore,
  syncAdminSmsConfigToFirestore,
  syncMatchToFirestore,
  syncSettingsToFirestore,
  syncSmsLogToFirestore,
  syncUserProfileToFirestore,
} from '../lib/firestoreSync';
import {buildWhatsAppUrl} from '../lib/whatsapp';
import {PWAInstallButton} from './PWAInstallButton';

type AdminSubPage =
  | 'home'
  | 'create-match'
  | 'matches'
  | 'wallet-requests'
  | 'payment-management'
  | 'sms-forwarder'
  | 'player-list'
  | 'set-rules'
  | 'refund-money'
  | 'set-notice'
  | 'ban-players'
  | 'add-video'
  | 'help-deposit';

interface AdminSettingsViewProps {
  settings: AdminSettings;
  lang: Lang;
  onBack: () => void;
  onSaved: (settings: AdminSettings) => void;
  onDataChanged: () => Promise<void> | void;
  onWatchVideo: (title: string, url: string) => void;
  onToast: (msg: string) => void;
}

const ADMIN_CATEGORIES: {id: SubCategoryId; label: string; defaultType: TournamentMatch['entryType']}[] = [
  {id: 'br-duo', label: 'BR DUO MATCH', defaultType: 'Duo'},
  {id: 'br-solo', label: 'BR SOLO MATCH', defaultType: 'Solo'},
  {id: 'br-esports', label: 'BR SQUAD MATCH', defaultType: 'Squad'},
  {id: 'cs-4v4', label: 'CLASH SQUAD', defaultType: '4v4'},
  {id: 'cs-headshot', label: 'HEADSHOT MATCH', defaultType: '4v4'},
  {id: 'cs-1v1', label: 'CS 1v1', defaultType: '1v1'},
  {id: 'lw-1v1', label: 'LONE WOLF', defaultType: '1v1'},
  {id: 'lw-2v2', label: 'LW 2v2', defaultType: '2v2'},
  {id: 'lw-1hp', label: 'LW 1 HP', defaultType: '1v1'},
  {id: 'lw-losetowin', label: 'LOSE TO WIN', defaultType: '1v1'},
];

function defaultDateTimeLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminSettingsView({
  settings,
  lang,
  onBack,
  onSaved,
  onDataChanged,
  onWatchVideo,
  onToast,
}: AdminSettingsViewProps) {
  const [subPage, setSubPage] = useState<AdminSubPage>('home');
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<'addMoney' | 'roomId' | 'joinMatch' | null>(
    null,
  );
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudConnectedEmail, setCloudConnectedEmail] = useState<string | null>(
    auth.currentUser?.email ?? null,
  );

  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await api.adminOverview();
      setOverview(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load admin data');
    } finally {
      setLoadingOverview(false);
    }
  }, [onToast]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // 1. Create Match state
  const [cmCat, setCmCat] = useState<SubCategoryId>('br-duo');
  const [cmTitle, setCmTitle] = useState('DUO TIME || MOBILE || REGULAR');
  const [cmTime, setCmTime] = useState(defaultDateTimeLocal);
  const [cmEntryFee, setCmEntryFee] = useState('10');
  const [cmPerKill, setCmPerKill] = useState('5');
  const [cmWinPrize, setCmWinPrize] = useState('200');
  const [cmMaxPlayers, setCmMaxPlayers] = useState('48');
  const [cmRoomId, setCmRoomId] = useState('');
  const [cmRoomPass, setCmRoomPass] = useState('');
  const [cmPosPrizes, setCmPosPrizes] = useState(['200', '100', '50', '0', '0']);
  const [cmType, setCmType] = useState<string>('Duo');
  const [cmVersion, setCmVersion] = useState<'TPP' | 'FPP'>('TPP');
  const [cmMap, setCmMap] = useState('Bermuda');
  const [cmDevice, setCmDevice] = useState<'MOBILE' | 'PC' | 'ALL'>('MOBILE');
  const [cmPrizeDetails, setCmPrizeDetails] = useState('1st: 200 TK\n2nd: 100 TK');
  const [cmSubmitting, setCmSubmitting] = useState(false);

  // 2. Edit Match / Players / Give Prize state
  const [matchCatFilter, setMatchCatFilter] = useState<SubCategoryId | null>('br-duo');
  const [editingMatch, setEditingMatch] = useState<TournamentMatch | null>(null);
  const [editFields, setEditFields] = useState({
    title: '',
    roomId: '',
    roomPass: '',
    entryFee: '',
    perKill: '',
    winPrize: '',
    status: 'upcoming' as 'upcoming' | 'live' | 'completed',
  });
  const [viewingPlayersMatch, setViewingPlayersMatch] = useState<TournamentMatch | null>(null);
  const [prizeMatch, setPrizeMatch] = useState<TournamentMatch | null>(null);
  const [activeSendKey, setActiveSendKey] = useState<string | null>(null);
  const [sendForm, setSendForm] = useState<{
    userId?: string;
    slotNumber?: number;
    playerName: string;
    kills: string;
    position: string;
    extraPrize: string;
  }>({
    playerName: '',
    kills: '0',
    position: '1',
    extraPrize: '0',
  });

  // 3. Wallet Requests state
  const [walletTab, setWalletTab] = useState<'pending' | 'history'>('pending');

  // 4. Player List state
  const [playerSearch, setPlayerSearch] = useState('');

  // 5. Set Rules state
  const [rulesCat, setRulesCat] = useState<SubCategoryId | null>('br-duo');
  const [rulesText, setRulesText] = useState('');

  useEffect(() => {
    if (rulesCat) {
      const currentRules =
        (overview?.adminSettings ?? settings).categoryRules?.[rulesCat] ?? [];
      setRulesText(currentRules.join('\n'));
    }
  }, [rulesCat, overview, settings]);

  // 6. Refund Money state
  const [refundAmount, setRefundAmount] = useState('0');
  const [refundPlayerId, setRefundPlayerId] = useState('');

  // 7. Set Notice state
  const [noticeText, setNoticeText] = useState(settings.welcomeNotice || '');

  // 8. Ban Players state
  const [banPlayerId, setBanPlayerId] = useState('');

  // 9. Add Video state
  const [addMoneyUrl, setAddMoneyUrl] = useState(settings.videos?.addMoneyUrl || '');
  const [roomIdUrl, setRoomIdUrl] = useState(settings.videos?.roomIdUrl || '');
  const [joinMatchUrl, setJoinMatchUrl] = useState(settings.videos?.joinMatchUrl || '');

  // 10. Help & Deposit Numbers state
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber);
  const [bkashNumber, setBkashNumber] = useState(settings.bkashNumber);
  const [nagadNumber, setNagadNumber] = useState(settings.nagadNumber);
  const [rocketNumber, setRocketNumber] = useState(settings.rocketNumber);

  // 11. SMS Forwarder Connection state
  const [smsData, setSmsData] = useState<SmsForwarderStatusPayload | null>(null);
  const [showWebhookToken, setShowWebhookToken] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testWebhookResult, setTestWebhookResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [verificationMode, setVerificationMode] = useState<VerificationMode>('demo');
  const [bkashEnabled, setBkashEnabled] = useState(true);
  const [bkashSenders, setBkashSenders] = useState('bKash, 16247');
  const [bkashKeywords, setBkashKeywords] = useState('TrxID, received Tk, Cash In');
  const [nagadEnabled, setNagadEnabled] = useState(true);
  const [nagadSenders, setNagadSenders] = useState('Nagad, 16167');
  const [nagadKeywords, setNagadKeywords] = useState('TxnID, Money Received, Cash-In');
  const [demoFrom, setDemoFrom] = useState<'bKash' | 'Nagad'>('bKash');
  const [demoAmount, setDemoAmount] = useState('100');
  const [demoTrxId, setDemoTrxId] = useState('');

  // 12. Payment Management state
  const [paymentsData, setPaymentsData] = useState<AdminPaymentsPayload | null>(null);
  const [paymentTab, setPaymentTab] = useState<'requests' | 'alerts' | 'sms' | 'history'>(
    'requests',
  );
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    'All' | 'Pending' | 'Verified' | 'Rejected'
  >('All');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [selectedPayment, setSelectedPayment] = useState<PaymentRequestItem | null>(null);
  const [reviewNoteInput, setReviewNoteInput] = useState('');

  const [busyAction, setBusyAction] = useState(false);

  const fetchSmsAndPayments = useCallback(async () => {
    try {
      const [smsRes, payRes] = await Promise.all([
        api.adminGetSmsForwarder(),
        api.adminGetPayments(),
      ]);
      setSmsData(smsRes);
      setVerificationMode(smsRes.verificationMode);
      setBkashEnabled(smsRes.bkashFilter.enabled);
      setBkashSenders(smsRes.bkashFilter.senders.join(', '));
      setBkashKeywords(smsRes.bkashFilter.keywords.join(', '));
      setNagadEnabled(smsRes.nagadFilter.enabled);
      setNagadSenders(smsRes.nagadFilter.senders.join(', '));
      setNagadKeywords(smsRes.nagadFilter.keywords.join(', '));
      setPaymentsData(payRes);
    } catch {
      // handled silently or by parent overview
    }
  }, []);

  useEffect(() => {
    fetchSmsAndPayments();
  }, [fetchSmsAndPayments]);

  const activeSettings = overview?.adminSettings ?? settings;
  const allMatches = useMemo(() => overview?.matches ?? [], [overview]);
  const allUsers = useMemo(() => overview?.users ?? [], [overview]);
  const allTransactions = useMemo(() => overview?.transactions ?? [], [overview]);

  const adminCards: {
    id: AdminSubPage;
    title: string;
    icon: typeof PlusSquare;
  }[] = [
    {id: 'sms-forwarder', title: 'SMS Forwarder Connection', icon: Webhook},
    {id: 'payment-management', title: 'Payment Management', icon: ShieldCheck},
    {id: 'create-match', title: 'Create Match', icon: PlusSquare},
    {id: 'matches', title: 'Edit Match / Players / Give Prize', icon: Swords},
    {id: 'wallet-requests', title: 'Wallet Requests', icon: Wallet},
    {id: 'player-list', title: 'Player List', icon: Users},
    {id: 'set-rules', title: 'Set Rules', icon: FileText},
    {id: 'refund-money', title: 'Refund Money', icon: Undo2},
    {id: 'set-notice', title: 'Set Notice', icon: Megaphone},
    {id: 'ban-players', title: 'Ban Players', icon: Ban},
    {id: 'add-video', title: 'Add Video', icon: Video},
    {id: 'help-deposit', title: 'Set Help & Deposit Number', icon: PhoneCall},
  ];

  const handleHeaderBack = () => {
    if (subPage === 'home') {
      onBack();
    } else {
      setSubPage('home');
      setEditingMatch(null);
      setViewingPlayersMatch(null);
      setPrizeMatch(null);
      setSelectedPayment(null);
    }
  };

  const pageTitleMap: Record<AdminSubPage, string> = {
    home: 'Admin Panel',
    'sms-forwarder': 'SMS Forwarder Connection',
    'payment-management': 'Payment Management',
    'create-match': 'Create Match',
    matches: 'Matches',
    'wallet-requests': 'Wallet Requests',
    'player-list': 'Player List',
    'set-rules': 'Set Rules',
    'refund-money': 'Refund Money',
    'set-notice': 'Set Notice',
    'ban-players': 'Ban Players',
    'add-video': 'Add Video',
    'help-deposit': 'Set Help & Deposit Number',
  };

  const syncAfterChange = async (updatedSettings?: AdminSettings) => {
    if (updatedSettings) onSaved(updatedSettings);
    await fetchOverview();
    await fetchSmsAndPayments();
    await onDataChanged();
  };

  const copyAdminValue = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      onToast(`${label} copied!`);
    } catch {
      onToast(`${label}: ${val}`);
    }
  };

  const handleTestWebhookConnection = async () => {
    setTestingWebhook(true);
    setTestWebhookResult(null);
    try {
      const res = await api.adminTestSmsForwarder();
      setTestWebhookResult({
        ok: res.ok,
        message: `Connected! HTTP ${res.httpStatus ?? 200} · Latency ${res.latencyMs ?? 0}ms`,
      });
      await fetchSmsAndPayments();
      if (isFirebaseAdminUser(auth.currentUser)) {
        const latest = await api.adminGetSmsForwarder();
        syncAdminSmsConfigToFirestore(latest).catch(() => {});
      }
      onToast('Webhook connection verified!');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Connection test failed';
      setTestWebhookResult({ok: false, message: errMsg});
      onToast(errMsg);
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleSaveSmsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const parseList = (str: string) =>
        str
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      const updated = await api.adminUpdateSmsForwarderConfig({
        verificationMode,
        bkashFilter: {
          enabled: bkashEnabled,
          senders: parseList(bkashSenders),
          keywords: parseList(bkashKeywords),
        },
        nagadFilter: {
          enabled: nagadEnabled,
          senders: parseList(nagadSenders),
          keywords: parseList(nagadKeywords),
        },
      });
      setSmsData(updated);
      if (isFirebaseAdminUser(auth.currentUser)) {
        syncAdminSmsConfigToFirestore(updated).catch(() => {});
      }
      onToast('SMS Forwarder filters & mode saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save SMS config');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRegenerateToken = async () => {
    setBusyAction(true);
    try {
      await api.adminRegenerateWebhookToken();
      await fetchSmsAndPayments();
      onToast('New Webhook Authentication Token generated! Update your SMS Forwarder app.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Token regeneration failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDemoSimulateSms = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTrx = demoTrxId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const amt = Math.max(10, Math.round(Number(demoAmount) || 100));
    if (cleanTrx.length < 5) {
      onToast('Enter a valid TrxID (min 5 characters) for Demo SMS test.');
      return;
    }
    setBusyAction(true);
    try {
      const message =
        demoFrom === 'bKash'
          ? `You have received Tk ${amt}.00 from 01711000999. Fee Tk 0.00. Balance Tk 1500.00. TrxID ${cleanTrx} at 26/11/2026 14:30.`
          : `Money Received. Amount: Tk ${amt}.00 Sender: 01811000999. TxnID: ${cleanTrx}. Balance: Tk 1200.00.`;
      const res = await api.adminDemoSimulateSms({from: demoFrom, message});
      await syncAfterChange();
      if (isFirebaseAdminUser(auth.currentUser)) {
        if (res.smsLog) {
          syncSmsLogToFirestore(res.smsLog as any).catch(() => {});
        }
        if (res.matchedRequest) {
          syncAdminPaymentUpdateToFirestore(res.matchedRequest).catch(() => {});
        }
      }
      setDemoTrxId('');
      onToast(
        res.matchedRequest
          ? `Demo SMS matched TrxID ${cleanTrx} (${res.matchedRequest.status})!`
          : `Demo ${demoFrom} SMS logged (${cleanTrx}).`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Demo SMS webhook test failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReviewPaymentAction = async (
    payment: PaymentRequestItem,
    action: 'approve' | 'reject',
  ) => {
    setBusyAction(true);
    try {
      const res = await api.adminReviewPayment(payment.id, {
        action,
        reviewNote: reviewNoteInput.trim() || undefined,
      });
      if (isFirebaseAdminUser(auth.currentUser)) {
        syncAdminPaymentUpdateToFirestore(res.paymentRequest, payment.userId).catch(() => {});
        if (res.user) {
          syncUserProfileToFirestore(res.user, res.user.id).catch(() => {});
        }
      }
      setSelectedPayment(null);
      setReviewNoteInput('');
      await syncAfterChange();
      onToast(
        action === 'approve'
          ? `Payment ৳${payment.amount} (${payment.trxId}) Verified & credited!`
          : `Payment (${payment.trxId}) Rejected.`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Review action failed');
    } finally {
      setBusyAction(false);
    }
  };

  /* -------------------- SUB-PAGE HANDLERS -------------------- */

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmSubmitting(true);
    try {
      const dt = cmTime ? new Date(cmTime) : new Date(Date.now() + 3600000);
      const startsAtMs = Number.isNaN(dt.getTime()) ? Date.now() + 3600000 : dt.getTime();
      const scheduleLabel = dt.toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const entryTypeMap: Record<string, TournamentMatch['entryType']> = {
        Solo: 'Solo',
        Duo: 'Duo',
        Squad: 'Squad',
        '1 vs 1': '1v1',
        '2 vs 2': '2v2',
        '4 vs 4': '4v4',
      };

      const res = await api.adminCreateMatch({
        subCategoryId: cmCat,
        title: cmTitle,
        scheduleLabel,
        startsAtMs,
        entryFee: Number(cmEntryFee) || 0,
        perKill: Number(cmPerKill) || 0,
        winPrize: Number(cmWinPrize) || 0,
        maxSlots: Number(cmMaxPlayers) || 48,
        roomId: cmRoomId,
        roomPass: cmRoomPass,
        positionPrizes: cmPosPrizes.map((p) => Number(p) || 0),
        entryType: entryTypeMap[cmType] || 'Duo',
        pov: cmVersion,
        map: cmMap,
        device: cmDevice,
        prizePoolDetails: cmPrizeDetails,
      });

      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncMatchToFirestore(res.match).catch((err) => {
          console.error('Firestore match sync error:', err);
        });
      }

      await syncAfterChange();
      onToast('Match created & synced!');
      setSubPage('matches');
      setMatchCatFilter(cmCat);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create match');
    } finally {
      setCmSubmitting(false);
    }
  };

  const openEditMatch = (m: TournamentMatch) => {
    setEditingMatch(m);
    setViewingPlayersMatch(null);
    setPrizeMatch(null);
    setEditFields({
      title: m.title,
      roomId: m.roomId === 'LOCKED' ? '' : m.roomId,
      roomPass: m.roomPass === 'LOCKED' ? '' : m.roomPass,
      entryFee: String(m.entryFee),
      perKill: String(m.perKill),
      winPrize: String(m.winPrize),
      status: m.status,
    });
  };

  const handleSaveMatchEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatch) return;
    setBusyAction(true);
    try {
      const res = await api.adminUpdateMatch(editingMatch.id, {
        title: editFields.title,
        roomId: editFields.roomId,
        roomPass: editFields.roomPass,
        entryFee: Number(editFields.entryFee) || 0,
        perKill: Number(editFields.perKill) || 0,
        winPrize: Number(editFields.winPrize) || 0,
        status: editFields.status,
      });
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncMatchToFirestore(res.match).catch((err) => {
          console.error('Firestore match update sync error:', err);
        });
      }
      await syncAfterChange();
      setEditingMatch(null);
      onToast('Match updated!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    setBusyAction(true);
    try {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              matches: prev.matches.filter((m) => m.id !== matchId),
            }
          : prev,
      );
      if (editingMatch?.id === matchId) setEditingMatch(null);
      if (viewingPlayersMatch?.id === matchId) setViewingPlayersMatch(null);
      if (prizeMatch?.id === matchId) setPrizeMatch(null);

      await api.adminDeleteMatch(matchId);
      if (isFirebaseAdminUser(auth.currentUser)) {
        await deleteMatchFromFirestore(matchId).catch((err) => {
          console.error('Firestore match delete sync error:', err);
        });
      }
      await syncAfterChange();
      onToast('Match deleted from everywhere!');
    } catch (err) {
      await fetchOverview();
      onToast(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyAction(false);
    }
  };

  const openGivePrize = (m: TournamentMatch) => {
    setPrizeMatch(m);
    setEditingMatch(null);
    setViewingPlayersMatch(null);
    setActiveSendKey(null);
  };

  const openSendFormForPlayer = (
    key: string,
    info: {userId?: string; slotNumber?: number; playerName: string; kills?: number; position?: number},
  ) => {
    if (activeSendKey === key) {
      setActiveSendKey(null);
      return;
    }
    setActiveSendKey(key);
    setSendForm({
      userId: info.userId,
      slotNumber: info.slotNumber,
      playerName: info.playerName,
      kills: String(info.kills ?? 0),
      position: String(info.position ?? 1),
      extraPrize: '0',
    });
  };

  const handleSendPlayerPrize = async (e: React.FormEvent, match: TournamentMatch) => {
    e.preventDefault();
    if (!sendForm.playerName.trim()) {
      onToast('Please enter player IGN or T A ID.');
      return;
    }
    setBusyAction(true);
    try {
      const res = await api.adminSendPlayerPrize(match.id, {
        userId: sendForm.userId,
        slotNumber: sendForm.slotNumber,
        playerName: sendForm.playerName.trim(),
        kills: Number(sendForm.kills) || 0,
        position: Number(sendForm.position) || 0,
        extraPrize: Number(sendForm.extraPrize) || 0,
      });
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncMatchToFirestore(res.match).catch((err) => {
          console.error('Firestore prize sync error:', err);
        });
      }
      setActiveSendKey(null);
      setPrizeMatch(res.match);
      await syncAfterChange();
      onToast(`৳${res.totalWinning} winning prize sent & added to Results!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send prize');
    } finally {
      setBusyAction(false);
    }
  };

  const handleWalletRequestAction = async (txId: string, action: 'approve' | 'reject') => {
    setBusyAction(true);
    try {
      await api.adminWalletAction(txId, action);
      await syncAfterChange();
      onToast(action === 'approve' ? 'Request approved!' : 'Request rejected & refunded!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rulesCat) return;
    setBusyAction(true);
    try {
      const list = rulesText
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean);
      const res = await api.adminSaveRules(rulesCat, list);
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncSettingsToFirestore(res.adminSettings).catch((err) => {
          console.error('Firestore rules sync error:', err);
        });
      }
      await syncAfterChange(res.adminSettings);
      onToast('Category rules saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save rules');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRefundGive = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await api.adminRefund(refundPlayerId, Number(refundAmount));
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncUserProfileToFirestore(res.user).catch((err) => {
          console.error('Firestore refund sync error:', err);
        });
      }
      await syncAfterChange();
      onToast(`৳${res.transaction.amount} added to ${res.user.username} (${res.user.taId})!`);
      setRefundAmount('0');
      setRefundPlayerId('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Refund failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await api.adminSaveNotice(noticeText);
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncSettingsToFirestore(res.adminSettings).catch((err) => {
          console.error('Firestore notice sync error:', err);
        });
      }
      await syncAfterChange(res.adminSettings);
      onToast('Notice saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save notice');
    } finally {
      setBusyAction(false);
    }
  };

  const handleBanToggle = async (playerQuery: string, ban: boolean) => {
    setBusyAction(true);
    try {
      const res = await api.adminBanPlayer(playerQuery, ban);
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncUserProfileToFirestore(res.user).catch((err) => {
          console.error('Firestore ban sync error:', err);
        });
      }
      await syncAfterChange();
      if (ban) setBanPlayerId('');
      onToast(
        ban
          ? `${res.user.username} (${res.user.taId}) banned.`
          : `${res.user.username} (${res.user.taId}) unbanned.`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleGalleryVideoUpload = async (
    slot: 'addMoney' | 'roomId' | 'joinMatch',
    file: File | undefined,
  ) => {
    if (!file) return;
    setUploadingSlot(slot);
    try {
      const uploaded = await api.uploadVideo(file);
      const nextVideos = {
        addMoneyUrl: slot === 'addMoney' ? uploaded.url : addMoneyUrl.trim(),
        roomIdUrl: slot === 'roomId' ? uploaded.url : roomIdUrl.trim(),
        joinMatchUrl: slot === 'joinMatch' ? uploaded.url : joinMatchUrl.trim(),
      };
      if (slot === 'addMoney') setAddMoneyUrl(uploaded.url);
      if (slot === 'roomId') setRoomIdUrl(uploaded.url);
      if (slot === 'joinMatch') setJoinMatchUrl(uploaded.url);

      const res = await api.adminSaveVideos(nextVideos);
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncSettingsToFirestore(res.adminSettings).catch((err) => {
          console.error('Firestore video sync error:', err);
        });
      }
      await syncAfterChange(res.adminSettings);
      onToast('Video uploaded from gallery & saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Video upload failed');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveVideos = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await api.adminSaveVideos({
        addMoneyUrl: addMoneyUrl.trim(),
        roomIdUrl: roomIdUrl.trim(),
        joinMatchUrl: joinMatchUrl.trim(),
      });
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncSettingsToFirestore(res.adminSettings).catch((err) => {
          console.error('Firestore video save sync error:', err);
        });
      }
      await syncAfterChange(res.adminSettings);
      onToast('Tutorial videos saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save videos');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveHelpAndDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await api.updateAdminSettings({
        whatsappNumber: whatsappNumber.trim(),
        bkashNumber: bkashNumber.trim(),
        nagadNumber: nagadNumber.trim(),
        rocketNumber: rocketNumber.trim(),
      });
      if (isFirebaseAdminUser(auth.currentUser)) {
        await syncSettingsToFirestore(res.adminSettings).catch((err) => {
          console.error('Firestore settings sync error:', err);
        });
      }
      await syncAfterChange(res.adminSettings);
      onToast('Help & deposit numbers saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update numbers');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConnectAndSyncCloud = async () => {
    setCloudSyncing(true);
    try {
      let fbUser = auth.currentUser;
      if (!fbUser) {
        fbUser = await signInWithGooglePopup();
        setCloudConnectedEmail(fbUser.email);
      }
      if (!isFirebaseAdminUser(fbUser)) {
        onToast(`Signed in as ${fbUser.email}. Authorized Admin Google account required to push Firestore updates.`);
        return;
      }
      const syncedCount = await pushSnapshotCatalogToFirestore(allMatches, activeSettings);
      onToast(`Cloud synced (${syncedCount} matches live across devices)!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Cloud sync failed');
    } finally {
      setCloudSyncing(false);
    }
  };

  /* -------------------- RENDER -------------------- */

  const pendingRequests = allTransactions.filter((t) => t.status === 'Pending');
  const historyRequests = allTransactions.filter((t) => t.status !== 'Pending');
  const bannedUsers = allUsers.filter((u) => u.banned);
  const filteredUsers = allUsers.filter((u) => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.taId.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      u.ffIgn.toLowerCase().includes(q)
    );
  });

  const previewWaUrl = buildWhatsAppUrl(
    whatsappNumber,
    'Hello T A TOUR Admin, I need support.',
  );

  return (
    <div className="pb-24 lg:pb-12 max-w-2xl mx-auto space-y-5">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleHeaderBack}
            aria-label="Back"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-xl font-bold text-white truncate">
            {pageTitleMap[subPage]}
          </h2>
        </div>

        {loadingOverview && (
          <span className="text-xs text-zinc-400 shrink-0">Syncing...</span>
        )}
      </div>

      {/* 0. ADMIN PANEL HOME GRID (10 CARDS LIKE SCREENSHOT) */}
      {subPage === 'home' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-amber-950/50 via-[#150c05] to-[#09090b] border border-amber-500/60 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-amber-300 truncate">
                  আপনি এডমিন · Authorized Admin Panel
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  Only this authorized admin account can view and manage this panel.
                </p>
              </div>
            </div>
          </div>

          {/* Firebase Real-Time Multi-Device Sync Bar */}
          <div className="bg-[#09090b] border border-emerald-800/60 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-emerald-950/50 border border-emerald-700/50 flex items-center justify-center text-emerald-400 shrink-0">
                <Cloud className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {cloudConnectedEmail
                    ? `Firebase Sync: ${cloudConnectedEmail}`
                    : 'Firebase Real-Time Cloud Sync'}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  {cloudConnectedEmail
                    ? 'Admin updates sync immediately to all mobiles'
                    : 'Connect Google account for live multi-device sync'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={handleConnectAndSyncCloud}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
            >
              {cloudSyncing ? 'Syncing...' : cloudConnectedEmail ? 'Sync All' : 'Connect'}
            </button>
          </div>

          {/* Direct Android APK Export & Build System (Admin Only) */}
          <PWAInstallButton variant="card" lang={lang} showBuildSystem={true} />

          <div className="grid grid-cols-2 gap-3.5">
            {adminCards.map((card) => {
              const Icon = card.icon;
              const pendingBadge =
                card.id === 'wallet-requests' && pendingRequests.length > 0
                  ? pendingRequests.length
                  : card.id === 'payment-management' &&
                      ((paymentsData?.summary.pending ?? 0) > 0 ||
                        (paymentsData?.summary.duplicateAlerts ?? 0) > 0)
                    ? (paymentsData?.summary.pending ?? 0) +
                      (paymentsData?.summary.duplicateAlerts ?? 0)
                    : null;
              const smsStatusBadge =
                card.id === 'sms-forwarder' ? smsData?.connectionStatus ?? 'Disconnected' : null;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSubPage(card.id)}
                  className="relative bg-[#09090b] border border-zinc-800/90 hover:border-[#ef0000] rounded-2xl p-4 text-left flex flex-col justify-between min-h-[112px] shadow-[0_6px_22px_rgba(0,0,0,0.45)] transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-10 h-10 rounded-xl bg-[#1a0a07] border border-orange-500/30 flex items-center justify-center text-orange-400 group-hover:text-[#ef0000] transition-colors shrink-0">
                      <Icon className="w-5 h-5" />
                    </span>
                    {pendingBadge !== null && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-black text-[11px] font-bold font-mono tabular-nums">
                        {pendingBadge}
                      </span>
                    )}
                    {smsStatusBadge && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          smsStatusBadge === 'Connected'
                            ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-300'
                            : smsStatusBadge === 'Error'
                              ? 'bg-red-950/70 border-red-700/60 text-red-300'
                              : 'bg-amber-950/70 border-amber-700/60 text-amber-300'
                        }`}
                      >
                        {smsStatusBadge}
                      </span>
                    )}
                  </div>
                  <p className="font-display text-sm sm:text-base font-bold text-white leading-snug mt-3">
                    {card.title}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 1. CREATE MATCH */}
      {subPage === 'create-match' && (
        <form
          onSubmit={handleCreateMatch}
          className="bg-[#09090b] border border-zinc-800 rounded-3xl p-4 sm:p-5 space-y-5"
        >
          {/* Category Chips */}
          <div>
            <p className="text-xs font-semibold text-zinc-300 mb-2.5">Category</p>
            <div className="flex flex-wrap gap-2">
              {ADMIN_CATEGORIES.map((cat) => {
                const selected = cmCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCmCat(cat.id);
                      const typeLabel =
                        cat.defaultType === '1v1'
                          ? '1 vs 1'
                          : cat.defaultType === '2v2'
                            ? '2 vs 2'
                            : cat.defaultType === '4v4'
                              ? '4 vs 4'
                              : cat.defaultType;
                      setCmType(typeLabel);
                      setCmMaxPlayers(
                        cat.id.startsWith('lw')
                          ? cat.defaultType === '2v2'
                            ? '4'
                            : '2'
                          : cat.id.startsWith('cs')
                            ? cat.defaultType === '1v1'
                              ? '2'
                              : '8'
                            : '48',
                      );
                    }}
                    className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-amber-400 text-black'
                        : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200 hover:border-amber-400/60'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Match Title */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Match title</label>
            <input
              type="text"
              required
              value={cmTitle}
              onChange={(e) => setCmTitle(e.target.value)}
              placeholder="DUO TIME || MOBILE || REGULAR"
              className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm text-white"
            />
          </div>

          {/* Time */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Time (date &amp; time)
            </label>
            <input
              type="datetime-local"
              value={cmTime}
              onChange={(e) => setCmTime(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono text-white"
            />
          </div>

          {/* Fee / Kill / Win / Max */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Entry fee (TK)
              </label>
              <input
                type="number"
                min={0}
                value={cmEntryFee}
                onChange={(e) => setCmEntryFee(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Per kill (TK)
              </label>
              <input
                type="number"
                min={0}
                value={cmPerKill}
                onChange={(e) => setCmPerKill(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Win prize (TK)
              </label>
              <input
                type="number"
                min={0}
                value={cmWinPrize}
                onChange={(e) => setCmWinPrize(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Max players
              </label>
              <input
                type="number"
                min={2}
                value={cmMaxPlayers}
                onChange={(e) => setCmMaxPlayers(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Room ID</label>
              <input
                type="text"
                value={cmRoomId}
                onChange={(e) => setCmRoomId(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Room password
              </label>
              <input
                type="text"
                value={cmRoomPass}
                onChange={(e) => setCmRoomPass(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[46px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono text-white"
              />
            </div>
          </div>

          {/* 1st - 5th Position Prizes */}
          <div className="bg-[#050507] border border-zinc-800 rounded-2xl p-3.5 space-y-3">
            <div>
              <p className="text-xs font-bold text-white">Prize for each position (TK)</p>
              <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                ১ম থেকে ৫ম পজিশন কে কত টাকা পাবে। Give Prize দিলে কিল সহ নিজে থেকে হিসাব হবে।
              </p>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {['1st', '2nd', '3rd', '4th', '5th'].map((posLabel, idx) => (
                <div key={posLabel} className="text-center">
                  <span className="block text-[11px] font-bold text-zinc-300 mb-1">
                    {posLabel}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={cmPosPrizes[idx]}
                    onChange={(e) => {
                      const next = [...cmPosPrizes];
                      next[idx] = e.target.value;
                      setCmPosPrizes(next);
                    }}
                    className="w-full min-h-[40px] px-1.5 rounded-xl bg-[#09090b] border border-zinc-800 focus:border-amber-400 focus:outline-none text-center text-xs font-mono tabular-nums text-white"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Match Type */}
          <div>
            <p className="text-xs font-semibold text-zinc-300 mb-2">Match Type</p>
            <div className="flex flex-wrap gap-2">
              {['Solo', 'Duo', 'Squad', '1 vs 1', '2 vs 2', '4 vs 4'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCmType(t)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                    cmType === t
                      ? 'bg-amber-400 text-black'
                      : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Version */}
          <div>
            <p className="text-xs font-semibold text-zinc-300 mb-2">Version</p>
            <div className="flex flex-wrap gap-2">
              {(['TPP', 'FPP'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCmVersion(v)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                    cmVersion === v
                      ? 'bg-amber-400 text-black'
                      : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* Map */}
          <div>
            <p className="text-xs font-semibold text-zinc-300 mb-2">Map</p>
            <div className="flex flex-wrap gap-2">
              {['Bermuda', 'Purgatory', 'Kalahari', 'Alpine', 'NeXTerra'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCmMap(m)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                    cmMap === m
                      ? 'bg-amber-400 text-black'
                      : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Device */}
          <div>
            <p className="text-xs font-semibold text-zinc-300 mb-2">Device</p>
            <div className="flex flex-wrap gap-2">
              {(['MOBILE', 'PC', 'ALL'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setCmDevice(d)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                    cmDevice === d
                      ? 'bg-amber-400 text-black'
                      : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Prize pool details */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Prize pool details (optional)
            </label>
            <textarea
              rows={3}
              value={cmPrizeDetails}
              onChange={(e) => setCmPrizeDetails(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={cmSubmitting}
            className="w-full min-h-[50px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm cursor-pointer disabled:opacity-60"
          >
            {cmSubmitting ? 'Creating Match...' : 'Create Match'}
          </button>
        </form>
      )}

      {/* 2. EDIT MATCH / PLAYERS / GIVE PRIZE */}
      {subPage === 'matches' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {ADMIN_CATEGORIES.map((cat) => {
              const active = matchCatFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setMatchCatFilter(cat.id);
                    setEditingMatch(null);
                    setViewingPlayersMatch(null);
                    setPrizeMatch(null);
                  }}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-black'
                      : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {!matchCatFilter ? (
            <p className="text-center text-sm text-zinc-400 py-10">Select a category</p>
          ) : (
            (() => {
              const filtered = allMatches.filter((m) => m.subCategoryId === matchCatFilter);
              if (filtered.length === 0) {
                return (
                  <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-400">
                    No matches in this category yet.
                  </div>
                );
              }
              return (
                <div className="space-y-3">
                  {filtered.map((m) => {
                    const isEditing = editingMatch?.id === m.id;
                    const isPlayers = viewingPlayersMatch?.id === m.id;
                    const isPrize = prizeMatch?.id === m.id;
                    const filled = Math.max(m.filledBaseCount, m.slots.length);
                    return (
                      <div
                        key={m.id}
                        className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-mono text-amber-400">
                              {m.code} · {m.status.toUpperCase()}
                            </p>
                            <h4 className="font-display text-sm font-bold text-white truncate">
                              {m.title}
                            </h4>
                            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                              {m.scheduleLabel} · Entry ৳{m.entryFee} · Prize ৳{m.winPrize} · Kill ৳
                              {m.perKill} · Slots {filled}/{m.maxSlots}
                            </p>
                            <p className="text-[11px] font-mono text-zinc-400 mt-1">
                              Room: {m.roomId} | Pass: {m.roomPass}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteMatch(m.id)}
                            disabled={busyAction}
                            aria-label="Delete match"
                            className="min-w-[38px] min-h-[38px] rounded-xl bg-red-950/40 border border-red-900/60 text-red-400 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingMatch(null) : openEditMatch(m))}
                            className="min-h-[38px] px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                            <span>Edit Match</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setViewingPlayersMatch(isPlayers ? null : m);
                              setEditingMatch(null);
                              setPrizeMatch(null);
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5 text-sky-400" />
                            <span>Players ({m.slots.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => (isPrize ? setPrizeMatch(null) : openGivePrize(m))}
                            className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trophy className="w-3.5 h-3.5" />
                            <span>Win Prize</span>
                          </button>
                        </div>

                        {/* Inline Edit Panel */}
                        {isEditing && (
                          <form
                            onSubmit={handleSaveMatchEdit}
                            className="pt-3 border-t border-zinc-800 space-y-3"
                          >
                            <input
                              type="text"
                              value={editFields.title}
                              onChange={(e) =>
                                setEditFields((p) => ({...p, title: e.target.value}))
                              }
                              placeholder="Match Title"
                              className="w-full min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs text-white"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editFields.roomId}
                                onChange={(e) =>
                                  setEditFields((p) => ({...p, roomId: e.target.value}))
                                }
                                placeholder="Room ID"
                                className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono text-white"
                              />
                              <input
                                type="text"
                                value={editFields.roomPass}
                                onChange={(e) =>
                                  setEditFields((p) => ({...p, roomPass: e.target.value}))
                                }
                                placeholder="Room Password"
                                className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono text-white"
                              />
                              <input
                                type="number"
                                value={editFields.entryFee}
                                onChange={(e) =>
                                  setEditFields((p) => ({...p, entryFee: e.target.value}))
                                }
                                placeholder="Entry Fee"
                                className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono text-white"
                              />
                              <input
                                type="number"
                                value={editFields.perKill}
                                onChange={(e) =>
                                  setEditFields((p) => ({...p, perKill: e.target.value}))
                                }
                                placeholder="Per Kill"
                                className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono text-white"
                              />
                              <input
                                type="number"
                                value={editFields.winPrize}
                                onChange={(e) =>
                                  setEditFields((p) => ({...p, winPrize: e.target.value}))
                                }
                                placeholder="Win Prize"
                                className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono text-white"
                              />
                              <select
                                value={editFields.status}
                                onChange={(e) =>
                                  setEditFields((p) => ({
                                    ...p,
                                    status: e.target.value as 'upcoming' | 'live' | 'completed',
                                  }))
                                }
                                className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs text-white"
                              >
                                <option value="upcoming">Upcoming</option>
                                <option value="live">Live</option>
                                <option value="completed">Completed</option>
                              </select>
                            </div>
                            <button
                              type="submit"
                              disabled={busyAction}
                              className="w-full min-h-[42px] rounded-xl bg-[#ef0000] text-white text-xs font-bold cursor-pointer"
                            >
                              Save Match Changes
                            </button>
                          </form>
                        )}

                        {/* Inline Players List */}
                        {isPlayers && (
                          <div className="pt-3 border-t border-zinc-800 space-y-2">
                            {m.slots.length === 0 ? (
                              <p className="text-xs text-zinc-400">No joined players yet.</p>
                            ) : (
                              m.slots.map((s) => (
                                <div
                                  key={s.slotNumber}
                                  className="bg-[#050507] border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                                >
                                  <div>
                                    <p className="font-bold text-white">
                                      #{s.slotNumber} {s.ffIgn} ({s.username})
                                    </p>
                                    <p className="text-zinc-400 font-mono">UID: {s.ffUid}</p>
                                  </div>
                                  <span className="text-emerald-400 font-semibold">Joined</span>
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {/* Inline Win Prize -> Joined Players List + Per-Player Send */}
                        {isPrize && (
                          <div className="pt-3 border-t border-zinc-800 space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-bold text-amber-300">
                                Joined Players ({m.slots.length}) · Per Kill: ৳{m.perKill} · Win: ৳
                                {m.winPrize}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  openSendFormForPlayer(`manual-${m.id}`, {
                                    playerName: '',
                                    kills: 0,
                                    position: 1,
                                  })
                                }
                                className="text-[11px] font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                              >
                                + Manual Player
                              </button>
                            </div>

                            {m.slots.length === 0 && (
                              <p className="text-xs text-zinc-400 bg-[#050507] border border-zinc-800 rounded-xl p-3 text-center">
                                এই ম্যাচে এখনো কেউ জয়েন করেনি। নিচে &quot;+ Manual Player&quot; দিয়েও প্রাইজ পাঠাতে পারবেন।
                              </p>
                            )}

                            {/* Each Joined Player + Send Button */}
                            <div className="space-y-2.5">
                              {m.slots.map((slot) => {
                                const rowKey = `slot-${m.id}-${slot.slotNumber}`;
                                const isSendOpen = activeSendKey === rowKey;
                                const posPrizes =
                                  Array.isArray(m.positionPrizes) && m.positionPrizes.length > 0
                                    ? m.positionPrizes
                                    : [m.winPrize];
                                const killsNum = Math.max(0, Number(sendForm.kills) || 0);
                                const posNum = Math.max(0, Number(sendForm.position) || 0);
                                const posPrizePreview =
                                  posNum >= 1 && posNum <= posPrizes.length
                                    ? Number(posPrizes[posNum - 1] || 0)
                                    : posNum === 1
                                      ? Number(m.winPrize || 0)
                                      : 0;
                                const killPrizePreview = killsNum * (Number(m.perKill) || 0);
                                const extraPreview = Math.max(0, Number(sendForm.extraPrize) || 0);
                                const totalPreview =
                                  killPrizePreview + posPrizePreview + extraPreview;

                                return (
                                  <div
                                    key={slot.slotNumber}
                                    className="bg-[#050507] border border-zinc-800 rounded-xl p-3 space-y-3"
                                  >
                                    <div className="flex items-center justify-between gap-3">
                                      <div className="min-w-0 space-y-0.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="px-2 py-0.5 rounded bg-red-950/70 text-[#ef0000] font-mono text-[11px] font-bold">
                                            Slot #{slot.slotNumber}
                                          </span>
                                          <p className="text-sm font-bold text-white truncate">
                                            {slot.ffIgn}
                                          </p>
                                          <span className="text-xs text-zinc-400">
                                            ({slot.username})
                                          </span>
                                        </div>
                                        <p className="text-[11px] font-mono text-zinc-400">
                                          UID: {slot.ffUid}
                                          {slot.partnerIgn ? ` · Partner: ${slot.partnerIgn}` : ''}
                                          {slot.squadName ? ` · Squad: ${slot.squadName}` : ''}
                                        </p>
                                        {slot.prizeSent && (
                                          <p className="text-[11px] font-semibold text-emerald-400">
                                            Sent ৳{slot.prizeAmount} (Kills: {slot.kills ?? 0}
                                            {slot.position ? ` · #${slot.position}` : ''})
                                          </p>
                                        )}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          openSendFormForPlayer(rowKey, {
                                            userId: slot.userId,
                                            slotNumber: slot.slotNumber,
                                            playerName: slot.ffIgn || slot.username,
                                            kills: slot.kills ?? 0,
                                            position: slot.position ?? 1,
                                          })
                                        }
                                        className={`min-h-[38px] px-4 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                                          slot.prizeSent
                                            ? 'bg-emerald-950/60 border border-emerald-700 text-emerald-300'
                                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                        }`}
                                      >
                                        {isSendOpen ? 'Close' : slot.prizeSent ? 'Resend' : 'Send'}
                                      </button>
                                    </div>

                                    {isSendOpen && (
                                      <form
                                        onSubmit={(e) => handleSendPlayerPrize(e, m)}
                                        className="pt-3 border-t border-zinc-800 space-y-3"
                                      >
                                        <div className="grid grid-cols-3 gap-2">
                                          <div>
                                            <label className="block text-[11px] text-zinc-400 mb-1">
                                              Kills (×৳{m.perKill})
                                            </label>
                                            <input
                                              type="number"
                                              min={0}
                                              value={sendForm.kills}
                                              onChange={(e) =>
                                                setSendForm((p) => ({
                                                  ...p,
                                                  kills: e.target.value,
                                                }))
                                              }
                                              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#09090b] border border-zinc-700 text-xs font-mono text-white"
                                            />
                                          </div>
                                          <div>
                                            <label className="block text-[11px] text-zinc-400 mb-1">
                                              Position
                                            </label>
                                            <select
                                              value={sendForm.position}
                                              onChange={(e) =>
                                                setSendForm((p) => ({
                                                  ...p,
                                                  position: e.target.value,
                                                }))
                                              }
                                              className="w-full min-h-[40px] px-2 rounded-lg bg-[#09090b] border border-zinc-700 text-xs text-white"
                                            >
                                              <option value="1">
                                                1st (৳{posPrizes[0] ?? m.winPrize})
                                              </option>
                                              <option value="2">
                                                2nd (৳{posPrizes[1] ?? 0})
                                              </option>
                                              <option value="3">
                                                3rd (৳{posPrizes[2] ?? 0})
                                              </option>
                                              <option value="4">
                                                4th (৳{posPrizes[3] ?? 0})
                                              </option>
                                              <option value="5">
                                                5th (৳{posPrizes[4] ?? 0})
                                              </option>
                                              <option value="0">Kill Only (৳0)</option>
                                            </select>
                                          </div>
                                          <div>
                                            <label className="block text-[11px] text-zinc-400 mb-1">
                                              Extra (TK)
                                            </label>
                                            <input
                                              type="number"
                                              min={0}
                                              value={sendForm.extraPrize}
                                              onChange={(e) =>
                                                setSendForm((p) => ({
                                                  ...p,
                                                  extraPrize: e.target.value,
                                                }))
                                              }
                                              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#09090b] border border-zinc-700 text-xs font-mono text-white"
                                            />
                                          </div>
                                        </div>

                                        <div className="bg-[#09090b] border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                                          <span className="text-zinc-400">
                                            Kill ৳{killPrizePreview} + Pos ৳{posPrizePreview}
                                            {extraPreview > 0 ? ` + Extra ৳${extraPreview}` : ''}
                                          </span>
                                          <span className="font-mono font-bold text-emerald-400 tabular-nums">
                                            Total: ৳{totalPreview}
                                          </span>
                                        </div>

                                        <button
                                          type="submit"
                                          disabled={busyAction}
                                          className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                        >
                                          {busyAction
                                            ? 'Sending...'
                                            : `Send ৳${totalPreview} & Add to Results`}
                                        </button>
                                      </form>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Optional Manual Player Send Form */}
                            {activeSendKey === `manual-${m.id}` && (
                              <form
                                onSubmit={(e) => handleSendPlayerPrize(e, m)}
                                className="bg-[#050507] border border-amber-500/40 rounded-xl p-3 space-y-3"
                              >
                                <p className="text-xs font-bold text-amber-300">
                                  Send Prize to Player (IGN / T A ID)
                                </p>
                                <input
                                  type="text"
                                  required
                                  value={sendForm.playerName}
                                  onChange={(e) =>
                                    setSendForm((p) => ({...p, playerName: e.target.value}))
                                  }
                                  placeholder="Player IGN or T A ID (e.g. 250017)"
                                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#09090b] border border-zinc-700 text-xs text-white"
                                />
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[11px] text-zinc-400 mb-1">
                                      Kills
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={sendForm.kills}
                                      onChange={(e) =>
                                        setSendForm((p) => ({...p, kills: e.target.value}))
                                      }
                                      className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#09090b] border border-zinc-700 text-xs font-mono text-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-zinc-400 mb-1">
                                      Position
                                    </label>
                                    <select
                                      value={sendForm.position}
                                      onChange={(e) =>
                                        setSendForm((p) => ({...p, position: e.target.value}))
                                      }
                                      className="w-full min-h-[40px] px-2 rounded-lg bg-[#09090b] border border-zinc-700 text-xs text-white"
                                    >
                                      <option value="1">1st Place</option>
                                      <option value="2">2nd Place</option>
                                      <option value="3">3rd Place</option>
                                      <option value="4">4th Place</option>
                                      <option value="5">5th Place</option>
                                      <option value="0">Kill Only</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-zinc-400 mb-1">
                                      Extra (TK)
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={sendForm.extraPrize}
                                      onChange={(e) =>
                                        setSendForm((p) => ({
                                          ...p,
                                          extraPrize: e.target.value,
                                        }))
                                      }
                                      className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#09090b] border border-zinc-700 text-xs font-mono text-white"
                                    />
                                  </div>
                                </div>
                                <button
                                  type="submit"
                                  disabled={busyAction}
                                  className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                                >
                                  Send Prize &amp; Add to Results
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* 3. WALLET REQUESTS */}
      {subPage === 'wallet-requests' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWalletTab('pending')}
              className={`min-h-[44px] rounded-full text-sm font-bold cursor-pointer ${
                walletTab === 'pending'
                  ? 'bg-amber-400 text-black'
                  : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
              }`}
            >
              Pending ({pendingRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setWalletTab('history')}
              className={`min-h-[44px] rounded-full text-sm font-bold cursor-pointer ${
                walletTab === 'history'
                  ? 'bg-amber-400 text-black'
                  : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
              }`}
            >
              History
            </button>
          </div>

          {walletTab === 'pending' ? (
            pendingRequests.length === 0 ? (
              <p className="text-center text-sm text-zinc-400 py-12">Nothing here</p>
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((tx) => (
                  <div
                    key={tx.id}
                    className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-white">
                          {tx.username} ({tx.userTaId})
                        </p>
                        <p className="text-xs text-zinc-400 mt-0.5">{tx.note}</p>
                        {tx.accountNumber && (
                          <p className="text-xs font-mono text-zinc-300 mt-1">
                            Number: {tx.accountNumber}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                        ৳ {tx.amount}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleWalletRequestAction(tx.id, 'approve')}
                        className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleWalletRequestAction(tx.id, 'reject')}
                        className="min-h-[42px] rounded-xl bg-red-600/80 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : historyRequests.length === 0 ? (
            <p className="text-center text-sm text-zinc-400 py-12">Nothing here</p>
          ) : (
            <div className="space-y-2.5">
              {historyRequests.map((tx) => (
                <div
                  key={tx.id}
                  className="bg-[#09090b] border border-zinc-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {tx.username} ({tx.userTaId})
                    </p>
                    <p className="text-xs text-zinc-400 truncate">{tx.note}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-bold text-white tabular-nums">
                      ৳ {tx.amount}
                    </p>
                    <p
                      className={`text-[11px] font-semibold ${
                        tx.status === 'Rejected' ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {tx.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. PLAYER LIST */}
      {subPage === 'player-list' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Search username, T A ID, phone..."
              className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl bg-[#09090b] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm text-white"
            />
          </div>

          <div className="space-y-3">
            {filteredUsers.map((p: UserProfile) => (
              <div
                key={p.id}
                className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-display text-base font-bold text-white">{p.username}</p>
                      <span className="text-xs font-mono text-amber-400">{p.taId}</span>
                      {p.banned && (
                        <span className="px-2 py-0.5 rounded-full bg-red-600 text-[10px] font-bold text-white">
                          BANNED
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {p.phone} · IGN: {p.ffIgn || '—'} · UID: {p.ffUid || '—'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-[#050507] rounded-xl p-2.5 border border-zinc-800/80">
                  <div>
                    <p className="text-[10px] text-zinc-400">Deposit</p>
                    <p className="font-mono text-xs font-bold text-white tabular-nums">
                      ৳ {p.walletBalance}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-400">Winning</p>
                    <p className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                      ৳ {p.winningBalance}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-400">Matches</p>
                    <p className="font-mono text-xs font-bold text-white tabular-nums">
                      {p.matchesPlayed}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRefundPlayerId(p.taId.replace('#', ''));
                      setSubPage('refund-money');
                    }}
                    className="flex-1 min-h-[38px] rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Refund Balance
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBanToggle(p.taId, !p.banned)}
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer ${
                      p.banned
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-950/60 border border-red-800 text-red-300'
                    }`}
                  >
                    {p.banned ? 'Unban' : 'Ban'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. SET RULES */}
      {subPage === 'set-rules' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {ADMIN_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setRulesCat(cat.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  rulesCat === cat.id
                    ? 'bg-amber-400 text-black'
                    : 'bg-indigo-950/50 border border-indigo-800/60 text-indigo-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {!rulesCat ? (
            <p className="text-center text-sm text-zinc-400 py-10">Select a category</p>
          ) : (
            <form
              onSubmit={handleSaveRules}
              className="bg-[#09090b] border border-zinc-800 rounded-3xl p-4 sm:p-5 space-y-4"
            >
              <label className="block text-xs font-semibold text-zinc-300">
                Rules for {ADMIN_CATEGORIES.find((c) => c.id === rulesCat)?.label} (one per line)
              </label>
              <textarea
                rows={8}
                value={rulesText}
                onChange={(e) => setRulesText(e.target.value)}
                className="w-full p-4 rounded-2xl bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm text-white leading-relaxed"
              />
              <button
                type="submit"
                disabled={busyAction}
                className="w-full min-h-[48px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm cursor-pointer disabled:opacity-60"
              >
                {busyAction ? 'Saving...' : 'Save'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* 6. REFUND MONEY */}
      {subPage === 'refund-money' && (
        <form
          onSubmit={handleRefundGive}
          className="bg-[#09090b] border border-zinc-800 rounded-3xl p-5 space-y-4"
        >
          <div>
            <label className="block text-sm font-bold text-white mb-2">Enter money</label>
            <input
              type="number"
              required
              min={1}
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-base font-mono tabular-nums text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-white mb-2">Enter player ID</label>
            <input
              type="text"
              required
              value={refundPlayerId}
              onChange={(e) => setRefundPlayerId(e.target.value)}
              placeholder="Player ID e.g. 250017"
              className="w-full min-h-[48px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm font-mono text-white placeholder:text-zinc-600"
            />
          </div>

          <button
            type="submit"
            disabled={busyAction}
            className="w-full min-h-[48px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm cursor-pointer disabled:opacity-60"
          >
            {busyAction ? 'Processing...' : 'Give'}
          </button>

          <p className="text-xs text-zinc-400 text-center leading-relaxed">
            Give চাপলে সাথে সাথে টাকা খেলোয়াড়ের Deposit Balance এ যোগ হবে।
          </p>
        </form>
      )}

      {/* 7. SET NOTICE */}
      {subPage === 'set-notice' && (
        <form
          onSubmit={handleSaveNotice}
          className="bg-[#09090b] border border-zinc-800 rounded-3xl p-4 sm:p-5 space-y-4"
        >
          <textarea
            rows={12}
            required
            value={noticeText}
            onChange={(e) => setNoticeText(e.target.value)}
            placeholder="নোটিশ লিখুন..."
            className="w-full p-4 rounded-2xl bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-sm text-white leading-relaxed"
          />
          <button
            type="submit"
            disabled={busyAction}
            className="w-full min-h-[48px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm cursor-pointer disabled:opacity-60"
          >
            {busyAction ? 'Saving...' : 'Save'}
          </button>
        </form>
      )}

      {/* 8. BAN PLAYERS */}
      {subPage === 'ban-players' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleBanToggle(banPlayerId, true);
            }}
            className="bg-[#09090b] border border-zinc-800 rounded-3xl p-5 space-y-4"
          >
            <div>
              <label className="block text-sm font-bold text-white mb-2">Enter player ID</label>
              <input
                type="text"
                required
                value={banPlayerId}
                onChange={(e) => setBanPlayerId(e.target.value)}
                placeholder="Player ID e.g. 250017"
                className="w-full min-h-[48px] px-4 rounded-full bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono text-white placeholder:text-zinc-600"
              />
            </div>

            <button
              type="submit"
              disabled={busyAction}
              className="w-full min-h-[48px] rounded-full bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Ban className="w-4 h-4" />
              <span>Ban</span>
            </button>

            <p className="text-xs text-zinc-400 text-center">
              Ban করলে সেই খেলোয়াড়ের স্ক্রিনে শুধু &quot;You are Banned&quot; দেখাবে।
            </p>
          </form>

          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-white">Banned players</h3>
            {bannedUsers.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-4">No banned players</p>
            ) : (
              <div className="space-y-2.5">
                {bannedUsers.map((b) => (
                  <div
                    key={b.id}
                    className="bg-[#09090b] border border-red-900/60 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">
                        {b.username} <span className="font-mono text-amber-400">{b.taId}</span>
                      </p>
                      <p className="text-xs text-zinc-400">{b.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBanToggle(b.taId, false)}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Unban
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 9. ADD VIDEO (GALLERY UPLOAD + URL) */}
      {subPage === 'add-video' && (
        <form
          onSubmit={handleSaveVideos}
          className="bg-[#09090b] border border-zinc-800 rounded-3xl p-5 space-y-5"
        >
          {(
            [
              {
                key: 'addMoney' as const,
                label: 'How to add money',
                bnNote: 'প্রোফাইল ও ওয়ালেটে টাকা অ্যাড করার ভিডিও',
                value: addMoneyUrl,
                onChange: setAddMoneyUrl,
              },
              {
                key: 'roomId' as const,
                label: 'How to collect Room ID',
                bnNote: 'প্রোফাইলের How to collect Room ID অপশনের ভিডিও',
                value: roomIdUrl,
                onChange: setRoomIdUrl,
              },
              {
                key: 'joinMatch' as const,
                label: 'How to join a match',
                bnNote: 'ম্যাচ জয়েন করার ভিডিও গাইড',
                value: joinMatchUrl,
                onChange: setJoinMatchUrl,
              },
            ] as const
          ).map((slot) => {
            const isUploading = uploadingSlot === slot.key;
            return (
              <div
                key={slot.key}
                className="bg-[#050507] border border-zinc-800/90 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <label className="block text-sm font-bold text-white">{slot.label}</label>
                    <p className="text-[11px] text-zinc-400 mt-0.5">{slot.bnNote}</p>
                  </div>
                  {slot.value && (
                    <button
                      type="button"
                      onClick={() => onWatchVideo(slot.label, slot.value)}
                      className="min-h-[34px] px-3 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-[#ef0000] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-[#ef0000] fill-current" />
                      <span>Preview</span>
                    </button>
                  )}
                </div>

                <label className="w-full min-h-[44px] px-4 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>
                    {isUploading
                      ? 'Uploading Video...'
                      : 'Set Video (Choose from Phone Gallery)'}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    disabled={isUploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleGalleryVideoUpload(slot.key, file);
                    }}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={slot.value}
                  onChange={(e) => slot.onChange(e.target.value)}
                  placeholder="Or paste YouTube / Video URL..."
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#09090b] border border-zinc-800 focus:border-amber-400 focus:outline-none text-xs text-white font-mono"
                />
              </div>
            );
          })}

          <button
            type="submit"
            disabled={busyAction || uploadingSlot !== null}
            className="w-full min-h-[48px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm cursor-pointer disabled:opacity-60"
          >
            {busyAction ? 'Saving...' : 'Save All Videos'}
          </button>

          <p className="text-xs text-zinc-400 text-center">
            গ্যালারি থেকে ভিডিও আপলোড করলে প্লেয়াররা Profile ও Wallet থেকে সরাসরি অ্যাপের মধ্যেই দেখতে পারবে।
          </p>
        </form>
      )}

      {/* 10. SET HELP & DEPOSIT NUMBER */}
      {subPage === 'help-deposit' && (
        <form onSubmit={handleSaveHelpAndDeposit} className="space-y-5">
          <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <h3 className="font-display text-base font-bold text-white">
                {lang === 'bn' ? 'হোয়াটসঅ্যাপ নাম্বার (Contact)' : 'WhatsApp Help Number'}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Admin WhatsApp Number *
              </label>
              <input
                type="tel"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="017XXXXXXXX or +88017XXXXXXXX"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-base font-mono tabular-nums text-white"
              />
            </div>

            {previewWaUrl !== '#' && (
              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-400">Active WhatsApp Target</p>
                  <p className="text-xs font-mono text-emerald-400 truncate mt-0.5">
                    {previewWaUrl.split('?')[0]}
                  </p>
                </div>
                <a
                  href={previewWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <span>Test</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#ef0000]" />
              <h3 className="font-display text-base font-bold text-white">
                Deposit Payment Numbers
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                bKash Personal Number
              </label>
              <input
                type="tel"
                value={bkashNumber}
                onChange={(e) => setBkashNumber(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Nagad Personal Number
              </label>
              <input
                type="tel"
                value={nagadNumber}
                onChange={(e) => setNagadNumber(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Rocket Personal Number
              </label>
              <input
                type="tel"
                value={rocketNumber}
                onChange={(e) => setRocketNumber(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyAction}
            className="w-full min-h-[48px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{busyAction ? 'Saving...' : 'Save Numbers'}</span>
          </button>

          {activeSettings.whatsappNumber && (
            <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Current Contact WhatsApp: {activeSettings.whatsappNumber}</span>
            </div>
          )}
        </form>
      )}

      {/* 11. SMS FORWARDER CONNECTION (ADMIN ONLY) */}
      {subPage === 'sms-forwarder' && (
        <div className="space-y-5">
          {/* Connection Status & Test Card */}
          <div className="bg-[#09090b] border border-amber-500/40 rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                    smsData?.connectionStatus === 'Connected'
                      ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-400'
                      : smsData?.connectionStatus === 'Error'
                        ? 'bg-red-950/60 border-red-600/60 text-red-400'
                        : 'bg-amber-950/60 border-amber-600/60 text-amber-400'
                  }`}
                >
                  {smsData?.connectionStatus === 'Connected' ? (
                    <Wifi className="w-5 h-5" />
                  ) : (
                    <WifiOff className="w-5 h-5" />
                  )}
                </span>
                <div>
                  <p className="text-xs text-zinc-400 uppercase tracking-wider font-semibold">
                    Connection Status
                  </p>
                  <p
                    className={`font-display text-lg font-extrabold ${
                      smsData?.connectionStatus === 'Connected'
                        ? 'text-emerald-400'
                        : smsData?.connectionStatus === 'Error'
                          ? 'text-red-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {smsData?.connectionStatus || 'Disconnected'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={testingWebhook}
                onClick={handleTestWebhookConnection}
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Activity className="w-4 h-4" />
                <span>{testingWebhook ? 'Testing...' : 'Test Connection'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="bg-[#050507] border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500 uppercase">Total SMS</p>
                <p className="font-mono text-sm font-bold text-white tabular-nums mt-0.5">
                  {smsData?.totalSmsReceived ?? 0}
                </p>
              </div>
              <div className="bg-[#050507] border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500 uppercase">Last Ping</p>
                <p className="text-[11px] font-mono text-zinc-300 truncate mt-0.5">
                  {smsData?.lastConnectedAt
                    ? new Date(smsData.lastConnectedAt).toLocaleTimeString()
                    : 'Never'}
                </p>
              </div>
              <div className="bg-[#050507] border border-zinc-800/80 rounded-xl p-2.5">
                <p className="text-[10px] text-zinc-500 uppercase">Last SMS</p>
                <p className="text-[11px] font-mono text-zinc-300 truncate mt-0.5">
                  {smsData?.lastSmsAt
                    ? new Date(smsData.lastSmsAt).toLocaleTimeString()
                    : 'None'}
                </p>
              </div>
            </div>

            {(testWebhookResult || smsData?.lastError) && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  testWebhookResult?.ok
                    ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-300'
                    : 'bg-red-950/40 border-red-700/60 text-red-200'
                }`}
              >
                {testWebhookResult?.message || smsData?.lastError}
              </div>
            )}
          </div>

          {/* Webhook URL & Authentication Token (Strictly Admin-Only) */}
          <div className="bg-[#09090b] border border-zinc-800 rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Webhook className="w-4 h-4 text-amber-400" />
                <h3 className="font-display text-sm font-bold text-white">
                  Live Webhook Endpoint &amp; Token
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-red-950/60 border border-red-800/60 text-[10px] font-bold text-red-300">
                Admin Only
              </span>
            </div>

            {/* Webhook URL */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-400">
                Webhook URL (HTTP POST)
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 flex items-center">
                  <span className="font-mono text-xs text-amber-300 truncate">
                    {smsData?.webhookUrl || 'Loading backend URL...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    smsData?.webhookUrl && copyAdminValue(smsData.webhookUrl, 'Webhook URL')
                  }
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy URL</span>
                </button>
              </div>
            </div>

            {/* Auth Token */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-zinc-400">
                  Authentication Token (Bearer Header)
                </label>
                <button
                  type="button"
                  onClick={handleRegenerateToken}
                  disabled={busyAction}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Regenerate Token</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-white truncate">
                    {smsData?.webhookToken
                      ? showWebhookToken
                        ? smsData.webhookToken
                        : `${smsData.webhookToken.slice(0, 6)}••••••••••••••••${smsData.webhookToken.slice(-4)}`
                      : '••••••••••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowWebhookToken((v) => !v)}
                    aria-label="Toggle token visibility"
                    className="text-zinc-400 hover:text-white p-1 shrink-0 cursor-pointer"
                  >
                    {showWebhookToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    smsData?.webhookToken && copyAdminValue(smsData.webhookToken, 'Auth Token')
                  }
                  className="min-h-[44px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Copy Token</span>
                </button>
              </div>
            </div>
          </div>

          {/* Verification Mode & bKash/Nagad Filters */}
          <form
            onSubmit={handleSaveSmsConfig}
            className="bg-[#09090b] border border-zinc-800 rounded-3xl p-4 sm:p-5 space-y-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <h3 className="font-display text-sm font-bold text-white">
                  Verification Mode &amp; Safety
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setVerificationMode('demo')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    verificationMode === 'demo'
                      ? 'bg-amber-950/30 border-amber-400'
                      : 'bg-[#050507] border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <p className="text-xs font-bold text-amber-300">Demo Mode (পরীক্ষামূলক)</p>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                    SMS Forwarder-এ TrxID ও পরিমাণ মিললে পরীক্ষামূলক অটো-ভেরিফাই হবে।
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setVerificationMode('official_api')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    verificationMode === 'official_api'
                      ? 'bg-emerald-950/30 border-emerald-500'
                      : 'bg-[#050507] border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <p className="text-xs font-bold text-emerald-300">
                    Official Payment API Mode (বাস্তব)
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                    শুধু SMS-এ টাকা যোগ হবে না; Official API বা Admin Approval লাগবে।
                  </p>
                </button>
              </div>

              {verificationMode === 'official_api' && (
                <div className="rounded-xl bg-[#050507] border border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-400">Official Gateway Env Status:</span>
                  <div className="flex items-center gap-2 font-mono">
                    <span
                      className={
                        smsData?.officialApiConfigured?.bkash
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }
                    >
                      bKash API: {smsData?.officialApiConfigured?.bkash ? 'Configured' : 'Pending Review Mode'}
                    </span>
                    <span className="text-zinc-600">|</span>
                    <span
                      className={
                        smsData?.officialApiConfigured?.nagad
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }
                    >
                      Nagad API: {smsData?.officialApiConfigured?.nagad ? 'Configured' : 'Pending Review Mode'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* bKash Filter */}
            <div className="bg-[#050507] border border-zinc-800/90 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-pink-500" />
                  <span className="text-sm font-bold text-white">bKash SMS Filter</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBkashEnabled((v) => !v)}
                  className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold cursor-pointer ${
                    bkashEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {bkashEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Allowed Senders</label>
                  <input
                    type="text"
                    value={bkashSenders}
                    onChange={(e) => setBkashSenders(e.target.value)}
                    placeholder="bKash, 16247"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090b] border border-zinc-800 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Match Keywords</label>
                  <input
                    type="text"
                    value={bkashKeywords}
                    onChange={(e) => setBkashKeywords(e.target.value)}
                    placeholder="TrxID, received Tk, Cash In"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090b] border border-zinc-800 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            {/* Nagad Filter */}
            <div className="bg-[#050507] border border-zinc-800/90 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-orange-400" />
                  <span className="text-sm font-bold text-white">Nagad SMS Filter</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNagadEnabled((v) => !v)}
                  className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold cursor-pointer ${
                    nagadEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {nagadEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Allowed Senders</label>
                  <input
                    type="text"
                    value={nagadSenders}
                    onChange={(e) => setNagadSenders(e.target.value)}
                    placeholder="Nagad, 16167"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090b] border border-zinc-800 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Match Keywords</label>
                  <input
                    type="text"
                    value={nagadKeywords}
                    onChange={(e) => setNagadKeywords(e.target.value)}
                    placeholder="TxnID, Money Received, Cash-In"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090b] border border-zinc-800 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction}
              className="w-full min-h-[46px] rounded-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{busyAction ? 'Saving...' : 'Save SMS Filter & Verification Mode'}</span>
            </button>
          </form>

          {/* Demo Mode Webhook Simulator */}
          {verificationMode === 'demo' && (
            <form
              onSubmit={handleDemoSimulateSms}
              className="bg-[#09090b] border border-amber-500/30 rounded-3xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-amber-300">
                  Demo Mode Webhook Test (পরীক্ষামূলক SMS)
                </h3>
                <span className="text-[10px] font-mono text-zinc-400">POST /webhook/sms-forwarder</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={demoFrom}
                  onChange={(e) => setDemoFrom(e.target.value as 'bKash' | 'Nagad')}
                  className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-bold text-white"
                >
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                </select>
                <input
                  type="number"
                  min={10}
                  value={demoAmount}
                  onChange={(e) => setDemoAmount(e.target.value)}
                  placeholder="Amount"
                  className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={demoTrxId}
                  onChange={(e) => setDemoTrxId(e.target.value.toUpperCase())}
                  placeholder="TrxID e.g. BK99X1"
                  className="min-h-[42px] px-3 rounded-xl bg-[#050507] border border-zinc-800 text-xs font-mono uppercase text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="w-full min-h-[42px] rounded-xl bg-zinc-900 border border-amber-500/40 hover:border-amber-400 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Test SMS to Webhook</span>
              </button>
            </form>
          )}

          {/* Setup Instructions */}
          <div className="bg-[#09090b] border border-zinc-800 rounded-3xl p-4 sm:p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-white">
              SMS Forwarder Setup Instructions (Android App)
            </h3>
            <ol className="text-xs text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                আপনার অ্যান্ড্রয়েড ফোনে <strong>SMS Forwarder</strong> অ্যাপ ইনস্টল করে <strong>Webhook (HTTP POST)</strong> চ্যানেল যোগ করুন।
              </li>
              <li>
                উপরের বাস্তব <strong>Webhook URL</strong> কপি করে URL ফিল্ডে বসান।
              </li>
              <li>
                Headers সেকশনে{' '}
                <code className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-300 font-mono">
                  Authorization: Bearer &lt;TOKEN&gt;
                </code>{' '}
                যোগ করুন এবং Method: <strong>POST (JSON)</strong> সিলেক্ট করুন।
              </li>
              <li>
                Body ফরম্যাট:{' '}
                <code className="px-1.5 py-0.5 rounded bg-zinc-900 text-emerald-300 font-mono">
                  {`{"from": "%from%", "message": "%msg%"}`}
                </code>
              </li>
              <li>
                <strong>bKash (16247 / bKash)</strong> ও <strong>Nagad (16167 / Nagad)</strong>-এর জন্য আলাদা Filter Rule চালু রাখুন।
              </li>
            </ol>
            <div className="rounded-xl border border-red-900/60 bg-red-950/25 px-3.5 py-2.5 text-[11px] text-red-200 leading-relaxed">
              <strong>Security Guarantee:</strong> এই সার্ভার কখনোই কোনো SMS থেকে <strong>PIN, OTP বা Password</strong> সংগ্রহ বা সংরক্ষণ করে না — সন্দেহজনক SMS স্বয়ংক্রিয়ভাবে ব্লক হয়।
            </div>
          </div>
        </div>
      )}

      {/* 12. PAYMENT MANAGEMENT (ADMIN ONLY) */}
      {subPage === 'payment-management' && (
        <div className="space-y-4">
          {/* Summary Counter Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-3">
              <p className="text-[10px] text-zinc-400 uppercase font-semibold">Total</p>
              <p className="font-mono text-xl font-extrabold text-white tabular-nums mt-1">
                {paymentsData?.summary.total ?? 0}
              </p>
            </div>
            <div className="bg-[#09090b] border border-amber-500/40 rounded-2xl p-3">
              <p className="text-[10px] text-amber-300 uppercase font-semibold">Pending</p>
              <p className="font-mono text-xl font-extrabold text-amber-400 tabular-nums mt-1">
                {paymentsData?.summary.pending ?? 0}
              </p>
            </div>
            <div className="bg-[#09090b] border border-emerald-600/40 rounded-2xl p-3">
              <p className="text-[10px] text-emerald-300 uppercase font-semibold">Verified</p>
              <p className="font-mono text-xl font-extrabold text-emerald-400 tabular-nums mt-1">
                {paymentsData?.summary.verified ?? 0}
              </p>
            </div>
            <div className="bg-[#09090b] border border-red-700/40 rounded-2xl p-3">
              <p className="text-[10px] text-red-300 uppercase font-semibold">Rejected</p>
              <p className="font-mono text-xl font-extrabold text-red-400 tabular-nums mt-1">
                {paymentsData?.summary.rejected ?? 0}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-[#09090b] border border-orange-500/40 rounded-2xl p-3">
              <p className="text-[10px] text-orange-300 uppercase font-semibold">Duplicate Alerts</p>
              <p className="font-mono text-xl font-extrabold text-orange-400 tabular-nums mt-1">
                {paymentsData?.summary.duplicateAlerts ?? 0}
              </p>
            </div>
          </div>

          {/* 4 Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#09090b] border border-zinc-800 rounded-2xl p-1.5">
            {(
              [
                {id: 'requests', label: 'Requests'},
                {id: 'alerts', label: 'Duplicate Alerts'},
                {id: 'sms', label: 'SMS Received'},
                {id: 'history', label: 'History'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPaymentTab(tab.id)}
                className={`min-h-[38px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  paymentTab === tab.id
                    ? 'bg-amber-400 text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: PAYMENT REQUESTS */}
          {paymentTab === 'requests' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="Search TrxID, Player or T A ID..."
                    className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#09090b] border border-zinc-800 text-xs text-white placeholder:text-zinc-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(['All', 'Pending', 'Verified', 'Rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentStatusFilter(st)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                        paymentStatusFilter === st
                          ? 'bg-[#ef0000] text-white'
                          : 'bg-[#09090b] border border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const q = paymentSearch.trim().toLowerCase();
                const list = (paymentsData?.requests ?? []).filter((r) => {
                  if (paymentStatusFilter !== 'All' && r.status !== paymentStatusFilter) return false;
                  if (!q) return true;
                  return (
                    r.trxId.toLowerCase().includes(q) ||
                    r.username.toLowerCase().includes(q) ||
                    r.userTaId.toLowerCase().includes(q)
                  );
                });
                if (list.length === 0) {
                  return (
                    <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                      No payment requests match this filter.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2.5">
                    {list.map((req) => (
                      <div
                        key={req.id}
                        className="bg-[#09090b] border border-zinc-800 hover:border-amber-500/50 rounded-2xl p-3.5 space-y-2 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold text-white shrink-0 ${
                                req.method === 'bKash' ? 'bg-[#e2136e]' : 'bg-[#f6921e]'
                              }`}
                            >
                              {req.method}
                            </span>
                            <span className="font-mono text-xs font-bold text-white truncate">
                              {req.trxId}
                            </span>
                          </div>
                          <span className="font-mono text-base font-extrabold text-amber-300 tabular-nums shrink-0">
                            ৳{req.amount}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <p className="text-zinc-300 truncate">
                            {req.username}{' '}
                            <span className="font-mono text-amber-400">{req.userTaId}</span>
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {req.smsMatched && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-950/60 border border-emerald-700/50 text-[10px] font-bold text-emerald-300">
                                SMS Matched
                              </span>
                            )}
                            {req.smsAmountMismatch && (
                              <span className="px-2 py-0.5 rounded-md bg-red-950/60 border border-red-700/50 text-[10px] font-bold text-red-300">
                                Amount Mismatch
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                req.status === 'Verified'
                                  ? 'bg-emerald-600/20 text-emerald-300'
                                  : req.status === 'Rejected'
                                    ? 'bg-red-600/20 text-red-300'
                                    : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-zinc-500">
                            {new Date(req.createdAt).toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPayment(req);
                              setReviewNoteInput(req.reviewNote || '');
                            }}
                            className="min-h-[34px] px-3 rounded-xl bg-zinc-900 border border-amber-500/40 hover:border-amber-400 text-amber-300 text-xs font-bold cursor-pointer"
                          >
                            {req.status === 'Pending' ? 'Inspect & Review' : 'View Details'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2: DUPLICATE ALERTS */}
          {paymentTab === 'alerts' && (
            <div className="space-y-2.5">
              {(paymentsData?.duplicateAlerts ?? []).length === 0 ? (
                <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                  No duplicate transaction attempts detected.
                </div>
              ) : (
                (paymentsData?.duplicateAlerts ?? []).map((alert) => (
                  <div
                    key={alert.id}
                    className="bg-[#09090b] border border-red-800/60 rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-red-300 text-xs font-bold">
                        <ShieldAlert className="w-4 h-4 text-[#ef0000] shrink-0" />
                        <span>
                          {alert.type === 'duplicate_sms'
                            ? 'Duplicate SMS Alert'
                            : 'Duplicate TrxID Request'}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold text-amber-300">
                        {alert.provider} · {alert.trxId}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-200">{alert.message}</p>
                    <p className="text-[11px] text-zinc-500">
                      {new Date(alert.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: SANITIZED SMS RECEIVED HISTORY */}
          {paymentTab === 'sms' && (
            <div className="space-y-2.5">
              {(paymentsData?.smsLogs ?? []).length === 0 ? (
                <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                  No bKash or Nagad SMS received yet.
                </div>
              ) : (
                (paymentsData?.smsLogs ?? []).map((sms) => (
                  <div
                    key={sms.id}
                    className="bg-[#09090b] border border-zinc-800 rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MessageSquareText className="w-4 h-4 text-amber-400 shrink-0" />
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold text-white ${
                            sms.provider === 'bKash' ? 'bg-[#e2136e]' : 'bg-[#f6921e]'
                          }`}
                        >
                          {sms.provider}
                        </span>
                        <span className="font-mono text-xs font-bold text-white">{sms.trxId}</span>
                      </div>
                      <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                        ৳{sms.amount}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300">{sms.sanitizedSummary}</p>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>
                        Sender: {sms.maskedSender} · {new Date(sms.receivedAt).toLocaleString()}
                      </span>
                      <span className="font-semibold text-amber-300">{sms.matchStatus}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: FINALIZED PAYMENT HISTORY */}
          {paymentTab === 'history' && (
            <div className="space-y-2.5">
              {(() => {
                const finalized = (paymentsData?.requests ?? []).filter(
                  (r) => r.status !== 'Pending',
                );
                if (finalized.length === 0) {
                  return (
                    <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                      No verified or rejected payments yet.
                    </div>
                  );
                }
                return finalized.map((req) => (
                  <div
                    key={req.id}
                    className="bg-[#09090b] border border-zinc-800 rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">{req.trxId}</span>
                        <span className="text-xs text-zinc-400">({req.method})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-amber-300">
                          ৳{req.amount}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            req.status === 'Verified'
                              ? 'bg-emerald-600/20 text-emerald-300'
                              : 'bg-red-600/20 text-red-300'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-400">
                      {req.username} ({req.userTaId})
                      {req.verifiedVia ? ` · via ${req.verifiedVia}` : ''}
                    </p>
                    {req.reviewNote && (
                      <p className="text-[11px] text-zinc-500">{req.reviewNote}</p>
                    )}
                  </div>
                ));
              })()}
            </div>
          )}
        </div>
      )}

      {/* PAYMENT DETAILS & MANUAL REVIEW MODAL */}
      {selectedPayment && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPayment(null)}
        >
          <div
            className="w-full max-w-md bg-[#09090b] border border-amber-500/50 rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Payment Details &amp; Review
                </h3>
                <p className="text-[11px] font-mono text-zinc-400">{selectedPayment.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3">
                <p className="text-[10px] text-zinc-500 uppercase">Method &amp; Amount</p>
                <p className="font-mono text-base font-extrabold text-amber-300 mt-0.5">
                  {selectedPayment.method} · ৳{selectedPayment.amount}
                </p>
              </div>
              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3">
                <p className="text-[10px] text-zinc-500 uppercase">Transaction ID</p>
                <p className="font-mono text-sm font-bold text-white mt-0.5 break-all">
                  {selectedPayment.trxId}
                </p>
              </div>
              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3">
                <p className="text-[10px] text-zinc-500 uppercase">Player</p>
                <p className="font-semibold text-white mt-0.5 truncate">
                  {selectedPayment.username} ({selectedPayment.userTaId})
                </p>
              </div>
              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3">
                <p className="text-[10px] text-zinc-500 uppercase">SMS Match</p>
                <p
                  className={`font-bold mt-0.5 ${
                    selectedPayment.smsMatched
                      ? 'text-emerald-400'
                      : selectedPayment.smsAmountMismatch
                        ? 'text-red-400'
                        : 'text-amber-300'
                  }`}
                >
                  {selectedPayment.smsMatched
                    ? `Matched (৳${selectedPayment.matchedSmsAmount ?? selectedPayment.amount})`
                    : selectedPayment.smsAmountMismatch
                      ? `Mismatch (SMS ৳${selectedPayment.matchedSmsAmount ?? 0})`
                      : 'Awaiting SMS / Manual Check'}
                </p>
              </div>
            </div>

            {selectedPayment.senderNumber && (
              <div className="bg-[#050507] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs flex justify-between">
                <span className="text-zinc-400">Player Sender Number:</span>
                <span className="font-mono text-white">{selectedPayment.senderNumber}</span>
              </div>
            )}

            {selectedPayment.status === 'Pending' ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Admin Review Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={reviewNoteInput}
                    onChange={(e) => setReviewNoteInput(e.target.value)}
                    placeholder="e.g. Verified against merchant statement"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleReviewPaymentAction(selectedPayment, 'approve')}
                    className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verify &amp; Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleReviewPaymentAction(selectedPayment, 'reject')}
                    className="min-h-[44px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject Request</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3 space-y-1 text-xs">
                <p className="font-bold text-white">
                  Final Status: {selectedPayment.status}
                  {selectedPayment.verifiedVia ? ` (${selectedPayment.verifiedVia})` : ''}
                </p>
                {selectedPayment.reviewNote && (
                  <p className="text-zinc-400">{selectedPayment.reviewNote}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
