import React from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  KeyRound,
  Megaphone,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { AreaTrendChart, BarMetricChart } from './Charts';
import { resolveRecoveryRequest } from '../services/firestoreService';
import type {
  ActivityLog,
  Announcement,
  AppLanguage,
  AttendanceRecord,
  Enrollment,
  ManagedProfile,
  NavSection,
  NotificationItem,
  PasswordRecoveryRequest,
  PaymentRecord,
  TuitionClass,
} from '../types/edunova';

interface SuperAdminDashboardProps {
  language: AppLanguage;
  instituteName: string;
  currency: string;
  profiles: ManagedProfile[];
  classes: TuitionClass[];
  enrollments: Enrollment[];
  attendanceRecords: AttendanceRecord[];
  payments: PaymentRecord[];
  announcements: Announcement[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  recoveryRequests: PasswordRecoveryRequest[];
  onNavigate: (section: NavSection) => void;
}

export function SuperAdminDashboard({
  language,
  instituteName,
  currency,
  profiles,
  classes,
  enrollments,
  attendanceRecords,
  payments,
  announcements,
  notifications,
  activityLogs,
  recoveryRequests,
  onNavigate,
}: SuperAdminDashboardProps) {
  const t = getTranslations(language);

  const students = profiles.filter((p) => p.role === 'student');
  const teachers = profiles.filter((p) => p.role === 'teacher');
  const activeClassesList = classes.filter((c) => c.status === 'active');

  const today = new Date().toISOString().slice(0, 10);
  const todaysAttendance = attendanceRecords.filter((r) => r.date === today);
  const todaysPresent = todaysAttendance.filter(
    (r) => r.status === 'present' || r.status === 'late'
  ).length;
  const dailyAttendancePct =
    todaysAttendance.length > 0
      ? Math.round((todaysPresent / todaysAttendance.length) * 100)
      : 0;

  const currentMonth = today.slice(0, 7);
  const monthlyPayments = payments.filter((p) => p.billingMonth === currentMonth);
  const monthlyRevenue = monthlyPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

  // Outstanding balance: active enrollments monthlyFee - paid for current month
  const expectedMonthlyTotal = enrollments
    .filter((e) => e.status === 'active')
    .reduce((sum, e) => {
      const cls = classes.find((c) => c.id === e.classId);
      return sum + (cls?.monthlyFee || 0);
    }, 0);
  const outstandingAmount = Math.max(0, expectedMonthlyTotal - monthlyRevenue);

  // 7-day attendance trend chart data
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const iso = d.toISOString().slice(0, 10);
    const dayRecs = attendanceRecords.filter((r) => r.date === iso);
    const present = dayRecs.filter((r) => r.status === 'present' || r.status === 'late').length;
    const pct = dayRecs.length > 0 ? Math.round((present / dayRecs.length) * 100) : 0;
    return { label: iso.slice(5), value: pct };
  });

  // Top classes enrollment bar data
  const classCapacityBars = activeClassesList.slice(0, 5).map((c) => ({
    label: c.title,
    value: c.enrolledCount,
  }));

  const pendingRecoveries = recoveryRequests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Hero Command Header */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-blue-200">
            {instituteName} · {t.roleAdmin}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
            {t.adminCommandTitle}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('users')}
            className="px-4 py-2.5 rounded-xl bg-white text-[#0b1f3a] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{t.addStudentBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('classes')}
            className="px-4 py-2.5 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-semibold flex items-center gap-1.5 hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.createClassBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('financials')}
            className="px-4 py-2.5 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-semibold flex items-center gap-1.5 hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{t.recordPaymentBtn}</span>
          </button>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          {
            label: t.totalStudents,
            value: students.length.toLocaleString(),
            sub: `${enrollments.filter((e) => e.status === 'active').length} ${t.enrolledClasses}`,
            icon: GraduationCap,
            dest: 'users' as NavSection,
          },
          {
            label: t.totalTeachers,
            value: teachers.length.toLocaleString(),
            sub: t.active,
            icon: Users,
            dest: 'users' as NavSection,
          },
          {
            label: t.totalClasses,
            value: `${activeClassesList.length} / ${classes.length}`,
            sub: t.activeClasses,
            icon: BookOpen,
            dest: 'classes' as NavSection,
          },
          {
            label: t.dailyAttendance,
            value: `${dailyAttendancePct}%`,
            sub: `${todaysPresent} / ${todaysAttendance.length}`,
            icon: CalendarCheck,
            dest: 'attendance' as NavSection,
          },
          {
            label: t.monthlyRevenue,
            value: `${currency} ${monthlyRevenue.toLocaleString()}`,
            sub: currentMonth,
            icon: CreditCard,
            dest: 'financials' as NavSection,
          },
          {
            label: t.outstandingPayments,
            value: `${currency} ${outstandingAmount.toLocaleString()}`,
            sub: currentMonth,
            icon: ArrowUpRight,
            dest: 'financials' as NavSection,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.dest)}
              className="glass-panel rounded-2xl p-4 text-left hover:border-blue-500/40 transition-colors cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium truncate">{kpi.label}</span>
                <Icon className="w-4 h-4 shrink-0 accent-text" />
              </div>
              <div>
                <p className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-white truncate">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular truncate">
                  {kpi.sub}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold">{t.attendanceTrends}</h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer"
            >
              {t.navAnalytics}
            </button>
          </div>
          <AreaTrendChart data={last7Days} unit="%" height={190} />
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold">{t.enrolledStudentsCount}</h2>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer"
            >
              {t.navClasses}
            </button>
          </div>
          {classCapacityBars.length > 0 ? (
            <BarMetricChart data={classCapacityBars} />
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">{t.noData}</p>
          )}
        </div>
      </section>

      {/* Recent Activities, Notifications, Announcements & Recovery Requests */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Activities */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Activity className="w-4 h-4 accent-text" />
              <span>{t.recentActivities}</span>
            </h2>
          </div>
          {activityLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {activityLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {log.action}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {log.actorName} · {log.details || log.category}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Announcements & System Notifications */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Bell className="w-4 h-4 accent-text" />
              <span>{t.systemNotifications}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer flex items-center gap-1"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{t.publishAnnouncementBtn}</span>
            </button>
          </div>
          {announcements.length === 0 && notifications.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {announcements.slice(0, 5).map((ann) => (
                <div key={ann.id} className="py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {ann.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {ann.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Password Recovery Requests */}
        <div className="lg:col-span-3 glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <KeyRound className="w-4 h-4 accent-text" />
            <span>{t.recoveryRequestsTitle}</span>
          </h2>
          {pendingRecoveries.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">{t.noData}</p>
          ) : (
            <div className="space-y-3">
              {pendingRecoveries.slice(0, 5).map((req) => (
                <div
                  key={req.id}
                  className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2"
                >
                  <div>
                    <p className="text-xs font-semibold">{req.fullName}</p>
                    <p className="text-[11px] font-mono-tabular text-slate-500">{req.phone}</p>
                    {req.note && <p className="text-[11px] text-slate-500 mt-1">{req.note}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => resolveRecoveryRequest(req.id)}
                    className="w-full py-1.5 rounded-lg accent-soft-bg accent-text text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.markResolved}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
