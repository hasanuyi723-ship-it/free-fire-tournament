import {AlertTriangle, ArrowLeft, Play, Rocket, CheckCircle2} from 'lucide-react';
import type {TournamentMatch} from '../types';

interface MatchDetailsViewProps {
  match: TournamentMatch;
  isJoined: boolean;
  onBack: () => void;
  onJoinClick: (match: TournamentMatch) => void;
  onRoomClick: (match: TournamentMatch) => void;
  onOpenTutorial: () => void;
}

export function MatchDetailsView({
  match,
  isJoined,
  onBack,
  onJoinClick,
  onRoomClick,
  onOpenTutorial,
}: MatchDetailsViewProps) {
  return (
    <div className="pb-28 lg:pb-12">
      {/* Top Sub-Header */}
      <div className="flex items-center gap-3 mb-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-red-600 flex items-center justify-center text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
            {match.subCategoryLabel} · Match Details
          </h2>
          <p className="text-xs text-zinc-400 font-mono">{match.code}</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto space-y-5">
        {/* Title Banner */}
        <div className="bg-[#09090b] border border-red-900/70 rounded-2xl p-5 text-center">
          <p className="text-base sm:text-lg font-semibold text-white leading-relaxed">
            {match.title}
          </p>
        </div>

        {/* Center Match Code Badge */}
        <div className="flex justify-center">
          <span className="bg-[#ef0000] text-white font-mono text-sm font-bold px-5 py-1.5 rounded-xl tabular-nums shadow-[0_0_16px_rgba(239,0,0,0.4)]">
            {match.code}
          </span>
        </div>

        {/* 6-Box Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 text-center">
            <p className="text-xs text-zinc-400 mb-1">Entry Type</p>
            <p className="text-sm sm:text-base font-bold text-white">{match.entryType}</p>
          </div>
          <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 text-center">
            <p className="text-xs text-zinc-400 mb-1">Version</p>
            <p className="text-sm sm:text-base font-bold text-white">{match.pov}</p>
          </div>
          <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 text-center">
            <p className="text-xs text-zinc-400 mb-1">Map</p>
            <p className="text-sm sm:text-base font-bold text-white">{match.map}</p>
          </div>
          <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 text-center">
            <p className="text-xs text-zinc-400 mb-1">Match Type</p>
            <p className="text-sm sm:text-base font-bold text-white">{match.subCategoryLabel}</p>
          </div>
          <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 text-center">
            <p className="text-xs text-zinc-400 mb-1">Entry Fee</p>
            <p className="text-sm sm:text-base font-bold text-emerald-400 tabular-nums">
              {match.entryFee} TK
            </p>
          </div>
          <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 text-center">
            <p className="text-xs text-zinc-400 mb-1">Match Schedule</p>
            <p className="text-sm sm:text-base font-bold text-white font-mono tabular-nums">
              {match.scheduleLabel}
            </p>
          </div>
        </div>

        {/* Amber Warning Callout */}
        <div className="bg-amber-950/20 border border-amber-700/50 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-300 leading-relaxed">
            You will get the custom ID password 2 to 10 minutes before the match starts in the Room
            Details Button.
          </p>
        </div>

        {/* Watch Tutorial Button */}
        <button
          type="button"
          onClick={onOpenTutorial}
          className="w-full min-h-[48px] rounded-2xl bg-[#ef0000] hover:bg-red-500 text-white font-semibold text-base flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <span className="w-6 h-6 rounded-full bg-white text-[#ef0000] flex items-center justify-center">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
          <span>Watch Tutorial for Join</span>
        </button>

        {/* Match Instructions & Rules */}
        <div className="space-y-3">
          <h3 className="font-display text-lg font-bold text-center text-white">
            Match Instructions and Rules
          </h3>
          <div className="bg-[#09090b] border border-red-900/60 rounded-2xl p-5 space-y-4">
            <div className="space-y-1.5 border-b border-zinc-800 pb-3">
              <p className="text-base font-bold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>"T A TOUR" {match.subCategoryLabel} Match Rules & Conditions</span>
              </p>
              <p className="text-sm font-medium text-zinc-200">
                "T A TOUR" {match.subCategoryLabel} Match এর নিয়মাবলী এবং শর্তসমূহ:-
              </p>
            </div>

            <ul className="space-y-3 text-sm text-zinc-200 leading-relaxed">
              {match.rules.map((rule, idx) => (
                <li key={idx} className="pb-2.5 border-b border-zinc-900 last:border-b-0 last:pb-0">
                  {rule}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Action CTA */}
        <div className="pt-2">
          {isJoined ? (
            <button
              type="button"
              onClick={() => onRoomClick(match)}
              className="w-full min-h-[52px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>Already Joined · Open Room ID & Pass</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onJoinClick(match)}
              className="w-full min-h-[52px] rounded-2xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Rocket className="w-5 h-5" />
              <span>Join Now · Entry Fee {match.entryFee} TK</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
