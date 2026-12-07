import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Bot,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Lock,
  Moon,
  Phone,
  QrCode,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import {
  auth,
  FIREBASE_PROJECT_ID,
  googleProvider,
  normalizePhone,
  phoneToAuthEmail,
} from '../lib/firebase';
import { getTranslations } from '../i18n/translations';
import {
  createOrUpdateUserAccount,
  joinClassByCode,
  submitRecoveryRequest,
} from '../services/firestoreService';
import type { AppLanguage, ThemeMode, UserAccount } from '../types/edunova';

interface AuthPortalProps {
  instituteName: string;
  language: AppLanguage;
  theme: ThemeMode;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleTheme: () => void;
  pendingOnboardingUser: { uid: string; email?: string | null; displayName?: string | null } | null;
  onOnboardingComplete: (account: UserAccount) => void;
}

export function AuthPortal({
  instituteName,
  language,
  theme,
  onChangeLanguage,
  onToggleTheme,
  pendingOnboardingUser,
  onOnboardingComplete,
}: AuthPortalProps) {
  const t = getTranslations(language);
  const isSi = language === 'si';

  const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(pendingOnboardingUser?.displayName || '');
  const [recoveryEmail, setRecoveryEmail] = useState(pendingOnboardingUser?.email || '');
  const [grade, setGrade] = useState<number>(11);
  const [regCode, setRegCode] = useState('');
  const [recoveryNote, setRecoveryNote] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);

  const [activeShowcase, setActiveShowcase] = useState<'admin' | 'qr' | 'exams' | 'finance'>('admin');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [studioImgFailed, setStudioImgFailed] = useState(false);

  const handleAuthError = (err: unknown) => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setEmailProviderDisabled(true);
      setErrorMsg(t.emailAuthDisabledDesc);
    } else if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      setErrorMsg(t.errInvalidCredentials);
    } else if (code === 'auth/email-already-in-use') {
      setErrorMsg(t.errAccountExists);
    } else if (code === 'auth/network-request-failed') {
      setErrorMsg(t.errNetwork);
    } else if (code === 'auth/popup-closed-by-user') {
      setErrorMsg('');
    } else {
      setErrorMsg(err instanceof Error ? err.message : t.errGeneric);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setEmailProviderDisabled(false);

    const norm = normalizePhone(phone);
    if (norm.length < 9 || norm.length > 12) {
      setErrorMsg(t.errInvalidPhone);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t.errWeakPassword);
      return;
    }

    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, phoneToAuthEmail(norm), password);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setEmailProviderDisabled(false);

    const norm = normalizePhone(phone);
    if (fullName.trim().length < 2) {
      setErrorMsg(t.errInvalidName);
      return;
    }
    if (norm.length < 9 || norm.length > 12) {
      setErrorMsg(t.errInvalidPhone);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t.errWeakPassword);
      return;
    }

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, phoneToAuthEmail(norm), password);
      const account: Omit<UserAccount, 'createdAt' | 'updatedAt'> = {
        uid: cred.user.uid,
        fullName: fullName.trim(),
        phone: norm,
        email: recoveryEmail.trim(),
        role: 'student',
        grade,
        language,
        theme,
        accentColor: 'navy',
        status: 'active',
      };
      await createOrUpdateUserAccount(cred.user.uid, account, true);
      if (regCode.trim().length >= 4) {
        await joinClassByCode(regCode.trim(), {
          uid: cred.user.uid,
          fullName: account.fullName,
          phone: norm,
        });
      }
    } catch (err) {
      handleAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const norm = normalizePhone(phone);
    if (norm.length < 9 || norm.length > 12) {
      setErrorMsg(t.errInvalidPhone);
      return;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg(t.errInvalidName);
      return;
    }

    setBusy(true);
    try {
      await submitRecoveryRequest(norm, fullName.trim(), recoveryNote.trim());
      if (recoveryEmail.trim().includes('@')) {
        try {
          await sendPasswordResetEmail(auth, recoveryEmail.trim());
        } catch {
          // Optional email reset
        }
      }
      setSuccessMsg(t.recoverySuccessMsg);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleOnboardingSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOnboardingUser) return;
    setErrorMsg('');

    const norm = normalizePhone(phone);
    if (fullName.trim().length < 2) {
      setErrorMsg(t.errInvalidName);
      return;
    }
    if (norm.length < 9 || norm.length > 12) {
      setErrorMsg(t.errInvalidPhone);
      return;
    }

    setBusy(true);
    try {
      const isOwnerEmail =
        pendingOnboardingUser.email?.toLowerCase() === 'u.vihangaudeshitha@gmail.com';
      const account: Omit<UserAccount, 'createdAt' | 'updatedAt'> = {
        uid: pendingOnboardingUser.uid,
        fullName: fullName.trim(),
        phone: norm,
        email: pendingOnboardingUser.email || recoveryEmail.trim(),
        role: isOwnerEmail ? 'admin' : 'student',
        grade: isOwnerEmail ? 0 : grade,
        language,
        theme,
        accentColor: 'navy',
        status: 'active',
      };
      await createOrUpdateUserAccount(pendingOnboardingUser.uid, account, true);
      if (!isOwnerEmail && regCode.trim().length >= 4) {
        await joinClassByCode(regCode.trim(), {
          uid: pendingOnboardingUser.uid,
          fullName: account.fullName,
          phone: norm,
        });
      }
      onOnboardingComplete(account as UserAccount);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const scrollToPortal = (nextMode?: 'login' | 'register') => {
    if (nextMode) setMode(nextMode);
    document.getElementById('portal-access')?.scrollIntoView({ behavior: 'smooth' });
  };

  const showcaseItems = [
    {
      id: 'admin' as const,
      index: '01',
      title: isSi ? 'ආයතන පාලන මධ්‍යස්ථානය' : 'Super Admin Control Center',
      summary: isSi
        ? '1 - 13 ශ්‍රේණි, ගුරුවරුන්, පන්ති කාලසටහන්, ලියාපදිංචි කේත සහ දෛනික පැමිණීම තනි විධාන පුවරුවකින් මෙහෙයවන්න.'
        : 'Manage Grades 1–13, teacher assignments, class capacities, registration codes, and live attendance from one command view.',
      highlights: isSi
        ? ['පන්ති ලියාපදිංචි කේත ජනනය', 'ගුරු හා ශිෂ්‍ය භූමිකා පාලනය', 'සජීවී ආදායම් හා හිඟ ගෙවීම්']
        : ['Instant class registration codes', 'Role-scoped teacher & student access', 'Real-time enrollment & revenue logs'],
    },
    {
      id: 'qr' as const,
      index: '02',
      title: isSi ? 'ස්මාර්ට් QR කේත පැමිණීම' : 'Expiring QR Code Attendance',
      summary: isSi
        ? 'සෑම පන්ති සැසියකටම කල් ඉකුත් වන QR කේතයක් සාදන්න. සිසුන් කැමරාවෙන් ස්කෑන් කළ සැණින් ද්විත්ව පැමිණීම් වැළැක්වේ.'
        : 'Generate timed QR sessions for every lecture. Students scan with their camera while duplicate entries and expired tokens are blocked.',
      highlights: isSi
        ? ['ද්විත්ව පැමිණීම් ස්වයංක්‍රීයව වළක්වයි', 'අතින් සලකුණු කිරීමේ විකල්පය', 'දෛනික, සතිපතා හා මාසික වාර්තා']
        : ['Duplicate check-in protection', 'Teacher verification & manual fallback', 'Daily, weekly & monthly reports'],
    },
    {
      id: 'exams' as const,
      index: '03',
      title: isSi ? 'විභාග, ලකුණු හා ස්ථාන ගණනය' : 'Exams & Automated Rankings',
      summary: isSi
        ? 'බහු-විෂය විභාග සකසා ලකුණු ඇතුළත් කළ පසු මුළු ලකුණු, ප්‍රතිශතය සහ පන්ති ස්ථාන ස්වයංක්‍රීයව ගණනය වේ.'
        : 'Create multi-subject examinations, enter marks in a structured grid, and automatically compute totals, percentages, and class ranks.',
      highlights: isSi
        ? ['ශිෂ්‍ය ප්‍රගති වාර්තා කාඩ්පත්', 'PDF සහ Excel (.xlsx) බාගත කිරීම', 'පන්ති සාමාර්ථ ප්‍රස්තාර']
        : ['Individual student report cards', 'Sinhala-safe PDF & Excel export', 'Class performance distribution charts'],
    },
    {
      id: 'finance' as const,
      index: '04',
      title: isSi ? 'මුදල් හා බැංකු හුවමාරු ලේජරය' : 'Offline Cash & Bank Ledger',
      summary: isSi
        ? 'මාර්ගගත ගෙවීම්වලින් තොරව අත්පිට මුදල් සහ බැංකු හුවමාරු ගෙවීම් ආරක්ෂිතව සටහන් කර මුද්‍රිත රිසිට්පත් නිකුත් කරන්න.'
        : 'Record cash and bank transfer tuition fees cleanly with instant printable receipts, monthly income reports, and balance tracking.',
      highlights: isSi
        ? ['අත්පිට මුදල් හා බැංකු යොමු අංක', 'මුද්‍රණය කළ හැකි රිසිට්පත්', 'මාසික හිඟ ගාස්තු ලැයිස්තුව']
        : ['Cash & bank transfer reference tracking', 'Printable institutional receipts', 'Automated monthly outstanding balances'],
    },
  ];

  const currentShowcase = showcaseItems.find((s) => s.id === activeShowcase) || showcaseItems[0];

  return (
    <div className="min-h-screen w-full bg-[#f5f7fb] dark:bg-[#06101f] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Three-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 glass-panel border-x-0 border-t-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Clean Brand Wordmark */}
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-[#0b1f3a] dark:text-white whitespace-nowrap shrink-0"
          >
            {instituteName}
          </a>

          {/* Zone 2: Concise Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#capabilities" className="hover:text-[#0b1f3a] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {isSi ? 'හැකියාවන්' : 'Capabilities'}
            </a>
            <a href="#portals" className="hover:text-[#0b1f3a] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {isSi ? 'පද්ධති ද්වාර' : 'Portals'}
            </a>
            <a href="#ai-tutor" className="hover:text-[#0b1f3a] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navAi}
            </a>
            <a href="#portal-access" className="hover:text-[#0b1f3a] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.registerTab}
            </a>
          </nav>

          {/* Zone 3: Language / Theme + Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeLanguage(language === 'si' ? 'en' : 'si')}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'si' ? 'English' : 'සිංහල'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => scrollToPortal('login')}
              className="hidden sm:inline-flex accent-btn px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.loginTab}
            </button>
          </div>
        </div>
      </header>

      {/* Architectural Cinematic Hero + Integrated Liquid Glass Auth Portal */}
      <section
        id="top"
        className="relative w-full bg-[#071428] text-white overflow-hidden"
      >
        {!heroImgFailed ? (
          <img
            src="/src/assets/images/home_classroom_atrium_1796656221874.jpg"
            alt={instituteName}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#071428] via-[#0b1f3a] to-[#133460]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#06101f]/95 via-[#0b1f3a]/85 to-[#071428]/70" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left 7 Columns: Editorial Proposition */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-8 py-2">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-blue-200/90">
                <span>{instituteName}</span>
                <span aria-hidden="true">·</span>
                <span>{isSi ? '1 - 13 ශ්‍රේණි' : 'Grades 1 – 13'}</span>
                <span aria-hidden="true">·</span>
                <span>{isSi ? 'සිංහල සහ English' : 'Sinhala & English'}</span>
              </div>

              <h1 className="text-[clamp(2.15rem,4vw,3.5rem)] font-bold tracking-tight leading-[1.12] [text-wrap:balance] max-w-2xl">
                {t.authWelcomeTitle}
              </h1>

              <p className="text-base sm:text-lg text-slate-200/95 leading-relaxed max-w-xl">
                {t.authWelcomeSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <a
                  href="#portals"
                  className="px-5 py-3 rounded-xl bg-white text-[#0b1f3a] text-sm font-semibold inline-flex items-center gap-2 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <span>{isSi ? 'පද්ධති හැකියාවන් බලන්න' : 'Explore Capabilities'}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => scrollToPortal('register')}
                  className="px-5 py-3 rounded-xl bg-white/10 border border-white/25 text-white text-sm font-semibold hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t.createAccountBtn}
                </button>
              </div>
            </div>

            {/* Clean Typographic Proof Strip (No pill boxes) */}
            <div className="pt-6 border-t border-white/15 grid grid-cols-3 gap-4 max-w-xl">
              <div>
                <p className="text-xl sm:text-2xl font-bold font-mono-tabular">1 – 13</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isSi ? 'ශ්‍රේණි ආවරණය' : 'Academic Grades'}
                </p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold font-mono-tabular">QR</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isSi ? 'සජීවී පැමිණීම' : 'Timed Check-In'}
                </p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold font-mono-tabular">AI</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isSi ? 'ද්විභාෂා සහාය' : 'Sinhala & English'}
                </p>
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Liquid Glass Access Portal */}
          <div
            id="portal-access"
            className="lg:col-span-5 rounded-3xl bg-white/95 dark:bg-[#0d1d35]/90 text-slate-900 dark:text-slate-100 backdrop-blur-2xl border border-white/40 dark:border-white/15 p-6 sm:p-7 shadow-2xl flex flex-col justify-center"
          >
            {pendingOnboardingUser ? (
              <form onSubmit={handleOnboardingSave} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold">{t.onboardingTitle}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{t.onboardingSubtitle}</p>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.fullNameLabel}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.phoneLabel}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t.phonePlaceholder}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                {pendingOnboardingUser.email?.toLowerCase() !== 'u.vihangaudeshitha@gmail.com' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.gradeLabel}
                      </label>
                      <select
                        value={grade}
                        onChange={(e) => setGrade(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                      >
                        {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                          <option key={g} value={g}>
                            {t.gradePrefix} {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.classRegCodeLabel}
                      </label>
                      <input
                        type="text"
                        value={regCode}
                        onChange={(e) => setRegCode(e.target.value.toUpperCase())}
                        placeholder={t.classRegCodePlaceholder}
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular uppercase"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full accent-btn py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busy ? t.loading : t.completeProfileBtn}
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                {/* Segmented Mode Switch */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      mode === 'login'
                        ? 'bg-white dark:bg-slate-900 text-[#0b1f3a] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.loginTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      mode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-[#0b1f3a] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.registerTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('recover');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      mode === 'recover'
                        ? 'bg-white dark:bg-slate-900 text-[#0b1f3a] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.recoverTab}
                  </button>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                    {emailProviderDisabled && (
                      <div className="pl-6 text-[11px] opacity-90 space-y-1">
                        <p className="font-semibold">{t.emailAuthDisabledTitle}</p>
                        <p className="font-mono-tabular break-all">
                          console.firebase.google.com/project/{FIREBASE_PROJECT_ID}/authentication/providers
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {successMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {mode === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.phoneLabel}
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={t.phonePlaceholder}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.passwordLabel}
                        </label>
                        <button
                          type="button"
                          onClick={() => setMode('recover')}
                          className="text-xs accent-text hover:underline cursor-pointer"
                        >
                          {t.forgotPasswordLink}
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t.passwordPlaceholder}
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(!showPass)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full accent-btn py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {busy ? t.loading : t.signInBtn}
                    </button>
                  </form>
                )}

                {mode === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.fullNameLabel}
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={t.fullNamePlaceholder}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.phoneLabel}
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={t.phonePlaceholder}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.passwordLabel}
                        </label>
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t.passwordPlaceholder}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.gradeLabel}
                        </label>
                        <select
                          value={grade}
                          onChange={(e) => setGrade(Number(e.target.value))}
                          className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                        >
                          {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                            <option key={g} value={g}>
                              {t.gradePrefix} {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.classRegCodeLabel}
                        </label>
                        <input
                          type="text"
                          value={regCode}
                          onChange={(e) => setRegCode(e.target.value.toUpperCase())}
                          placeholder={t.classRegCodePlaceholder}
                          className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular uppercase"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.recoveryEmailLabel}
                      </label>
                      <input
                        type="email"
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        placeholder={t.recoveryEmailPlaceholder}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full accent-btn py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {busy ? t.loading : t.createAccountBtn}
                    </button>
                  </form>
                )}

                {mode === 'recover' && (
                  <form onSubmit={handleRecover} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.fullNameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t.fullNamePlaceholder}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.phoneLabel}
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={t.phonePlaceholder}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.recoveryNoteLabel}
                      </label>
                      <input
                        type="text"
                        value={recoveryNote}
                        onChange={(e) => setRecoveryNote(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full accent-btn py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{busy ? t.loading : t.submitRecoveryBtn}</span>
                    </button>
                  </form>
                )}

                <div className="relative flex py-1 items-center">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                  <span className="shrink mx-3 text-xs text-slate-400">/</span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#0b1f3a] dark:text-blue-400" />
                  <span>{t.continueGoogleBtn}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Platform Explorer (#portals) */}
      <section id="portals" className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-16 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold accent-text">
            {isSi ? 'ඒකාබද්ධ අධ්‍යාපන පද්ධතිය' : 'Unified Academic Architecture'}
          </p>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
            {isSi
              ? 'ආයතන හිමිකරුගේ සිට ශිෂ්‍යයා දක්වා සෑම කාර්යයක්ම නිවැරදිව'
              : 'Every institute workflow connected in real time'}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Selector List */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            {showcaseItems.map((item) => {
              const selected = item.id === activeShowcase;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveShowcase(item.id)}
                  className={`text-left rounded-2xl p-5 transition-all cursor-pointer border ${
                    selected
                      ? 'bg-[#0b1f3a] text-white border-[#0b1f3a] shadow-lg'
                      : 'glass-panel hover:bg-white/95 dark:hover:bg-slate-800/70 border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-bold">
                      {item.index}. {item.title}
                    </span>
                    <ArrowRight className={`w-4 h-4 shrink-0 ${selected ? 'opacity-100' : 'opacity-40'}`} />
                  </div>
                  <p
                    className={`text-xs mt-1.5 leading-relaxed ${
                      selected ? 'text-slate-200' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.summary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Interactive Stage Preview */}
          <div className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="space-y-4">
                <span className="text-xs font-mono-tabular font-semibold accent-text">
                  {currentShowcase.index} · {instituteName}
                </span>
                <h3 className="text-xl sm:text-2xl font-bold leading-snug">
                  {currentShowcase.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {currentShowcase.summary}
                </p>
                <ul className="space-y-2 pt-2">
                  {currentShowcase.highlights.map((h) => (
                    <li key={h} className="text-xs font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 aspect-[4/3] bg-[#0b1f3a]">
                {activeShowcase === 'qr' || activeShowcase === 'admin' ? (
                  !qrImgFailed ? (
                    <img
                      src="/src/assets/images/home_qr_checkin_1796656221336.jpg"
                      alt={currentShowcase.title}
                      referrerPolicy="no-referrer"
                      onError={() => setQrImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white">
                      <QrCode className="w-12 h-12 opacity-80" />
                    </div>
                  )
                ) : !studioImgFailed ? (
                  <img
                    src="/src/assets/images/home_analytics_studio_1796656224437.jpg"
                    alt={currentShowcase.title}
                    referrerPolicy="no-referrer"
                    onError={() => setStudioImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white">
                    <GraduationCap className="w-12 h-12 opacity-80" />
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>{t.roleAdmin}</span>
                <span aria-hidden="true">·</span>
                <span>{t.roleTeacher}</span>
                <span aria-hidden="true">·</span>
                <span>{t.roleStudent}</span>
              </div>
              <button
                type="button"
                onClick={() => scrollToPortal('login')}
                className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t.loginTab}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Asymmetric Bento Grid (#capabilities & #ai-tutor) */}
      <section id="capabilities" className="max-w-7xl mx-auto w-full px-4 sm:px-6 pb-16 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Marquee AI Bento Card (2 cols) */}
          <div
            id="ai-tutor"
            className="md:col-span-2 rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center"
          >
            <div className="sm:col-span-7 space-y-4">
              <div className="flex items-center gap-2 text-xs text-blue-200 font-semibold">
                <Bot className="w-4 h-4" />
                <span>{t.aiAssistantTitle}</span>
              </div>
              <h3 className="text-2xl font-bold leading-snug [text-wrap:balance]">
                {isSi
                  ? 'පරිපාලක, ගුරු සහ ශිෂ්‍ය භූමිකාවන් සඳහා වෙන්වූ AI බුද්ධි සහාය'
                  : 'Role-tailored AI guidance in Sinhala and English'}
              </h3>
              <p className="text-sm text-slate-200 leading-relaxed">
                {isSi
                  ? 'පරිපාලකයින්ට ආයතන විශ්ලේෂණ වාර්තා, ගුරුවරුන්ට පාඩම් සැලසුම් හා ප්‍රශ්න පත්‍ර, සහ සිසුන්ට පියවරෙන් පියවර පාඩම් පැහැදිලි කිරීම් ක්ෂණිකව ලබා දේ.'
                  : 'Admins generate executive institute reports, teachers craft lesson plans and quizzes, and students receive step-by-step explanations and revision schedules.'}
              </p>
            </div>
            <div className="sm:col-span-5 aspect-square rounded-2xl overflow-hidden border border-white/15 bg-[#071428]">
              <img
                src="/src/assets/images/edunova_emblem_visual_1795444167665.jpg"
                alt={t.aiAssistantTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Right Stacked Capabilities (1 col) */}
          <div className="glass-panel rounded-3xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold accent-text">
                  <CalendarCheck className="w-4 h-4" />
                  <span>{t.navAttendance}</span>
                </div>
                <p className="text-sm font-bold">
                  {isSi ? 'QR හා අතින් පැමිණීම' : 'Hybrid QR & Manual Check-In'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isSi
                    ? 'කාල සීමිත QR සැසි, ගුරු තහවුරු කිරීම් සහ දෛනික/මාසික වාර්තා.'
                    : 'Timed QR sessions, teacher verification, and automated daily/monthly summaries.'}
                </p>
              </div>

              <div className="border-t border-slate-200/70 dark:border-slate-800 pt-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold accent-text">
                  <CreditCard className="w-4 h-4" />
                  <span>{t.navFinancials}</span>
                </div>
                <p className="text-sm font-bold">
                  {isSi ? 'මුදල් හා බැංකු ගෙවීම් ලේජරය' : 'Cash & Bank Transfer Ledger'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isSi
                    ? 'මුද්‍රිත රිසිට්පත්, හිඟ ගාස්තු සහ මාසික ආදායම් PDF/Excel වාර්තා.'
                    : 'Printable receipts, outstanding balances, and PDF/Excel income exports.'}
                </p>
              </div>

              <div className="border-t border-slate-200/70 dark:border-slate-800 pt-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold accent-text">
                  <BookOpen className="w-4 h-4" />
                  <span>{t.navClasses}</span>
                </div>
                <p className="text-sm font-bold">
                  {isSi ? 'සතිපතා කාලසටහන් සහ පැවරුම්' : 'Timetables & Assignments'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isSi
                    ? 'අද්විතීය පන්ති කේත මගින් සිසුන් ස්වයංක්‍රීයව පන්තිවලට ඇතුළත් වේ.'
                    : 'Students join authorized classes securely with teacher-issued codes.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="mt-auto border-t border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-[#071428]/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-bold text-[#0b1f3a] dark:text-white">{instituteName}</span>
            <span aria-hidden="true">·</span>
            <span>{isSi ? 'විශිෂ්ට අධ්‍යාපන කළමනාකරණ වේදිකාව' : 'Education Management Platform'}</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onChangeLanguage(language === 'si' ? 'en' : 'si')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {language === 'si' ? 'Switch to English' : 'සිංහලට මාරු වන්න'}
            </button>
            <button
              type="button"
              onClick={() => scrollToPortal('login')}
              className="font-semibold accent-text hover:underline cursor-pointer"
            >
              {t.loginTab}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
