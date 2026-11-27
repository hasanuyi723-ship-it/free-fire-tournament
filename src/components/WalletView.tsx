import {useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  DoorOpen,
  Gamepad2,
  HelpCircle,
  Info,
  Languages,
  ListOrdered,
  Play,
  Plus,
  ShieldCheck,
  Smartphone,
  Trophy,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  AdminSettings,
  Lang,
  PaymentGatewayMethod,
  PaymentRequestItem,
  UserProfile,
  WalletTransaction,
} from '../types';
import {api} from '../lib/api';
import {syncPaymentRequestCreateBatchToFirestore} from '../lib/firestoreSync';

export type WalletSubScreen =
  | 'overview'
  | 'add-money'
  | 'withdraw'
  | 'transfer'
  | 'history'
  | 'guide-add'
  | 'guide-withdraw';

interface WalletViewProps {
  user: UserProfile;
  transactions: WalletTransaction[];
  paymentRequests?: PaymentRequestItem[];
  adminSettings?: AdminSettings;
  lang: Lang;
  initialSubScreen?: WalletSubScreen;
  onToggleLang: () => void;
  onBack: () => void;
  onOpenTutorial: () => void;
  onWatchVideo: (title: string, url: string) => void;
  onCopyText: (val: string, label: string) => void;
  onTransactionSuccess: (user: UserProfile, tx: WalletTransaction, message: string) => void;
  onPaymentRequestSubmitted?: (req: PaymentRequestItem) => void;
}

const PAYMENT_NUMBERS: Record<
  'bKash' | 'Nagad' | 'Rocket',
  {number: string; type: string; color: string}
> = {
  bKash: {number: '01711000250', type: 'bKash Personal (Send Money)', color: '#e2136e'},
  Nagad: {number: '01811000250', type: 'Nagad Personal (Send Money)', color: '#f6921e'},
  Rocket: {number: '01911000250', type: 'Rocket Personal (Send Money)', color: '#8c3494'},
};

export function WalletView({
  user,
  transactions,
  paymentRequests = [],
  adminSettings,
  lang,
  initialSubScreen = 'overview',
  onToggleLang,
  onBack,
  onOpenTutorial,
  onWatchVideo,
  onCopyText,
  onTransactionSuccess,
  onPaymentRequestSubmitted,
}: WalletViewProps) {
  const [subScreen, setSubScreen] = useState<WalletSubScreen>(initialSubScreen);

  // 3-step Add Money state (bKash & Nagad)
  const [depositStep, setDepositStep] = useState<1 | 2 | 3>(1);
  const [depositAmount, setDepositAmount] = useState('100');
  const [depositMethod, setDepositMethod] = useState<PaymentGatewayMethod>('bKash');
  const [trxId, setTrxId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);

  // Withdraw state
  const [withdrawMethod, setWithdrawMethod] = useState<'bKash' | 'Nagad' | 'Rocket'>('bKash');
  const [withdrawPhone, setWithdrawPhone] = useState(user.phone.replace('+88', '') || '');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // Transfer state
  const [transferAmount, setTransferAmount] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const totalBalance = user.walletBalance + user.winningBalance;
  const remainingDailyWithdraw = Math.max(0, 2 - (user.dailyWithdrawUsed ?? 0));

  const resetAddMoney = () => {
    setDepositStep(1);
    setDepositError(null);
    setTrxId('');
    setSenderNumber('');
    setSubScreen('add-money');
  };

  const handleDepositStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depositAmount);
    if (!Number.isFinite(amt) || amt < 10 || amt > 50000) {
      setDepositError(
        lang === 'bn'
          ? 'সর্বনিম্ন ১০ টাকা এবং সর্বোচ্চ ৫০,০০০ টাকা ডিপোজিট করা যাবে।'
          : 'Deposit amount must be between 10 and 50,000 Taka.',
      );
      return;
    }
    setDepositError(null);
    setDepositStep(2);
  };

  const handleDepositStep2Next = () => {
    setDepositError(null);
    setDepositStep(3);
  };

  const handleDepositVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    const cleanTrx = trxId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanTrx.length < 5) {
      setDepositError(
        lang === 'bn'
          ? 'সঠিক Transaction ID (কমপক্ষে ৫ অক্ষর) লিখুন।'
          : 'Please enter a valid Transaction ID (min 5 alphanumeric characters).',
      );
      return;
    }
    setDepositLoading(true);
    try {
      const res = await api.submitPaymentRequest({
        amount: Number(depositAmount),
        method: depositMethod,
        senderNumber: senderNumber.trim() || undefined,
        trxId: cleanTrx,
      });
      if (res.paymentRequest) {
        onPaymentRequestSubmitted?.(res.paymentRequest);
        syncPaymentRequestCreateBatchToFirestore(res.paymentRequest).catch(() => {});
      }
      const statusMsg =
        res.paymentRequest?.status === 'Verified'
          ? lang === 'bn'
            ? `৳${res.transaction.amount} ${depositMethod} থেকে ভেরিফাই হয়ে ব্যালেন্সে যোগ হয়েছে!`
            : `৳${res.transaction.amount} verified from ${depositMethod} & added to balance!`
          : lang === 'bn'
            ? `৳${res.transaction.amount} ${depositMethod} পেমেন্ট রিকোয়েস্ট সাবমিট হয়েছে (Pending Verification)।`
            : `৳${res.transaction.amount} ${depositMethod} payment request submitted (Pending Verification).`;
      onTransactionSuccess(res.user, res.transaction, statusMsg);
      setDepositStep(1);
      setTrxId('');
      setSenderNumber('');
      setSubScreen('overview');
    } catch (err) {
      setDepositError(err instanceof Error ? err.message : 'Payment submission failed');
    } finally {
      setDepositLoading(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    setWithdrawLoading(true);
    try {
      const res = await api.withdraw({
        amount: Number(withdrawAmount),
        method: withdrawMethod,
        accountNumber: withdrawPhone,
      });
      onTransactionSuccess(
        res.user,
        res.transaction,
        `Withdraw request of ৳${res.transaction.amount} submitted!`,
      );
      setWithdrawAmount('');
      setSubScreen('overview');
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : 'Withdrawal failed');
    } finally {
      setWithdrawLoading(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    setTransferLoading(true);
    try {
      const res = await api.transferBalance(Number(transferAmount));
      onTransactionSuccess(
        res.user,
        res.transaction,
        `Transferred ৳${res.transaction.amount} to Deposited Balance!`,
      );
      setTransferAmount('');
      setSubScreen('overview');
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setTransferLoading(false);
    }
  };

  /* 3-STEP ADD MONEY SCREEN */
  if (subScreen === 'add-money') {
    const baseGateway = PAYMENT_NUMBERS[depositMethod];
    const configuredNumber =
      depositMethod === 'bKash'
        ? adminSettings?.bkashNumber || baseGateway.number
        : adminSettings?.nagadNumber || baseGateway.number;
    const gatewayInfo = {...baseGateway, number: configuredNumber};
    return (
      <div className="pb-24 lg:pb-12 max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              if (depositStep > 1) {
                setDepositStep((s) => (s === 3 ? 2 : 1));
                setDepositError(null);
              } else {
                setSubScreen('overview');
              }
            }}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="font-mono text-xs font-semibold text-zinc-400">
            Step {depositStep} of 3
          </span>
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3.5 rounded-full border border-red-900/70 bg-[#0d0708] text-xs font-medium flex items-center gap-1.5 text-white cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#ef0000]" />
            <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>
        </div>

        {/* Hero Icon + Title */}
        <div className="flex flex-col items-center text-center pt-1">
          <div className="w-16 h-16 rounded-2xl bg-red-950/50 border border-red-700/60 flex items-center justify-center shadow-[0_0_28px_rgba(239,0,0,0.28)] mb-3">
            <Wallet className="w-8 h-8 text-[#ef0000]" />
          </div>
          <h2 className="font-display text-2xl font-bold text-white">Add Money</h2>
          <p className="text-sm text-zinc-400 mt-1">
            {depositStep === 1
              ? lang === 'bn'
                ? 'কত টাকা ডিপোজিট করতে চান তা লিখুন'
                : 'Enter amount to add to your wallet'
              : depositStep === 2
                ? lang === 'bn'
                  ? 'পেমেন্ট মাধ্যম নির্বাচন করুন (bKash / Nagad)'
                  : 'Select payment method (bKash or Nagad)'
                : lang === 'bn'
                  ? 'নাম্বার কপি করে টাকা পাঠান এবং TrxID ভেরিফাই করুন'
                  : 'Copy number, send money & verify Transaction ID'}
          </p>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-colors ${
                depositStep >= s ? 'bg-[#ef0000]' : 'bg-zinc-800'
              }`}
            />
          ))}
        </div>

        {depositError && (
          <div className="rounded-xl bg-red-950/50 border border-red-600/70 p-3.5 text-xs text-red-200">
            {depositError}
          </div>
        )}

        {/* STEP 1: AMOUNT */}
        {depositStep === 1 && (
          <form onSubmit={handleDepositStep1Next} className="space-y-4">
            <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-4 flex items-start gap-3">
              <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {lang === 'bn'
                  ? 'আপনি সর্বনিম্ন ১০ টাকা এবং সর্বোচ্চ ৫০,০০০ টাকা ডিপোজিট রিকোয়েস্ট পাঠাতে পারবেন। যে অ্যামাউন্ট লিখবেন ঠিক সেই পরিমাণ টাকাই সেন্ড মানি করবেন। ভেরিফিকেশনের পর ব্যালেন্স যুক্ত হবে।'
                  : 'Deposit between ৳10 and ৳50,000 via bKash or Nagad. Send the exact amount you enter. Balance is credited only after server/admin verification.'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-white mb-2">
                {lang === 'bn' ? 'কত টাকা ডিপোজিট করবেন?' : 'Enter Amount (TK)'}
              </label>
              <input
                type="number"
                required
                min={10}
                max={50000}
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="10 - 50000"
                className="w-full min-h-[54px] px-4 rounded-2xl bg-[#09090b] border border-red-900/70 focus:border-[#ef0000] focus:outline-none text-center text-xl font-bold font-mono tabular-nums text-white placeholder:text-zinc-600"
              />
            </div>

            <div className="grid grid-cols-5 gap-2">
              {['20', '50', '100', '200', '500'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDepositAmount(preset)}
                  className={`min-h-[42px] rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer ${
                    depositAmount === preset
                      ? 'border-[#ef0000] bg-red-950/40 text-white'
                      : 'border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  ৳{preset}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="w-full min-h-[50px] rounded-2xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-base transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'পরবর্তী ধাপ (Next) →' : 'Next →'}
            </button>
          </form>
        )}

        {/* STEP 2: SELECT NAGAD OR BKASH */}
        {depositStep === 2 && (
          <div className="space-y-4">
            <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
              <span className="text-sm text-zinc-400">
                {lang === 'bn' ? 'ডিপোজিট অ্যামাউন্ট' : 'Deposit Amount'}
              </span>
              <span className="font-display text-2xl font-bold text-emerald-400 font-mono tabular-nums">
                ৳ {depositAmount}
              </span>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-white">
                {lang === 'bn' ? 'কোন মাধ্যমে পেমেন্ট করবেন?' : 'Choose Payment Gateway'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['bKash', 'Nagad'] as const).map((m) => {
                  const selected = depositMethod === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDepositMethod(m)}
                      className={`p-4 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer min-h-[72px] ${
                        selected
                          ? 'bg-red-950/35 border-[#ef0000] shadow-[0_0_20px_rgba(239,0,0,0.2)]'
                          : 'bg-[#09090b] border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-display font-extrabold text-sm text-white shrink-0"
                          style={{backgroundColor: PAYMENT_NUMBERS[m].color}}
                        >
                          {m[0]}
                        </span>
                        <div>
                          <p className="font-display text-base font-bold text-white">{m}</p>
                          <p className="text-xs text-zinc-400">Send Money</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          selected ? 'border-[#ef0000] bg-[#ef0000]' : 'border-zinc-600'
                        }`}
                      >
                        {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'অটোমেটিক SMS ও সার্ভার যাচাইকরণের জন্য শুধু bKash ও Nagad সাপোর্ট করে।'
                    : 'Only bKash & Nagad are supported for SMS Forwarder & verified deposit requests.'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDepositStep2Next}
              className="w-full min-h-[50px] rounded-2xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-base transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'পরবর্তী ধাপ (Next) →' : 'Next →'}
            </button>
          </div>
        )}

        {/* STEP 3: COPY NUMBER & VERIFY TRX ID */}
        {depositStep === 3 && (
          <form onSubmit={handleDepositVerify} className="space-y-4">
            <div className="bg-[#09090b] border border-red-900/80 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  {gatewayInfo.type}
                </span>
                <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  Send ৳{depositAmount}
                </span>
              </div>

              <div className="bg-[#050507] border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-zinc-400">
                    {lang === 'bn' ? 'এই নাম্বারে Send Money করুন' : 'Send Money to this Number'}
                  </p>
                  <p className="font-mono text-xl font-bold text-white tracking-wider tabular-nums mt-0.5">
                    {gatewayInfo.number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onCopyText(gatewayInfo.number, `${depositMethod} Number`)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#ef0000] hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy</span>
                </button>
              </div>

              <ol className="text-xs text-zinc-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  {lang === 'bn'
                    ? `আপনার ${depositMethod} অ্যাপ থেকে উপরের নাম্বারে ৳${depositAmount} Send Money করুন।`
                    : `Open your ${depositMethod} app and Send Money ৳${depositAmount} to the number above.`}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'টাকা পাঠানোর পর পাওয়া Transaction ID (TrxID) নিচের বক্সে বসান।'
                    : 'Copy the Transaction ID (TrxID) from your SMS/app and paste it below.'}
                </li>
              </ol>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                {lang === 'bn' ? 'Transaction ID (TrxID) বসান *' : 'Enter Transaction ID (TrxID) *'}
              </label>
              <input
                type="text"
                required
                value={trxId}
                onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                placeholder="e.g. BK98X42K10"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#09090b] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono uppercase text-white placeholder:text-zinc-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                {lang === 'bn'
                  ? 'যে নাম্বার থেকে টাকা পাঠিয়েছেন (ঐচ্ছিক)'
                  : 'Sender Mobile Number (Optional)'}
              </label>
              <input
                type="tel"
                maxLength={11}
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#09090b] border border-zinc-800 focus:border-[#ef0000] focus:outline-none text-sm font-mono tabular-nums text-white placeholder:text-zinc-600"
              />
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#09090b] px-3.5 py-2.5 text-[11px] text-zinc-400 leading-relaxed">
              {lang === 'bn'
                ? 'সুরক্ষা নীতি: একই Transaction ID একাধিকবার ব্যবহার করা যাবে না। সার্ভার ও এডমিন ভেরিফিকেশনের পর টাকা যুক্ত হবে।'
                : 'Security note: Each Transaction ID can only be submitted once. Balance is updated after server/admin verification.'}
            </div>

            <button
              type="submit"
              disabled={depositLoading}
              className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black font-extrabold text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shadow-lg shadow-amber-500/20"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>
                {depositLoading
                  ? 'Submitting...'
                  : lang === 'bn'
                    ? 'পেমেন্ট রিকোয়েস্ট সাবমিট করুন'
                    : 'Submit Payment Request'}
              </span>
            </button>
          </form>
        )}
      </div>
    );
  }

  /* WITHDRAW SCREEN (Screenshots 25-15-523 & 25-18-063) */
  if (subScreen === 'withdraw') {
    return (
      <div className="pb-24 lg:pb-12 max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubScreen('overview')}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="font-display text-xl font-bold text-white">Withdraw</h2>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3.5 rounded-full border border-red-900/70 bg-[#0d0708] text-xs font-medium flex items-center gap-1.5 text-white cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#ef0000]" />
            <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>
        </div>

        {/* Available Winning Balance Card */}
        <div className="bg-[#09090b] border border-red-900/70 rounded-2xl p-6 text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-pink-950/50 border border-pink-700/40 flex items-center justify-center mx-auto">
            <Wallet className="w-5 h-5 text-pink-500" />
          </div>
          <p className="text-sm text-zinc-400">Available Winning Balance</p>
          <p className="font-display text-4xl font-bold text-white font-mono tabular-nums">
            <span className="text-pink-500 mr-1">৳</span>
            {user.winningBalance}
          </p>
        </div>

        {/* Daily Withdrawal Limit */}
        <div className="bg-[#06120b] border border-emerald-700/60 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-emerald-950 border border-emerald-700/50 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-white">Daily Withdrawal Limit</p>
                <p className="text-xs text-zinc-400">Per 24 hours</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-display text-lg font-bold text-emerald-400 font-mono tabular-nums">
                {remainingDailyWithdraw}/2
              </p>
              <p className="text-[11px] text-zinc-400">Remaining</p>
            </div>
          </div>
          <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{width: `${(remainingDailyWithdraw / 2) * 100}%`}}
            />
          </div>
        </div>

        {withdrawError && (
          <div className="rounded-xl bg-red-950/50 border border-red-600/70 p-3 text-xs text-red-200">
            {withdrawError}
          </div>
        )}

        <form onSubmit={handleWithdrawSubmit} className="space-y-4">
          {/* Select Payment Method */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-zinc-400" />
              <span>Select Payment Method</span>
            </p>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#09090b] border border-zinc-800">
              {(['bKash', 'Nagad', 'Rocket'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setWithdrawMethod(m)}
                  className={`min-h-[44px] rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    withdrawMethod === m
                      ? 'bg-[#f4125f] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Number */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-zinc-400" />
              <span>Withdrawal Details</span>
            </p>
            <label className="block text-xs text-zinc-400">Mobile Number</label>
            <div className="flex items-center gap-2">
              <span className="min-h-[48px] px-4 rounded-xl bg-[#09090b] border border-zinc-800 flex items-center font-mono font-bold text-white text-sm">
                +88
              </span>
              <input
                type="tel"
                required
                maxLength={11}
                value={withdrawPhone}
                onChange={(e) => setWithdrawPhone(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="01XXXXXXXXX"
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#09090b] border border-zinc-800 focus:border-[#f4125f] focus:outline-none text-sm font-mono tabular-nums text-white placeholder:text-zinc-600"
              />
            </div>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <label className="block text-xs text-zinc-400">৳ Amount to Withdraw</label>
            <input
              type="number"
              required
              min={100}
              max={user.winningBalance}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder={`Enter amount (Min: 100, Max: ${user.winningBalance})`}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#09090b] border border-zinc-800 focus:border-[#f4125f] focus:outline-none text-sm font-mono tabular-nums text-white placeholder:text-zinc-600"
            />

            <div className="grid grid-cols-5 gap-2 pt-1">
              {['100', '200', '500', '1000', '2000'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setWithdrawAmount(amt)}
                  className="min-h-[38px] rounded-full bg-[#09090b] border border-zinc-800 hover:border-pink-600 text-xs font-mono font-semibold text-zinc-300 cursor-pointer"
                >
                  ৳{amt}
                </button>
              ))}
            </div>
          </div>

          {/* Warning Box */}
          <div className="bg-amber-950/20 border border-amber-700/50 rounded-2xl p-3.5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-300 space-y-0.5">
              <p className="font-bold uppercase tracking-wide">MINIMUM WITHDRAW AMOUNT 100.</p>
              <p className="text-zinc-300">Your request will be reviewed by admin.</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={withdrawLoading || remainingDailyWithdraw <= 0}
            className="w-full min-h-[50px] rounded-2xl bg-[#f4125f] hover:bg-pink-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            <span>{withdrawLoading ? 'Submitting...' : 'Submit Withdraw Request'}</span>
          </button>
        </form>
      </div>
    );
  }

  /* TRANSFER BALANCE SCREEN */
  if (subScreen === 'transfer') {
    return (
      <div className="pb-24 lg:pb-12 max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubScreen('overview')}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-xl font-bold text-white">Transfer Balance</h2>
        </div>

        <div className="bg-[#09090b] border border-violet-800/60 rounded-2xl p-5 space-y-4">
          <p className="text-sm text-zinc-300">
            Transfer your <span className="text-emerald-400 font-semibold">Winning Cash</span> into
            your <span className="text-white font-semibold">Deposited Balance</span> to join more
            tournaments instantly.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#0e0e12] rounded-xl p-3">
              <p className="text-xs text-zinc-400">Winning Balance</p>
              <p className="font-mono text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                ৳ {user.winningBalance}
              </p>
            </div>
            <div className="bg-[#0e0e12] rounded-xl p-3">
              <p className="text-xs text-zinc-400">Deposited Balance</p>
              <p className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                ৳ {user.walletBalance}
              </p>
            </div>
          </div>

          {transferError && (
            <div className="rounded-xl bg-red-950/50 border border-red-600/70 p-3 text-xs text-red-200">
              {transferError}
            </div>
          )}

          <form onSubmit={handleTransferSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Amount to Transfer (Min: ৳10)
              </label>
              <input
                type="number"
                required
                min={10}
                max={user.winningBalance}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#050507] border border-zinc-800 focus:border-violet-500 focus:outline-none text-sm font-mono tabular-nums text-white"
              />
            </div>
            <button
              type="submit"
              disabled={transferLoading}
              className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {transferLoading ? 'Transferring...' : 'Transfer to Deposited Wallet'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  /* TRANSACTION HISTORY SCREEN */
  if (subScreen === 'history') {
    return (
      <div className="pb-24 lg:pb-12 max-w-2xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubScreen('overview')}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-xl font-bold text-white">Transaction History</h2>
        </div>

        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl divide-y divide-zinc-900">
          {transactions.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">No transactions recorded yet.</p>
          ) : (
            transactions.map((tx) => {
              const isCredit =
                tx.type === 'deposit' || tx.type === 'winning' || tx.type === 'refund';
              return (
                <div key={tx.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{tx.note}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {new Date(tx.createdAt).toLocaleString()} · {tx.status}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                      isCredit
                        ? 'text-emerald-400'
                        : tx.type === 'transfer'
                          ? 'text-violet-400'
                          : 'text-[#ef0000]'
                    }`}
                  >
                    {isCredit ? '+' : tx.type === 'transfer' ? '⇄ ' : '-'}৳{tx.amount}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  /* HOW-TO GUIDES */
  if (subScreen === 'guide-add' || subScreen === 'guide-withdraw') {
    const isAdd = subScreen === 'guide-add';
    const addVideoUrl = adminSettings?.videos?.addMoneyUrl;
    return (
      <div className="pb-24 lg:pb-12 max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubScreen('overview')}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-xl font-bold text-white">
            {isAdd ? 'How to Add Money?' : 'How to Withdraw?'}
          </h2>
        </div>

        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-5 space-y-3 text-sm text-zinc-200 leading-relaxed">
          {isAdd ? (
            <>
              <p>১. ওয়ালেটের নীল &quot;Add Money&quot; বাটনে ক্লিক করুন।</p>
              <p>২. কত টাকা ডিপোজিট করতে চান (১০ থেকে ১০০০ টাকা) তা লিখে Next চাপুন।</p>
              <p>৩. এরপর bKash বা Nagad সিলেক্ট করে Next দিন।</p>
              <p>৪. প্রদর্শিত নাম্বার কপি করে আপনার অ্যাপ থেকে Send Money করুন।</p>
              <p>৫. পাওয়া Transaction ID (TrxID) বক্সে বসিয়ে Verify ক্লিক করলেই ব্যালেন্স যুক্ত হবে!</p>
            </>
          ) : (
            <>
              <p>১. ম্যাচ জিতে আপনার Winning Balance কমপক্ষে ১০০ টাকা হতে হবে।</p>
              <p>২. সবুজ &quot;Withdraw&quot; বাটনে ক্লিক করে bKash, Nagad বা Rocket সিলেক্ট করুন।</p>
              <p>৩. আপনার ১১ ডিজিটের মোবাইল নাম্বার এবং উইথড্র অ্যামাউন্ট লিখে সাবমিট করুন।</p>
              <p>৪. এডমিন রিভিউয়ের পর ৩০ মিনিটের মধ্যে আপনার নাম্বারে টাকা পৌঁছে যাবে।</p>
            </>
          )}
        </div>

        {isAdd && (
          <button
            type="button"
            onClick={() => onWatchVideo('How to add money', addVideoUrl || '')}
            className="w-full min-h-[48px] rounded-2xl bg-[#ef0000] hover:bg-red-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Watch Video Tutorial</span>
          </button>
        )}
      </div>
    );
  }

  /* WALLET OVERVIEW (Screenshots 25-01-437 & 25-08-276) */
  return (
    <div className="pb-24 lg:pb-12 max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Profile"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onToggleLang}
          className="min-h-[40px] px-3.5 rounded-full border border-red-900/70 bg-[#0d0708] text-xs font-medium flex items-center gap-1.5 text-white cursor-pointer"
        >
          <Languages className="w-3.5 h-3.5 text-[#ef0000]" />
          <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
        </button>
      </div>

      {/* Crimson Hero Wallet Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#ef0000] via-[#d10000] to-[#9b0000] p-6 shadow-[0_12px_36px_rgba(239,0,0,0.3)] space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-white font-display font-bold tracking-wide text-sm">
            <Wallet className="w-4 h-4 text-amber-300" />
            <span>T A TOUR</span>
          </div>
          <span className="font-display text-sm font-bold tracking-widest text-amber-300 uppercase">
            WALLET
          </span>
        </div>

        <div>
          <p className="text-xs text-red-100/90">Available Balance</p>
          <p className="font-display text-4xl font-extrabold text-white font-mono tabular-nums mt-1">
            ৳ {totalBalance}
          </p>
        </div>
      </div>

      {/* Deposited & Winning Split Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-center space-y-1.5">
          <Wallet className="w-6 h-6 text-amber-400 mx-auto" />
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">Deposited</p>
          <p className="font-display text-2xl font-bold text-white font-mono tabular-nums">
            ৳ {user.walletBalance}
          </p>
        </div>
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-center space-y-1.5">
          <Trophy className="w-6 h-6 text-amber-400 mx-auto" />
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">Winning</p>
          <p className="font-display text-2xl font-bold text-white font-mono tabular-nums">
            ৳ {user.winningBalance}
          </p>
        </div>
      </div>

      {/* Action Buttons: Add Money (Blue), Withdraw (Green), Transfer Balance (Purple) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={resetAddMoney}
          className="min-h-[84px] rounded-2xl bg-[#1046ff] hover:bg-blue-500 text-white font-bold text-sm flex flex-col items-center justify-center gap-1.5 shadow-lg shadow-blue-600/20 transition-colors cursor-pointer"
        >
          <Plus className="w-6 h-6" />
          <span>Add Money</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setWithdrawError(null);
            setSubScreen('withdraw');
          }}
          className="min-h-[84px] rounded-2xl bg-[#45c400] hover:bg-green-500 text-white font-bold text-sm flex flex-col items-center justify-center gap-1.5 shadow-lg shadow-green-600/20 transition-colors cursor-pointer"
        >
          <ArrowUpRight className="w-6 h-6" />
          <span>Withdraw</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          setTransferError(null);
          setSubScreen('transfer');
        }}
        className="w-full min-h-[76px] rounded-2xl bg-[#5c08eb] hover:bg-violet-600 text-white font-bold text-sm flex flex-col items-center justify-center gap-1.5 shadow-lg shadow-violet-700/20 transition-colors cursor-pointer"
      >
        <ArrowLeftRight className="w-5 h-5" />
        <span>Transfer Balance</span>
      </button>

      {/* Payment Requests Live Status Section */}
      <div className="bg-[#09090b] border border-amber-500/30 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              {lang === 'bn' ? 'পেমেন্ট রিকোয়েস্ট স্ট্যাটাস' : 'Payment Requests Status'}
            </p>
          </div>
          <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
            {paymentRequests.length} total
          </span>
        </div>

        {paymentRequests.length === 0 ? (
          <div className="p-5 text-center space-y-1">
            <p className="text-xs text-zinc-400">
              {lang === 'bn'
                ? 'এখনো কোনো bKash বা Nagad পেমেন্ট রিকোয়েস্ট পাঠানো হয়নি।'
                : 'No bKash or Nagad payment requests submitted yet.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-900">
            {paymentRequests.slice(0, 6).map((req) => {
              const badgeCls =
                req.status === 'Verified'
                  ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                  : req.status === 'Rejected'
                    ? 'bg-red-950/60 border-red-700/60 text-red-300'
                    : 'bg-amber-950/60 border-amber-600/60 text-amber-300';
              const StatusIcon =
                req.status === 'Verified'
                  ? CheckCircle2
                  : req.status === 'Rejected'
                    ? XCircle
                    : Clock;
              return (
                <div key={req.id} className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white shrink-0"
                        style={{backgroundColor: PAYMENT_NUMBERS[req.method].color}}
                      >
                        {req.method}
                      </span>
                      <span className="font-mono text-xs font-bold text-white truncate">
                        {req.trxId}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                        ৳{req.amount}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 ${badgeCls}`}
                      >
                        <StatusIcon className="w-3 h-3" />
                        <span>{req.status}</span>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>{new Date(req.createdAt).toLocaleString()}</span>
                    {req.smsMatched && (
                      <span className="text-emerald-400 font-medium">SMS Matched</span>
                    )}
                  </div>
                  {req.reviewNote && (
                    <p className="text-[11px] text-zinc-400 bg-[#050507] border border-zinc-800/80 rounded-lg px-2.5 py-1.5">
                      {req.reviewNote}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Menu Rows */}
      <div className="space-y-3 pt-1">
        <button
          type="button"
          onClick={() => setSubScreen('history')}
          className="w-full bg-[#09090b] border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-[#ef0000] shrink-0">
              <ListOrdered className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-white">Transaction History</p>
              <p className="text-xs text-zinc-400">View all your transactions</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-zinc-500" />
        </button>

        <button
          type="button"
          onClick={() => setSubScreen('guide-add')}
          className="w-full bg-[#09090b] border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-sky-400 shrink-0">
              <HelpCircle className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-white">How to add money?</p>
              <p className="text-xs text-zinc-400">Learn how to deposit money to your wallet</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-zinc-500" />
        </button>

        <button
          type="button"
          onClick={onOpenTutorial}
          className="w-full bg-[#09090b] border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-amber-400 shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-white">How to join a match?</p>
              <p className="text-xs text-zinc-400">Learn how to join ongoing matches</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-zinc-500" />
        </button>

        <button
          type="button"
          onClick={() =>
            onWatchVideo('How to collect Room ID', adminSettings?.videos?.roomIdUrl || '')
          }
          className="w-full bg-[#09090b] border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-[#ef0000] shrink-0">
              <Play className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-white">How to collect Room ID</p>
              <p className="text-xs text-zinc-400">Watch video guide for Room ID &amp; Password</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setSubScreen('guide-withdraw')}
          className="w-full bg-[#09090b] border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-emerald-400 shrink-0">
              <DoorOpen className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-white">How to withdraw?</p>
              <p className="text-xs text-zinc-400">Learn how to withdraw your winnings</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-zinc-500" />
        </button>
      </div>
    </div>
  );
}
