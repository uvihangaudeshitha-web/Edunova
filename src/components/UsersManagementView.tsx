import React, { useState } from 'react';
import { Edit2, Plus, Search, Shield, Trash2, UserCheck, Users } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  adminChangeUserRole,
  deleteManagedProfile,
  logActivity,
  saveManagedProfile,
} from '../services/firestoreService';
import type {
  AppLanguage,
  Enrollment,
  ManagedProfile,
  TuitionClass,
  UserAccount,
  UserRole,
} from '../types/edunova';

interface UsersManagementViewProps {
  language: AppLanguage;
  currentUser: UserAccount;
  profiles: ManagedProfile[];
  registeredUsers: UserAccount[];
  classes: TuitionClass[];
  enrollments: Enrollment[];
}

export function UsersManagementView({
  language,
  currentUser,
  profiles,
  registeredUsers,
  classes,
  enrollments,
}: UsersManagementViewProps) {
  const t = getTranslations(language);
  const isAdmin = currentUser.role === 'admin';

  const [tab, setTab] = useState<'students' | 'teachers' | 'accounts'>('students');
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<number>(0);

  // Add/Edit Modal State
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState<number>(11);
  const [subject, setSubject] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [busy, setBusy] = useState(false);

  const myTeacherClassIds = new Set(
    classes.filter((c) => c.teacherId === currentUser.uid).map((c) => c.id)
  );
  const myStudentIds = new Set(
    enrollments.filter((e) => myTeacherClassIds.has(e.classId)).map((e) => e.studentId)
  );

  const openNew = (targetRole: 'student' | 'teacher') => {
    setEditingId(undefined);
    setRole(targetRole);
    setFullName('');
    setPhone('');
    setEmail('');
    setGrade(11);
    setSubject('');
    setGuardianPhone('');
    setStatus('active');
    setShowForm(true);
  };

  const openEdit = (p: ManagedProfile) => {
    setEditingId(p.id);
    setRole(p.role);
    setFullName(p.fullName);
    setPhone(p.phone);
    setEmail(p.email || '');
    setGrade(p.grade || 11);
    setSubject(p.subject || '');
    setGuardianPhone(p.guardianPhone || '');
    setStatus(p.status);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) return;
    setBusy(true);
    try {
      await saveManagedProfile(
        currentUser.uid,
        {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          role,
          grade: role === 'student' ? grade : 0,
          subject: role === 'teacher' ? subject.trim() : '',
          guardianPhone: role === 'student' ? guardianPhone.trim() : '',
          status,
        },
        editingId
      );
      await logActivity(
        currentUser,
        editingId ? `Updated ${role}` : `Added ${role}`,
        fullName.trim(),
        'users'
      );
      setShowForm(false);
    } finally {
      setBusy(false);
    }
  };

  const filteredProfiles = profiles.filter((p) => {
    if (tab === 'students' && p.role !== 'student') return false;
    if (tab === 'teachers' && p.role !== 'teacher') return false;
    if (!isAdmin && tab === 'students' && !myStudentIds.has(p.linkedUid || p.id)) {
      // Teachers see students enrolled in their classes OR matching enrollments
      const enrolledByName = enrollments.some(
        (e) => myTeacherClassIds.has(e.classId) && e.studentPhone === p.phone
      );
      if (!enrolledByName) return false;
    }
    if (gradeFilter > 0 && p.role === 'student' && p.grade !== gradeFilter) return false;
    const q = search.toLowerCase();
    return (
      !q ||
      p.fullName.toLowerCase().includes(q) ||
      p.phone.toLowerCase().includes(q) ||
      (p.subject || '').toLowerCase().includes(q)
    );
  });

  const filteredUsers = registeredUsers.filter((u) => {
    const q = search.toLowerCase();
    return (
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Users className="w-5 h-5 accent-text" />
            <span>{isAdmin ? t.navUsers : t.studentLists}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.academicGradesTitle}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openNew('student')}
              className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.addStudentBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => openNew('teacher')}
              className="glass-panel px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.addTeacherBtn}</span>
            </button>
          </div>
        )}
      </div>

      {/* Tabs & Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
          <button
            type="button"
            onClick={() => setTab('students')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === 'students' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.studentsTab}
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setTab('teachers')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === 'teachers' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.teachersTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('accounts')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === 'accounts' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.registeredAccountsTab}
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'students' && (
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              <option value={0}>{t.all} {t.gradeLabel}</option>
              {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  {t.gradePrefix} {g}
                </option>
              ))}
            </select>
          )}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Add/Edit Inline Panel */}
      {showForm && isAdmin && (
        <form onSubmit={handleSave} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">
            {editingId ? t.edit : t.create} · {role === 'teacher' ? t.roleTeacher : t.roleStudent}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
            {role === 'student' ? (
              <>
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
                  <label className="text-xs font-semibold">{t.guardianPhoneLabel}</label>
                  <input
                    type="tel"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t.subjectLabel}</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.status}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="active">{t.active}</option>
                <option value="inactive">{t.inactive}</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="accent-btn px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {busy ? t.loading : t.save}
            </button>
          </div>
        </form>
      )}

      {/* Data Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'accounts' && isAdmin ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4 font-semibold">{t.fullNameLabel}</th>
                  <th className="py-3 px-4 font-semibold">{t.phoneLabel}</th>
                  <th className="py-3 px-4 font-semibold">{t.promoteRoleLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-500">
                      {t.noData}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-white/50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-semibold">
                        <div>{u.fullName}</div>
                        <div className="text-[11px] text-slate-500">{u.email || u.uid}</div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular">{u.phone}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Shield className="w-3.5 h-3.5 accent-text shrink-0" />
                          <select
                            value={u.role}
                            onChange={(e) =>
                              adminChangeUserRole(currentUser.uid, u, e.target.value as UserRole)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            <option value="student">{t.roleStudent}</option>
                            <option value="teacher">{t.roleTeacher}</option>
                            <option value="admin">{t.roleAdmin}</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4 font-semibold">{t.fullNameLabel}</th>
                  <th className="py-3 px-4 font-semibold">{t.phoneLabel}</th>
                  <th className="py-3 px-4 font-semibold">
                    {tab === 'teachers' ? t.subjectLabel : t.gradeLabel}
                  </th>
                  <th className="py-3 px-4 font-semibold">{t.status}</th>
                  {isAdmin && <th className="py-3 px-4 font-semibold text-right">{t.actions}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {filteredProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 5 : 4} className="py-8 text-center text-slate-500">
                      {t.noData}
                    </td>
                  </tr>
                ) : (
                  filteredProfiles.map((p) => (
                    <tr key={p.id} className="hover:bg-white/50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-semibold">{p.fullName}</td>
                      <td className="py-3 px-4 font-mono-tabular">{p.phone}</td>
                      <td className="py-3 px-4">
                        {p.role === 'teacher'
                          ? p.subject || '-'
                          : `${t.gradePrefix} ${p.grade || 1}`}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{p.status === 'active' ? t.active : t.inactive}</span>
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                            aria-label={t.edit}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteManagedProfile(p.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-600 cursor-pointer"
                            aria-label={t.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
