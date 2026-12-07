import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { AiAssistantView } from './components/AiAssistantView';
import { AnalyticsReportsView } from './components/AnalyticsReportsView';
import { AssignmentsModule } from './components/AssignmentsModule';
import { AttendanceModule } from './components/AttendanceModule';
import { AuthPortal } from './components/AuthPortal';
import { ClassesTimetableView } from './components/ClassesTimetableView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamsModule } from './components/ExamsModule';
import { FinancialModule } from './components/FinancialModule';
import { NavigationShell } from './components/NavigationShell';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import { StudentDashboard } from './components/StudentDashboard';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { UsersManagementView } from './components/UsersManagementView';
import { getTranslations } from './i18n/translations';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import {
  createOrUpdateUserAccount,
  getOrInitInstituteSettings,
  getUserAccount,
  limit,
  subscribeCollection,
  where,
} from './services/firestoreService';
import type {
  AccentColor,
  ActivityLog,
  Announcement,
  AppLanguage,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  AttendanceSession,
  ClassSecret,
  Enrollment,
  Exam,
  ExamResult,
  InstituteSettings,
  ManagedProfile,
  NavSection,
  NotificationItem,
  PasswordRecoveryRequest,
  PaymentRecord,
  ThemeMode,
  TuitionClass,
  UserAccount,
} from './types/edunova';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [pendingOnboarding, setPendingOnboarding] = useState<{
    uid: string;
    email?: string | null;
    displayName?: string | null;
  } | null>(null);

  const [language, setLanguage] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('edunova_lang');
    return saved === 'en' ? 'en' : 'si';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('edunova_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [accentColor, setAccentColor] = useState<AccentColor>(() => {
    const saved = localStorage.getItem('edunova_accent');
    return (saved as AccentColor) || 'navy';
  });

  const [instituteSettings, setInstituteSettings] = useState<InstituteSettings>({
    appName: 'EDUNOVA',
    tagline: '',
    academicYear: String(new Date().getFullYear()),
    currency: 'LKR',
    accentColor: 'navy',
    defaultLanguage: 'si',
    updatedBy: '',
  });

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  // Firestore Collections State
  const [profiles, setProfiles] = useState<ManagedProfile[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<UserAccount[]>([]);
  const [classes, setClasses] = useState<TuitionClass[]>([]);
  const [classSecrets, setClassSecrets] = useState<ClassSecret[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [recoveryRequests, setRecoveryRequests] = useState<PasswordRecoveryRequest[]>([]);

  // Apply theme, accent, and document language attributes
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', accentColor);
    root.lang = language;
    localStorage.setItem('edunova_theme', theme);
    localStorage.setItem('edunova_accent', accentColor);
    localStorage.setItem('edunova_lang', language);
  }, [theme, accentColor, language]);

  // Update browser tab title when institute name changes
  useEffect(() => {
    document.title = `${instituteSettings.appName || 'EDUNOVA'} — Education Management System`;
  }, [instituteSettings.appName]);

  // Boot Firestore connection check & Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserAccount(null);
        setPendingOnboarding(null);
        setAuthReady(true);
        return;
      }

      try {
        const existingAccount = await getUserAccount(fbUser.uid);
        if (existingAccount) {
          setUserAccount(existingAccount);
          setPendingOnboarding(null);
          setLanguage(existingAccount.language || 'si');
          setTheme(existingAccount.theme || 'light');
          if (existingAccount.accentColor) {
            setAccentColor(existingAccount.accentColor);
          }
          const settings = await getOrInitInstituteSettings(
            fbUser.uid,
            existingAccount.role === 'admin'
          );
          setInstituteSettings(settings);
        } else {
          // New Google Sign-In user or unprofiled user -> prompt quick onboarding
          setUserAccount(null);
          setPendingOnboarding({
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName,
          });
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // Real-time listeners scoped strictly to user role
  useEffect(() => {
    if (!firebaseUser || !userAccount) return;

    const uid = userAccount.uid;
    const role = userAccount.role;
    const unsubs: (() => void)[] = [];

    // Live Institute Settings
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'institute'),
        (snap) => {
          if (snap.exists()) {
            setInstituteSettings(snap.data() as InstituteSettings);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/institute')
      )
    );

    // Live Self Account
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            setUserAccount(snap.data() as UserAccount);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    // Classes, Exams, Assignments, Announcements
    unsubs.push(subscribeCollection<TuitionClass>('classes', [], setClasses));
    unsubs.push(subscribeCollection<Exam>('exams', [], setExams));
    unsubs.push(subscribeCollection<Assignment>('assignments', [], setAssignments));
    unsubs.push(subscribeCollection<Announcement>('announcements', [limit(50)], setAnnouncements));
    unsubs.push(
      subscribeCollection<NotificationItem>(
        'notifications',
        [where('userId', '==', uid), limit(50)],
        setNotifications
      )
    );

    if (role === 'admin') {
      unsubs.push(subscribeCollection<ManagedProfile>('managed_profiles', [], setProfiles));
      unsubs.push(subscribeCollection<UserAccount>('users', [], setRegisteredUsers));
      unsubs.push(subscribeCollection<ClassSecret>('class_secrets', [], setClassSecrets));
      unsubs.push(subscribeCollection<Enrollment>('enrollments', [], setEnrollments));
      unsubs.push(subscribeCollection<AttendanceSession>('attendance_sessions', [], setAttendanceSessions));
      unsubs.push(subscribeCollection<AttendanceRecord>('attendance_records', [], setAttendanceRecords));
      unsubs.push(subscribeCollection<ExamResult>('exam_results', [], setExamResults));
      unsubs.push(subscribeCollection<AssignmentSubmission>('assignment_submissions', [], setSubmissions));
      unsubs.push(subscribeCollection<PaymentRecord>('payments', [], setPayments));
      unsubs.push(subscribeCollection<ActivityLog>('activity_logs', [limit(40)], setActivityLogs));
      unsubs.push(
        subscribeCollection<PasswordRecoveryRequest>(
          'password_recovery_requests',
          [],
          setRecoveryRequests
        )
      );
    } else if (role === 'teacher') {
      unsubs.push(subscribeCollection<ManagedProfile>('managed_profiles', [], setProfiles));
      unsubs.push(
        subscribeCollection<ClassSecret>('class_secrets', [where('teacherId', '==', uid)], setClassSecrets)
      );
      unsubs.push(
        subscribeCollection<Enrollment>('enrollments', [where('teacherId', '==', uid)], setEnrollments)
      );
      unsubs.push(
        subscribeCollection<AttendanceSession>(
          'attendance_sessions',
          [where('teacherId', '==', uid)],
          setAttendanceSessions
        )
      );
      unsubs.push(
        subscribeCollection<AttendanceRecord>(
          'attendance_records',
          [where('teacherId', '==', uid)],
          setAttendanceRecords
        )
      );
      unsubs.push(
        subscribeCollection<ExamResult>('exam_results', [where('teacherId', '==', uid)], setExamResults)
      );
      unsubs.push(
        subscribeCollection<AssignmentSubmission>(
          'assignment_submissions',
          [where('teacherId', '==', uid)],
          setSubmissions
        )
      );
    } else {
      // Student
      unsubs.push(
        subscribeCollection<Enrollment>('enrollments', [where('studentId', '==', uid)], setEnrollments)
      );
      unsubs.push(
        subscribeCollection<AttendanceSession>(
          'attendance_sessions',
          [where('status', '==', 'open')],
          setAttendanceSessions
        )
      );
      unsubs.push(
        subscribeCollection<AttendanceRecord>(
          'attendance_records',
          [where('studentId', '==', uid)],
          setAttendanceRecords
        )
      );
      unsubs.push(
        subscribeCollection<ExamResult>('exam_results', [where('studentId', '==', uid)], setExamResults)
      );
      unsubs.push(
        subscribeCollection<AssignmentSubmission>(
          'assignment_submissions',
          [where('studentId', '==', uid)],
          setSubmissions
        )
      );
      unsubs.push(
        subscribeCollection<PaymentRecord>('payments', [where('studentId', '==', uid)], setPayments)
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser?.uid, userAccount?.uid, userAccount?.role]);

  const handleChangeLanguage = async (nextLang: AppLanguage) => {
    setLanguage(nextLang);
    if (userAccount) {
      const updated = { ...userAccount, language: nextLang };
      setUserAccount(updated);
      await createOrUpdateUserAccount(userAccount.uid, updated, false);
    }
  };

  const handleChangeTheme = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    if (userAccount) {
      const updated = { ...userAccount, theme: nextTheme };
      setUserAccount(updated);
      await createOrUpdateUserAccount(userAccount.uid, updated, false);
    }
  };

  const handleChangeAccent = async (nextAccent: AccentColor) => {
    setAccentColor(nextAccent);
    if (userAccount) {
      const updated = { ...userAccount, accentColor: nextAccent };
      setUserAccount(updated);
      await createOrUpdateUserAccount(userAccount.uid, updated, false);
    }
  };

  const t = getTranslations(language);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f7fb] dark:bg-[#06101f] text-slate-900 dark:text-slate-100">
        <div className="glass-panel rounded-2xl px-6 py-4 text-sm font-semibold">
          {t.loading}
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userAccount) {
    return (
      <ErrorBoundary language={language}>
        <AuthPortal
          instituteName={instituteSettings.appName || 'EDUNOVA'}
          language={language}
          theme={theme}
          onChangeLanguage={handleChangeLanguage}
          onToggleTheme={() => handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
          pendingOnboardingUser={pendingOnboarding}
          onOnboardingComplete={async (acc) => {
            setUserAccount(acc);
            setPendingOnboarding(null);
            const settings = await getOrInitInstituteSettings(acc.uid, acc.role === 'admin');
            setInstituteSettings(settings);
          }}
        />
      </ErrorBoundary>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const studentsList = profiles.filter((p) => p.role === 'student');
  const teachersList = profiles.filter((p) => p.role === 'teacher');

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        if (userAccount.role === 'admin') {
          return (
            <SuperAdminDashboard
              language={language}
              instituteName={instituteSettings.appName || 'EDUNOVA'}
              currency={instituteSettings.currency || 'LKR'}
              profiles={profiles}
              classes={classes}
              enrollments={enrollments}
              attendanceRecords={attendanceRecords}
              payments={payments}
              announcements={announcements}
              notifications={notifications}
              activityLogs={activityLogs}
              recoveryRequests={recoveryRequests}
              onNavigate={setActiveSection}
            />
          );
        }
        if (userAccount.role === 'teacher') {
          return (
            <TeacherDashboard
              language={language}
              user={userAccount}
              classes={classes}
              enrollments={enrollments}
              attendanceRecords={attendanceRecords}
              exams={exams}
              assignments={assignments}
              submissions={submissions}
              announcements={announcements}
              onNavigate={setActiveSection}
            />
          );
        }
        return (
          <StudentDashboard
            language={language}
            currency={instituteSettings.currency || 'LKR'}
            user={userAccount}
            classes={classes}
            enrollments={enrollments}
            attendanceRecords={attendanceRecords}
            examResults={examResults}
            assignments={assignments}
            submissions={submissions}
            payments={payments}
            announcements={announcements}
            onNavigate={setActiveSection}
          />
        );

      case 'classes':
        return (
          <ClassesTimetableView
            language={language}
            currency={instituteSettings.currency || 'LKR'}
            academicYear={instituteSettings.academicYear || '2026'}
            currentUser={userAccount}
            classes={classes}
            classSecrets={classSecrets}
            enrollments={enrollments}
            teachers={teachersList}
            students={studentsList}
            registeredUsers={registeredUsers}
          />
        );

      case 'attendance':
        return (
          <AttendanceModule
            language={language}
            currentUser={userAccount}
            classes={classes}
            enrollments={enrollments}
            sessions={attendanceSessions}
            records={attendanceRecords}
          />
        );

      case 'exams':
        return (
          <ExamsModule
            language={language}
            instituteName={instituteSettings.appName || 'EDUNOVA'}
            currentUser={userAccount}
            classes={classes}
            enrollments={enrollments}
            exams={exams}
            results={examResults}
          />
        );

      case 'assignments':
        return (
          <AssignmentsModule
            language={language}
            currentUser={userAccount}
            classes={classes}
            enrollments={enrollments}
            assignments={assignments}
            submissions={submissions}
          />
        );

      case 'financials':
        return (
          <FinancialModule
            language={language}
            instituteName={instituteSettings.appName || 'EDUNOVA'}
            currency={instituteSettings.currency || 'LKR'}
            currentUser={userAccount}
            classes={classes}
            enrollments={enrollments}
            students={studentsList}
            registeredUsers={registeredUsers}
            payments={payments}
          />
        );

      case 'users':
        return (
          <UsersManagementView
            language={language}
            currentUser={userAccount}
            profiles={profiles}
            registeredUsers={registeredUsers}
            classes={classes}
            enrollments={enrollments}
          />
        );

      case 'analytics':
        return (
          <AnalyticsReportsView
            language={language}
            instituteName={instituteSettings.appName || 'EDUNOVA'}
            currency={instituteSettings.currency || 'LKR'}
            classes={classes}
            enrollments={enrollments}
            attendanceRecords={attendanceRecords}
            examResults={examResults}
            payments={payments}
            profiles={profiles}
          />
        );

      case 'ai_assistant':
        return (
          <AiAssistantView
            language={language}
            instituteName={instituteSettings.appName || 'EDUNOVA'}
            currentUser={userAccount}
            classes={classes}
            attendanceRecords={attendanceRecords}
            examResults={examResults}
            payments={payments}
          />
        );

      case 'notifications':
        return (
          <NotificationsView
            language={language}
            currentUser={userAccount}
            classes={classes}
            enrollments={enrollments}
            registeredUsers={registeredUsers}
            announcements={announcements}
            notifications={notifications}
          />
        );

      case 'settings':
        return (
          <SettingsView
            language={language}
            theme={theme}
            accentColor={accentColor}
            currentUser={userAccount}
            instituteSettings={instituteSettings}
            onChangeLanguage={handleChangeLanguage}
            onChangeTheme={handleChangeTheme}
            onChangeAccent={handleChangeAccent}
            onUpdateLocalUser={setUserAccount}
            onUpdateLocalSettings={setInstituteSettings}
            backupPayload={{
              exportedAt: new Date().toISOString(),
              instituteSettings,
              profiles,
              classes,
              enrollments,
              attendanceRecords,
              exams,
              examResults,
              assignments,
              payments,
              announcements,
            }}
          />
        );

      default:
        return null;
    }
  };

  return (
    <ErrorBoundary language={language}>
      <NavigationShell
        instituteName={instituteSettings.appName || 'EDUNOVA'}
        user={userAccount}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        unreadNotificationsCount={unreadCount}
        language={language}
        theme={theme}
        onToggleLanguage={() => handleChangeLanguage(language === 'si' ? 'en' : 'si')}
        onToggleTheme={() => handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
        onSignOut={async () => {
          await signOut(auth);
          setActiveSection('dashboard');
        }}
      >
        {renderSection()}
      </NavigationShell>
    </ErrorBoundary>
  );
}
