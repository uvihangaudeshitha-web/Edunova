import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  CalendarCheck,
  Camera,
  CheckCircle2,
  Clock,
  QrCode,
  ShieldCheck,
  StopCircle,
  XCircle,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  closeQrSession,
  createQrSession,
  logActivity,
  markManualAttendanceBatch,
  submitStudentQrAttendance,
  verifyAttendanceRecord,
} from '../services/firestoreService';
import type {
  AppLanguage,
  AttendanceRecord,
  AttendanceSession,
  Enrollment,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface AttendanceModuleProps {
  language: AppLanguage;
  currentUser: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
}

export function AttendanceModule({
  language,
  currentUser,
  classes,
  enrollments,
  sessions,
  records,
}: AttendanceModuleProps) {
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

  const [tab, setTab] = useState<'manual' | 'qr' | 'reports'>(isStaff ? 'manual' : 'qr');
  const [selectedClassId, setSelectedClassId] = useState<string>(myClasses[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [manualStatuses, setManualStatuses] = useState<Record<string, 'present' | 'absent' | 'late'>>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // QR Teacher state
  const [durationMins, setDurationMins] = useState<number>(15);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(Date.now());

  // QR Student state
  const [tokenInput, setTokenInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Report Period
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const activeClass = myClasses.find((c) => c.id === selectedClassId) || myClasses[0];
  const classEnrollments = enrollments.filter(
    (e) => e.classId === activeClass?.id && e.status === 'active'
  );

  const openSession = sessions.find(
    (s) => s.classId === activeClass?.id && s.status === 'open' && s.expiresAtMs > nowMs
  );

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (openSession) {
      QRCode.toDataURL(openSession.id, { width: 240, margin: 2 })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(''));
    } else {
      setQrDataUrl('');
    }
  }, [openSession?.id]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const handleSaveManual = async () => {
    if (!activeClass || classEnrollments.length === 0) return;
    setBusy(true);
    setStatusMessage('');
    try {
      const entries = classEnrollments.map((enr) => ({
        studentId: enr.studentId,
        studentName: enr.studentName,
        status: manualStatuses[enr.studentId] || 'present',
      }));
      await markManualAttendanceBatch(activeClass, selectedDate, currentUser.uid, entries);
      await logActivity(currentUser, 'Marked manual attendance', activeClass.title, 'attendance');
      setStatusMessage(t.attendanceSavedMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateQrSession = async () => {
    if (!activeClass) return;
    setBusy(true);
    try {
      await createQrSession(activeClass, durationMins);
      await logActivity(currentUser, 'Started QR attendance', activeClass.title, 'attendance');
    } finally {
      setBusy(false);
    }
  };

  const handleStudentSubmitQr = async (code: string) => {
    if (!code.trim()) return;
    setBusy(true);
    setStatusMessage('');
    try {
      const res = await submitStudentQrAttendance(code.trim(), {
        uid: currentUser.uid,
        fullName: currentUser.fullName,
      });
      if (res === 'ok') {
        setStatusMessage(t.attendanceSavedMsg);
        setTokenInput('');
      } else if (res === 'duplicate') {
        setStatusMessage(t.errDuplicateAttendance);
      } else if (res === 'expired') {
        setStatusMessage(t.errSessionExpired);
      } else {
        setStatusMessage(t.errInvalidClassCode);
      }
    } finally {
      setBusy(false);
    }
  };

  const startScanner = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          requestAnimationFrame(scanFrame);
        }
      }, 100);
    } catch {
      setStatusMessage(t.errGeneric);
    }
  };

  const stopScanner = () => {
    setScanning(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };

  const scanFrame = () => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.height = video.videoHeight;
      canvas.width = video.videoWidth;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          stopScanner();
          handleStudentSubmitQr(decoded.data);
          return;
        }
      }
    }
    if (streamRef.current) {
      requestAnimationFrame(scanFrame);
    }
  };

  // Filtered reports
  const nowDate = new Date();
  const filteredReportRecords = records.filter((r) => {
    if (!isStaff && r.studentId !== currentUser.uid) return false;
    if (activeClass && r.classId !== activeClass.id) return false;
    if (reportPeriod === 'daily') return r.date === selectedDate;
    if (reportPeriod === 'weekly') {
      const diff = (nowDate.getTime() - new Date(r.date).getTime()) / (1000 * 60 * 60 * 24);
      return diff >= -1 && diff <= 7;
    }
    return r.date.slice(0, 7) === selectedDate.slice(0, 7);
  });

  const remainingSecs = openSession ? Math.max(0, Math.floor((openSession.expiresAtMs - nowMs) / 1000)) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <CalendarCheck className="w-5 h-5 accent-text" />
          <span>{t.navAttendance}</span>
        </h1>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
          {isStaff && (
            <button
              type="button"
              onClick={() => setTab('manual')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tab === 'manual' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''
              }`}
            >
              {t.manualAttendanceTab}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('qr')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === 'qr' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''
            }`}
          >
            {t.qrAttendanceTab}
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === 'reports' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''
            }`}
          >
            {t.attendanceReportsTab}
          </button>
        </div>
      </div>

      {/* Class & Date Selector */}
      {myClasses.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.selectClassLabel}</label>
            <select
              value={activeClass?.id || ''}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              {myClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({t.gradePrefix} {c.grade})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.date}</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-tabular"
            />
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="glass-panel rounded-xl px-4 py-3 text-xs font-semibold accent-text">
          {statusMessage}
        </div>
      )}

      {/* Manual Attendance */}
      {tab === 'manual' && isStaff && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          {classEnrollments.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">{t.noData}</p>
          ) : (
            <>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {classEnrollments.map((enr) => {
                  const currentStatus = manualStatuses[enr.studentId] || 'present';
                  return (
                    <div
                      key={enr.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold">{enr.studentName}</p>
                        <p className="text-xs font-mono-tabular text-slate-500">{enr.studentPhone}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(['present', 'late', 'absent'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setManualStatuses((prev) => ({ ...prev, [enr.studentId]: st }))
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                              currentStatus === st
                                ? st === 'present'
                                  ? 'bg-emerald-600 text-white'
                                  : st === 'late'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-rose-600 text-white'
                                : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {st === 'present' ? t.present : st === 'late' ? t.late : t.absent}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveManual}
                  className="accent-btn px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {busy ? t.loading : t.saveAttendance}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* QR Code Attendance */}
      {tab === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isStaff ? (
            <>
              <div className="glass-panel rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <QrCode className="w-4 h-4 accent-text" />
                  <span>{t.qrAttendanceTab}</span>
                </h2>

                {openSession ? (
                  <div className="flex flex-col items-center text-center space-y-3 py-2">
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt="Attendance QR"
                        className="w-56 h-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-2"
                      />
                    )}
                    <div className="text-xs space-y-1">
                      <p className="font-mono-tabular font-bold text-base">
                        {openSession.qrToken}
                      </p>
                      <p className="text-slate-500 font-mono-tabular flex items-center justify-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {Math.floor(remainingSecs / 60)}:
                          {String(remainingSecs % 60).padStart(2, '0')}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => closeQrSession(openSession.id)}
                      className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.closeQrSession}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">{t.sessionDurationLabel}</label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={durationMins}
                        onChange={(e) => setDurationMins(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy || !activeClass}
                      onClick={handleCreateQrSession}
                      className="w-full accent-btn py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      {t.generateQrSession}
                    </button>
                  </div>
                )}
              </div>

              {/* Teacher Verification Feed */}
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 accent-text" />
                  <span>{t.verified} / {t.pendingVerification}</span>
                </h2>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
                  {records
                    .filter((r) => r.classId === activeClass?.id && r.date === selectedDate)
                    .map((rec) => (
                      <div key={rec.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold">{rec.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            {rec.method.toUpperCase()} · {rec.status}
                          </p>
                        </div>
                        {rec.verified ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.verified}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => verifyAttendanceRecord(rec.id, currentUser.uid)}
                            className="accent-btn px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            {t.verifyQrBtn}
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </>
          ) : (
            /* Student QR Scanner & Manual Token Fallback */
            <div className="lg:col-span-2 glass-panel rounded-2xl p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <QrCode className="w-4 h-4 accent-text" />
                  <span>{t.scanQrStudentBtn}</span>
                </h2>
                {!scanning ? (
                  <button
                    type="button"
                    onClick={startScanner}
                    className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer w-fit"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{t.startCameraScan}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopScanner}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer w-fit"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>{t.stopCameraScan}</span>
                  </button>
                )}
              </div>

              {scanning && (
                <div className="flex flex-col items-center">
                  <video
                    ref={videoRef}
                    className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700"
                  />
                  <canvas ref={canvasRef} className="hidden" />
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleStudentSubmitQr(tokenInput);
                }}
                className="flex flex-col sm:flex-row gap-3 sm:items-end"
              >
                <div className="flex-1 space-y-1">
                  <label className="text-xs font-semibold">{t.manualTokenFallback}</label>
                  <input
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                    placeholder="CLS123-ABCDEF"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-tabular uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="accent-btn px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {t.markMyAttendanceBtn}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Attendance Reports (Daily / Weekly / Monthly) */}
      {tab === 'reports' && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
              {(['daily', 'weekly', 'monthly'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setReportPeriod(period)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    reportPeriod === period ? 'bg-white dark:bg-slate-900 shadow-sm' : ''
                  }`}
                >
                  {period === 'daily'
                    ? t.dailyReport
                    : period === 'weekly'
                    ? t.weeklyReport
                    : t.monthlyReport}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono-tabular font-semibold">
              {filteredReportRecords.length} {t.navAttendance}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">{t.date}</th>
                  <th className="py-2.5 px-3 font-semibold">{t.fullNameLabel}</th>
                  <th className="py-2.5 px-3 font-semibold">{t.classTitleLabel}</th>
                  <th className="py-2.5 px-3 font-semibold">{t.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {filteredReportRecords.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      {t.noData}
                    </td>
                  </tr>
                ) : (
                  filteredReportRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2.5 px-3 font-mono-tabular">{rec.date}</td>
                      <td className="py-2.5 px-3 font-semibold">{rec.studentName}</td>
                      <td className="py-2.5 px-3">{rec.classTitle}</td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          {rec.status === 'absent' ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span>
                            {rec.status === 'present'
                              ? t.present
                              : rec.status === 'late'
                              ? t.late
                              : t.absent}
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
