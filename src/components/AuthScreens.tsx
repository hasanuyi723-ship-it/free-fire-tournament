import {useState} from 'react';
import {ArrowRight, Eye, EyeOff, Languages, Lock, Mail, User} from 'lucide-react';
import type {Lang, UserProfile} from '../types';
import {api} from '../lib/api';
import {auth} from '../lib/firebase';
import {
  isFirebaseAdminUser,
  signInWithGooglePopup,
  signOutFirebase,
} from '../lib/firestoreSync';
import {BrandEmblem} from './BrandEmblem';
import {PWAInstallButton} from './PWAInstallButton';

interface AuthScreensProps {
  lang: Lang;
  onToggleLang: () => void;
  onAuthSuccess: (user: UserProfile) => void;
}

export function AuthScreens({lang, onToggleLang, onAuthSuccess}: AuthScreensProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [forgotNotice, setForgotNotice] = useState(false);

  // Register fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleanId = identifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const cleanPass = loginPassword.replace(/[\u200B-\u200D\uFEFF]/g, '');
      const res = await api.login(cleanId, cleanPass);
      if (res.user.isAdmin && auth.currentUser && !isFirebaseAdminUser(auth.currentUser)) {
        await signOutFirebase().catch(() => {});
      }
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const fbUser = await signInWithGooglePopup();
      if (!fbUser.email) {
        throw new Error('Google account email is required.');
      }
      const idToken = await fbUser.getIdToken();
      const res = await api.googleSync({
        idToken,
        displayName: fbUser.displayName || fbUser.email.split('@')[0],
      });
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regPassword !== confirmPassword) {
      setError(lang === 'bn' ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।' : 'Passwords do not match.');
      return;
    }
    if (!agreed) {
      setError(
        lang === 'bn'
          ? 'রেজিস্টার করতে নিয়মাবলী ও নীতিমালায় সম্মত হতে হবে।'
          : 'Please agree to all Rules, Regulations and Policy.',
      );
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({username, email, phone, password: regPassword});
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030304] text-white flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        {/* Top language switch & download app row */}
        <div className="flex items-center justify-between gap-2 mb-6">
          <span className="font-display text-sm font-bold tracking-wider text-zinc-400">
            T A TOUR
          </span>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="compact" lang={lang} />
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] px-4 rounded-full border border-red-900/70 bg-[#0d0708] hover:border-red-500 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="w-4 h-4 text-red-500" />
              <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
            </button>
          </div>
        </div>

        {mode === 'login' ? (
          <div className="bg-[#09090b] border border-red-950/70 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="flex flex-col items-center text-center mb-7">
              <BrandEmblem size="lg" className="mb-4" />
              <h1 className="font-display text-3xl font-bold text-[#ef0000] tracking-tight">
                {lang === 'bn' ? 'আবারও স্বাগতম' : 'Welcome Back'}
              </h1>
              <p className="text-zinc-400 text-sm mt-1">
                {lang === 'bn'
                  ? 'টুর্নামেন্টে জয়েন করতে সাইন ইন করুন'
                  : 'Sign in to continue your journey'}
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-600/60 bg-red-950/40 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}

            {forgotNotice && (
              <div className="mb-4 rounded-xl border border-amber-600/50 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
                {lang === 'bn'
                  ? 'পাসওয়ার্ড রিসেট করতে আমাদের লাইভ সাপোর্ট অথবা টেলিগ্রাম এডমিনের সাথে আপনার T A ID দিয়ে যোগাযোগ করুন।'
                  : 'To reset your password, contact T A TOUR Telegram or WhatsApp support with your T A ID.'}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-2">
                  {lang === 'bn' ? 'ইমেইল অথবা ইউজারনেম' : 'Email or Username'}
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={lang === 'bn' ? 'ইমেইল অথবা ইউজারনেম লিখুন' : 'Enter email or username'}
                    className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-[#050507] border border-zinc-800 focus:border-red-600 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-2">
                  {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
                  <input
                    type={showLoginPass ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[48px] pl-11 pr-12 rounded-xl bg-[#050507] border border-zinc-800 focus:border-red-600 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass(!showLoginPass)}
                    aria-label="Toggle password visibility"
                    className="absolute right-1 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
                  >
                    {showLoginPass ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-red-600 rounded"
                  />
                  <span className="text-sm text-zinc-300">
                    {lang === 'bn' ? 'মনে রাখুন' : 'Remember Me'}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setForgotNotice(!forgotNotice)}
                  className="text-xs font-medium text-[#ef0000] hover:text-red-400 text-right min-h-[44px]"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Username or Password?'}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#ef0000] hover:bg-red-500 active:scale-[0.99] text-white font-semibold text-base flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
              >
                <span>{loading ? 'Signing in...' : lang === 'bn' ? 'লগইন' : 'Login'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl border border-emerald-700/70 bg-emerald-950/30 hover:bg-emerald-950/50 text-sm font-semibold text-emerald-300 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>
                  {lang === 'bn'
                    ? 'Google দিয়ে লগইন (Live Sync)'
                    : 'Continue with Google (Live Sync)'}
                </span>
              </button>
            </form>

            <p className="text-center text-sm text-zinc-400 mt-6">
              {lang === 'bn' ? 'অ্যাকাউন্ট নেই? ' : "Don't have an account? "}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('register');
                }}
                className="text-[#ef0000] font-semibold hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সাইন আপ' : 'Sign Up'}
              </button>
            </p>
          </div>
        ) : (
          <div className="bg-[#09090b] border border-red-950/70 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <BrandEmblem size="sm" />
              <div>
                <h1 className="font-display text-2xl font-bold text-white">
                  {lang === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create Account'}
                </h1>
                <p className="text-xs text-zinc-400">
                  {lang === 'bn'
                    ? 'রেজিস্টার করলেই পাচ্ছেন ৫০ টাকা ওয়েলকাম বোনাস'
                    : 'Join T A TOUR and get ৳50 welcome bonus'}
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-600/60 bg-red-950/40 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-1.5">
                  {lang === 'bn' ? 'ইউজারনেম' : 'Username'}
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={lang === 'bn' ? 'আপনার ইউজারনেম লিখুন' : 'Enter your username'}
                    className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-[#050507] border border-zinc-800 focus:border-red-600 focus:outline-none text-sm text-white placeholder:text-zinc-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-1.5">
                  {lang === 'bn' ? 'ইমেইল' : 'Email'}
                </label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@gmail.com"
                    className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-[#050507] border border-zinc-800 focus:border-red-600 focus:outline-none text-sm text-white placeholder:text-zinc-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-1.5">
                  {lang === 'bn' ? 'ফোন নাম্বার' : 'Phone Number'}
                </label>
                <div className="flex items-center rounded-xl bg-[#050507] border border-zinc-800 focus-within:border-red-600 overflow-hidden">
                  <span className="px-3.5 py-2.5 m-1 rounded-lg bg-red-950/70 text-[#ef0000] font-mono text-sm font-semibold shrink-0">
                    +88
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={11}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Enter 11-digit number"
                    className="w-full min-h-[46px] px-2 pr-4 bg-transparent focus:outline-none text-sm text-white placeholder:text-zinc-600 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-1.5">
                  {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
                  <input
                    type={showRegPass ? 'text' : 'password'}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[48px] pl-11 pr-12 rounded-xl bg-[#050507] border border-zinc-800 focus:border-red-600 focus:outline-none text-sm text-white placeholder:text-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass(!showRegPass)}
                    className="absolute right-1 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
                  >
                    {showRegPass ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-200 mb-1.5">
                  {lang === 'bn' ? 'কনফার্ম পাসওয়ার্ড' : 'Confirm Password'}
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className="w-full min-h-[48px] pl-11 pr-12 rounded-xl bg-[#050507] border border-zinc-800 focus:border-red-600 focus:outline-none text-sm text-white placeholder:text-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-1 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
                  >
                    {showConfirmPass ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="w-4 h-4 accent-red-600 rounded shrink-0"
                />
                <span className="text-xs text-zinc-300">
                  {lang === 'bn'
                    ? 'আমি সকল নিয়মাবলী ও নীতিমালা মেনে চলতে সম্মত'
                    : 'I agree to all Rules, Regulations and Policy'}
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#ef0000] hover:bg-red-500 text-white font-semibold text-base transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Creating account...' : lang === 'bn' ? 'রেজিস্টার' : 'Register'}
              </button>
            </form>

            <p className="text-center text-sm text-zinc-400 mt-5">
              {lang === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে? ' : 'Already have an account? '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('login');
                }}
                className="text-[#ef0000] font-semibold hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সাইন ইন' : 'Sign In'}
              </button>
            </p>
          </div>
        )}

        <div className="mt-4">
          <PWAInstallButton variant="card" lang={lang} />
        </div>
      </div>
    </div>
  );
}
