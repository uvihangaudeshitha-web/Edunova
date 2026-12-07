import React, { useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Plus,
  Printer,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { logActivity, recordOfflinePayment } from '../services/firestoreService';
import { exportReportToPdf, exportToExcel } from '../utils/exportUtils';
import { BarMetricChart } from './Charts';
import type {
  AppLanguage,
  Enrollment,
  ManagedProfile,
  PaymentRecord,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface FinancialModuleProps {
  language: AppLanguage;
  instituteName: string;
  currency: string;
  currentUser: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  students: ManagedProfile[];
  registeredUsers: UserAccount[];
  payments: PaymentRecord[];
}

export function FinancialModule({
  language,
  instituteName,
  currency,
  currentUser,
  classes,
  enrollments,
  students,
  registeredUsers,
  payments,
}: FinancialModuleProps) {
  const t = getTranslations(language);
  const isAdmin = currentUser.role === 'admin';

  const [showForm, setShowForm] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [billingMonth, setBillingMonth] = useState(new Date().toISOString().slice(0, 7));
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash');
  const [bankReference, setBankReference] = useState('');
  const [amount, setAmount] = useState<number>(classes[0]?.monthlyFee || 2500);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<PaymentRecord | null>(null);

  const studentPool = [
    ...registeredUsers
      .filter((u) => u.role === 'student')
      .map((u) => ({ id: u.uid, name: u.fullName, phone: u.phone })),
    ...students
      .filter((s) => !registeredUsers.some((u) => u.phone === s.phone))
      .map((s) => ({ id: s.linkedUid || s.id, name: s.fullName, phone: s.phone })),
  ];

  const visiblePayments = isAdmin
    ? payments
    : payments.filter((p) => p.studentId === currentUser.uid);

  const monthlyIncomeMap = new Map<string, number>();
  visiblePayments.forEach((p) => {
    monthlyIncomeMap.set(
      p.billingMonth,
      (monthlyIncomeMap.get(p.billingMonth) || 0) + Number(p.amount || 0)
    );
  });
  const monthlyIncomeBars = Array.from(monthlyIncomeMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([label, value]) => ({ label, value }));

  // Outstanding balances calculation for active enrollments in current billingMonth
  const currentMonth = new Date().toISOString().slice(0, 7);
  const outstandingList = isAdmin
    ? enrollments
        .filter((e) => e.status === 'active')
        .map((e) => {
          const cls = classes.find((c) => c.id === e.classId);
          const expected = cls?.monthlyFee || 0;
          const paid = payments
            .filter(
              (p) =>
                p.studentId === e.studentId &&
                p.classId === e.classId &&
                p.billingMonth === currentMonth
            )
            .reduce((s, p) => s + p.amount, 0);
          return {
            enrollment: e,
            expected,
            paid,
            balance: Math.max(0, expected - paid),
          };
        })
        .filter((x) => x.balance > 0)
    : [];

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentPool.find((s) => s.id === selectedStudentId) || studentPool[0];
    const cls = classes.find((c) => c.id === selectedClassId) || classes[0];
    if (!stu || !cls) return;

    setBusy(true);
    try {
      const expectedFee = cls.monthlyFee || 0;
      const status: 'paid' | 'partial' | 'pending' =
        amount >= expectedFee ? 'paid' : amount > 0 ? 'partial' : 'pending';
      const receiptNo = await recordOfflinePayment(currentUser.uid, {
        studentId: stu.id,
        studentName: stu.name,
        classId: cls.id,
        classTitle: cls.title,
        billingMonth,
        amount: Number(amount),
        expectedFee,
        method,
        bankReference: method === 'bank_transfer' ? bankReference.trim() : '',
        status,
        notes: notes.trim(),
      });
      await logActivity(
        currentUser,
        `Recorded ${method} payment`,
        `${receiptNo} · ${stu.name}`,
        'financials'
      );
      setShowForm(false);
      setBankReference('');
      setNotes('');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = () => {
    exportReportToPdf({
      filename: `financial-ledger-${currentMonth}`,
      instituteName,
      title: t.monthlyIncomeReport,
      subtitle: t.offlineNoticeBanner,
      columns: [
        { header: t.receiptNoLabel, key: 'receiptNo' },
        { header: t.fullNameLabel, key: 'studentName' },
        { header: t.classTitleLabel, key: 'classTitle' },
        { header: t.billingMonthLabel, key: 'billingMonth' },
        { header: t.paymentMethodLabel, key: 'method' },
        { header: t.amountPaidLabel, key: 'amount' },
      ],
      rows: visiblePayments.map((p) => ({
        receiptNo: p.receiptNo,
        studentName: p.studentName,
        classTitle: p.classTitle,
        billingMonth: p.billingMonth,
        method: p.method === 'cash' ? t.methodCash : t.methodBankTransfer,
        amount: `${currency} ${p.amount.toLocaleString()}`,
      })),
    });
  };

  const handleExportExcel = () => {
    exportToExcel(
      `financial-ledger-${currentMonth}`,
      t.navFinancials,
      [
        { header: t.receiptNoLabel, key: 'receiptNo' },
        { header: t.fullNameLabel, key: 'studentName' },
        { header: t.classTitleLabel, key: 'classTitle' },
        { header: t.billingMonthLabel, key: 'billingMonth' },
        { header: t.paymentMethodLabel, key: 'method' },
        { header: t.bankRefLabel, key: 'bankReference' },
        { header: t.amountPaidLabel, key: 'amount' },
        { header: t.status, key: 'status' },
      ],
      visiblePayments.map((p) => ({
        receiptNo: p.receiptNo,
        studentName: p.studentName,
        classTitle: p.classTitle,
        billingMonth: p.billingMonth,
        method: p.method === 'cash' ? t.methodCash : t.methodBankTransfer,
        bankReference: p.bankReference || '-',
        amount: p.amount,
        status: p.status,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <CreditCard className="w-5 h-5 accent-text" />
          <span>{t.navFinancials}</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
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
            <span>{t.exportExcel}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowForm((p) => !p)}
              className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.recordOfflinePayment}</span>
            </button>
          )}
        </div>
      </div>

      {/* Explicit Offline-Only Policy Notice */}
      <div className="glass-panel rounded-2xl p-4 text-xs text-slate-700 dark:text-slate-200 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 accent-text shrink-0 mt-0.5" />
        <span>{t.offlineNoticeBanner}</span>
      </div>

      {/* Record Payment Form (Admin Only) */}
      {showForm && isAdmin && (
        <form onSubmit={handleRecordPayment} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold">{t.recordOfflinePayment}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.studentsTab}</label>
              <select
                required
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="">{t.studentsTab}...</option>
                {studentPool.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.phone})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.selectClassLabel}</label>
              <select
                required
                value={selectedClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  const cls = classes.find((c) => c.id === e.target.value);
                  if (cls) setAmount(cls.monthlyFee);
                }}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({currency} {c.monthlyFee})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.billingMonthLabel}</label>
              <input
                type="month"
                required
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.paymentMethodLabel}</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'cash' | 'bank_transfer')}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="cash">{t.methodCash}</option>
                <option value="bank_transfer">{t.methodBankTransfer}</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.amountPaidLabel}</label>
              <input
                type="number"
                min={0}
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
              />
            </div>
            {method === 'bank_transfer' ? (
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t.bankRefLabel}</label>
                <input
                  type="text"
                  required
                  value={bankReference}
                  onChange={(e) => setBankReference(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t.notes}</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
            )}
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

      {/* Printable Receipt Modal */}
      {receiptPreview && (
        <div className="glass-panel rounded-2xl p-6 space-y-4 border-2 border-blue-600/30">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">{instituteName}</h2>
              <p className="text-xs text-slate-500 font-mono-tabular">
                {t.receiptNoLabel}: {receiptPreview.receiptNo}
              </p>
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.printReceipt}</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                {t.close}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-t border-slate-200 dark:border-slate-800 pt-3">
            <div>
              <p className="text-slate-500">{t.fullNameLabel}</p>
              <p className="font-semibold">{receiptPreview.studentName}</p>
            </div>
            <div>
              <p className="text-slate-500">{t.classTitleLabel}</p>
              <p className="font-semibold">{receiptPreview.classTitle}</p>
            </div>
            <div>
              <p className="text-slate-500">{t.billingMonthLabel}</p>
              <p className="font-mono-tabular font-semibold">{receiptPreview.billingMonth}</p>
            </div>
            <div>
              <p className="text-slate-500">{t.amountPaidLabel}</p>
              <p className="font-mono-tabular font-bold text-sm">
                {currency} {receiptPreview.amount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Ledger Table */}
        <div className="lg:col-span-8 glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-900/80">
                <tr>
                  <th className="py-3 px-4 font-semibold">{t.receiptNoLabel}</th>
                  <th className="py-3 px-4 font-semibold">{t.fullNameLabel}</th>
                  <th className="py-3 px-4 font-semibold">{t.classTitleLabel}</th>
                  <th className="py-3 px-4 font-semibold">{t.paymentMethodLabel}</th>
                  <th className="py-3 px-4 font-semibold text-right">{t.amountPaidLabel}</th>
                  <th className="py-3 px-4 font-semibold text-right">{t.printReceipt}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {visiblePayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      {t.noData}
                    </td>
                  </tr>
                ) : (
                  visiblePayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono-tabular font-semibold">{p.receiptNo}</td>
                      <td className="py-3 px-4">{p.studentName}</td>
                      <td className="py-3 px-4">
                        <div>{p.classTitle}</div>
                        <div className="text-[11px] font-mono-tabular text-slate-500">
                          {p.billingMonth}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1">
                          {p.method === 'cash' ? (
                            <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Building2 className="w-3.5 h-3.5 text-blue-600" />
                          )}
                          <span>
                            {p.method === 'cash' ? t.methodCash : t.methodBankTransfer}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-bold">
                        {currency} {p.amount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptPreview(p)}
                          className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Income Summary & Outstanding Balances */}
        <div className="lg:col-span-4 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold">{t.monthlyIncomeReport}</h2>
            {monthlyIncomeBars.length > 0 ? (
              <BarMetricChart data={monthlyIncomeBars} unit={currency} />
            ) : (
              <p className="text-xs text-slate-500 py-6 text-center">{t.noData}</p>
            )}
          </div>

          {isAdmin && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 accent-text" />
                <span>{t.outstandingPayments} ({currentMonth})</span>
              </h2>
              {outstandingList.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">{t.noData}</p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-60 overflow-y-auto">
                  {outstandingList.map((item) => (
                    <div
                      key={item.enrollment.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{item.enrollment.studentName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.enrollment.classTitle}
                        </p>
                      </div>
                      <span className="font-mono-tabular font-bold text-rose-600 dark:text-rose-400 shrink-0">
                        {currency} {item.balance.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
