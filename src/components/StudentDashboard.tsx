import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  GraduationCap,
  KeyRound,
  QrCode,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { joinClassByCode } from '../services/firestoreService';
import { ProgressRing } from './Charts';
import type {
  Announcement,
  AppLanguage,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  Enrollment,
  ExamResult,
  NavSection,
  PaymentRecord,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface StudentDashboardProps {
  language: AppLanguage;
  currency: string;
  user: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  attendanceRecords: AttendanceRecord[];
  examResults: ExamResult[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  payments: PaymentRecord[];
  announcements: Announcement[];
  onNavigate: (section: NavSection) => void;
}

export function StudentDashboard({
  language,
  currency,
  user,
  classes,
  enrollments,
  attendanceRecords,
  examResults,
  assignments,
  submissions,
  payments,
  announcements,
  onNavigate,
}: StudentDashboardProps) {
  const t = getTranslations(language);
  const [joinCode, setJoinCode] = useState('');
  const [joinMsg, setJoinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [joining, setJoining] = useState(false);

  const myEnrollments = enrollments.filter(
    (e) => e.studentId === user.uid && e.status === 'active'
  );
  const myClassIds = new Set(myEnrollments.map((e) => e.classId));
  const myClasses = classes.filter((c) => myClassIds.has(c.id));

  const myAttendance = attendanceRecords.filter((r) => r.studentId === user.uid);
  const presentCount = myAttendance.filter(
    (r) => r.status === 'present' || r.status === 'late'
  ).length;
  const attendanceRate =
    myAttendance.length > 0 ? Math.round((presentCount / myAttendance.length) * 100) : 100;

  const myResults = examResults.filter((r) => r.studentId === user.uid);
  const avgScore =
    myResults.length > 0
      ? Math.round(myResults.reduce((s, r) => s + r.percentage, 0) / myResults.length)
      : 0;

  const mySubmittedAssignmentIds = new Set(
    submissions.filter((s) => s.studentId === user.uid).map((s) => s.assignmentId)
  );
  const pendingAssignments = assignments.filter(
    (a) => myClassIds.has(a.classId) && a.status === 'active' && !mySubmittedAssignmentIds.has(a.id)
  );

  const myPayments = payments.filter((p) => p.studentId === user.uid);
  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const todaysClasses = myClasses.filter((c) => c.scheduleDay === todayName);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoining(true);
    setJoinMsg(null);
    try {
      const res = await joinClassByCode(joinCode.trim(), {
        uid: user.uid,
        fullName: user.fullName,
        phone: user.phone,
      });
      if (res.status === 'ok') {
        setJoinMsg({ type: 'ok', text: `${res.classTitle} — ${t.savedSuccess}` });
        setJoinCode('');
      } else if (res.status === 'already') {
        setJoinMsg({ type: 'err', text: t.errAlreadyEnrolled });
      } else if (res.status === 'full') {
        setJoinMsg({ type: 'err', text: t.errClassFull });
      } else {
        setJoinMsg({ type: 'err', text: t.errInvalidClassCode });
      }
    } catch (err) {
      setJoinMsg({ type: 'err', text: err instanceof Error ? err.message : t.errGeneric });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-200">
            {t.roleStudent} · {user.fullName} {user.grade ? `· ${t.gradePrefix} ${user.grade}` : ''}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {t.studentPortalTitle}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="px-4 py-2.5 rounded-xl bg-white text-[#0b1f3a] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{t.scanQrStudentBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai_assistant')}
            className="px-4 py-2.5 rounded-xl bg-white/15 border border-white/20 text-white text-xs font-semibold hover:bg-white/25 cursor-pointer whitespace-nowrap"
          >
            {t.navAi}
          </button>
        </div>
      </section>

      {/* Join Class by Registration Code */}
      <section className="glass-panel rounded-2xl p-5">
        <form onSubmit={handleJoinClass} className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 space-y-1.5">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 accent-text" />
              <span>{t.joinWithCodeTitle}</span>
            </label>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t.classRegCodePlaceholder}
              className="w-full px-4 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular uppercase"
            />
          </div>
          <button
            type="submit"
            disabled={joining}
            className="accent-btn px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {joining ? t.loading : t.joinClassBtn}
          </button>
        </form>
        {joinMsg && (
          <div
            className={`mt-3 text-xs flex items-center gap-1.5 ${
              joinMsg.type === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {joinMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{joinMsg.text}</span>
          </div>
        )}
      </section>

      {/* Student Progress & KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
          <ProgressRing percentage={attendanceRate} label={t.attendancePercentage} />
        </div>
        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
          <ProgressRing percentage={avgScore} label={t.academicProgress} />
        </div>
        <button
          type="button"
          onClick={() => onNavigate('classes')}
          className="glass-panel rounded-2xl p-4 text-left hover:border-blue-500/40 cursor-pointer space-y-1.5"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">{t.enrolledClasses}</span>
            <BookOpen className="w-4 h-4 accent-text" />
          </div>
          <p className="text-2xl font-bold font-mono-tabular">{myClasses.length}</p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('assignments')}
          className="glass-panel rounded-2xl p-4 text-left hover:border-blue-500/40 cursor-pointer space-y-1.5"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">{t.pendingAssignmentsTitle}</span>
            <ClipboardList className="w-4 h-4 accent-text" />
          </div>
          <p className="text-2xl font-bold font-mono-tabular">{pendingAssignments.length}</p>
        </button>
      </section>

      {/* Detailed Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Timetable & Enrolled Classes */}
        <div className="lg:col-span-6 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 accent-text" />
              <span>{todaysClasses.length > 0 ? t.todaysTimetable : t.upcomingClasses}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer"
            >
              {t.navClasses}
            </button>
          </div>
          {myClasses.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {(todaysClasses.length > 0 ? todaysClasses : myClasses).map((cls) => (
                <div key={cls.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{cls.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {cls.teacherName} · {t.days[cls.scheduleDay as keyof typeof t.days] || cls.scheduleDay} {cls.startTime}–{cls.endTime}
                    </p>
                  </div>
                  <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300 shrink-0">
                    {cls.room || `${t.gradePrefix} ${cls.grade}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Exam Results & Payment History */}
        <div className="lg:col-span-6 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <GraduationCap className="w-4 h-4 accent-text" />
                <span>{t.examResultsTitle}</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="text-xs font-semibold accent-text hover:underline cursor-pointer"
              >
                {t.navExams}
              </button>
            </div>
            {myResults.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">{t.noData}</p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {myResults.slice(0, 4).map((res) => (
                  <div key={res.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold truncate">{res.examTitle}</span>
                    <span className="text-xs font-mono-tabular font-bold shrink-0">
                      {res.totalMarks}/{res.maxTotalMarks} ({res.percentage}%) · #{res.rank}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <CreditCard className="w-4 h-4 accent-text" />
                <span>{t.paymentHistoryTitle}</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('financials')}
                className="text-xs font-semibold accent-text hover:underline cursor-pointer"
              >
                {t.navFinancials}
              </button>
            </div>
            {myPayments.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">{t.noData}</p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {myPayments.slice(0, 4).map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{p.classTitle}</p>
                      <p className="text-[11px] font-mono-tabular text-slate-500">
                        {p.billingMonth} · {p.receiptNo}
                      </p>
                    </div>
                    <span className="text-xs font-mono-tabular font-bold shrink-0">
                      {currency} {p.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Announcements */}
      {announcements.length > 0 && (
        <section className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold">{t.announcementsTitle}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {announcements
              .filter(
                (a) =>
                  a.targetRole === 'all' ||
                  a.targetRole === 'students' ||
                  (a.classId && myClassIds.has(a.classId))
              )
              .slice(0, 4)
              .map((ann) => (
                <div
                  key={ann.id}
                  className="p-3.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1"
                >
                  <p className="text-xs font-bold">{ann.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{ann.body}</p>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
