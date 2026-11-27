import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  BarChart2,
  Bell,
  ChevronRight,
  Copy,
  Gamepad2,
  Headphones,
  MessageSquare,
  Play,
  Send,
  ShieldCheck,
  Trophy,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import {ASSETS} from './assets';
import {AdminSettingsView} from './components/AdminSettingsView';
import {AuthScreens} from './components/AuthScreens';
import {BrandEmblem} from './components/BrandEmblem';
import {DeveloperProfileView} from './components/DeveloperProfileView';
import {LeaderboardView} from './components/LeaderboardView';
import {MatchCard} from './components/MatchCard';
import {MatchDetailsView} from './components/MatchDetailsView';
import {MatchNotificationBanner} from './components/MatchNotificationBanner';
import {onAuthStateChanged, type User as FirebaseUser} from 'firebase/auth';
import {
  DailySpinModal,
  EditProfileModal,
  JoinMatchModal,
  NotificationsModal,
  PrizesModal,
  RoomDetailsModal,
  SlotsModal,
  SupportChatModal,
  TutorialModal,
  VideoPlayerModal,
  WelcomeNoticeModal,
} from './components/Modals';
import {OfflineIndicator} from './components/OfflineIndicator';
import {ProfileView} from './components/ProfileView';
import {ResultsView} from './components/ResultsView';
import {WalletView, type WalletSubScreen} from './components/WalletView';
import {useMatchPushNotifications} from './hooks/useMatchPushNotifications';
import {api} from './lib/api';
import {auth} from './lib/firebase';
import {
  signInWithGooglePopup,
  signOutFirebase,
  subscribeToLiveCloudData,
  syncPlayerJoinToFirestore,
} from './lib/firestoreSync';
import {buildWhatsAppUrl} from './lib/whatsapp';
import type {
  AdminSettings,
  GlobalRankPlayer,
  Lang,
  MainModeId,
  NavTab,
  NotificationItem,
  PaymentRequestItem,
  SubCategoryId,
  SupportMessage,
  TournamentMatch,
  UserProfile,
  WalletTransaction,
} from './types';

interface SubCatConfig {
  id: SubCategoryId;
  modeId: MainModeId;
  title: string;
  image: string;
}

const SUB_CATEGORIES: SubCatConfig[] = [
  {id: 'br-solo', modeId: 'br', title: 'BR Solo', image: ASSETS.brMatch},
  {id: 'br-duo', modeId: 'br', title: 'BR Duo', image: ASSETS.brMatch},
  {id: 'br-esports', modeId: 'br', title: 'BR E-Sports PRO League', image: ASSETS.brMatch},
  {id: 'cs-4v4', modeId: 'cs', title: 'CS 4v4', image: ASSETS.csMatch},
  {id: 'cs-1v1', modeId: 'cs', title: 'CS 1v1', image: ASSETS.csMatch},
  {id: 'cs-headshot', modeId: 'cs', title: 'CS Headshot Only', image: ASSETS.csMatch},
  {id: 'lw-1v1', modeId: 'lw', title: 'LW 1v1', image: ASSETS.lwMatch},
  {id: 'lw-2v2', modeId: 'lw', title: 'LW 2v2', image: ASSETS.lwMatch},
  {id: 'lw-1hp', modeId: 'lw', title: 'LW 1 HP', image: ASSETS.lwMatch},
  {id: 'lw-losetowin', modeId: 'lw', title: 'LW Lose To Win', image: ASSETS.lwMatch},
];

const PROMO_SLIDES = [
  {
    id: 'telegram',
    headlineBn: 'সকল প্রকার আপডেট পেতে টেলিগ্রাম চ্যানেলে জয়েন হন',
    headlineEn: 'Join our Telegram channel for instant Room & Prize updates',
    cta: 'Open Notice & Rules',
  },
  {
    id: 'screen-record',
    headlineBn: 'প্রতিটি ম্যাচে স্ক্রিন রেকর্ড বাধ্যতামূলক — নিয়ম মেনে খেলুন',
    headlineEn: 'Screen recording is mandatory for refund & fair play claims',
    cta: 'Read Welcome Notice',
  },
  {
    id: 'instant-payout',
    headlineBn: 'ম্যাচ শেষের ১৫-৩০ মিনিটের মধ্যেই উইনিং ব্যালেন্স ওয়ালেটে যুক্ত হয়',
    headlineEn: 'Instant bKash & Nagad withdrawal for tournament winners',
    cta: 'Open Wallet',
  },
];

type ProfileSubView = 'main' | 'wallet' | 'leaderboard' | 'admin' | 'developer';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    whatsappNumber: '01711000250',
    bkashNumber: '01711000250',
    nagadNumber: '01811000250',
    rocketNumber: '01911000250',
    welcomeNotice: '',
    videos: {
      addMoneyUrl: '',
      roomIdUrl: '',
      joinMatchUrl: '',
    },
    categoryRules: {},
  });
  const [leaderboard, setLeaderboard] = useState<{
    weekly: GlobalRankPlayer[];
    monthly: GlobalRankPlayer[];
    allTime: GlobalRankPlayer[];
  }>({weekly: [], monthly: [], allTime: []});

  const [lang, setLang] = useState<Lang>('en');
  const [activeTab, setActiveTab] = useState<NavTab>('play');
  const [selectedMode, setSelectedMode] = useState<MainModeId | null>(null);
  const [selectedSubCat, setSelectedSubCat] = useState<SubCategoryId | null>(null);
  const [detailMatchId, setDetailMatchId] = useState<string | null>(null);

  // Profile sub-screens (Wallet, Leaderboard, Developer Profile)
  const [profileSubView, setProfileSubView] = useState<ProfileSubView>('main');
  const [walletInitialScreen, setWalletInitialScreen] = useState<WalletSubScreen>('overview');

  const [promoIndex, setPromoIndex] = useState(0);

  // Modals
  const [showWelcomeNotice, setShowWelcomeNotice] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showDailySpin, setShowDailySpin] = useState(false);
  const [joinTargetMatch, setJoinTargetMatch] = useState<TournamentMatch | null>(null);
  const [slotsTargetMatch, setSlotsTargetMatch] = useState<TournamentMatch | null>(null);
  const [roomTargetMatch, setRoomTargetMatch] = useState<TournamentMatch | null>(null);
  const [prizesTargetMatch, setPrizesTargetMatch] = useState<TournamentMatch | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [activeVideoGuide, setActiveVideoGuide] = useState<{title: string; url: string} | null>(
    null,
  );
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSupportChat, setShowSupportChat] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const {
    permission: pushPermission,
    activeAlerts: matchReminderAlerts,
    requestPermission: requestPushPermission,
    sendTestPush,
    dismissAlert: dismissMatchAlert,
  } = useMatchPushNotifications({
    user,
    matches,
    onNotificationsUpdated: setNotifications,
    onToast: showToast,
  });

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setUser(data.user);
      setMatches(data.matches);
      setTransactions(data.transactions);
      setPaymentRequests(data.paymentRequests ?? []);
      setNotifications(data.notifications);
      setSupportMessages(data.supportMessages);
      if (data.adminSettings) {
        setAdminSettings(data.adminSettings);
      }
      if (data.leaderboard) {
        setLeaderboard(data.leaderboard);
      }
    } catch {
      // ignore initial error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    const unsubLive = subscribeToLiveCloudData({
      fbUser: firebaseUser,
      onMatches: (cloudMatches) => {
        setMatches(cloudMatches);
      },
      onSettings: (cloudSettings) => {
        setAdminSettings(cloudSettings);
      },
      onPaymentRequests: (cloudRequests) => {
        setPaymentRequests(cloudRequests);
      },
      onUserBalanceUpdate: (balances) => {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                walletBalance: balances.walletBalance,
                winningBalance: balances.winningBalance,
                totalWon: balances.totalWon,
              }
            : prev,
        );
      },
    });
    return () => unsubLive();
  }, [firebaseUser]);

  const handleConnectCloudSync = async () => {
    try {
      const fbUser = await signInWithGooglePopup();
      setFirebaseUser(fbUser);
      if (fbUser.email && !user?.isAdmin) {
        const idToken = await fbUser.getIdToken();
        await api.googleSync({
          idToken,
          displayName: fbUser.displayName || fbUser.email.split('@')[0],
        });
        await loadBootstrap();
      }
      showToast(`Live Cloud Sync active (${fbUser.email})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Sync failed');
    }
  };

  useEffect(() => {
    const id = setInterval(() => {
      setPromoIndex((prev) => (prev + 1) % PROMO_SLIDES.length);
    }, 5000);
    return () => clearInterval(id);
  }, []);

  const handleCopyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast(`${label} copied: ${val}`);
    } catch {
      showToast(`${label}: ${val}`);
    }
  };

  const openWalletScreen = (screen: WalletSubScreen = 'overview') => {
    setActiveTab('profile');
    setWalletInitialScreen(screen);
    setProfileSubView('wallet');
  };

  const upcomingMatches = useMemo(
    () => matches.filter((m) => m.status !== 'completed'),
    [matches],
  );

  const joinedMatches = useMemo(() => {
    if (!user) return [];
    return matches.filter((m) => m.slots.some((s) => s.userId === user.id));
  }, [matches, user]);

  const detailMatch = useMemo(
    () => matches.find((m) => m.id === detailMatchId) ?? null,
    [matches, detailMatchId],
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const modeCounts = useMemo(() => {
    const countFor = (mode: MainModeId) =>
      upcomingMatches.filter((m) => m.modeId === mode).length;
    return {
      br: countFor('br'),
      cs: countFor('cs'),
      lw: countFor('lw'),
    };
  }, [upcomingMatches]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#030304] flex flex-col items-center justify-center gap-4">
        <BrandEmblem size="lg" />
        <p className="font-display text-lg font-bold tracking-wider text-white">T A TOUR</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreens
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
        onAuthSuccess={async (loggedUser) => {
          setUser(loggedUser);
          setSelectedMode(null);
          setSelectedSubCat(null);
          setDetailMatchId(null);
          if (loggedUser.isAdmin) {
            setActiveTab('profile');
            setProfileSubView('admin');
          } else {
            setActiveTab('play');
            setProfileSubView('main');
          }
          await loadBootstrap();
          showToast(
            loggedUser.isAdmin
              ? 'আপনি এডমিন — এডমিন প্যানেল খোলা হয়েছে!'
              : `Welcome back, ${loggedUser.username}!`,
          );
        }}
      />
    );
  }

  if (user.banned) {
    return (
      <div className="min-h-screen bg-[#030304] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <BrandEmblem size="lg" />
        <h1 className="font-display text-3xl font-extrabold text-[#ef0000]">
          You are Banned
        </h1>
        <p className="text-sm text-zinc-400 max-w-sm">
          Your account ({user.taId}) has been restricted by T A TOUR Admin.
        </p>
        <button
          type="button"
          onClick={async () => {
            await api.logout();
            setUser(null);
          }}
          className="min-h-[44px] px-6 rounded-xl bg-[#09090b] border border-zinc-800 hover:border-[#ef0000] text-xs font-semibold text-zinc-300 cursor-pointer"
        >
          Logout
        </button>
      </div>
    );
  }

  const totalWallet = user.walletBalance + user.winningBalance;

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedMode(null);
    setSelectedSubCat(null);
    setDetailMatchId(null);
    setProfileSubView('main');
  };

  const renderPlayContent = () => {
    if (detailMatch) {
      const isJoined = detailMatch.slots.some((s) => s.userId === user.id);
      return (
        <MatchDetailsView
          match={detailMatch}
          isJoined={isJoined}
          onBack={() => setDetailMatchId(null)}
          onJoinClick={(m) => setJoinTargetMatch(m)}
          onRoomClick={(m) => setRoomTargetMatch(m)}
          onOpenTutorial={() => setShowTutorial(true)}
        />
      );
    }

    if (selectedSubCat) {
      const subInfo = SUB_CATEGORIES.find((s) => s.id === selectedSubCat);
      const list = upcomingMatches.filter((m) => m.subCategoryId === selectedSubCat);

      return (
        <div className="pb-24 lg:pb-12">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedSubCat(null)}
                aria-label="Back to categories"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-xl font-bold text-white truncate">
                  {subInfo?.title || 'Matches'}
                </h2>
                <p className="text-xs text-zinc-400">
                  {list.length} {list.length === 1 ? 'Match' : 'Matches'} Open
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowTutorial(true)}
              className="min-h-[44px] px-4 rounded-full bg-[#09090b] border border-red-900/70 hover:border-[#ef0000] text-sm font-semibold text-white flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-[#ef0000] text-white flex items-center justify-center">
                <Play className="w-3 h-3 fill-current ml-0.5" />
              </span>
              <span>Tutorial</span>
            </button>
          </div>

          {list.length === 0 ? (
            <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-10 text-center">
              <Gamepad2 className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
              <p className="text-base font-semibold text-white">No upcoming matches right now</p>
              <p className="text-xs text-zinc-400 mt-1">Check back soon for the next schedule.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((match) => (
                <MatchCard
                  key={match.id}
                  match={match}
                  isJoined={match.slots.some((s) => s.userId === user.id)}
                  onOpenDetails={(m) => setDetailMatchId(m.id)}
                  onJoinClick={(m) => setJoinTargetMatch(m)}
                  onSlotsClick={(m) => setSlotsTargetMatch(m)}
                  onRoomClick={(m) => setRoomTargetMatch(m)}
                  onPrizesClick={(m) => setPrizesTargetMatch(m)}
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    if (selectedMode) {
      const modeTitle =
        selectedMode === 'br'
          ? 'BR MATCHES'
          : selectedMode === 'cs'
            ? 'CS MATCHES'
            : 'LW MATCHES';
      const subs = SUB_CATEGORIES.filter((s) => s.modeId === selectedMode);

      return (
        <div className="pb-24 lg:pb-12">
          <div className="flex items-center gap-3 mb-6">
            <button
              type="button"
              onClick={() => setSelectedMode(null)}
              aria-label="Back to home"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              {modeTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subs.map((sub) => {
              const liveCount = upcomingMatches.filter((m) => m.subCategoryId === sub.id).length;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubCat(sub.id)}
                  className="bg-[#09090b] border border-red-900/75 hover:border-[#ef0000] rounded-2xl p-3.5 flex items-center gap-4 text-left transition-all shadow-[0_0_24px_rgba(239,0,0,0.08)] cursor-pointer group"
                >
                  <div className="w-28 h-20 rounded-xl overflow-hidden border border-amber-500/30 shrink-0 bg-zinc-900">
                    <img
                      src={sub.image}
                      alt={sub.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-lg font-bold text-white truncate">
                      {sub.title}
                    </h3>
                    <p className="text-xs font-medium text-emerald-400 mt-1.5 tabular-nums">
                      {liveCount} {liveCount === 1 ? 'Match' : 'Matches'} Live
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-zinc-500 group-hover:text-white shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    const slide = PROMO_SLIDES[promoIndex];
    const modeCards: {
      id: MainModeId;
      title: string;
      subtitle: string;
      count: number;
      image: string;
    }[] = [
      {
        id: 'br',
        title: 'BR MATCHES',
        subtitle: 'Solo · Duo · Esports PRO',
        count: modeCounts.br,
        image: ASSETS.brMatch,
      },
      {
        id: 'cs',
        title: 'CS MATCHES',
        subtitle: '4v4 · 1v1 · Headshot Only',
        count: modeCounts.cs,
        image: ASSETS.csMatch,
      },
      {
        id: 'lw',
        title: 'LW MATCHES',
        subtitle: '1v1 · 2v2 · 1 HP · Lose To Win',
        count: modeCounts.lw,
        image: ASSETS.lwMatch,
      },
    ];

    return (
      <div className="pb-24 lg:pb-12 space-y-5">
        {/* Top Mobile Greeting */}
        <div className="flex items-center justify-between gap-3 lg:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <BrandEmblem size="sm" />
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                {lang === 'bn' ? 'স্বাগতম,' : 'WELCOME BACK,'}
              </p>
              <button
                type="button"
                onClick={() => handleCopyText(user.taId, 'T A ID')}
                className="font-display text-base font-bold text-white flex items-center gap-1.5 truncate cursor-pointer"
              >
                <span>T A ID: {user.taId}</span>
                <Copy className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </button>
              <p className="text-xs text-zinc-400 truncate">{user.username}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user.isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile');
                  setProfileSubView('admin');
                }}
                className="min-h-[40px] px-3 rounded-full bg-amber-500/15 border border-amber-500/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowNotifications(true);
                api.markNotificationsRead().then((r) => setNotifications(r.notifications));
              }}
              aria-label="Notifications"
              className="relative min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-white hover:bg-zinc-900 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#ef0000]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openWalletScreen('overview')}
              className="min-h-[44px] px-3.5 rounded-full bg-[#1a0709] border border-red-800/80 hover:border-[#ef0000] flex items-center gap-2 text-sm font-bold text-white font-mono tabular-nums cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-[#ef0000]" />
              <span>৳ {totalWallet}</span>
            </button>
          </div>
        </div>

        {/* Promo Banner Carousel */}
        <div className="space-y-3">
          <div className="relative rounded-2xl overflow-hidden border border-red-900/70 bg-[#0b0708] shadow-[0_0_28px_rgba(239,0,0,0.14)]">
            <img
              src={ASSETS.promoBanner}
              alt="T A TOUR Banner"
              referrerPolicy="no-referrer"
              className="w-full h-44 sm:h-52 lg:h-60 object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/30 flex flex-col items-center justify-center text-center px-5">
              <div className="flex items-center gap-3 mb-2.5">
                <BrandEmblem size="sm" />
                <span className="w-11 h-11 rounded-full bg-sky-500/90 border border-amber-400/70 flex items-center justify-center shadow-lg">
                  <Send className="w-5 h-5 text-white -ml-0.5" />
                </span>
              </div>
              <p className="font-display text-base sm:text-xl lg:text-2xl font-bold text-amber-200 max-w-2xl leading-snug">
                {slide.headlineBn}
              </p>
              <p className="text-xs sm:text-sm text-zinc-300 mt-1 max-w-xl">{slide.headlineEn}</p>
              <button
                type="button"
                onClick={() => {
                  if (slide.id === 'instant-payout') {
                    openWalletScreen('overview');
                  } else {
                    setShowWelcomeNotice(true);
                  }
                }}
                className="mt-3 min-h-[38px] px-4 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {slide.cta}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            {PROMO_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setPromoIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === promoIndex ? 'w-7 bg-[#ef0000]' : 'w-2 bg-zinc-700 hover:bg-zinc-500'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Customer Support Banner Card -> Direct WhatsApp Contact */}
        <div className="bg-[#09090b] border border-red-900/75 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-[0_0_24px_rgba(239,0,0,0.08)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#180709] border border-red-800/70 flex items-center justify-center shrink-0">
              <Headphones className="w-6 h-6 text-[#ef0000]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {lang === 'bn' ? 'সাহায্য প্রয়োজন?' : 'Need any Help?'}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-400 font-medium truncate">
                {lang === 'bn'
                  ? 'হোয়াটসঅ্যাপ কাস্টমার সাপোর্ট'
                  : 'WhatsApp Customer Support'}
              </p>
            </div>
          </div>
          <a
            href={buildWhatsAppUrl(
              adminSettings.whatsappNumber,
              `Hello T A TOUR Support, my T A ID is ${user.taId} (${user.username}).`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-5 rounded-full bg-[#ef0000] hover:bg-red-500 text-white font-semibold text-sm flex items-center gap-1 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{lang === 'bn' ? 'যোগাযোগ' : 'Contact'}</span>
            <ChevronRight className="w-4 h-4" />
          </a>
        </div>

        {/* Match Category Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {modeCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => setSelectedMode(card.id)}
              className="bg-[#09090b] border border-red-900/75 hover:border-[#ef0000] rounded-2xl p-3.5 flex items-center gap-4 text-left transition-all shadow-[0_0_24px_rgba(239,0,0,0.08)] cursor-pointer group"
            >
              <div className="w-28 sm:w-32 h-22 rounded-xl overflow-hidden border border-amber-500/35 shrink-0 bg-zinc-900">
                <img
                  src={card.image}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-lg font-bold tracking-wide text-white truncate">
                  {card.title}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 truncate">{card.subtitle}</p>
                <p className="text-xs font-semibold text-emerald-400 mt-2 tabular-nums">
                  {card.count} {card.count === 1 ? 'Match' : 'Matches'} Live
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-500 group-hover:text-white shrink-0" />
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderMyMatchesContent = () => {
    if (detailMatch) {
      const isJoined = detailMatch.slots.some((s) => s.userId === user.id);
      return (
        <MatchDetailsView
          match={detailMatch}
          isJoined={isJoined}
          onBack={() => setDetailMatchId(null)}
          onJoinClick={(m) => setJoinTargetMatch(m)}
          onRoomClick={(m) => setRoomTargetMatch(m)}
          onOpenTutorial={() => setShowTutorial(true)}
        />
      );
    }

    return (
      <div className="pb-24 lg:pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h2 className="font-display text-2xl font-bold text-white text-center lg:text-left">
            My Matches
          </h2>
          {joinedMatches.length > 0 && pushPermission === 'default' && (
            <button
              type="button"
              onClick={requestPushPermission}
              className="min-h-[40px] px-4 rounded-xl bg-amber-500/15 border border-amber-500/60 hover:bg-amber-500/25 text-amber-300 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>Enable 10-Min Match Alerts</span>
            </button>
          )}
        </div>

        {joinedMatches.length === 0 ? (
          <div className="min-h-[55vh] flex flex-col items-center justify-center text-center px-4">
            <Gamepad2 className="w-16 h-16 text-zinc-500 mb-4" strokeWidth={1.6} />
            <p className="text-lg font-medium text-zinc-200">
              You haven&apos;t joined any matches yet
            </p>
            <p className="text-sm text-zinc-500 mt-1 mb-5">
              Go to &quot;Play&quot; to join matches
            </p>
            <button
              type="button"
              onClick={() => handleTabChange('play')}
              className="min-h-[44px] px-6 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Browse Live Matches
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {joinedMatches.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                isJoined={true}
                onOpenDetails={(m) => setDetailMatchId(m.id)}
                onJoinClick={(m) => setJoinTargetMatch(m)}
                onSlotsClick={(m) => setSlotsTargetMatch(m)}
                onRoomClick={(m) => setRoomTargetMatch(m)}
                onPrizesClick={(m) => setPrizesTargetMatch(m)}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderProfileContent = () => {
    if (profileSubView === 'wallet') {
      return (
        <WalletView
          user={user}
          transactions={transactions}
          paymentRequests={paymentRequests}
          adminSettings={adminSettings}
          lang={lang}
          initialSubScreen={walletInitialScreen}
          onToggleLang={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
          onBack={() => setProfileSubView('main')}
          onOpenTutorial={() => setShowTutorial(true)}
          onWatchVideo={(title, url) => setActiveVideoGuide({title, url})}
          onCopyText={handleCopyText}
          onTransactionSuccess={(updatedUser, tx, msg) => {
            setUser(updatedUser);
            setTransactions((prev) => [tx, ...prev]);
            showToast(msg);
          }}
          onPaymentRequestSubmitted={(reqItem) => {
            setPaymentRequests((prev) => [reqItem, ...prev.filter((p) => p.id !== reqItem.id)]);
          }}
        />
      );
    }

    if (profileSubView === 'leaderboard') {
      return (
        <LeaderboardView
          user={user}
          leaderboard={leaderboard}
          onBack={() => setProfileSubView('main')}
        />
      );
    }

    if (profileSubView === 'admin' && user.isAdmin) {
      return (
        <AdminSettingsView
          settings={adminSettings}
          lang={lang}
          onBack={() => setProfileSubView('main')}
          onSaved={(updated) => {
            setAdminSettings(updated);
          }}
          onDataChanged={loadBootstrap}
          onWatchVideo={(title, url) => setActiveVideoGuide({title, url})}
          onToast={showToast}
        />
      );
    }

    if (profileSubView === 'developer') {
      return <DeveloperProfileView onBack={() => setProfileSubView('main')} />;
    }

    return (
      <ProfileView
        user={user}
        adminSettings={adminSettings}
        firebaseEmail={firebaseUser?.email ?? null}
        unreadNotifications={unreadCount}
        pushPermission={pushPermission}
        onEnablePush={requestPushPermission}
        onTestPush={sendTestPush}
        onOpenNotifications={() => {
          setShowNotifications(true);
          api.markNotificationsRead().then((r) => setNotifications(r.notifications));
        }}
        onOpenEditProfile={() => setShowEditProfile(true)}
        onOpenWallet={() => openWalletScreen('overview')}
        onOpenAllRules={() => setShowWelcomeNotice(true)}
        onOpenDailySpin={() => setShowDailySpin(true)}
        onOpenLeaderboard={() => setProfileSubView('leaderboard')}
        onOpenAdminSettings={() => setProfileSubView('admin')}
        onOpenDeveloperProfile={() => setProfileSubView('developer')}
        onWatchVideo={(title, url) => setActiveVideoGuide({title, url})}
        onConnectCloudSync={handleConnectCloudSync}
        onCopyText={handleCopyText}
        onLogout={async () => {
          await api.logout();
          await signOutFirebase().catch(() => {});
          setUser(null);
        }}
      />
    );
  };

  const navItems: {id: NavTab; label: string; icon: typeof Gamepad2}[] = [
    {id: 'results', label: 'Results', icon: BarChart2},
    {id: 'play', label: 'Play', icon: Gamepad2},
    {id: 'my-matches', label: 'My Matches', icon: Trophy},
    {id: 'profile', label: 'Profile', icon: UserIcon},
  ];

  return (
    <div className="min-h-screen bg-[#030304] text-white flex flex-col">
      {/* Desktop 3-Zone Top Bar */}
      <header className="hidden lg:flex sticky top-0 z-30 bg-[#050507]/90 backdrop-blur-md border-b border-zinc-900">
        <div className="w-full max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleTabChange('play')}
            className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandEmblem size="sm" />
            <span>T A TOUR</span>
          </button>

          <nav className="flex items-center gap-6">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`min-h-[44px] text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#ef0000] border-[#ef0000]'
                      : 'text-zinc-400 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {user.isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile');
                  setProfileSubView('admin');
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-500/50 hover:bg-amber-500/25 text-amber-300 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Panel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openWalletScreen('overview')}
              className="min-h-[40px] px-4 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold font-mono tabular-nums whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>৳ {totalWallet}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6">
        <MatchNotificationBanner
          alerts={matchReminderAlerts}
          matches={matches}
          onOpenRoom={(m) => setRoomTargetMatch(m)}
          onDismiss={dismissMatchAlert}
        />
        {activeTab === 'play' && renderPlayContent()}
        {activeTab === 'results' && <ResultsView matches={matches} />}
        {activeTab === 'my-matches' && renderMyMatchesContent()}
        {activeTab === 'profile' && renderProfileContent()}
      </main>

      {/* Floating Support Chat FAB */}
      {((activeTab === 'play' && !selectedMode && !selectedSubCat && !detailMatch) ||
        (activeTab === 'profile' && profileSubView === 'main')) && (
        <button
          type="button"
          onClick={() => setShowSupportChat(true)}
          aria-label="Live support chat"
          className="fixed right-4 bottom-20 lg:bottom-8 z-30 w-13 h-13 rounded-full bg-[#ef0000] hover:bg-red-500 text-white shadow-[0_6px_24px_rgba(239,0,0,0.45)] flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
        >
          <MessageSquare className="w-5 h-5 fill-current" />
        </button>
      )}

      {/* Mobile Fixed 4-Tab Bottom Navigation (Diamond Topup removed) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#08080a]/95 backdrop-blur-md border-t border-zinc-900"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] px-1 transition-colors cursor-pointer ${
                  active ? 'text-[#ef0000]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 bg-[#ef0000] rounded-full" />
                )}
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {showWelcomeNotice && (
        <WelcomeNoticeModal
          noticeText={adminSettings.welcomeNotice}
          onClose={() => setShowWelcomeNotice(false)}
        />
      )}

      {showEditProfile && (
        <EditProfileModal
          user={user}
          onClose={() => setShowEditProfile(false)}
          onSaved={(updatedUser) => {
            setUser(updatedUser);
            showToast('Profile updated!');
          }}
        />
      )}

      {showDailySpin && (
        <DailySpinModal
          onClose={() => setShowDailySpin(false)}
          onWon={(updatedUser, label, tx) => {
            setUser(updatedUser);
            if (tx) setTransactions((prev) => [tx, ...prev]);
            showToast(`Won ${label}!`);
          }}
        />
      )}

      {joinTargetMatch && (
        <JoinMatchModal
          match={joinTargetMatch}
          user={user}
          onClose={() => setJoinTargetMatch(null)}
          onOpenWallet={() => openWalletScreen('add-money')}
          onJoined={(updatedUser, updatedMatch) => {
            setUser(updatedUser);
            setMatches((prev) =>
              prev.map((m) => (m.id === updatedMatch.id ? updatedMatch : m)),
            );
            setJoinTargetMatch(null);
            if (firebaseUser) {
              syncPlayerJoinToFirestore(updatedMatch).catch(() => {});
            }
            loadBootstrap();
            showToast(`Slot booked for ${updatedMatch.code}!`);
          }}
        />
      )}

      {slotsTargetMatch && (
        <SlotsModal match={slotsTargetMatch} onClose={() => setSlotsTargetMatch(null)} />
      )}

      {roomTargetMatch && (
        <RoomDetailsModal
          match={roomTargetMatch}
          isJoined={roomTargetMatch.slots.some((s) => s.userId === user.id)}
          onClose={() => setRoomTargetMatch(null)}
          onCopy={handleCopyText}
          onJoinNow={() => setJoinTargetMatch(roomTargetMatch)}
        />
      )}

      {prizesTargetMatch && (
        <PrizesModal match={prizesTargetMatch} onClose={() => setPrizesTargetMatch(null)} />
      )}

      {showTutorial && (
        <TutorialModal
          videoUrl={adminSettings.videos?.joinMatchUrl}
          onClose={() => setShowTutorial(false)}
        />
      )}

      {activeVideoGuide && (
        <VideoPlayerModal
          title={activeVideoGuide.title}
          videoUrl={activeVideoGuide.url}
          onClose={() => setActiveVideoGuide(null)}
        />
      )}

      {showNotifications && (
        <NotificationsModal
          notifications={notifications}
          pushPermission={pushPermission}
          onEnablePush={requestPushPermission}
          onTestPush={sendTestPush}
          onClose={() => setShowNotifications(false)}
        />
      )}

      {showSupportChat && (
        <SupportChatModal
          messages={supportMessages}
          whatsappNumber={adminSettings.whatsappNumber}
          onClose={() => setShowSupportChat(false)}
          onSend={async (text) => {
            const res = await api.sendSupportMessage(text);
            setSupportMessages(res.messages);
          }}
        />
      )}

      <OfflineIndicator />

      {toast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#141419] border border-red-700/80 text-white text-xs sm:text-sm font-medium shadow-2xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
