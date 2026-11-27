import {BellRing, DoorOpen, X} from 'lucide-react';
import type {MatchReminderAlert} from '../hooks/useMatchPushNotifications';
import type {TournamentMatch} from '../types';

interface MatchNotificationBannerProps {
  alerts: MatchReminderAlert[];
  matches: TournamentMatch[];
  onOpenRoom: (match: TournamentMatch) => void;
  onDismiss: (matchId: string) => void;
}

export function MatchNotificationBanner({
  alerts,
  matches,
  onOpenRoom,
  onDismiss,
}: MatchNotificationBannerProps) {
  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2.5 mb-4">
      {alerts.map((alert) => {
        const matchObj = matches.find((m) => m.id === alert.matchId);
        return (
          <div
            key={alert.matchId}
            className="bg-gradient-to-r from-[#220709] via-[#17090b] to-[#120d05] border border-amber-500/70 rounded-2xl p-3.5 sm:p-4 shadow-[0_0_24px_rgba(245,158,11,0.18)] flex items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0 animate-pulse">
                <BellRing className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-amber-300 truncate">
                  {alert.minsLeft > 0
                    ? `ম্যাচ শুরু হতে ${alert.minsLeft} মিনিট বাকি! (${alert.code})`
                    : `ম্যাচ শুরু হচ্ছে! (${alert.code})`}
                </p>
                <p className="text-xs text-zinc-200 mt-0.5 truncate">
                  {alert.subCategoryLabel} · {alert.map} — Room বাটনে কাস্টম আইডি ও পাসওয়ার্ড চেক করুন।
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {matchObj && (
                <button
                  type="button"
                  onClick={() => onOpenRoom(matchObj)}
                  className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <DoorOpen className="w-3.5 h-3.5" />
                  <span>Room</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(alert.matchId)}
                aria-label="Dismiss reminder"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900/80 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
