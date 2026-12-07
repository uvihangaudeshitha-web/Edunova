import React, { useState } from 'react';
import { CheckCircle2, ClipboardList, Plus, Send } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  createAssignment,
  gradeSubmission,
  logActivity,
  submitStudentAssignment,
} from '../services/firestoreService';
import type {
  AppLanguage,
  Assignment,
  AssignmentSubmission,
  Enrollment,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface AssignmentsModuleProps {
  language: AppLanguage;
  currentUser: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
}

export function AssignmentsModule({
  language,
  currentUser,
  classes,
  enrollments,
  assignments,
  submissions,
}: AssignmentsModuleProps) {
  const t = getTranslations(language);
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'teacher';

  const myClasses =
    currentUser.role === 'admin'
      ? classes
      : currentUser.role === 'teacher'
      ? classes.filter((c) => c.teacherId === currentUser.uid)
      : classes.filter((c) =>
          enrollments.some((e) => e.studentId === currentUser.uid && e.classId === c.id)
        );

  const [showCreate, setShowCreate] = useState(false);
  const [classId, setClassId] = useState(myClasses[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [maxScore, setMaxScore] = useState(100);
  const [busy, setBusy] = useState(false);

  const [responseMap, setResponseMap] = useState<Record<string, string>>({});
  const [gradeMap, setGradeMap] = useState<Record<string, { score: number; feedback: string }>>({});

  const visibleAssignments =
    currentUser.role === 'admin'
      ? assignments
      : currentUser.role === 'teacher'
      ? assignments.filter((a) => a.teacherId === currentUser.uid)
      : assignments.filter((a) =>
          enrollments.some((e) => e.studentId === currentUser.uid && e.classId === a.classId)
        );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = myClasses.find((c) => c.id === classId) || myClasses[0];
    if (!cls || !title.trim()) return;
    setBusy(true);
    try {
      await createAssignment({
        classId: cls.id,
        classTitle: cls.title,
        teacherId: cls.teacherId,
        title: title.trim(),
        description: description.trim(),
        dueDate,
        maxScore: Number(maxScore) || 100,
        status: 'active',
      });
      await logActivity(currentUser, 'Created assignment', title.trim(), 'assignments');
      setShowCreate(false);
      setTitle('');
      setDescription('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <ClipboardList className="w-5 h-5 accent-text" />
          <span>{t.navAssignments}</span>
        </h1>
        {isStaff && (
          <button
            type="button"
            onClick={() => setShowCreate((p) => !p)}
            className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.createAssignment}</span>
          </button>
        )}
      </div>

      {showCreate && isStaff && (
        <form onSubmit={handleCreate} className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.selectClassLabel}</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {myClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.assignmentTitleLabel}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.dueDateLabel}</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.maxScoreLabel}</label>
              <input
                type="number"
                min={1}
                required
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.descriptionLabel}</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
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

      {visibleAssignments.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-xs text-slate-500">
          {t.noData}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleAssignments.map((asg) => {
            const asgSubs = submissions.filter((s) => s.assignmentId === asg.id);
            const mySub = asgSubs.find((s) => s.studentId === currentUser.uid);

            return (
              <div key={asg.id} className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">
                      {asg.classTitle} · {t.dueDateLabel}: <span className="font-mono-tabular">{asg.dueDate}</span>
                    </p>
                    <h3 className="text-base font-bold">{asg.title}</h3>
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold">
                    {t.maxScoreLabel}: {asg.maxScore}
                  </span>
                </div>

                {asg.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{asg.description}</p>
                )}

                {!isStaff ? (
                  mySub ? (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs space-y-1">
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{mySub.status === 'graded' ? `${t.graded}: ${mySub.score}/${asg.maxScore}` : t.submitted}</span>
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">{mySub.responseText}</p>
                      {mySub.feedback && (
                        <p className="text-slate-500">
                          {t.feedbackLabel}: {mySub.feedback}
                        </p>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const text = responseMap[asg.id]?.trim();
                        if (!text) return;
                        setBusy(true);
                        try {
                          await submitStudentAssignment(
                            asg,
                            { uid: currentUser.uid, fullName: currentUser.fullName },
                            text
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="pt-2 flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        type="text"
                        required
                        value={responseMap[asg.id] || ''}
                        onChange={(e) =>
                          setResponseMap((p) => ({ ...p, [asg.id]: e.target.value }))
                        }
                        placeholder={t.submitResponseLabel}
                        className="flex-1 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t.submitAssignmentBtn}</span>
                      </button>
                    </form>
                  )
                ) : (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-semibold text-slate-500">
                      {t.submitted}: {asgSubs.length}
                    </p>
                    {asgSubs.map((sub) => (
                      <div
                        key={sub.id}
                        className="p-3 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">{sub.studentName}</p>
                          <p className="text-slate-600 dark:text-slate-300">{sub.responseText}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={asg.maxScore}
                            defaultValue={sub.score ?? ''}
                            placeholder={t.scoreLabel}
                            onChange={(e) =>
                              setGradeMap((p) => ({
                                ...p,
                                [sub.id]: {
                                  score: Number(e.target.value),
                                  feedback: p[sub.id]?.feedback ?? sub.feedback ?? '',
                                },
                              }))
                            }
                            className="w-20 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-tabular"
                          />
                          <input
                            type="text"
                            defaultValue={sub.feedback ?? ''}
                            placeholder={t.feedbackLabel}
                            onChange={(e) =>
                              setGradeMap((p) => ({
                                ...p,
                                [sub.id]: {
                                  score: p[sub.id]?.score ?? sub.score ?? 0,
                                  feedback: e.target.value,
                                },
                              }))
                            }
                            className="w-36 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              gradeSubmission(
                                sub.id,
                                gradeMap[sub.id]?.score ?? sub.score ?? 0,
                                gradeMap[sub.id]?.feedback ?? sub.feedback ?? ''
                              )
                            }
                            className="accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                          >
                            {t.gradeSubmissionBtn}
                          </button>
                        </div>
                      </div>
                    ))}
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
