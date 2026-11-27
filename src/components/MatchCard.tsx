import {useEffect, useState} from 'react';
import {
  Calendar,
  CheckCircle2,
  Coins,
  DoorOpen,
  Eye,
  MapPin,
  Rocket,
  Skull,
  Timer,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import {ASSETS} from '../assets';
import type {TournamentMatch} from '../types';

interface MatchCardProps {
  match: TournamentMatch;
  isJoined: boolean;
  onOpenDetails: (match: TournamentMatch) => void;
  onJoinClick: (match: TournamentMatch) => void;
  onSlotsClick: (match: TournamentMatch) => void;
  onRoomClick: (match: TournamentMatch) => void;
  onPrizesClick: (match: TournamentMatch) => void;
}

function formatCountdown(startsAtMs: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((startsAtMs - now) / 1000));
  if (diffSec === 0) return 'Room Open / Starting';
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${hrs} Hour ${mins} Minute`;
  }
  return `${mins} Minute ${secs} Second`;
}

export function MatchCard({
  match,
  isJoined,
  onOpenDetails,
  onJoinClick,
  onSlotsClick,
  onRoomClick,
  onPrizesClick,
}: MatchCardProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const filled = Math.max(match.filledBaseCount, match.slots.length);
  const fillPct = Math.min(100, Math.round((filled / match.maxSlots) * 100));
  const isFull = filled >= match.maxSlots;

  const thumbSrc =
    match.modeId === 'cs'
      ? ASSETS.csMatch
      : match.modeId === 'lw'
        ? ASSETS.lwMatch
        : ASSETS.brMatch;

  return (
    <article className="relative bg-[#09090b] border border-red-900/75 rounded-2xl overflow-hidden shadow-[0_0_25px_rgba(239,0,0,0.08)] flex flex-col">
      {/* Top-right match code badge */}
      <div className="flex justify-end">
        <span className="bg-[#ef0000] text-white font-mono text-xs font-bold px-3 py-1 rounded-bl-xl tabular-nums">
          {match.code}
        </span>
      </div>

      {/* Clickable header section -> opens match details */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpenDetails(match)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetails(match);
          }
        }}
        className="px-4 pt-1 pb-3 flex items-start gap-3.5 cursor-pointer group text-left"
      >
        <div className="w-16 h-16 rounded-xl overflow-hidden border border-amber-500/40 shrink-0 bg-zinc-900">
          <img
            src={thumbSrc}
            alt={match.subCategoryLabel}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm sm:text-[15px] font-semibold text-white leading-snug line-clamp-3 group-hover:text-red-400 transition-colors">
            {match.title}
          </h3>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-2">
            <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-mono tabular-nums">{match.scheduleLabel}</span>
          </div>
        </div>
      </div>

      {/* 6-box stat grid */}
      <div className="px-4 grid grid-cols-3 gap-2">
        <div className="bg-[#0e0e12] border border-zinc-800/90 rounded-xl p-2 flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-amber-950/60 border border-amber-600/30 flex items-center justify-center shrink-0">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] text-zinc-400 uppercase tracking-wide">Prize</p>
            <p className="text-xs font-bold text-amber-400 tabular-nums truncate">
              {match.winPrize} TK
            </p>
          </div>
        </div>

        <div className="bg-[#0e0e12] border border-zinc-800/90 rounded-xl p-2 flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-blue-950/60 border border-blue-600/30 flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-blue-400" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] text-zinc-400 uppercase tracking-wide">Type</p>
            <p className="text-xs font-bold text-white truncate">{match.entryType}</p>
          </div>
        </div>

        <div className="bg-[#0e0e12] border border-zinc-800/90 rounded-xl p-2 flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-emerald-950/60 border border-emerald-600/30 flex items-center justify-center shrink-0">
            <Coins className="w-3.5 h-3.5 text-emerald-400" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] text-zinc-400 uppercase tracking-wide">Fee</p>
            <p className="text-xs font-bold text-emerald-400 tabular-nums truncate">
              {match.entryFee} TK
            </p>
          </div>
        </div>

        <div className="bg-[#0e0e12] border border-zinc-800/90 rounded-xl p-2 flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-red-950/60 border border-red-600/30 flex items-center justify-center shrink-0">
            <Skull className="w-3.5 h-3.5 text-red-400" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] text-zinc-400 uppercase tracking-wide">Kill</p>
            <p className="text-xs font-bold text-white tabular-nums truncate">
              {match.perKill > 0 ? `${match.perKill} TK` : 'Winner'}
            </p>
          </div>
        </div>

        <div className="bg-[#0e0e12] border border-zinc-800/90 rounded-xl p-2 flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-cyan-950/60 border border-cyan-600/30 flex items-center justify-center shrink-0">
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] text-zinc-400 uppercase tracking-wide">Map</p>
            <p className="text-xs font-bold text-white truncate">{match.map}</p>
          </div>
        </div>

        <div className="bg-[#0e0e12] border border-zinc-800/90 rounded-xl p-2 flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-purple-950/60 border border-purple-600/30 flex items-center justify-center shrink-0">
            <Eye className="w-3.5 h-3.5 text-purple-400" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] text-zinc-400 uppercase tracking-wide">POV</p>
            <p className="text-xs font-bold text-white truncate">{match.pov}</p>
          </div>
        </div>
      </div>

      {/* Registration progress bar */}
      <div className="px-4 pt-3">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-emerald-400 font-medium flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>Registration</span>
          </span>
          <span className="font-mono font-semibold text-zinc-200 tabular-nums">
            {filled}/{match.maxSlots}
          </span>
        </div>
        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-400 rounded-full transition-all duration-300"
            style={{width: `${fillPct}%`}}
          />
        </div>
      </div>

      {/* Primary & Secondary Action Buttons */}
      <div className="p-4 space-y-2.5 mt-auto">
        {isJoined ? (
          <button
            type="button"
            onClick={() => onRoomClick(match)}
            className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Joined · View Room Details</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isFull}
            onClick={() => onJoinClick(match)}
            className="w-full min-h-[44px] rounded-xl bg-[#ef0000] hover:bg-red-500 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Rocket className="w-4 h-4" />
            <span>{isFull ? 'Match Full' : 'Join Now'}</span>
          </button>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onSlotsClick(match)}
            className="min-h-[44px] rounded-xl bg-[#d10000] hover:bg-[#ef0000] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Slots</span>
          </button>
          <button
            type="button"
            onClick={() => onRoomClick(match)}
            className="min-h-[44px] rounded-xl bg-[#d10000] hover:bg-[#ef0000] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <DoorOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Room</span>
          </button>
          <button
            type="button"
            onClick={() => onPrizesClick(match)}
            className="min-h-[44px] rounded-xl bg-[#d10000] hover:bg-[#ef0000] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>Prizes</span>
          </button>
        </div>
      </div>

      {/* Countdown footer */}
      <div className="border-t border-zinc-800/80 px-4 py-2.5 flex items-center justify-center gap-2 text-xs bg-[#060608]">
        <Timer className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="text-zinc-300">Starts in:</span>
        <span className="text-emerald-400 font-semibold font-mono tabular-nums">
          {formatCountdown(match.startsAtMs, now)}
        </span>
      </div>
    </article>
  );
}
