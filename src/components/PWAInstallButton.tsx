import {useEffect, useMemo, useState} from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Hammer,
  Loader2,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {api} from '../lib/api';
import type {Lang} from '../types';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'header' | 'card';
  lang?: Lang;
  showBuildSystem?: boolean;
}

export function AndroidApkBuildModal({
  lang = 'en',
  onClose,
}: {
  lang?: Lang;
  onClose: () => void;
}) {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const [apkInfo, setApkInfo] = useState<{
    ready: boolean;
    packageName: string;
    versionName: string;
    minAndroid: string;
    targetAndroid: string;
    signingScheme: string;
    currentOrigin: string;
    sharedUrl: string;
    sizeBytes: number;
    sha256: string;
    filename: string;
  } | null>(null);
  const [urlChoice, setUrlChoice] = useState<'current' | 'shared' | 'custom'>('current');
  const [customUrl, setCustomUrl] = useState(currentOrigin);
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [lastBuild, setLastBuild] = useState<{
    filename: string;
    sha256: string;
    sizeBytes: number;
    targetUrl: string;
  } | null>(null);

  useEffect(() => {
    api
      .getApkInfo()
      .then((info) => {
        setApkInfo(info);
        if (info.currentOrigin && !customUrl) {
          setCustomUrl(info.currentOrigin);
        }
      })
      .catch((err) => {
        setBuildError(err instanceof Error ? err.message : 'Admin access required.');
      });
  }, [customUrl]);

  const resolvedTargetUrl = useMemo(() => {
    if (urlChoice === 'shared' && apkInfo?.sharedUrl) return apkInfo.sharedUrl;
    if (urlChoice === 'custom' && customUrl.trim()) return customUrl.trim();
    return apkInfo?.currentOrigin || currentOrigin;
  }, [apkInfo?.currentOrigin, apkInfo?.sharedUrl, currentOrigin, customUrl, urlChoice]);

  const handleBuildAndDownload = async () => {
    setBuilding(true);
    setBuildError(null);
    try {
      const res = await api.buildAndroidApk({
        targetUrl: resolvedTargetUrl,
        fallbackUrl: apkInfo?.sharedUrl || currentOrigin,
        appName: 'T A TOUR',
      });
      setLastBuild({
        filename: res.filename,
        sha256: res.sha256,
        sizeBytes: res.sizeBytes,
        targetUrl: res.targetUrl,
      });
      await api.downloadAdminApk(res.targetUrl, res.filename);
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : 'APK build failed');
    } finally {
      setBuilding(false);
    }
  };

  const sizeMb = (
    ((lastBuild?.sizeBytes ?? apkInfo?.sizeBytes ?? 1126756) || 1126756) /
    (1024 * 1024)
  ).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#09090b] border border-amber-500/45 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/45 flex items-center justify-center text-amber-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Admin APK Build System
              </h3>
              <p className="text-xs text-zinc-400">
                {lang === 'bn'
                  ? 'কাস্টম সার্ভার লিংকসহ ইনস্টলযোগ্য .apk বিল্ড করুন'
                  : 'Build & export signed .apk with custom target URL'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#050507] border border-zinc-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Package ID</p>
            <p className="font-mono font-bold text-white mt-0.5 truncate">
              {apkInfo?.packageName || 'com.tatour.esports'}
            </p>
          </div>
          <div className="rounded-xl bg-[#050507] border border-zinc-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">APK Size &amp; Version</p>
            <p className="font-mono font-bold text-amber-300 mt-0.5">
              v{apkInfo?.versionName || '1.0.0'} · {sizeMb} MB
            </p>
          </div>
          <div className="rounded-xl bg-[#050507] border border-zinc-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Compatibility</p>
            <p className="font-semibold text-zinc-200 mt-0.5">
              {apkInfo?.minAndroid || 'Android 7.0+'}
            </p>
          </div>
          <div className="rounded-xl bg-[#050507] border border-zinc-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Signature</p>
            <p className="font-semibold text-emerald-400 mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>v2 Signed</span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#111115] border border-zinc-800 p-3.5 space-y-2.5">
          <p className="text-xs font-bold text-white">Target Server URL inside APK:</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              {id: 'current' as const, label: 'Current URL'},
              {id: 'shared' as const, label: 'Shared URL'},
              {id: 'custom' as const, label: 'Custom'},
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setUrlChoice(opt.id)}
                className={`min-h-[36px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  urlChoice === opt.id
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-[#050507] border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {urlChoice === 'custom' ? (
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://..."
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#050507] border border-zinc-800 focus:border-amber-400 focus:outline-none text-xs font-mono text-white"
            />
          ) : (
            <p className="text-[11px] font-mono text-zinc-400 break-all bg-[#050507] border border-zinc-800/80 rounded-xl px-3 py-2">
              {resolvedTargetUrl || currentOrigin}
            </p>
          )}
        </div>

        {buildError && (
          <div className="rounded-xl border border-red-600/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
            {buildError}
          </div>
        )}

        {lastBuild && (
          <div className="rounded-2xl border border-emerald-700/60 bg-emerald-950/30 p-3.5 space-y-1.5 text-xs">
            <p className="font-bold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>APK Built &amp; Signed ({lastBuild.filename})</span>
            </p>
            <p className="text-[11px] text-zinc-400 font-mono break-all">
              SHA-256: {lastBuild.sha256}
            </p>
          </div>
        )}

        <button
          type="button"
          disabled={building}
          onClick={handleBuildAndDownload}
          className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-60"
        >
          {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hammer className="w-4 h-4" />}
          <span>{building ? 'Building Signed .apk...' : '1-Click Build & Download .APK'}</span>
        </button>
      </div>
    </div>
  );
}

export function PWAInstallButton({
  variant = 'compact',
  lang = 'en',
  showBuildSystem = false,
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, isInIframe, install} = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showBuildModal, setShowBuildModal] = useState(false);

  const isInsideNativeApk =
    typeof window !== 'undefined' && Boolean(window.TATourAndroid?.isNativeApp?.());

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  // Admin Panel keeps the Admin-only Android APK Build System card
  if (showBuildSystem && variant === 'card') {
    return (
      <>
        <div className="w-full bg-[#09090b] border border-amber-500/45 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">Android APK Build System (Admin Only)</p>
              <p className="text-xs text-zinc-400 truncate">
                Export signed installable .apk for Mobile &amp; Desktop Chrome
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href="/api/download/apk"
              download="T-A-TOUR-v1.0.0.apk"
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black text-xs font-extrabold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Download .APK</span>
            </a>

            <button
              type="button"
              onClick={() => setShowBuildModal(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#111115] border border-amber-500/40 hover:border-amber-400 text-amber-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Hammer className="w-4 h-4" />
              <span>Custom Build APK</span>
            </button>
          </div>
        </div>

        {showBuildModal && (
          <AndroidApkBuildModal lang={lang} onClose={() => setShowBuildModal(false)} />
        )}
      </>
    );
  }

  // Already installed / standalone mode handling
  if (isInstalled || isInsideNativeApk) {
    if (variant === 'card') {
      return (
        <div className="w-full bg-[#09090b] border border-emerald-700/50 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">
                {lang === 'bn' ? 'অ্যাপ ইনস্টল করা আছে' : 'App Installed'}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                {lang === 'bn'
                  ? 'আপনি T A TOUR নেটিভ অ্যাপ মোডে ব্যবহার করছেন'
                  : 'Running in standalone native app mode'}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold shrink-0">
            Installed
          </span>
        </div>
      );
    }
    return null;
  }

  const label = lang === 'bn' ? 'ডাউনলোড অ্যাপ' : isInstallable ? 'Install App' : 'Download App';

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full bg-[#09090b] border border-amber-500/45 hover:border-amber-400 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Download className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">
                {lang === 'bn' ? 'T A TOUR অ্যাপ ডাউনলোড করুন' : 'Download T A TOUR App'}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                {isInstallable
                  ? lang === 'bn'
                    ? 'এক ক্লিকে হোম স্ক্রিনে ইনস্টল করুন'
                    : 'Install directly onto your home screen'
                  : isIOS
                    ? lang === 'bn'
                      ? 'iPhone / Safari-তে হোম স্ক্রিনে সেভ করুন'
                      : 'Add to your iPhone / iPad Home Screen'
                    : lang === 'bn'
                      ? 'মোবাইল ও ডেস্কটপে অ্যাপ হিসেবে ইনস্টল করুন'
                      : 'Install on mobile or desktop like a native app'}
              </p>
            </div>
          </div>
          <span className="px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 to-amber-400 text-black text-xs font-extrabold shrink-0 whitespace-nowrap flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            <span>{isInstallable ? (lang === 'bn' ? 'ইনস্টল' : 'Install') : lang === 'bn' ? 'ডাউনলোড' : 'Download'}</span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          className="min-h-[44px] px-3.5 rounded-full border border-amber-500/60 bg-amber-950/35 hover:bg-amber-950/55 text-amber-300 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 text-amber-400" />
          <span>{label}</span>
        </button>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#09090b] border border-amber-500/45 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    {isIOS
                      ? lang === 'bn'
                        ? 'iPhone / iPad-এ ইনস্টল করুন'
                        : 'Install on iPhone / iPad'
                      : lang === 'bn'
                        ? 'T A TOUR অ্যাপ ইনস্টল করুন'
                        : 'Install T A TOUR App'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {lang === 'bn'
                      ? 'হোম স্ক্রিনে নেটিভ অ্যাপ হিসেবে সেভ করুন'
                      : 'Add directly to your home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && !isIOS && (
              <div className="rounded-2xl bg-amber-950/30 border border-amber-500/40 p-3.5 space-y-2.5">
                <p className="text-xs text-amber-200 leading-relaxed">
                  {lang === 'bn'
                    ? 'সরাসরি ব্রাউজার ট্যাবে খুললে এক-ক্লিক "Install App" প্রম্পট কাজ করবে।'
                    : 'Open the app in a direct browser tab outside the preview frame to trigger the native 1-tap Install prompt.'}
                </p>
                <a
                  href={typeof window !== 'undefined' ? window.location.origin : '/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'নতুন ট্যাবে খুলে ইনস্টল করুন' : 'Open in Browser Tab to Install'}</span>
                </a>
              </div>
            )}

            {isIOS ? (
              <div className="rounded-2xl bg-[#111115] border border-zinc-800 p-4 space-y-2.5 text-xs text-zinc-300 leading-relaxed">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <Share className="w-4 h-4 text-amber-400" />
                  <span>iOS Safari Instructions:</span>
                </p>
                <p>
                  {lang === 'bn'
                    ? '১. নিচের Safari টুলবার থেকে Share আইকনে ট্যাপ করুন।'
                    : "1. Tap the Share button at the bottom of Safari."}
                </p>
                <p>
                  {lang === 'bn'
                    ? '২. নিচে স্ক্রল করে "Add to Home Screen" সিলেক্ট করুন।'
                    : '2. Scroll down and select "Add to Home Screen".'}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#111115] border border-zinc-800 p-4 space-y-2 text-xs text-zinc-300 leading-relaxed">
                <p className="font-bold text-white">Chrome / Edge / Android:</p>
                <p>
                  {lang === 'bn'
                    ? '১. ব্রাউজারের উপরের ডানদিকে মেনু (⋮) অথবা অ্যাড্রেস বারের Install আইকনে ক্লিক করুন।'
                    : '1. Tap the browser menu (⋮) or the Install icon in the address bar.'}
                </p>
                <p>
                  {lang === 'bn'
                    ? '২. "Install app" বা "Add to Home screen" সিলেক্ট করুন।'
                    : '2. Select "Install app" or "Add to Home screen".'}
                </p>
              </div>
            )}

            {!isIOS && (
              <a
                href="/api/download/apk"
                download="T-A-TOUR-v1.0.0.apk"
                className="w-full min-h-[42px] rounded-xl border border-amber-500/40 bg-amber-950/25 hover:bg-amber-950/45 text-amber-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>
                  {lang === 'bn'
                    ? 'অথবা Android APK ডাউনলোড করুন (.apk)'
                    : 'Or Download Android APK (.apk)'}
                </span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm cursor-pointer"
            >
              {lang === 'bn' ? 'ঠিক আছে' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
