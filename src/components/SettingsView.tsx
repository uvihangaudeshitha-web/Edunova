import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Globe,
  Palette,
  Settings as SettingsIcon,
  User,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  createOrUpdateUserAccount,
  updateInstituteSettings,
} from '../services/firestoreService';
import type {
  AccentColor,
  AppLanguage,
  InstituteSettings,
  ThemeMode,
  UserAccount,
} from '../types/edunova';

interface SettingsViewProps {
  language: AppLanguage;
  theme: ThemeMode;
  accentColor: AccentColor;
  currentUser: UserAccount;
  instituteSettings: InstituteSettings;
  onChangeLanguage: (lang: AppLanguage) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeAccent: (accent: AccentColor) => void;
  onUpdateLocalUser: (user: UserAccount) => void;
  onUpdateLocalSettings: (settings: InstituteSettings) => void;
  backupPayload: Record<string, unknown>;
}

const ACCENT_OPTIONS: { id: AccentColor; swatch: string; label: string }[] = [
  { id: 'navy', swatch: '#1e3a8a', label: 'Navy' },
  { id: 'cobalt', swatch: '#0284c7', label: 'Cobalt' },
  { id: 'emerald', swatch: '#059669', label: 'Emerald' },
  { id: 'indigo', swatch: '#4338ca', label: 'Indigo' },
  { id: 'amber', swatch: '#b45309', label: 'Amber' },
];

export function SettingsView({
  language,
  theme,
  accentColor,
  currentUser,
  instituteSettings,
  onChangeLanguage,
  onChangeTheme,
  onChangeAccent,
  onUpdateLocalUser,
  onUpdateLocalSettings,
  backupPayload,
}: SettingsViewProps) {
  const t = getTranslations(language);
  const isAdmin = currentUser.role === 'admin';

  // Profile fields
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [phone, setPhone] = useState(currentUser.phone);
  const [email, setEmail] = useState(currentUser.email || '');
  const [grade, setGrade] = useState(currentUser.grade || 11);

  // Institute fields
  const [appName, setAppName] = useState(instituteSettings.appName || 'EDUNOVA');
  const [tagline, setTagline] = useState(instituteSettings.tagline || '');
  const [academicYear, setAcademicYear] = useState(instituteSettings.academicYear || '2026');

  const [savedNotice, setSavedNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSavedNotice('');
    try {
      const next: UserAccount = {
        ...currentUser,
        fullName: fullName.trim() || currentUser.fullName,
        phone: phone.trim() || currentUser.phone,
        email: email.trim(),
        grade: currentUser.role === 'student' ? grade : currentUser.grade || 0,
        language,
        theme,
        accentColor,
      };
      await createOrUpdateUserAccount(currentUser.uid, next, false);
      onUpdateLocalUser(next);
      setSavedNotice(t.savedSuccess);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInstitute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setBusy(true);
    setSavedNotice('');
    try {
      const next: InstituteSettings = {
        ...instituteSettings,
        appName: appName.trim() || 'EDUNOVA',
        tagline: tagline.trim(),
        academicYear: academicYear.trim() || '2026',
        accentColor,
        defaultLanguage: language,
        updatedBy: currentUser.uid,
      };
      await updateInstituteSettings(currentUser.uid, next);
      onUpdateLocalSettings(next);
      setSavedNotice(t.savedSuccess);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(instituteSettings.appName || 'edunova').toLowerCase()}-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <SettingsIcon className="w-5 h-5 accent-text" />
          <span>{t.navSettings}</span>
        </h1>
        {savedNotice && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedNotice}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Profile Settings */}
        <form onSubmit={handleSaveProfile} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <User className="w-4 h-4 accent-text" />
            <span>{t.profileSettings}</span>
          </h2>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.fullNameLabel}</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.phoneLabel}</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.recoveryEmailLabel}</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            {currentUser.role === 'student' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t.gradeLabel}</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                    <option key={g} value={g}>
                      {t.gradePrefix} {g}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="accent-btn px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            {busy ? t.loading : t.save}
          </button>
        </form>

        {/* Language & Theme Customization */}
        <div className="glass-panel rounded-2xl p-5 space-y-5">
          <div className="space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Globe className="w-4 h-4 accent-text" />
              <span>{t.languageSettings}</span>
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeLanguage('si')}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer border ${
                  language === 'si'
                    ? 'accent-btn border-transparent'
                    : 'bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                සිංහල (Sinhala)
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer border ${
                  language === 'en'
                    ? 'accent-btn border-transparent'
                    : 'bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Palette className="w-4 h-4 accent-text" />
              <span>{t.themeCustomization}</span>
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer border ${
                  theme === 'light'
                    ? 'accent-btn border-transparent'
                    : 'bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                {t.lightMode}
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer border ${
                  theme === 'dark'
                    ? 'accent-btn border-transparent'
                    : 'bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                {t.darkMode}
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-semibold">{t.accentColorLabel}</p>
              <div className="flex flex-wrap gap-2">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAccent(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                      accentColor === opt.id
                        ? 'border-slate-900 dark:border-white bg-white dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Institute Branding & Backup (Admin Only) */}
        {isAdmin && (
          <>
            <form onSubmit={handleSaveInstitute} className="glass-panel rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold">{t.instituteBranding}</h2>
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">{t.appNameLabel}</label>
                  <input
                    type="text"
                    required
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">{t.taglineLabel}</label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">{t.academicYearLabel}</label>
                  <input
                    type="text"
                    required
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="accent-btn px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {busy ? t.loading : t.save}
              </button>
            </form>

            <div className="glass-panel rounded-2xl p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Database className="w-4 h-4 accent-text" />
                  <span>{t.dataBackupTitle}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {instituteSettings.appName} · {instituteSettings.academicYear}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="accent-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer w-fit"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadBackupBtn}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
