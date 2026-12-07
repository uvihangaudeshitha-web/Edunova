import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLanguage, NavSection, ThemeMode, UserAccount } from '../types/edunova';

interface NavigationShellProps {
  instituteName: string;
  user: UserAccount;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  unreadNotificationsCount: number;
  language: AppLanguage;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function NavigationShell({
  instituteName,
  user,
  activeSection,
  onSelectSection,
  unreadNotificationsCount,
  language,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onSignOut,
  children,
}: NavigationShellProps) {
  const t = getTranslations(language);
  const [menuOpen, setMenuOpen] = useState(false);

  const primaryTabs: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    user.role === 'admin'
      ? [
          { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
          { id: 'classes', label: t.navClasses, icon: BookOpen },
          { id: 'attendance', label: t.navAttendance, icon: CalendarCheck },
          { id: 'financials', label: t.navFinancials, icon: CreditCard },
        ]
      : user.role === 'teacher'
      ? [
          { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
          { id: 'classes', label: t.navClasses, icon: BookOpen },
          { id: 'attendance', label: t.navAttendance, icon: CalendarCheck },
          { id: 'exams', label: t.navExams, icon: GraduationCap },
        ]
      : [
          { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
          { id: 'classes', label: t.navClasses, icon: BookOpen },
          { id: 'attendance', label: t.navAttendance, icon: CalendarCheck },
          { id: 'ai_assistant', label: t.navAi, icon: Bot },
        ];

  const allMenuItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: ('admin' | 'teacher' | 'student')[];
  }[] = [
    { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard, roles: ['admin', 'teacher', 'student'] },
    { id: 'classes', label: t.navClasses, icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
    { id: 'attendance', label: t.navAttendance, icon: CalendarCheck, roles: ['admin', 'teacher', 'student'] },
    { id: 'exams', label: t.navExams, icon: GraduationCap, roles: ['admin', 'teacher', 'student'] },
    { id: 'assignments', label: t.navAssignments, icon: ClipboardList, roles: ['admin', 'teacher', 'student'] },
    { id: 'financials', label: t.navFinancials, icon: CreditCard, roles: ['admin', 'student'] },
    { id: 'users', label: t.navUsers, icon: Users, roles: ['admin', 'teacher'] },
    { id: 'analytics', label: t.navAnalytics, icon: BarChart3, roles: ['admin', 'teacher'] },
    { id: 'ai_assistant', label: t.navAi, icon: Bot, roles: ['admin', 'teacher', 'student'] },
    { id: 'notifications', label: t.navNotifications, icon: Bell, roles: ['admin', 'teacher', 'student'] },
    { id: 'settings', label: t.navSettings, icon: Settings, roles: ['admin', 'teacher', 'student'] },
  ];

  const permittedMenu = allMenuItems.filter((item) => item.roles.includes(user.role));

  const roleLabel =
    user.role === 'admin'
      ? t.roleAdmin
      : user.role === 'teacher'
      ? t.roleTeacher
      : t.roleStudent;

  const activeLabel = permittedMenu.find((m) => m.id === activeSection)?.label || t.navDashboard;

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f7fb] dark:bg-[#06101f] text-slate-900 dark:text-slate-100 pb-24">
      {/* Compact Top Header (3-zone contract) */}
      <header className="no-print sticky top-0 z-30 glass-panel border-x-0 border-t-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => onSelectSection('dashboard')}
            className="text-lg font-bold tracking-tight text-[#0b1f3a] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {instituteName}
          </button>

          {/* Zone 2: Clean Breadcrumb / Section Title */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
            <span>{roleLabel}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeLabel}
            </span>
          </div>

          {/* Zone 3: Quick Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectSection('notifications')}
              aria-label={t.navNotifications}
              className="relative p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono-tabular flex items-center justify-center">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectSection('ai_assistant')}
              className="accent-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{t.navAi}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Compact Expandable Menu Sheet */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="no-print fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="no-print fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-3xl glass-panel p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-700/70 pb-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{user.fullName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {roleLabel} · {user.phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={t.closeMenu}
                  className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {permittedMenu.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        setMenuOpen(false);
                      }}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                        isActive
                          ? 'accent-btn'
                          : 'bg-white/70 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleLanguage}
                    className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{language === 'si' ? 'English' : 'සිංහල'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    <span>{theme === 'dark' ? t.lightMode : t.darkMode}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-500/20 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.signOut}</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Hybrid Floating Liquid Glass Bottom Navigation Bar */}
      <nav
        aria-label="Primary Navigation"
        className="no-print fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl glass-dock px-2 py-1.5 shadow-xl"
      >
        <div className="grid grid-cols-5 gap-1 items-center">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onSelectSection(tab.id);
                  setMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors cursor-pointer min-h-[44px] ${
                  active
                    ? 'bg-white text-[#0b1f3a]'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-semibold mt-0.5 max-w-full truncate whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors cursor-pointer min-h-[44px] ${
              menuOpen
                ? 'bg-white text-[#0b1f3a]'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Menu className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold mt-0.5 max-w-full truncate whitespace-nowrap">
              {t.moreMenu}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
