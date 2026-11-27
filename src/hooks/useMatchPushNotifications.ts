import {useCallback, useEffect, useRef, useState} from 'react';
import type {NotificationItem, TournamentMatch, UserProfile} from '../types';
import {api} from '../lib/api';

export type PushPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface MatchReminderAlert {
  matchId: string;
  code: string;
  subCategoryLabel: string;
  map: string;
  startsAtMs: number;
  minsLeft: number;
}

const TEN_MINUTES_MS = 10 * 60 * 1000;

function getInitialPermission(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as PushPermissionState;
}

function getNotifiedStorageKey(userId: string, matchId: string): string {
  return `ta_tour_notified_10m_${userId}_${matchId}`;
}

function playGentleAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay restriction errors
  }
}

declare global {
  interface Window {
    TATourAndroid?: {
      isNativeApp?: () => boolean;
      vibrate?: (ms: number) => void;
      showNotification?: (title: string, body: string) => void;
    };
  }
}

async function dispatchSystemPushNotification(
  title: string,
  body: string,
  tag: string,
): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  if (window.TATourAndroid?.showNotification) {
    try {
      window.TATourAndroid.showNotification(title, body);
      window.TATourAndroid.vibrate?.(300);
      return true;
    } catch {
      // Fall through to web notification
    }
  }

  if (!('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & {renotify?: boolean; vibrate?: number[]} = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    requireInteraction: true,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification API
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function useMatchPushNotifications({
  user,
  matches,
  onNotificationsUpdated,
  onToast,
}: {
  user: UserProfile | null;
  matches: TournamentMatch[];
  onNotificationsUpdated: (list: NotificationItem[]) => void;
  onToast: (msg: string) => void;
}) {
  const [permission, setPermission] = useState<PushPermissionState>(getInitialPermission);
  const [activeAlerts, setActiveAlerts] = useState<MatchReminderAlert[]>([]);
  const processingRef = useRef<Set<string>>(new Set());

  const evaluateUpcomingJoinedMatches = useCallback(async () => {
    if (!user) return;
    const now = Date.now();

    for (const match of matches) {
      if (match.status === 'completed') continue;
      const isJoined = match.slots.some((s) => s.userId === user.id);
      if (!isJoined) continue;

      const msLeft = match.startsAtMs - now;
      if (msLeft <= 0 || msLeft > TEN_MINUTES_MS) continue;

      const storageKey = getNotifiedStorageKey(user.id, match.id);
      if (processingRef.current.has(storageKey)) continue;

      const minsLeft = Math.max(1, Math.ceil(msLeft / 60000));
      const alreadyNotified = localStorage.getItem(storageKey) === '1';

      if (!alreadyNotified) {
        processingRef.current.add(storageKey);
        localStorage.setItem(storageKey, '1');

        const title = `Match ${match.code} starts in ${minsLeft} min!`;
        const body = `${match.subCategoryLabel} (${match.map}) শুরু হতে আর ${minsLeft} মিনিট বাকি। Room বাটনে কাস্টম আইডি ও পাসওয়ার্ড চেক করুন।`;

        void dispatchSystemPushNotification(title, body, `match-10m-${match.id}`);
        playGentleAlertChime();
        try {
          navigator.vibrate?.([180, 90, 180]);
        } catch {
          // ignore
        }

        setActiveAlerts((prev) => {
          if (prev.some((a) => a.matchId === match.id)) return prev;
          return [
            {
              matchId: match.id,
              code: match.code,
              subCategoryLabel: match.subCategoryLabel,
              map: match.map,
              startsAtMs: match.startsAtMs,
              minsLeft,
            },
            ...prev,
          ];
        });

        api
          .recordMatchReminder(match.id)
          .then((res) => {
            onNotificationsUpdated(res.notifications);
          })
          .catch(() => {
            // Silent retry on next tick if offline
          })
          .finally(() => {
            processingRef.current.delete(storageKey);
          });
      }
    }
  }, [matches, onNotificationsUpdated, user]);

  useEffect(() => {
    setPermission(getInitialPermission());
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setActiveAlerts([]);
      return;
    }

    void evaluateUpcomingJoinedMatches();
    const interval = window.setInterval(() => {
      void evaluateUpcomingJoinedMatches();
    }, 15_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void evaluateUpcomingJoinedMatches();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [evaluateUpcomingJoinedMatches, user]);

  // Keep minsLeft countdown fresh on active alert banners
  useEffect(() => {
    if (activeAlerts.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setActiveAlerts((prev) =>
        prev
          .filter((a) => a.startsAtMs - now > -60_000)
          .map((a) => ({
            ...a,
            minsLeft: Math.max(0, Math.ceil((a.startsAtMs - now) / 60000)),
          })),
      );
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [activeAlerts.length]);

  const requestPermission = useCallback(async (): Promise<PushPermissionState> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      onToast('Push notifications are not supported on this browser.');
      return 'unsupported';
    }
    try {
      const result = (await Notification.requestPermission()) as PushPermissionState;
      setPermission(result);
      if (result === 'granted') {
        onToast('10-minute pre-match push alerts enabled!');
        await dispatchSystemPushNotification(
          'T A TOUR Match Alerts Active',
          'ম্যাচ শুরুর ১০ মিনিট আগে আপনি অটোমেটিক নোটিফিকেশন পাবেন।',
          'ta-tour-alerts-enabled',
        );
        void evaluateUpcomingJoinedMatches();
      } else if (result === 'denied') {
        onToast('Notification permission blocked. Allow notifications in browser settings.');
      }
      return result;
    } catch {
      return getInitialPermission();
    }
  }, [evaluateUpcomingJoinedMatches, onToast]);

  const sendTestPush = useCallback(async () => {
    let currentPerm = getInitialPermission();
    if (currentPerm === 'default') {
      currentPerm = await requestPermission();
      if (currentPerm !== 'granted') return;
    }
    if (currentPerm === 'granted') {
      await dispatchSystemPushNotification(
        'T A TOUR · Match Starts in 10 Min!',
        'এটি একটি টেস্ট পুশ নোটিফিকেশন। আপনার টুর্নামেন্ট ম্যাচ শুরুর ১০ মিনিট আগে এভাবেই অ্যালার্ট পাবেন।',
        `ta-tour-test-${Date.now()}`,
      );
      playGentleAlertChime();
      onToast('Test push notification sent!');
    } else {
      onToast('Please allow browser notifications first.');
    }
  }, [onToast, requestPermission]);

  const dismissAlert = useCallback((matchId: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.matchId !== matchId));
  }, []);

  return {
    permission,
    activeAlerts,
    requestPermission,
    sendTestPush,
    dismissAlert,
  };
}
