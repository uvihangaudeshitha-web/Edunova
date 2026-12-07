import React, { useState } from 'react';
import { Download, FileSpreadsheet, GraduationCap, Plus } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  createOrUpdateExam,
  logActivity,
  saveExamMarksAndComputeRanks,
} from '../services/firestoreService';
import { exportReportToPdf, exportToExcel } from '../utils/exportUtils';
import { BarMetricChart } from './Charts';
import type {
  AppLanguage,
  Enrollment,
  Exam,
  ExamResult,
  SubjectScore,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface ExamsModuleProps {
  language: AppLanguage;
  instituteName: string;
  currentUser: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  exams: Exam[];
  results: ExamResult[];
}

export function ExamsModule({
  language,
  instituteName,
  currentUser,
  classes,
  enrollments,
  exams,
  results,
}: ExamsModuleProps) {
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
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState(myClasses[0]?.id || '');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [maxMarks, setMaxMarks] = useState(100);
  const [subjectsText, setSubjectsText] = useState('Paper 1, Paper 2');
  const [busy, setBusy] = useState(false);

  // Marks entry state: studentId -> subjectName -> marks
  const [marksGrid, setMarksGrid] = useState<Record<string, Record<string, number>>>({});
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});

  const visibleExams =
    currentUser.role === 'admin'
      ? exams
      : currentUser.role === 'teacher'
      ? exams.filter((e) => e.teacherId === currentUser.uid)
      : exams.filter((e) =>
          enrollments.some((en) => en.studentId === currentUser.uid && en.classId === e.classId)
        );

  const activeExam = visibleExams.find((e) => e.id === selectedExamId) || visibleExams[0];
  const examEnrollments = enrollments.filter(
    (e) => e.classId === activeExam?.classId && e.status === 'active'
  );
  const examResults = results
    .filter((r) => r.examId === activeExam?.id)
    .sort((a, b) => a.rank - b.rank);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = myClasses.find((c) => c.id === classId) || myClasses[0];
    if (!cls || !title.trim()) return;
    setBusy(true);
    try {
      const subjects = subjectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);
      const id = await createOrUpdateExam({
        title: title.trim(),
        classId: cls.id,
        classTitle: cls.title,
        subject: cls.subject,
        grade: cls.grade,
        teacherId: cls.teacherId,
        examDate,
        maxMarks: Number(maxMarks) || 100,
        subjects: subjects.length ? subjects : [cls.subject],
        status: 'scheduled',
      });
      await logActivity(currentUser, 'Created exam', title.trim(), 'exams');
      setSelectedExamId(id);
      setShowCreate(false);
      setTitle('');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAllMarks = async () => {
    if (!activeExam || examEnrollments.length === 0) return;
    setBusy(true);
    try {
      const entries = examEnrollments.map((enr) => {
        const existingRes = examResults.find((r) => r.studentId === enr.studentId);
        const subjectScores: SubjectScore[] = activeExam.subjects.map((sub) => {
          const prev = existingRes?.subjectScores.find((s) => s.subject === sub)?.marks ?? 0;
          const val = marksGrid[enr.studentId]?.[sub] ?? prev;
          return {
            subject: sub,
            marks: Math.min(activeExam.maxMarks, Math.max(0, Number(val) || 0)),
            maxMarks: activeExam.maxMarks,
          };
        });
        return {
          studentId: enr.studentId,
          studentName: enr.studentName,
          subjectScores,
          remarks: remarksMap[enr.studentId] ?? existingRes?.remarks ?? '',
        };
      });
      await saveExamMarksAndComputeRanks(activeExam, entries);
      await logActivity(currentUser, 'Published exam marks', activeExam.title, 'exams');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = () => {
    if (!activeExam) return;
    const displayed =
      currentUser.role === 'student'
        ? examResults.filter((r) => r.studentId === currentUser.uid)
        : examResults;
    exportReportToPdf({
      filename: `exam-${activeExam.title}`,
      instituteName,
      title: `${activeExam.title} (${activeExam.classTitle})`,
      subtitle: activeExam.examDate,
      columns: [
        { header: t.rank, key: 'rank' },
        { header: t.fullNameLabel, key: 'studentName' },
        { header: t.totalMarks, key: 'total' },
        { header: t.percentage, key: 'percentage' },
        { header: t.remarksLabel, key: 'remarks' },
      ],
      rows: displayed.map((r) => ({
        rank: `#${r.rank}`,
        studentName: r.studentName,
        total: `${r.totalMarks}/${r.maxTotalMarks}`,
        percentage: `${r.percentage}%`,
        remarks: r.remarks || '-',
      })),
    });
  };

  const handleExportExcel = () => {
    if (!activeExam) return;
    const displayed =
      currentUser.role === 'student'
        ? examResults.filter((r) => r.studentId === currentUser.uid)
        : examResults;
    exportToExcel(
      `exam-${activeExam.title}`,
      activeExam.title,
      [
        { header: t.rank, key: 'rank' },
        { header: t.fullNameLabel, key: 'studentName' },
        { header: t.totalMarks, key: 'totalMarks' },
        { header: t.maxMarksLabel, key: 'maxTotalMarks' },
        { header: t.percentage, key: 'percentage' },
        { header: t.remarksLabel, key: 'remarks' },
      ],
      displayed.map((r) => ({
        rank: r.rank,
        studentName: r.studentName,
        totalMarks: r.totalMarks,
        maxTotalMarks: r.maxTotalMarks,
        percentage: r.percentage,
        remarks: r.remarks || '',
      }))
    );
  };

  const chartData = examResults.slice(0, 6).map((r) => ({
    label: r.studentName,
    value: r.percentage,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <GraduationCap className="w-5 h-5 accent-text" />
          <span>{t.navExams}</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {activeExam && examResults.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportPdf}
                className="glass-panel px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.exportPdf}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="glass-panel px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t.exportExcel}</span>
              </button>
            </>
          )}
          {isStaff && (
            <button
              type="button"
              onClick={() => setShowCreate((p) => !p)}
              className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.createExamTitle}</span>
            </button>
          )}
        </div>
      </div>

      {/* Create Exam Form */}
      {showCreate && isStaff && (
        <form onSubmit={handleCreateExam} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">{t.createExamTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.examTitleLabel}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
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
              <label className="text-xs font-semibold">{t.examDateLabel}</label>
              <input
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.maxMarksLabel}</label>
              <input
                type="number"
                min={1}
                required
                value={maxMarks}
                onChange={(e) => setMaxMarks(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-semibold">{t.subjectsListLabel}</label>
              <input
                type="text"
                required
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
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

      {/* Exam Selector */}
      {visibleExams.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-xs text-slate-500">
          {t.noData}
        </div>
      ) : (
        <>
          <div className="glass-panel rounded-2xl p-4">
            <select
              value={activeExam?.id || ''}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              {visibleExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} — {ex.classTitle} ({ex.examDate})
                </option>
              ))}
            </select>
          </div>

          {activeExam && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Marks Entry / Results Table */}
              <div className="lg:col-span-8 glass-panel rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">
                    {isStaff ? t.enterMarksTitle : t.examResultsTitle}
                  </h2>
                  {isStaff && examEnrollments.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveAllMarks}
                      className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      {busy ? t.loading : t.saveMarksCalculateRanks}
                    </button>
                  )}
                </div>

                {isStaff ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100/80 dark:bg-slate-900/80">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">{t.fullNameLabel}</th>
                          {activeExam.subjects.map((sub) => (
                            <th key={sub} className="py-2.5 px-3 font-semibold">
                              {sub} ({activeExam.maxMarks})
                            </th>
                          ))}
                          <th className="py-2.5 px-3 font-semibold">{t.totalMarks}</th>
                          <th className="py-2.5 px-3 font-semibold">{t.percentage}</th>
                          <th className="py-2.5 px-3 font-semibold">{t.rank}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                        {examEnrollments.map((enr) => {
                          const existingRes = examResults.find((r) => r.studentId === enr.studentId);
                          return (
                            <tr key={enr.id}>
                              <td className="py-2.5 px-3 font-semibold">{enr.studentName}</td>
                              {activeExam.subjects.map((sub) => {
                                const savedVal =
                                  existingRes?.subjectScores.find((s) => s.subject === sub)?.marks ??
                                  0;
                                const val = marksGrid[enr.studentId]?.[sub] ?? savedVal;
                                return (
                                  <td key={sub} className="py-2 px-3">
                                    <input
                                      type="number"
                                      min={0}
                                      max={activeExam.maxMarks}
                                      value={val}
                                      onChange={(e) =>
                                        setMarksGrid((prev) => ({
                                          ...prev,
                                          [enr.studentId]: {
                                            ...(prev[enr.studentId] || {}),
                                            [sub]: Number(e.target.value),
                                          },
                                        }))
                                      }
                                      className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-tabular"
                                    />
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-3 font-mono-tabular font-bold">
                                {existingRes ? `${existingRes.totalMarks}/${existingRes.maxTotalMarks}` : '-'}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular">
                                {existingRes ? `${existingRes.percentage}%` : '-'}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular font-bold">
                                {existingRes ? `#${existingRes.rank}` : '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {examResults
                      .filter((r) => r.studentId === currentUser.uid)
                      .map((r) => (
                        <div
                          key={r.id}
                          className="p-4 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold">{t.studentReportCard}</span>
                            <span className="font-mono-tabular font-bold text-sm accent-text">
                              {r.percentage}% · {t.rank} #{r.rank}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                            {r.subjectScores.map((s) => (
                              <div key={s.subject}>
                                <span className="text-slate-500">{s.subject}: </span>
                                <span className="font-mono-tabular font-semibold">
                                  {s.marks}/{s.maxMarks}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Exam Statistics Chart */}
              <div className="lg:col-span-4 glass-panel rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold">{t.classPerformanceChart}</h2>
                {chartData.length > 0 ? (
                  <BarMetricChart data={chartData} unit="%" />
                ) : (
                  <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
