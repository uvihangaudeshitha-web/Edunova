import React from 'react';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { exportReportToPdf, exportToExcel } from '../utils/exportUtils';
import { AreaTrendChart, BarMetricChart } from './Charts';
import type {
  AppLanguage,
  AttendanceRecord,
  Enrollment,
  ExamResult,
  ManagedProfile,
  PaymentRecord,
  TuitionClass,
} from '../types/edunova';

interface AnalyticsReportsViewProps {
  language: AppLanguage;
  instituteName: string;
  currency: string;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  attendanceRecords: AttendanceRecord[];
  examResults: ExamResult[];
  payments: PaymentRecord[];
  profiles: ManagedProfile[];
}

export function AnalyticsReportsView({
  language,
  instituteName,
  currency,
  classes,
  enrollments,
  attendanceRecords,
  examResults,
  payments,
  profiles,
}: AnalyticsReportsViewProps) {
  const t = getTranslations(language);

  // Monthly revenue bars
  const revByMonth = new Map<string, number>();
  payments.forEach((p) => {
    revByMonth.set(p.billingMonth, (revByMonth.get(p.billingMonth) || 0) + p.amount);
  });
  const revenueBars = Array.from(revByMonth.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([label, value]) => ({ label, value }));

  // Attendance trend (last 7 dates present in records or last 7 days)
  const attendanceTrend = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const iso = d.toISOString().slice(0, 10);
    const dayRecs = attendanceRecords.filter((r) => r.date === iso);
    const pres = dayRecs.filter((r) => r.status !== 'absent').length;
    return {
      label: iso.slice(5),
      value: dayRecs.length > 0 ? Math.round((pres / dayRecs.length) * 100) : 0,
    };
  });

  // Class average exam score bars
  const classPerfBars = classes.slice(0, 6).map((cls) => {
    const clsRes = examResults.filter((r) => r.classId === cls.id);
    const avg =
      clsRes.length > 0
        ? Math.round(clsRes.reduce((s, r) => s + r.percentage, 0) / clsRes.length)
        : 0;
    return { label: cls.title, value: avg };
  });

  // Teacher activity: classes taught + attendance sessions/records marked
  const teacherMap = new Map<string, number>();
  classes.forEach((c) => {
    teacherMap.set(c.teacherName, (teacherMap.get(c.teacherName) || 0) + 1);
  });
  const teacherActivityBars = Array.from(teacherMap.entries()).map(([label, value]) => ({
    label,
    value,
  }));

  const handleExportPdf = () => {
    exportReportToPdf({
      filename: `${instituteName.toLowerCase()}-analytics-report`,
      instituteName,
      title: t.analyticsTitle,
      summaryItems: [
        {
          label: t.totalStudents,
          value: String(profiles.filter((p) => p.role === 'student').length),
        },
        { label: t.totalClasses, value: String(classes.length) },
        {
          label: t.monthlyRevenue,
          value: `${currency} ${payments.reduce((s, p) => s + p.amount, 0).toLocaleString()}`,
        },
      ],
      columns: [
        { header: t.classTitleLabel, key: 'title' },
        { header: t.teacherLabel, key: 'teacher' },
        { header: t.gradeLabel, key: 'grade' },
        { header: t.enrolledStudentsCount, key: 'enrolled' },
        { header: t.monthlyFeeLabel, key: 'fee' },
      ],
      rows: classes.map((c) => ({
        title: c.title,
        teacher: c.teacherName,
        grade: `${t.gradePrefix} ${c.grade}`,
        enrolled: `${c.enrolledCount}/${c.capacity}`,
        fee: `${currency} ${c.monthlyFee.toLocaleString()}`,
      })),
    });
  };

  const handleExportExcel = () => {
    exportToExcel(
      `${instituteName.toLowerCase()}-analytics`,
      t.analyticsTitle,
      [
        { header: t.classTitleLabel, key: 'title' },
        { header: t.subjectLabel, key: 'subject' },
        { header: t.teacherLabel, key: 'teacherName' },
        { header: t.gradeLabel, key: 'grade' },
        { header: t.enrolledStudentsCount, key: 'enrolledCount' },
        { header: t.capacityLabel, key: 'capacity' },
        { header: t.monthlyFeeLabel, key: 'monthlyFee' },
      ],
      classes.map((c) => ({
        title: c.title,
        subject: c.subject,
        teacherName: c.teacherName,
        grade: c.grade,
        enrolledCount: c.enrolledCount,
        capacity: c.capacity,
        monthlyFee: c.monthlyFee,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <BarChart3 className="w-5 h-5 accent-text" />
          <span>{t.analyticsTitle}</span>
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportPdf}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="glass-panel px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{t.exportExcel}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">{t.attendanceTrends}</h2>
          <AreaTrendChart data={attendanceTrend} unit="%" />
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">{t.monthlyRevenueChart}</h2>
          {revenueBars.length > 0 ? (
            <BarMetricChart data={revenueBars} unit={currency} />
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">{t.classPerformanceChart}</h2>
          {classPerfBars.length > 0 ? (
            <BarMetricChart data={classPerfBars} unit="%" />
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">{t.teacherActivityStats}</h2>
          {teacherActivityBars.length > 0 ? (
            <BarMetricChart data={teacherActivityBars} unit={t.navClasses} />
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
          )}
        </div>
      </div>

      {/* Enrollment Summary Table */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold">{t.enrollmentGrowth}</h2>
        <p className="text-xs font-mono-tabular text-slate-500">
          {t.totalStudents}: {profiles.filter((p) => p.role === 'student').length} · {t.enrolledClasses}: {enrollments.length}
        </p>
      </div>
    </div>
  );
}
