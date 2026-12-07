import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Copy,
  Edit2,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  adminEnrollStudent,
  createOrUpdateClass,
  deleteClass,
  generateRegistrationCode,
  joinClassByCode,
  logActivity,
} from '../services/firestoreService';
import type {
  AppLanguage,
  ClassSecret,
  Enrollment,
  ManagedProfile,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface ClassesTimetableViewProps {
  language: AppLanguage;
  currency: string;
  academicYear: string;
  currentUser: UserAccount;
  classes: TuitionClass[];
  classSecrets: ClassSecret[];
  enrollments: Enrollment[];
  teachers: ManagedProfile[];
  students: ManagedProfile[];
  registeredUsers: UserAccount[];
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export function ClassesTimetableView({
  language,
  currency,
  academicYear,
  currentUser,
  classes,
  classSecrets,
  enrollments,
  teachers,
  students,
  registeredUsers,
}: ClassesTimetableViewProps) {
  const t = getTranslations(language);
  const isAdmin = currentUser.role === 'admin';
  const isTeacher = currentUser.role === 'teacher';
  const isStudent = currentUser.role === 'student';

  const [viewMode, setViewMode] = useState<'list' | 'timetable'>('list');
  const [showForm, setShowForm] = useState(false);
  const [editingClass, setEditingClass] = useState<TuitionClass | null>(null);
  const [copiedCode, setCopiedCode] = useState<string>('');
  const [selectedClassForEnroll, setSelectedClassForEnroll] = useState<TuitionClass | null>(null);
  const [studentToEnroll, setStudentToEnroll] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState(11);
  const [teacherId, setTeacherId] = useState('');
  const [scheduleDay, setScheduleDay] = useState('Saturday');
  const [startTime, setStartTime] = useState('15:00');
  const [endTime, setEndTime] = useState('17:00');
  const [room, setRoom] = useState('');
  const [monthlyFee, setMonthlyFee] = useState(2500);
  const [capacity, setCapacity] = useState(60);
  const [description, setDescription] = useState('');
  const [regCode, setRegCode] = useState('');
  const [busy, setBusy] = useState(false);

  // Student join code
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinFeedback, setJoinFeedback] = useState('');

  const teacherOptions = [
    ...registeredUsers
      .filter((u) => u.role === 'teacher' || u.role === 'admin')
      .map((u) => ({ id: u.uid, name: u.fullName })),
    ...teachers
      .filter((tp) => !registeredUsers.some((u) => u.phone === tp.phone))
      .map((tp) => ({ id: tp.linkedUid || tp.id, name: tp.fullName })),
  ];

  const myEnrollmentClassIds = new Set(
    enrollments.filter((e) => e.studentId === currentUser.uid).map((e) => e.classId)
  );

  const visibleClasses = isAdmin
    ? classes
    : isTeacher
    ? classes.filter((c) => c.teacherId === currentUser.uid)
    : classes.filter((c) => myEnrollmentClassIds.has(c.id));

  const openNew = () => {
    setEditingClass(null);
    setTitle('');
    setSubject('');
    setGrade(11);
    setTeacherId(teacherOptions[0]?.id || currentUser.uid);
    setScheduleDay('Saturday');
    setStartTime('15:00');
    setEndTime('17:00');
    setRoom('Hall A');
    setMonthlyFee(2500);
    setCapacity(60);
    setDescription('');
    setRegCode(generateRegistrationCode('CLS', 11));
    setShowForm(true);
  };

  const openEdit = (cls: TuitionClass) => {
    const secret = classSecrets.find((s) => s.classId === cls.id);
    setEditingClass(cls);
    setTitle(cls.title);
    setSubject(cls.subject);
    setGrade(cls.grade);
    setTeacherId(cls.teacherId);
    setScheduleDay(cls.scheduleDay);
    setStartTime(cls.startTime);
    setEndTime(cls.endTime);
    setRoom(cls.room || '');
    setMonthlyFee(cls.monthlyFee);
    setCapacity(cls.capacity);
    setDescription(cls.description || '');
    setRegCode(secret?.registrationCode || generateRegistrationCode(cls.subject, cls.grade));
    setShowForm(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) return;
    setBusy(true);
    try {
      const assigned = teacherOptions.find((x) => x.id === teacherId);
      const code = regCode.trim() || generateRegistrationCode(subject, grade);
      await createOrUpdateClass(
        {
          title: title.trim(),
          subject: subject.trim(),
          grade,
          academicYear,
          teacherId: teacherId || currentUser.uid,
          teacherName: assigned?.name || currentUser.fullName,
          scheduleDay,
          startTime,
          endTime,
          room: room.trim(),
          monthlyFee: Number(monthlyFee) || 0,
          capacity: Number(capacity) || 30,
          description: description.trim(),
          status: 'active',
        },
        code,
        editingClass?.id,
        editingClass?.enrolledCount || 0
      );
      await logActivity(
        currentUser,
        editingClass ? 'Updated class' : 'Created class',
        title.trim(),
        'classes'
      );
      setShowForm(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 1800);
  };

  const handleStudentJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setBusy(true);
    setJoinFeedback('');
    try {
      const res = await joinClassByCode(joinCodeInput, {
        uid: currentUser.uid,
        fullName: currentUser.fullName,
        phone: currentUser.phone,
      });
      if (res.status === 'ok') {
        setJoinFeedback(`${res.classTitle} — ${t.savedSuccess}`);
        setJoinCodeInput('');
      } else if (res.status === 'already') {
        setJoinFeedback(t.errAlreadyEnrolled);
      } else if (res.status === 'full') {
        setJoinFeedback(t.errClassFull);
      } else {
        setJoinFeedback(t.errInvalidClassCode);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAdminEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassForEnroll || !studentToEnroll) return;
    const stu =
      registeredUsers.find((u) => u.uid === studentToEnroll) ||
      students.find((s) => s.id === studentToEnroll);
    if (!stu) return;
    setBusy(true);
    try {
      await adminEnrollStudent(selectedClassForEnroll, {
        id: 'uid' in stu ? stu.uid : stu.linkedUid || stu.id,
        fullName: stu.fullName,
        phone: stu.phone,
      });
      setSelectedClassForEnroll(null);
      setStudentToEnroll('');
    } finally {
      setBusy(false);
    }
  };

  const allStudentPool = [
    ...registeredUsers
      .filter((u) => u.role === 'student')
      .map((u) => ({ id: u.uid, label: `${u.fullName} (${u.phone})` })),
    ...students
      .filter((s) => !registeredUsers.some((u) => u.phone === s.phone))
      .map((s) => ({ id: s.id, label: `${s.fullName} (${s.phone})` })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <BookOpen className="w-5 h-5 accent-text" />
          <span>{t.navClasses}</span>
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'list' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''
              }`}
            >
              {t.navClasses}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timetable')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1 ${
                viewMode === 'timetable' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{t.weeklyTimetable}</span>
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openNew}
              className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.createClassBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Student Join Code Bar */}
      {isStudent && (
        <form onSubmit={handleStudentJoin} className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1 space-y-1">
            <label className="text-xs font-semibold flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 accent-text" />
              <span>{t.joinWithCodeTitle}</span>
            </label>
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder={t.classRegCodePlaceholder}
              className="w-full px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular uppercase"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="accent-btn px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {t.joinClassBtn}
          </button>
          {joinFeedback && <p className="text-xs font-medium accent-text">{joinFeedback}</p>}
        </form>
      )}

      {/* Create / Edit Class Form */}
      {showForm && isAdmin && (
        <form onSubmit={handleSaveClass} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">
            {editingClass ? t.edit : t.createClassBtn}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.classTitleLabel}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.subjectLabel}</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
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
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.teacherLabel}</label>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {teacherOptions.map((tch) => (
                  <option key={tch.id} value={tch.id}>
                    {tch.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.scheduleDayLabel}</label>
              <select
                value={scheduleDay}
                onChange={(e) => setScheduleDay(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {t.days[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t.startTimeLabel}</label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t.endTimeLabel}</label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.roomLabel}</label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.monthlyFeeLabel}</label>
              <input
                type="number"
                min={0}
                required
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.capacityLabel}</label>
              <input
                type="number"
                min={1}
                required
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-semibold">{t.descriptionLabel}</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.registrationCodeLabel}</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  required
                  value={regCode}
                  onChange={(e) => setRegCode(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular uppercase"
                />
                <button
                  type="button"
                  onClick={() => setRegCode(generateRegistrationCode(subject || 'CLS', grade))}
                  className="p-2 rounded-xl glass-panel cursor-pointer"
                  title={t.regenerateCode}
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="accent-btn px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {busy ? t.loading : t.save}
            </button>
          </div>
        </form>
      )}

      {/* Admin Manual Enrollment Drawer */}
      {selectedClassForEnroll && isAdmin && (
        <form onSubmit={handleAdminEnroll} className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 space-y-1">
            <label className="text-xs font-bold">
              {selectedClassForEnroll.title} — {t.addStudentBtn}
            </label>
            <select
              required
              value={studentToEnroll}
              onChange={(e) => setStudentToEnroll(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="">{t.studentsTab}...</option>
              {allStudentPool.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSelectedClassForEnroll(null)}
              className="px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      )}

      {viewMode === 'timetable' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {DAYS.map((day) => {
            const dayClasses = visibleClasses.filter((c) => c.scheduleDay === day);
            return (
              <div key={day} className="glass-panel rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-bold border-b border-slate-200/70 dark:border-slate-800 pb-2">
                  {t.days[day]}
                </h3>
                {dayClasses.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">-</p>
                ) : (
                  <div className="space-y-2.5">
                    {dayClasses.map((cls) => (
                      <div key={cls.id} className="space-y-0.5">
                        <p className="text-xs font-semibold">{cls.title}</p>
                        <p className="text-[11px] font-mono-tabular text-slate-500">
                          {cls.startTime} – {cls.endTime} · {cls.room || '-'}
                        </p>
                        <p className="text-[11px] text-slate-500">{cls.teacherName}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : visibleClasses.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-xs text-slate-500">
          {t.noData}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleClasses.map((cls) => {
            const secret = classSecrets.find((s) => s.classId === cls.id);
            const classEnrolled = enrollments.filter(
              (e) => e.classId === cls.id && e.status === 'active'
            );
            return (
              <div key={cls.id} className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {cls.subject} · {t.gradePrefix} {cls.grade}
                    </p>
                    <h3 className="text-base font-bold truncate">{cls.title}</h3>
                  </div>
                  <span className="text-xs font-mono-tabular font-bold shrink-0">
                    {currency} {cls.monthlyFee.toLocaleString()}
                  </span>
                </div>

                {cls.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {cls.description}
                  </p>
                )}

                <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                  <span>{cls.teacherName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {t.days[cls.scheduleDay as keyof typeof t.days] || cls.scheduleDay} {cls.startTime}–{cls.endTime}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {classEnrolled.length || cls.enrolledCount} / {cls.capacity}
                  </span>
                </div>

                {(isAdmin || isTeacher) && secret && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-slate-500">{t.registrationCodeLabel}: </span>
                      <span className="font-mono-tabular font-bold">{secret.registrationCode}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(secret.registrationCode)}
                        className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCode === secret.registrationCode ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>{t.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{t.copyCode}</span>
                          </>
                        )}
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedClassForEnroll(cls)}
                            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                            title={t.addStudentBtn}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(cls)}
                            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                            title={t.edit}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteClass(cls.id, secret.registrationCode)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-600 cursor-pointer"
                            title={t.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
