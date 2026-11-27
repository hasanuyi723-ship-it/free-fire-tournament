import {useState} from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Copy,
  Disc,
  DoorOpen,
  FastForward,
  Headphones,
  MessageCircle,
  Play,
  Send,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  NotificationItem,
  SupportMessage,
  TournamentMatch,
  UserProfile,
  WalletTransaction,
} from '../types';
import {api} from '../lib/api';
import {buildWhatsAppUrl} from '../lib/whatsapp';
import {BrandEmblem} from './BrandEmblem';

interface ModalShellProps {
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

function ModalShell({onClose, title, children, maxWidth = 'max-w-md'}: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-[#09090b] border border-red-900/80 rounded-t-3xl sm:rounded-3xl shadow-[0_0_40px_rgba(239,0,0,0.2)] overflow-hidden max-h-[90vh] flex flex-col`}
      >
        {title && (
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/80">
            <h3 className="font-display text-lg font-bold text-white">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

function isDirectVideoFile(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/api/videos/')) return true;
  return /\.(mp4|webm|mov|m4v|mkv|3gp)(\?.*)?$/i.test(url);
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace('/', '').trim();
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/shorts/')[1]?.split('/')[0];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      const id = parsed.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

/* 0. In-App Video Player Modal (Gallery Uploaded Videos & YouTube) */
export function VideoPlayerModal({
  title,
  videoUrl,
  onClose,
}: {
  title: string;
  videoUrl?: string;
  onClose: () => void;
}) {
  const cleanUrl = (videoUrl || '').trim();
  const isDirect = isDirectVideoFile(cleanUrl);
  const ytEmbed = !isDirect && cleanUrl ? getYouTubeEmbedUrl(cleanUrl) : null;

  return (
    <ModalShell onClose={onClose} title={title} maxWidth="max-w-lg">
      <div className="space-y-4">
        {!cleanUrl ? (
          <div className="bg-[#0e0e12] border border-zinc-800 rounded-2xl p-8 text-center space-y-2">
            <Video className="w-10 h-10 text-zinc-500 mx-auto" />
            <p className="text-sm font-bold text-white">Video not available yet</p>
            <p className="text-xs text-zinc-400">
              Admin hasn&apos;t uploaded a video for this guide yet.
            </p>
          </div>
        ) : isDirect ? (
          <div className="bg-black rounded-2xl overflow-hidden border border-zinc-800">
            <video
              src={cleanUrl}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="w-full max-h-[65vh] bg-black"
            />
          </div>
        ) : ytEmbed ? (
          <div className="aspect-video w-full rounded-2xl overflow-hidden border border-zinc-800 bg-black">
            <iframe
              src={ytEmbed}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div className="bg-[#0e0e12] border border-zinc-800 rounded-2xl p-5 text-center space-y-3">
            <Video className="w-9 h-9 text-[#ef0000] mx-auto" />
            <p className="text-xs text-zinc-300 break-all">{cleanUrl}</p>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] px-5 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Open Video Link</span>
            </a>
          </div>
        )}
      </div>
    </ModalShell>
  );
}

/* 1. Welcome Notice / All Rules Modal */
export function WelcomeNoticeModal({
  onClose,
  noticeText,
}: {
  onClose: () => void;
  noticeText?: string;
}) {
  return (
    <ModalShell onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col items-center text-center space-y-5 py-2">
        <BrandEmblem size="md" />
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold tracking-wider text-white uppercase">
            WELCOME NOTICE
          </h2>
          <div className="w-16 h-0.5 bg-[#ef0000] mx-auto rounded-full" />
        </div>

        <div className="space-y-4 text-sm sm:text-base text-zinc-200 leading-relaxed max-h-[45vh] overflow-y-auto px-2">
          {noticeText && noticeText.trim().length > 0 ? (
            <p className="whitespace-pre-line text-zinc-200 leading-relaxed">{noticeText}</p>
          ) : (
            <>
              <p>
                অযথা ভয়েস অন করে চিল্লাচিল্লি বা বিশৃঙ্খলা করবেন না। এটি টুর্নামেন্টের পরিবেশ নষ্ট
                করে।
              </p>

              <p className="font-semibold text-white flex items-center justify-center gap-2">
                <Video className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>৬. ভিডিও রেকর্ড (Screen Record) বাধ্যতামূলক:</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              </p>

              <p className="text-zinc-300">
                <FastForward className="w-4 h-4 text-amber-400 inline mr-1.5" />
                আইডি-পাসওয়ার্ড নেওয়া থেকে শুরু করে ম্যাচ স্টার্ট হওয়া পর্যন্ত পুরো সময়টা ভিডিও করে
                রাখবেন। ভিডিও প্রুফ ছাড়া কোনো প্রকার রিফান্ড (Refund) দাবি করলে তা গ্রহণযোগ্য হবে
                না। ভিডিও না করা আপনার নিজের নিয়ম বহির্ভূত কাজ হিসেবে গণ্য হবে।
              </p>

              <p className="text-amber-300 font-medium">সবার জন্য শুভকামনা রইলো!</p>
              <p className="text-zinc-200 font-medium">নিয়ম মেনে খেলুন এবং জয়ী হোন।</p>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-2xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm tracking-wider uppercase transition-colors cursor-pointer"
        >
          ACCEPT &amp; PROCEED
        </button>
      </div>
    </ModalShell>
  );
}

/* 2. Edit Profile Modal */
export function EditProfileModal({
  user,
  onClose,
  onSaved,
}: {
  user: UserProfile;
  onClose: () => void;
  onSaved: (user: UserProfile) => void;
}) {
  const [username, setUsername] = useState(user.username);
  const [ffIgn, setFfIgn] = useState(user.ffIgn || '');
  const [ffUid, setFfUid] = useState(user.ffUid || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.updateProfile({username, ffIgn, ffUid});
      onSaved(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell onClose={onClose} title="Edit Profile">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-red-950/50 border border-red-600/60 p-3 text-xs text-red-200">
            {error}
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Username</label>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Default Free Fire IGN
          </label>
          <input
            type="text"
            value={ffIgn}
            onChange={(e) => setFfIgn(e.target.value)}
            placeholder="Your In-Game Name"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Default Free Fire UID
          </label>
          <input
            type="text"
            value={ffUid}
            onChange={(e) => setFfUid(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="e.g. 2489105532"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono tabular-nums text-white"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
        >
          {loading ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </ModalShell>
  );
}

/* 3. Daily Spin Modal */
export function DailySpinModal({
  onClose,
  onWon,
}: {
  onClose: () => void;
  onWon: (user: UserProfile, label: string, tx?: WalletTransaction) => void;
}) {
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSpin = async () => {
    if (spinning) return;
    setError(null);
    setResult(null);
    setSpinning(true);
    setRotation((prev) => prev + 1080 + Math.floor(Math.random() * 360));

    try {
      const res = await api.spinDailyWheel();
      setTimeout(() => {
        setSpinning(false);
        setResult(res.rewardLabel);
        onWon(res.user, res.rewardLabel, res.transaction);
      }, 1100);
    } catch (err) {
      setSpinning(false);
      setError(err instanceof Error ? err.message : 'Spin failed');
    }
  };

  return (
    <ModalShell onClose={onClose} title="Daily Spin">
      <div className="flex flex-col items-center text-center space-y-5 py-2">
        <div
          className="w-44 h-44 rounded-full border-4 border-[#ef0000] bg-gradient-to-tr from-[#180508] via-[#2b090d] to-[#0b0b0f] flex items-center justify-center shadow-[0_0_32px_rgba(239,0,0,0.3)] transition-transform duration-1000 ease-out"
          style={{transform: `rotate(${rotation}deg)`}}
        >
          <div className="w-28 h-28 rounded-full border border-amber-400/50 bg-[#09090b] flex flex-col items-center justify-center">
            <Disc className="w-10 h-10 text-[#ef0000]" />
            <span className="text-[11px] font-bold text-amber-300 mt-1">T A SPIN</span>
          </div>
        </div>

        <div className="space-y-1">
          <h4 className="font-display text-lg font-bold text-white">Spin &amp; Win Bonus Cash</h4>
          <p className="text-xs text-zinc-400">
            Spin once every 24 hours to win free Taka &amp; match passes directly in your wallet.
          </p>
        </div>

        {result && (
          <div className="w-full rounded-xl bg-emerald-950/40 border border-emerald-600/60 p-3 text-sm font-bold text-emerald-300">
            Congratulations! You won {result}!
          </div>
        )}

        {error && (
          <div className="w-full rounded-xl bg-red-950/50 border border-red-600/60 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleSpin}
          disabled={spinning}
          className="w-full min-h-[48px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
        >
          {spinning ? 'Spinning...' : 'Spin Now'}
        </button>
      </div>
    </ModalShell>
  );
}

/* 4. Join Match Modal */
export function JoinMatchModal({
  match,
  user,
  onClose,
  onJoined,
  onOpenWallet,
}: {
  match: TournamentMatch;
  user: UserProfile;
  onClose: () => void;
  onJoined: (user: UserProfile, match: TournamentMatch) => void;
  onOpenWallet: () => void;
}) {
  const [ffIgn, setFfIgn] = useState(user.ffIgn || user.username);
  const [ffUid, setFfUid] = useState(user.ffUid || '');
  const [partnerIgn, setPartnerIgn] = useState('');
  const [squadName, setSquadName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalBalance = user.walletBalance + user.winningBalance;
  const needsPartner = match.entryType === 'Duo' || match.entryType === '2v2';
  const needsSquad = match.entryType === 'Squad' || match.entryType === '4v4';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.joinMatch(match.id, {
        ffIgn,
        ffUid,
        partnerIgn: needsPartner ? partnerIgn : undefined,
        squadName: needsSquad ? squadName : undefined,
      });
      onJoined(res.user, res.match);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join match');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell onClose={onClose} title={`Join ${match.subCategoryLabel} (${match.code})`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-[#0e0e12] border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between text-sm">
          <div>
            <p className="text-zinc-400 text-xs">Entry Fee</p>
            <p className="font-bold text-emerald-400 font-mono tabular-nums">
              {match.entryFee} TK
            </p>
          </div>
          <div className="text-right">
            <p className="text-zinc-400 text-xs">Your Total Balance</p>
            <p className="font-bold text-white font-mono tabular-nums">৳ {totalBalance}</p>
          </div>
        </div>

        {totalBalance < match.entryFee && (
          <div className="rounded-xl bg-amber-950/30 border border-amber-700/50 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>Insufficient wallet balance to join.</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#ef0000] text-white font-semibold shrink-0 cursor-pointer"
            >
              Add Money
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-950/50 border border-red-600/60 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Free Fire In-Game Name (IGN)
          </label>
          <input
            type="text"
            required
            value={ffIgn}
            onChange={(e) => setFfIgn(e.target.value)}
            placeholder="Exact Free Fire Name"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Free Fire Player UID
          </label>
          <input
            type="text"
            required
            value={ffUid}
            onChange={(e) => setFfUid(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="e.g. 2489105532"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono tabular-nums text-white"
          />
        </div>

        {needsPartner && (
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Partner In-Game Name
            </label>
            <input
              type="text"
              required
              value={partnerIgn}
              onChange={(e) => setPartnerIgn(e.target.value)}
              placeholder="Partner Free Fire IGN"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm text-white"
            />
          </div>
        )}

        {needsSquad && (
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Squad Name</label>
            <input
              type="text"
              required
              value={squadName}
              onChange={(e) => setSquadName(e.target.value)}
              placeholder="Your Squad / Guild Name"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm text-white"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
        >
          {loading ? 'Confirming Slot...' : `Confirm & Pay ৳ ${match.entryFee}`}
        </button>
      </form>
    </ModalShell>
  );
}

/* 5. Slots List Modal */
export function SlotsModal({match, onClose}: {match: TournamentMatch; onClose: () => void}) {
  const filled = Math.max(match.filledBaseCount, match.slots.length);
  return (
    <ModalShell onClose={onClose} title={`Registered Slots · ${match.code}`}>
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-zinc-400 pb-2 border-b border-zinc-800">
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-emerald-400" />
            <span>{match.subCategoryLabel}</span>
          </span>
          <span className="font-mono font-bold text-white tabular-nums">
            {filled} / {match.maxSlots} Joined
          </span>
        </div>

        {match.slots.length === 0 ? (
          <p className="text-sm text-zinc-400 text-center py-6">
            No players registered yet. Be the first to claim Slot #1!
          </p>
        ) : (
          <div className="space-y-2 max-h-[50vh] overflow-y-auto">
            {match.slots.map((slot) => (
              <div
                key={slot.slotNumber}
                className="bg-[#0e0e12] border border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-red-950/70 text-[#ef0000] font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    #{slot.slotNumber}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{slot.ffIgn}</p>
                    <p className="text-[11px] text-zinc-400 font-mono truncate">
                      UID: {slot.ffUid}
                      {slot.partnerIgn ? ` · Partner: ${slot.partnerIgn}` : ''}
                      {slot.squadName ? ` · ${slot.squadName}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-emerald-400 font-medium shrink-0">Booked</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

/* 6. Room Details Modal */
export function RoomDetailsModal({
  match,
  isJoined,
  onClose,
  onCopy,
  onJoinNow,
}: {
  match: TournamentMatch;
  isJoined: boolean;
  onClose: () => void;
  onCopy: (val: string, label: string) => void;
  onJoinNow: () => void;
}) {
  const unlocked = isJoined && match.roomId !== 'LOCKED' && match.roomId !== 'HIDDEN';

  return (
    <ModalShell onClose={onClose} title={`Room Details · ${match.code}`}>
      <div className="space-y-4">
        {!isJoined ? (
          <div className="text-center space-y-4 py-3">
            <DoorOpen className="w-10 h-10 text-red-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-bold text-white">Join Match to Unlock Room</p>
              <p className="text-xs text-zinc-400">
                Custom Room ID &amp; Password is only visible to registered players 2–10 minutes
                before match start.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onJoinNow();
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm cursor-pointer"
            >
              Join Match Now ({match.entryFee} TK)
            </button>
          </div>
        ) : unlocked ? (
          <div className="space-y-3">
            <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-xl p-3 text-xs text-emerald-300">
              Custom Room is live! Join with your registered Free Fire IGN before match start.
            </div>
            <div className="bg-[#0e0e12] border border-zinc-800 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-zinc-400">Room ID</p>
                <p className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
                  {match.roomId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCopy(match.roomId, 'Room ID')}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#ef0000] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
            <div className="bg-[#0e0e12] border border-zinc-800 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-zinc-400">Password</p>
                <p className="font-mono text-xl font-bold text-amber-400 mt-0.5">
                  {match.roomPass}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCopy(match.roomPass, 'Room Password')}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#ef0000] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center space-y-3 py-3">
            <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
            <p className="text-base font-bold text-white">Room ID &amp; Password Locked</p>
            <p className="text-xs text-zinc-300 leading-relaxed">
              আপনার স্লট কনফার্ম হয়েছে! ম্যাচ শুরুর {match.roomVisibleBeforeMins} মিনিট আগে এখানে
              কাস্টম আইডি ও পাসওয়ার্ড দেখানো হবে।
            </p>
          </div>
        )}
      </div>
    </ModalShell>
  );
}

/* 7. Prizes Breakdown Modal */
export function PrizesModal({match, onClose}: {match: TournamentMatch; onClose: () => void}) {
  return (
    <ModalShell onClose={onClose} title={`Prize Pool · ${match.code}`}>
      <div className="space-y-4">
        <div className="bg-[#0e0e12] border border-amber-600/40 rounded-2xl p-4 text-center">
          <Trophy className="w-8 h-8 text-amber-400 mx-auto mb-1.5" />
          <p className="text-xs text-zinc-400 uppercase tracking-wider">Total Prize Pool</p>
          <p className="font-display text-3xl font-bold text-amber-400 tabular-nums mt-1">
            {match.winPrize} TK
          </p>
        </div>

        <div className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-2xl overflow-hidden">
          {match.prizeTiers.map((tier, i) => (
            <div
              key={i}
              className="px-4 py-3 bg-[#09090b] flex items-center justify-between text-sm"
            >
              <span className="font-medium text-zinc-200">{tier.rank}</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {tier.amount} TK
              </span>
            </div>
          ))}
        </div>
      </div>
    </ModalShell>
  );
}

/* 8. Tutorial Modal */
export function TutorialModal({
  onClose,
  videoUrl,
}: {
  onClose: () => void;
  videoUrl?: string;
}) {
  const steps = [
    '১. প্রথমে আপনার T A TOUR ওয়ালেটে bKash, Nagad বা Rocket দিয়ে টাকা অ্যাড করুন।',
    '২. Play ট্যাব থেকে BR, Clash Squad অথবা Lone Wolf ম্যাচ বেছে "Join Now" চাপুন।',
    '৩. আপনার সঠিক Free Fire In-Game Name (IGN) ও UID দিয়ে স্লট বুক করুন।',
    '৪. ম্যাচ শুরুর ২–১০ মিনিট আগে "Room" বাটনে কাস্টম আইডি ও পাসওয়ার্ড পাবেন।',
    '৫. রুম আইডি নেওয়া থেকে ম্যাচ শুরু পর্যন্ত অবশ্যই স্ক্রিন রেকর্ড চালু রাখুন।',
  ];
  return (
    <ModalShell onClose={onClose} title="How to Join Tournament">
      <div className="space-y-4">
        <div className="rounded-2xl bg-red-950/30 border border-red-900/60 p-4 flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-[#ef0000] text-white flex items-center justify-center shrink-0">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
          <div>
            <p className="text-sm font-bold text-white">T A TOUR Step-by-Step Guide</p>
            <p className="text-xs text-zinc-400">Follow these 5 steps to join &amp; win rewards</p>
          </div>
        </div>
        <ul className="space-y-2.5 text-sm text-zinc-200 leading-relaxed">
          {steps.map((s, idx) => (
            <li key={idx} className="bg-[#0e0e12] border border-zinc-800 rounded-xl p-3">
              {s}
            </li>
          ))}
        </ul>
        {videoUrl &&
          (isDirectVideoFile(videoUrl) ? (
            <div className="rounded-2xl overflow-hidden border border-zinc-800 bg-black">
              <video
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-[48vh] bg-black"
              />
            </div>
          ) : (
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Watch Match Join Video</span>
            </a>
          ))}
      </div>
    </ModalShell>
  );
}

/* 9. Notifications Modal */
export function NotificationsModal({
  notifications,
  pushPermission = 'default',
  onEnablePush,
  onTestPush,
  onClose,
}: {
  notifications: NotificationItem[];
  pushPermission?: 'default' | 'granted' | 'denied' | 'unsupported';
  onEnablePush?: () => void;
  onTestPush?: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell onClose={onClose} title="Notifications">
      <div className="space-y-3">
        <div className="bg-[#0e0e12] border border-amber-600/40 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-300">
              10-Min Pre-Match Push Alerts
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {pushPermission === 'granted'
                ? 'Active — ম্যাচ শুরুর ১০ মিনিট আগে নোটিফিকেশন পাবেন।'
                : pushPermission === 'denied'
                  ? 'Blocked in browser settings.'
                  : pushPermission === 'unsupported'
                    ? 'In-app alerts active on this device.'
                    : 'Enable alerts to get notified 10 mins before match start.'}
            </p>
          </div>
          {pushPermission === 'granted' ? (
            onTestPush && (
              <button
                type="button"
                onClick={onTestPush}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-600/20 border border-emerald-600/50 text-emerald-300 text-xs font-bold shrink-0 cursor-pointer"
              >
                Test Alert
              </button>
            )
          ) : pushPermission === 'default' && onEnablePush ? (
            <button
              type="button"
              onClick={onEnablePush}
              className="min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold shrink-0 cursor-pointer"
            >
              Enable
            </button>
          ) : null}
        </div>

        {notifications.length === 0 ? (
          <div className="bg-[#0e0e12] border border-zinc-800 rounded-xl p-6 text-center space-y-1.5">
            <Bell className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-semibold text-zinc-200">No notifications yet</p>
            <p className="text-xs text-zinc-400">
              Match reminders and updates will appear here automatically.
            </p>
          </div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className="bg-[#0e0e12] border border-zinc-800 rounded-xl p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#ef0000]" />
                  <span>{n.title}</span>
                </p>
                <span className="text-[11px] text-zinc-500">{n.timeLabel}</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{n.body}</p>
            </div>
          ))
        )}
      </div>
    </ModalShell>
  );
}

/* 10. Live Customer Support Modal */
export function SupportChatModal({
  messages,
  whatsappNumber,
  onSend,
  onClose,
}: {
  messages: SupportMessage[];
  whatsappNumber?: string;
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const waUrl = whatsappNumber
    ? buildWhatsAppUrl(whatsappNumber, 'Hello T A TOUR Support, I need help.')
    : '#';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const msg = input.trim();
    setInput('');
    setSending(true);
    try {
      await onSend(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalShell onClose={onClose} title="T A TOUR Customer Support">
      <div className="flex flex-col h-[55vh] max-h-[460px]">
        <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-zinc-800 text-xs text-zinc-400">
          <div className="flex items-center gap-2 min-w-0">
            <Headphones className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">24/7 Tournament Support</span>
          </div>
          {waUrl !== '#' && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
          )}
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-[#ef0000] text-white'
                    : 'bg-[#121217] border border-zinc-800 text-zinc-200'
                }`}
              >
                <p>{m.text}</p>
                <p className="text-[10px] opacity-70 mt-1 text-right">{m.timeLabel}</p>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="pt-3 border-t border-zinc-800 flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="আপনার সমস্যা বা প্রশ্ন লিখুন..."
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#050507] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm text-white"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white flex items-center justify-center disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </ModalShell>
  );
}
