import {
  Bell,
  BookOpen,
  Camera,
  ChevronRight,
  Cloud,
  Code2,
  Copy,
  Disc,
  LogOut,
  Pencil,
  PlayCircle,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {PushPermissionState} from '../hooks/useMatchPushNotifications';
import type {AdminSettings, UserProfile} from '../types';
import {BrandEmblem} from './BrandEmblem';
import {PWAInstallButton} from './PWAInstallButton';

interface ProfileViewProps {
  user: UserProfile;
  adminSettings: AdminSettings;
  firebaseEmail: string | null;
  unreadNotifications: number;
  pushPermission: PushPermissionState;
  onEnablePush: () => void;
  onTestPush: () => void;
  onOpenNotifications: () => void;
  onOpenEditProfile: () => void;
  onOpenWallet: () => void;
  onOpenAllRules: () => void;
  onOpenDailySpin: () => void;
  onOpenLeaderboard: () => void;
  onOpenDeveloperProfile: () => void;
  onOpenAdminSettings: () => void;
  onWatchVideo: (title: string, url: string) => void;
  onConnectCloudSync: () => void;
  onLogout: () => void;
  onCopyText: (val: string, label: string) => void;
}

export function ProfileView({
  user,
  adminSettings,
  firebaseEmail,
  unreadNotifications,
  pushPermission,
  onEnablePush,
  onTestPush,
  onOpenNotifications,
  onOpenEditProfile,
  onOpenWallet,
  onOpenAllRules,
  onOpenDailySpin,
  onOpenLeaderboard,
  onOpenDeveloperProfile,
  onOpenAdminSettings,
  onWatchVideo,
  onConnectCloudSync,
  onLogout,
  onCopyText,
}: ProfileViewProps) {
  const menuItems = [
    {
      id: 'wallet',
      title: 'Wallet',
      subtitle: 'Manage payments & withdrawals',
      icon: Wallet,
      onClick: onOpenWallet,
    },
    {
      id: 'rules',
      title: 'All Rules',
      subtitle: 'Check gameplay guidelines',
      icon: BookOpen,
      onClick: onOpenAllRules,
    },
    {
      id: 'spin',
      title: 'Daily Spin',
      subtitle: 'Spin to win free match passes',
      icon: Disc,
      onClick: onOpenDailySpin,
    },
    {
      id: 'leaderboard',
      title: 'Leaderboard',
      subtitle: 'See top ranking players',
      icon: TrendingUp,
      onClick: onOpenLeaderboard,
    },
    ...(user.isAdmin
      ? [
          {
            id: 'admin',
            title: 'Admin Panel',
            subtitle: 'SMS Forwarder, Payments, Matches & Controls',
            icon: ShieldCheck,
            onClick: onOpenAdminSettings,
          },
        ]
      : []),
    {
      id: 'dev',
      title: 'Developer Profile',
      subtitle: 'About the development team',
      icon: Code2,
      onClick: onOpenDeveloperProfile,
    },
  ];

  return (
    <div className="pb-24 lg:pb-12 max-w-2xl mx-auto space-y-6">
      {/* Top Notification Row */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          className="relative min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-white hover:bg-zinc-900 cursor-pointer"
        >
          <Bell className="w-5 h-5" />
          {unreadNotifications > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#ef0000]" />
          )}
        </button>
      </div>

      {/* Centered Avatar + Username + ID + Edit Profile */}
      <div className="flex flex-col items-center text-center space-y-3">
        <div className="relative">
          <BrandEmblem size="xl" dashedRing />
          <button
            type="button"
            onClick={onOpenEditProfile}
            aria-label="Edit profile"
            className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#ef0000] hover:bg-red-500 border-2 border-[#030304] flex items-center justify-center text-white shadow-lg cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>

        <h2 className="font-display text-2xl font-bold text-white pt-1">{user.username}</h2>

        {user.isAdmin && (
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/60 text-amber-300 text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>আপনি এডমিন · Authorized Admin</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => onCopyText(user.taId, 'T A ID')}
            className="min-h-[38px] px-4 rounded-full bg-[#09090b] border border-zinc-800 hover:border-zinc-600 text-xs font-mono font-semibold text-zinc-200 flex items-center gap-2 cursor-pointer"
          >
            <span>T A ID {user.taId}</span>
            <Copy className="w-3.5 h-3.5 text-[#ef0000]" />
          </button>

          <button
            type="button"
            onClick={onOpenEditProfile}
            className="min-h-[38px] px-4 rounded-full bg-[#1a0709] border border-red-900/70 hover:border-[#ef0000] text-xs font-semibold text-red-400 flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Profile</span>
          </button>
        </div>
      </div>

      {/* 4 Stats Cards Grid (matching Screenshot 26-816 & 22-353) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenWallet}
          className="bg-[#09090b] border border-[#ef0000] rounded-2xl p-4 text-left hover:bg-[#100809] transition-colors cursor-pointer"
        >
          <p className="text-[11px] uppercase tracking-wider text-zinc-400 leading-tight">
            BDT Balance
          </p>
          <p className="font-display text-2xl font-bold text-[#ef0000] font-mono tabular-nums mt-2">
            ৳ {user.walletBalance}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenWallet}
          className="bg-[#09090b] border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 text-left transition-colors cursor-pointer"
        >
          <p className="text-[11px] uppercase tracking-wider text-zinc-400 leading-tight">
            Winning Balance
          </p>
          <p className="font-display text-2xl font-bold text-white font-mono tabular-nums mt-2">
            ৳ {user.winningBalance}
          </p>
        </button>

        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-left">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400 leading-tight">
            Total Matches
          </p>
          <p className="font-display text-2xl font-bold text-white font-mono tabular-nums mt-2">
            {user.matchesPlayed}
          </p>
        </div>

        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-left">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400 leading-tight">
            Total Won
          </p>
          <p className="font-display text-2xl font-bold text-white font-mono tabular-nums mt-2">
            ৳ {user.totalWon}
          </p>
        </div>
      </div>

      {/* Menu List Card */}
      <div className="bg-[#09090b] border border-zinc-800/90 rounded-2xl divide-y divide-zinc-900 overflow-hidden">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#111115] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[#1a090b] border border-red-900/40 flex items-center justify-center text-[#ef0000] shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{item.title}</p>
                  <p className="text-xs text-zinc-400 truncate">{item.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
            </button>
          );
        })}
      </div>

      {/* Video Tutorials (How to collect Room ID, Add Money, Join Match) */}
      <div className="bg-[#09090b] border border-zinc-800/90 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-900 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Video Guides &amp; Tutorials
          </p>
          <span className="text-[11px] text-[#ef0000] font-semibold">Tap to Watch</span>
        </div>
        <div className="divide-y divide-zinc-900">
          {[
            {
              id: 'room-id',
              title: 'How to collect Room ID',
              subtitle: 'রুম আইডি ও পাসওয়ার্ড সংগ্রহ করার নিয়ম',
              url: adminSettings.videos?.roomIdUrl || '',
            },
            {
              id: 'add-money',
              title: 'How to add money',
              subtitle: 'বিকাশ ও নগদ থেকে টাকা অ্যাড করার ভিডিও',
              url: adminSettings.videos?.addMoneyUrl || '',
            },
            {
              id: 'join-match',
              title: 'How to join a match',
              subtitle: 'টুর্নামেন্ট ম্যাচে জয়েন করার ভিডিও গাইড',
              url: adminSettings.videos?.joinMatchUrl || '',
            },
          ].map((vid) => (
            <button
              key={vid.id}
              type="button"
              onClick={() => onWatchVideo(vid.title, vid.url)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#111115] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#1a090b] border border-red-900/40 flex items-center justify-center text-[#ef0000] shrink-0">
                  <PlayCircle className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{vid.title}</p>
                  <p className="text-xs text-zinc-400 truncate">{vid.subtitle}</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-semibold text-zinc-300 shrink-0">
                {vid.url ? 'Watch' : 'Empty'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Firebase Live Cloud Sync Row */}
      <button
        type="button"
        onClick={onConnectCloudSync}
        className="w-full bg-[#09090b] border border-zinc-800/90 hover:border-emerald-700/70 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
              firebaseEmail
                ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-400'
                : 'bg-[#111115] border-zinc-800 text-zinc-400'
            }`}
          >
            <Cloud className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">
              {firebaseEmail ? 'Live Cloud Sync Active' : 'Connect Live Cloud Sync'}
            </p>
            <p className="text-xs text-zinc-400 truncate">
              {firebaseEmail
                ? `Synced via ${firebaseEmail}`
                : 'Sign in with Google for instant multi-mobile updates'}
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
            firebaseEmail ? 'bg-emerald-600/20 text-emerald-400' : 'bg-[#ef0000] text-white'
          }`}
        >
          {firebaseEmail ? 'Live' : 'Connect'}
        </span>
      </button>

      {/* 10-Min Match Push Notifications Row */}
      <div className="w-full bg-[#09090b] border border-zinc-800/90 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <span
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
              pushPermission === 'granted'
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                : 'bg-[#111115] border-zinc-800 text-zinc-400'
            }`}
          >
            <Bell className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">10-Min Match Push Alerts</p>
            <p className="text-xs text-zinc-400 truncate">
              {pushPermission === 'granted'
                ? 'ম্যাচ শুরুর ১০ মিনিট আগে পুশ নোটিফিকেশন চালু আছে'
                : pushPermission === 'denied'
                  ? 'Blocked in browser settings (enable in site info)'
                  : 'Get alerted 10 mins before your match starts'}
            </p>
          </div>
        </div>
        {pushPermission === 'granted' ? (
          <button
            type="button"
            onClick={onTestPush}
            className="px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Test Alert
          </button>
        ) : pushPermission === 'default' ? (
          <button
            type="button"
            onClick={onEnablePush}
            className="px-3 py-1.5 rounded-full bg-[#ef0000] hover:bg-red-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Enable
          </button>
        ) : (
          <span className="px-3 py-1 rounded-full bg-zinc-800 text-zinc-400 text-[11px] font-bold shrink-0">
            {pushPermission === 'denied' ? 'Blocked' : 'In-App'}
          </span>
        )}
      </div>

      {/* Download / Install App Card */}
      <PWAInstallButton variant="card" />

      {/* Logout Button */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[52px] rounded-2xl bg-[#120608] border border-red-900/70 hover:bg-red-950/40 text-[#ef0000] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Logout</span>
      </button>
    </div>
  );
}
