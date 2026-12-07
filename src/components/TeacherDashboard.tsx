import React from 'react';
import {
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Clock,
  GraduationCap,
  QrCode,
  Users,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { BarMetricChart } from './Charts';
import type {
  Announcement,
  AppLanguage,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  Enrollment,
  Exam,
  NavSection,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface TeacherDashboardProps {
  language: AppLanguage;
  user: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  attendanceRecords: AttendanceRecord[];
  exams: Exam[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  announcements: Announcement[];
  onNavigate: (section: NavSection) => void;
}

export function TeacherDashboard({
  language,
  user,
  classes,
  enrollments,
  attendanceRecords,
  exams,
  assignments,
  submissions,
  announcements,
  onNavigate,
}: TeacherDashboardProps) {
  const t = getTranslations(language);

  const myClasses = classes.filter((c) => c.teacherId === user.uid);
  const myClassIds = new Set(myClasses.map((c) => c.id));
  const myEnrollments = enrollments.filter(
    (e) => myClassIds.has(e.classId) && e.status === 'active'
  );
  const pendingSubmissions = submissions.filter(
    (s) => myClassIds.has(s.classId) && s.status === 'submitted'
  );

  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const todaysClasses = myClasses.filter((c) => c.scheduleDay === todayName && c.status === 'active');

  const classPerformanceBars = myClasses.slice(0, 5).map((cls) => {
    const recs = attendanceRecords.filter((r) => r.classId === cls.id);
    const present = recs.filter((r) => r.status === 'present' || r.status === 'late').length;
    const pct = recs.length > 0 ? Math.round((present / recs.length) * 100) : 0;
    return { label: cls.title, value: pct };
  });

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-200">
            {t.roleTeacher} · {user.fullName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {t.teacherPortalTitle}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="px-4 py-2.5 rounded-xl bg-white text-[#0b1f3a] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{t.startQrAttendance}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exams')}
            className="px-4 py-2.5 rounded-xl bg-white/15 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-white/25 cursor-pointer whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>{t.enterExamMarks}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assignments')}
            className="px-4 py-2.5 rounded-xl bg-white/15 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-white/25 cursor-pointer whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{t.createAssignment}</span>
          </button>
        </div>
      </section>

      {/* Teacher Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t.myClasses, value: myClasses.length, icon: BookOpen, dest: 'classes' as NavSection },
          { label: t.totalStudents, value: myEnrollments.length, icon: Users, dest: 'users' as NavSection },
          { label: t.navExams, value: exams.filter((e) => myClassIds.has(e.classId)).length, icon: GraduationCap, dest: 'exams' as NavSection },
          { label: t.pendingGrading, value: pendingSubmissions.length, icon: ClipboardList, dest: 'assignments' as NavSection },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={() => onNavigate(stat.dest)}
              className="glass-panel rounded-2xl p-4 text-left hover:border-blue-500/40 transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium truncate">{stat.label}</span>
                <Icon className="w-4 h-4 accent-text shrink-0" />
              </div>
              <p className="text-2xl font-bold font-mono-tabular">{stat.value}</p>
            </button>
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Teaching Schedule & My Classes */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 accent-text" />
              <span>{t.todaysSchedule}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer"
            >
              {t.myClasses}
            </button>
          </div>
          {todaysClasses.length === 0 && myClasses.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {(todaysClasses.length > 0 ? todaysClasses : myClasses).slice(0, 6).map((cls) => (
                <div key={cls.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{cls.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.days[cls.scheduleDay as keyof typeof t.days] || cls.scheduleDay} · {cls.startTime} - {cls.endTime} · {t.gradePrefix} {cls.grade}
                    </p>
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold whitespace-nowrap shrink-0">
                    {cls.enrolledCount} / {cls.capacity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Class Attendance Summary */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 accent-text" />
              <span>{t.attendancePercentage}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer"
            >
              {t.navAttendance}
            </button>
          </div>
          {classPerformanceBars.length > 0 ? (
            <BarMetricChart data={classPerformanceBars} unit="%" />
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">{t.noData}</p>
          )}

          {announcements.length > 0 && (
            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-bold text-slate-500">{t.announcementsTitle}</h3>
              {announcements.slice(0, 2).map((ann) => (
                <div key={ann.id} className="text-xs">
                  <p className="font-semibold truncate">{ann.title}</p>
                  <p className="text-slate-500 dark:text-slate-400 line-clamp-1">{ann.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
