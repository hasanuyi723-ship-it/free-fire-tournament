import {useState} from 'react';
import {ArrowLeft, Calendar, Trophy} from 'lucide-react';
import {ASSETS} from '../assets';
import type {SubCategoryId, TournamentMatch} from '../types';

interface ResultsViewProps {
  matches: TournamentMatch[];
}

const RESULT_TABS: {id: SubCategoryId; label: string}[] = [
  {id: 'br-solo', label: 'BR Solo'},
  {id: 'br-duo', label: 'BR Duo'},
  {id: 'br-esports', label: 'BR E-Sports PRO League'},
  {id: 'cs-4v4', label: 'CS 4v4'},
  {id: 'cs-1v1', label: 'CS 1v1'},
  {id: 'cs-headshot', label: 'CS Headshot Only'},
  {id: 'lw-1v1', label: 'LW 1v1'},
  {id: 'lw-2v2', label: 'LW 2v2'},
  {id: 'lw-1hp', label: 'LW 1 HP'},
  {id: 'lw-losetowin', label: 'LW Lose To Win'},
];

export function ResultsView({matches}: ResultsViewProps) {
  const [activeTab, setActiveTab] = useState<SubCategoryId>('br-solo');
  const [selectedResultMatch, setSelectedResultMatch] = useState<TournamentMatch | null>(null);

  const completedMatches = matches.filter(
    (m) => m.status === 'completed' || (m.results && m.results.length > 0),
  );
  const filteredMatches = completedMatches.filter((m) => m.subCategoryId === activeTab);

  // Screenshot 2: Match Results Detail View
  if (selectedResultMatch) {
    const leaderboard = selectedResultMatch.results || [];
    const booyahWinner = leaderboard[0];

    return (
      <div className="pb-24 lg:pb-12">
        <div className="flex items-center gap-3 mb-5">
          <button
            type="button"
            onClick={() => setSelectedResultMatch(null)}
            aria-label="Back to results"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-red-600 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-xl font-bold text-white">Match Results</h2>
        </div>

        <div className="max-w-3xl mx-auto space-y-5">
          {/* Summary Card */}
          <div className="bg-[#09090b] border border-red-900/60 rounded-2xl p-5 text-center space-y-4">
            <h3 className="text-base sm:text-lg font-bold text-white leading-relaxed">
              {selectedResultMatch.title}
            </h3>
            <p className="text-sm font-medium text-[#ef0000] font-mono tabular-nums">
              Organised on {selectedResultMatch.scheduleLabel}
            </p>
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-zinc-800/80">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Win Prize</p>
                <p className="text-base font-bold text-white font-mono tabular-nums mt-1">
                  {selectedResultMatch.winPrize} TK
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Per Kill</p>
                <p className="text-base font-bold text-white font-mono tabular-nums mt-1">
                  {selectedResultMatch.perKill} TK
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Entry Fee</p>
                <p className="text-base font-bold text-white font-mono tabular-nums mt-1">
                  {selectedResultMatch.entryFee} TK
                </p>
              </div>
            </div>
          </div>

          {/* BOOYAH Winner Card */}
          <div className="bg-[#09090b] border border-red-900/60 rounded-2xl overflow-hidden">
            <div className="bg-[#ef0000] py-3 text-center">
              <h4 className="font-display text-lg font-bold tracking-widest text-white uppercase">
                BOOYAH
              </h4>
            </div>
            <div className="bg-[#7a0000] grid grid-cols-12 px-4 py-2.5 text-xs font-bold text-white">
              <span className="col-span-2">#</span>
              <span className="col-span-5">Player Name</span>
              <span className="col-span-2 text-center">Kills</span>
              <span className="col-span-3 text-right">Winning</span>
            </div>
            {booyahWinner ? (
              <div className="grid grid-cols-12 px-4 py-3.5 text-sm items-center">
                <span className="col-span-2 text-zinc-400 font-mono tabular-nums">
                  {booyahWinner.rank}
                </span>
                <span className="col-span-5 font-semibold text-white truncate">
                  {booyahWinner.playerName}
                </span>
                <span className="col-span-2 text-center font-mono tabular-nums text-zinc-200">
                  {booyahWinner.kills}
                </span>
                <span className="col-span-3 text-right font-mono font-bold tabular-nums text-[#ef0000]">
                  {booyahWinner.winning} TK
                </span>
              </div>
            ) : (
              <p className="p-4 text-sm text-zinc-400 text-center">Result pending verification.</p>
            )}
          </div>

          {/* FULL RESULT Leaderboard */}
          <div className="bg-[#09090b] border border-red-900/60 rounded-2xl overflow-hidden">
            <div className="bg-[#ef0000] py-3 text-center">
              <h4 className="font-display text-lg font-bold tracking-widest text-white uppercase">
                FULL RESULT
              </h4>
            </div>
            <div className="bg-[#7a0000] grid grid-cols-12 px-4 py-2.5 text-xs font-bold text-white">
              <span className="col-span-2">#</span>
              <span className="col-span-5">Player Name</span>
              <span className="col-span-2 text-center">Kills</span>
              <span className="col-span-3 text-right">Winning</span>
            </div>
            <div className="divide-y divide-zinc-900">
              {leaderboard.map((row, idx) => (
                <div
                  key={`${row.rank}-${row.playerName}-${idx}`}
                  className="grid grid-cols-12 px-4 py-3.5 text-sm items-center hover:bg-zinc-900/40"
                >
                  <span className="col-span-2 text-zinc-400 font-mono tabular-nums">
                    {row.rank}
                  </span>
                  <span className="col-span-5 font-medium text-white truncate">
                    {row.playerName}
                  </span>
                  <span className="col-span-2 text-center font-mono tabular-nums text-zinc-200">
                    {row.kills}
                  </span>
                  <span className="col-span-3 text-right font-mono font-bold tabular-nums text-[#ef0000]">
                    {row.winning} TK
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Screenshot 3: Results List View
  return (
    <div className="pb-24 lg:pb-12">
      <div className="mb-4">
        <h2 className="font-display text-2xl font-bold text-white text-center lg:text-left">
          Results
        </h2>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-6 overflow-x-auto border-b border-zinc-900 mb-6 pb-0.5">
        {RESULT_TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] pb-2.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'text-[#ef0000] border-[#ef0000]'
                  : 'text-zinc-400 border-transparent hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filteredMatches.length === 0 ? (
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-10 text-center">
          <Trophy className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
          <p className="text-base font-semibold text-zinc-200">
            No completed results yet in this category
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Switch to BR Solo, BR Duo, or BR E-Sports PRO League to inspect published match results.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMatches.map((match) => (
            <button
              key={match.id}
              type="button"
              onClick={() => setSelectedResultMatch(match)}
              className="text-left bg-[#09090b] border border-red-900/70 hover:border-red-500 rounded-2xl overflow-hidden transition-colors cursor-pointer flex flex-col"
            >
              <div className="flex justify-end">
                <span className="bg-[#ef0000] text-white font-mono text-xs font-bold px-3 py-1 rounded-bl-xl tabular-nums">
                  {match.code}
                </span>
              </div>

              <div className="px-4 pt-1 pb-4 flex items-start gap-3.5">
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-amber-500/40 shrink-0 bg-zinc-900">
                  <img
                    src={
                      match.modeId === 'cs'
                        ? ASSETS.csMatch
                        : match.modeId === 'lw'
                          ? ASSETS.lwMatch
                          : ASSETS.brMatch
                    }
                    alt={match.subCategoryLabel}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-white leading-snug line-clamp-3">
                    {match.title}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-2 font-mono">Room ID: HIDDEN</p>
                  <div className="flex items-center gap-1.5 text-xs text-[#ef0000] mt-1 font-mono tabular-nums">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{match.scheduleLabel}</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-zinc-800/80 grid grid-cols-3 divide-x divide-zinc-800/80 text-center py-3">
                <div className="px-2">
                  <p className="text-[10px] uppercase text-zinc-400">Win Prize</p>
                  <p className="text-sm font-bold text-cyan-400 font-mono tabular-nums mt-1">
                    {match.winPrize} TK
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-[10px] uppercase text-zinc-400">Entry Type</p>
                  <p className="text-sm font-bold text-white mt-1">{match.entryType}</p>
                </div>
                <div className="px-2">
                  <p className="text-[10px] uppercase text-zinc-400">Entry Fee</p>
                  <p className="text-sm font-bold text-cyan-400 font-mono tabular-nums mt-1">
                    {match.entryFee} TK
                  </p>
                </div>
              </div>

              <div className="border-t border-zinc-800/80 grid grid-cols-3 divide-x divide-zinc-800/80 text-center py-3">
                <div className="px-2">
                  <p className="text-[10px] uppercase text-zinc-400">Per Kill</p>
                  <p className="text-sm font-bold text-[#ef0000] font-mono tabular-nums mt-1">
                    {match.perKill} TK
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-[10px] uppercase text-zinc-400">Map</p>
                  <p className="text-sm font-bold text-white mt-1">{match.map}</p>
                </div>
                <div className="px-2">
                  <p className="text-[10px] uppercase text-zinc-400">Version</p>
                  <p className="text-sm font-bold text-white mt-1">{match.pov}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
