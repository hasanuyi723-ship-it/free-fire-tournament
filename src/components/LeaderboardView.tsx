import {useState} from 'react';
import {ArrowLeft, Crown, User} from 'lucide-react';
import type {GlobalRankPlayer, UserProfile} from '../types';

interface LeaderboardViewProps {
  user: UserProfile;
  leaderboard: {
    weekly: GlobalRankPlayer[];
    monthly: GlobalRankPlayer[];
    allTime: GlobalRankPlayer[];
  };
  onBack: () => void;
}

export function LeaderboardView({user, leaderboard, onBack}: LeaderboardViewProps) {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'allTime'>('monthly');

  const list = leaderboard[period] || [];
  const first = list[0];
  const second = list[1];
  const third = list[2];
  const rest = list.slice(3);

  const userRank = list.find((p) => p.username.toLowerCase() === user.username.toLowerCase());

  return (
    <div className="pb-24 lg:pb-12 max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to profile"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display text-xl font-bold text-white">Leaderboard</h2>
        <div className="w-11" />
      </div>

      {/* Period Filter Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#09090b] border border-zinc-800">
        {(
          [
            {id: 'weekly', label: 'Weekly'},
            {id: 'monthly', label: 'Monthly'},
            {id: 'allTime', label: 'All-Time'},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPeriod(tab.id)}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              period === tab.id ? 'bg-[#ef0000] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <Crown className="w-10 h-10 text-amber-500/50 mx-auto" />
          <p className="text-base font-semibold text-white">No rankings yet</p>
          <p className="text-xs text-zinc-400">
            Join matches and win prizes to appear on the T A TOUR Leaderboard.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-3 items-end gap-3 pt-4 pb-2">
            {/* #2 */}
            {second && (
              <div className="flex flex-col items-center text-center">
                <div className="relative mb-2">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-600 text-[10px] font-bold text-white font-mono">
                    #2
                  </span>
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-zinc-300 bg-[#101014] flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.12)]">
                    <User className="w-7 h-7 text-zinc-300" />
                  </div>
                </div>
                <p className="font-display text-sm font-bold text-white truncate max-w-full">
                  {second.username}
                </p>
                <p className="text-[11px] text-zinc-400 tabular-nums">{second.matchesPlayed} Matches</p>
                <p className="font-mono text-sm font-bold text-[#ef0000] tabular-nums mt-0.5">
                  ৳{second.earnings}
                </p>
              </div>
            )}

            {/* #1 */}
            {first && (
              <div className="flex flex-col items-center text-center -mt-4">
                <Crown className="w-6 h-6 text-amber-400 fill-amber-400 mb-1" />
                <div className="relative mb-3">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-amber-400 bg-[#141106] flex items-center justify-center shadow-[0_0_30px_rgba(251,191,36,0.28)]">
                    <User className="w-9 h-9 text-amber-300" />
                  </div>
                  <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-amber-400 text-black text-xs font-extrabold font-mono">
                    #1
                  </span>
                </div>
                <p className="font-display text-base font-bold text-white truncate max-w-full">
                  {first.username}
                </p>
                <p className="text-[11px] text-zinc-400 tabular-nums">{first.matchesPlayed} Matches</p>
                <p className="font-mono text-base font-bold text-amber-400 tabular-nums mt-0.5">
                  ৳{first.earnings}
                </p>
              </div>
            )}

            {/* #3 */}
            {third && (
              <div className="flex flex-col items-center text-center">
                <div className="relative mb-2">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-zinc-800 border border-amber-700 text-[10px] font-bold text-amber-400 font-mono">
                    #3
                  </span>
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-amber-700 bg-[#120d08] flex items-center justify-center shadow-[0_0_24px_rgba(180,83,9,0.2)]">
                    <User className="w-7 h-7 text-amber-500" />
                  </div>
                </div>
                <p className="font-display text-sm font-bold text-white truncate max-w-full">
                  {third.username}
                </p>
                <p className="text-[11px] text-zinc-400 tabular-nums">{third.matchesPlayed} Matches</p>
                <p className="font-mono text-sm font-bold text-[#ef0000] tabular-nums mt-0.5">
                  ৳{third.earnings}
                </p>
              </div>
            )}
          </div>

          {/* Ranked Table */}
          {rest.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-3 text-xs font-semibold text-zinc-400">
                <span># · Player</span>
                <span>Earnings</span>
              </div>

              {rest.map((player) => (
                <div
                  key={player.rank}
                  className="bg-[#09090b] border border-zinc-800/90 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="font-mono text-sm font-bold text-zinc-400 w-5 tabular-nums">
                      {player.rank}
                    </span>
                    <span className="w-9 h-9 rounded-full bg-[#15151a] border border-zinc-800 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-zinc-400" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{player.username}</p>
                      <p className="text-xs text-zinc-500 tabular-nums">
                        {player.matchesPlayed} Matches Played
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#ef0000] tabular-nums shrink-0">
                    ৳{player.earnings}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* User Rank Status Banner */}
          <div className="bg-[#09090b] border border-amber-700/40 rounded-2xl p-3.5 text-center text-xs text-zinc-300">
            {userRank
              ? `Your Current Rank: #${userRank.rank} · Earnings: ৳${userRank.earnings}`
              : 'You are not in the ranking yet'}
          </div>
        </>
      )}
    </div>
  );
}
