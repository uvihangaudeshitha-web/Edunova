import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, sanitizeId } from '../lib/firebase';
import type {
  ActivityLog,
  Announcement,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  AttendanceSession,
  ClassCode,
  ClassSecret,
  Enrollment,
  Exam,
  ExamResult,
  InstituteSettings,
  ManagedProfile,
  NotificationItem,
  PasswordRecoveryRequest,
  PaymentRecord,
  SubjectScore,
  TuitionClass,
  UserAccount,
  UserRole,
} from '../types/edunova';

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function generateRegistrationCode(subject: string, grade: number): string {
  const cleanSub = subject.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'CLS';
  const rand = Math.random().toString(36).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
  return `${cleanSub}${grade}${rand}`;
}

// 1. Institute Settings
export async function getOrInitInstituteSettings(uid: string, canWrite: boolean): Promise<InstituteSettings> {
  const path = 'settings/institute';
  try {
    const snap = await getDoc(doc(db, 'settings', 'institute'));
    if (snap.exists()) {
      return snap.data() as InstituteSettings;
    }
    const defaults: InstituteSettings = {
      appName: 'EDUNOVA',
      tagline: 'Smart Tuition & Academic Excellence',
      academicYear: String(new Date().getFullYear()),
      currency: 'LKR',
      accentColor: 'navy',
      defaultLanguage: 'si',
      gradesEnabled: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (canWrite) {
      await setDoc(doc(db, 'settings', 'institute'), defaults);
    }
    return defaults;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateInstituteSettings(
  uid: string,
  updates: Partial<InstituteSettings>
): Promise<void> {
  const path = 'settings/institute';
  try {
    await setDoc(
      doc(db, 'settings', 'institute'),
      {
        appName: (updates.appName || 'EDUNOVA').slice(0, 60),
        tagline: (updates.tagline || '').slice(0, 140),
        academicYear: (updates.academicYear || '2026').slice(0, 20),
        currency: (updates.currency || 'LKR').slice(0, 10),
        accentColor: updates.accentColor || 'navy',
        defaultLanguage: updates.defaultLanguage || 'si',
        gradesEnabled: updates.gradesEnabled ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// 2. User Account & Roles
export async function getUserAccount(uid: string): Promise<UserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserAccount) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createOrUpdateUserAccount(
  uid: string,
  data: Omit<UserAccount, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid), {
        ...data,
        uid,
        fullName: data.fullName.slice(0, 100),
        phone: data.phone.slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (data.role === 'admin') {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          assignedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
    } else {
      await updateDoc(doc(db, 'users', uid), {
        fullName: data.fullName.slice(0, 100),
        phone: data.phone.slice(0, 20),
        email: (data.email || '').slice(0, 120),
        grade: data.grade ?? 0,
        language: data.language,
        theme: data.theme,
        accentColor: data.accentColor || 'navy',
        teacherSubject: (data.teacherSubject || '').slice(0, 100),
        guardianPhone: (data.guardianPhone || '').slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminChangeUserRole(
  adminUid: string,
  targetUser: UserAccount,
  newRole: UserRole
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });
    if (newRole === 'admin') {
      batch.set(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        assignedBy: adminUid,
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'teachers', targetUser.uid));
    } else if (newRole === 'teacher') {
      batch.set(doc(db, 'teachers', targetUser.uid), {
        uid: targetUser.uid,
        assignedBy: adminUid,
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'admins', targetUser.uid));
    } else {
      batch.delete(doc(db, 'admins', targetUser.uid));
      batch.delete(doc(db, 'teachers', targetUser.uid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// 3. Managed Profiles (Admin/Teacher Directory)
export async function saveManagedProfile(
  adminUid: string,
  profile: Omit<ManagedProfile, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId(profile.role === 'teacher' ? 'tch' : 'stu');
  const path = `managed_profiles/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'managed_profiles', id), {
        fullName: profile.fullName.slice(0, 100),
        phone: profile.phone.slice(0, 20),
        email: (profile.email || '').slice(0, 120),
        role: profile.role,
        grade: profile.grade ?? 0,
        subject: (profile.subject || '').slice(0, 100),
        guardianPhone: (profile.guardianPhone || '').slice(0, 20),
        status: profile.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'managed_profiles', id), {
        fullName: profile.fullName.slice(0, 100),
        phone: profile.phone.slice(0, 20),
        email: (profile.email || '').slice(0, 120),
        role: profile.role,
        grade: profile.grade ?? 0,
        subject: (profile.subject || '').slice(0, 100),
        guardianPhone: (profile.guardianPhone || '').slice(0, 20),
        linkedUid: profile.linkedUid || '',
        status: profile.status || 'active',
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteManagedProfile(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'managed_profiles', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `managed_profiles/${id}`);
  }
}

// 4. Classes, Secrets & Registration Codes
export async function createOrUpdateClass(
  classData: Omit<TuitionClass, 'id' | 'enrolledCount' | 'createdAt' | 'updatedAt'>,
  registrationCode: string,
  existingId?: string,
  currentEnrolledCount = 0
): Promise<string> {
  const classId = existingId || generateId('cls');
  const cleanCode = registrationCode.toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 20);
  const path = `classes/${classId}`;
  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'classes', classId), {
        title: classData.title.slice(0, 120),
        subject: classData.subject.slice(0, 80),
        grade: classData.grade,
        academicYear: classData.academicYear.slice(0, 20),
        teacherId: sanitizeId(classData.teacherId),
        teacherName: classData.teacherName.slice(0, 100),
        scheduleDay: classData.scheduleDay.slice(0, 30),
        startTime: classData.startTime.slice(0, 10),
        endTime: classData.endTime.slice(0, 10),
        room: (classData.room || '').slice(0, 50),
        monthlyFee: Number(classData.monthlyFee),
        capacity: Number(classData.capacity),
        enrolledCount: currentEnrolledCount,
        description: (classData.description || '').slice(0, 500),
        status: classData.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'classes', classId), {
        title: classData.title.slice(0, 120),
        subject: classData.subject.slice(0, 80),
        grade: classData.grade,
        academicYear: classData.academicYear.slice(0, 20),
        teacherId: sanitizeId(classData.teacherId),
        teacherName: classData.teacherName.slice(0, 100),
        scheduleDay: classData.scheduleDay.slice(0, 30),
        startTime: classData.startTime.slice(0, 10),
        endTime: classData.endTime.slice(0, 10),
        room: (classData.room || '').slice(0, 50),
        monthlyFee: Number(classData.monthlyFee),
        capacity: Number(classData.capacity),
        enrolledCount: 0,
        description: (classData.description || '').slice(0, 500),
        status: classData.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'class_secrets', classId), {
      classId,
      registrationCode: cleanCode,
      teacherId: sanitizeId(classData.teacherId),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'class_codes', cleanCode), {
      code: cleanCode,
      classId,
      classTitle: classData.title.slice(0, 120),
      subject: classData.subject.slice(0, 80),
      grade: classData.grade,
      teacherId: sanitizeId(classData.teacherId),
      teacherName: classData.teacherName.slice(0, 100),
      scheduleDay: classData.scheduleDay.slice(0, 30),
      startTime: classData.startTime.slice(0, 10),
      endTime: classData.endTime.slice(0, 10),
      monthlyFee: Number(classData.monthlyFee),
      status: classData.status,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return classId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteClass(classId: string, code?: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'classes', classId));
    batch.delete(doc(db, 'class_secrets', classId));
    if (code) {
      batch.delete(doc(db, 'class_codes', code));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `classes/${classId}`);
  }
}

// 5. Student Self-Enrollment with Registration Code
export async function joinClassByCode(
  codeRaw: string,
  student: { uid: string; fullName: string; phone: string }
): Promise<{ status: 'ok' | 'invalid' | 'already' | 'full'; classTitle?: string }> {
  const code = codeRaw.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '');
  if (code.length < 4) return { status: 'invalid' };
  const path = `class_codes/${code}`;
  try {
    const codeSnap = await getDoc(doc(db, 'class_codes', code));
    if (!codeSnap.exists()) return { status: 'invalid' };
    const codeInfo = codeSnap.data() as ClassCode;
    if (codeInfo.status !== 'active') return { status: 'invalid' };

    const classSnap = await getDoc(doc(db, 'classes', codeInfo.classId));
    if (!classSnap.exists()) return { status: 'invalid' };
    const cls = classSnap.data() as TuitionClass;

    const enrollmentId = `${codeInfo.classId}_${student.uid}`;
    const enrollSnap = await getDoc(doc(db, 'enrollments', enrollmentId));
    if (enrollSnap.exists()) {
      return { status: 'already', classTitle: cls.title };
    }
    if (cls.enrolledCount >= cls.capacity) {
      return { status: 'full', classTitle: cls.title };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'enrollments', enrollmentId), {
      classId: codeInfo.classId,
      classTitle: cls.title,
      subject: cls.subject,
      grade: cls.grade,
      teacherId: cls.teacherId,
      studentId: student.uid,
      studentName: student.fullName.slice(0, 100),
      studentPhone: student.phone.slice(0, 20),
      registrationCodeUsed: code,
      status: 'active',
      enrolledAt: serverTimestamp(),
    });
    batch.update(doc(db, 'classes', codeInfo.classId), {
      enrolledCount: cls.enrolledCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { status: 'ok', classTitle: cls.title };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminEnrollStudent(
  cls: TuitionClass,
  student: { id: string; fullName: string; phone: string }
): Promise<void> {
  const enrollmentId = `${cls.id}_${sanitizeId(student.id)}`;
  const path = `enrollments/${enrollmentId}`;
  try {
    const existing = await getDoc(doc(db, 'enrollments', enrollmentId));
    if (existing.exists()) return;

    const batch = writeBatch(db);
    batch.set(doc(db, 'enrollments', enrollmentId), {
      classId: cls.id,
      classTitle: cls.title,
      subject: cls.subject,
      grade: cls.grade,
      teacherId: cls.teacherId,
      studentId: sanitizeId(student.id),
      studentName: student.fullName.slice(0, 100),
      studentPhone: student.phone.slice(0, 20),
      registrationCodeUsed: 'ADMIN',
      status: 'active',
      enrolledAt: serverTimestamp(),
    });
    batch.update(doc(db, 'classes', cls.id), {
      enrolledCount: cls.enrolledCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// 6. Attendance Sessions & Records
export async function createQrSession(
  cls: TuitionClass,
  durationMinutes: number
): Promise<AttendanceSession> {
  const sessionId = generateId('att_sess');
  const qrToken = `${cls.id.slice(0, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  const expiresAtMs = Date.now() + durationMinutes * 60 * 1000;
  const payload = {
    classId: cls.id,
    classTitle: cls.title,
    teacherId: cls.teacherId,
    date: today,
    qrToken,
    expiresAtMs,
    status: 'open' as const,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'attendance_sessions', sessionId), payload);
    return { id: sessionId, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendance_sessions/${sessionId}`);
  }
}

export async function closeQrSession(sessionId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendance_sessions', sessionId), {
      status: 'closed',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance_sessions/${sessionId}`);
  }
}

export async function markManualAttendanceBatch(
  cls: TuitionClass,
  date: string,
  markedByUid: string,
  entries: { studentId: string; studentName: string; status: 'present' | 'absent' | 'late' }[]
): Promise<void> {
  const path = 'attendance_records';
  try {
    const batch = writeBatch(db);
    for (const entry of entries) {
      const recordId = `${date}_${cls.id}_${sanitizeId(entry.studentId)}`;
      batch.set(doc(db, 'attendance_records', recordId), {
        classId: cls.id,
        classTitle: cls.title,
        sessionId: '',
        date,
        studentId: sanitizeId(entry.studentId),
        studentName: entry.studentName.slice(0, 100),
        teacherId: cls.teacherId,
        status: entry.status,
        method: 'manual',
        verified: true,
        markedBy: markedByUid,
        markedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitStudentQrAttendance(
  sessionIdOrToken: string,
  student: { uid: string; fullName: string }
): Promise<'ok' | 'invalid' | 'expired' | 'duplicate'> {
  try {
    let sessionDoc: AttendanceSession | null = null;

    if (sessionIdOrToken.startsWith('att_sess_')) {
      const snap = await getDoc(doc(db, 'attendance_sessions', sessionIdOrToken));
      if (snap.exists()) {
        sessionDoc = { id: snap.id, ...(snap.data() as Omit<AttendanceSession, 'id'>) };
      }
    } else {
      // Check open sessions by token
      const q = query(
        collection(db, 'attendance_sessions'),
        where('qrToken', '==', sessionIdOrToken.trim().toUpperCase()),
        limit(1)
      );
      const snaps = await getDocs(q);
      if (!snaps.empty) {
        const d = snaps.docs[0];
        sessionDoc = { id: d.id, ...(d.data() as Omit<AttendanceSession, 'id'>) };
      }
    }

    if (!sessionDoc) return 'invalid';
    if (sessionDoc.status !== 'open' || Date.now() > sessionDoc.expiresAtMs) {
      return 'expired';
    }

    const recordId = `${sessionDoc.date}_${sessionDoc.classId}_${student.uid}`;
    const existing = await getDoc(doc(db, 'attendance_records', recordId));
    if (existing.exists()) {
      return 'duplicate';
    }

    await setDoc(doc(db, 'attendance_records', recordId), {
      classId: sessionDoc.classId,
      classTitle: sessionDoc.classTitle,
      sessionId: sessionDoc.id,
      date: sessionDoc.date,
      studentId: student.uid,
      studentName: student.fullName.slice(0, 100),
      teacherId: sessionDoc.teacherId,
      status: 'present',
      method: 'qr',
      verified: false,
      markedBy: student.uid,
      markedAt: serverTimestamp(),
    });
    return 'ok';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'attendance_records');
  }
}

export async function verifyAttendanceRecord(recordId: string, verifierUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendance_records', recordId), {
      verified: true,
      markedBy: verifierUid,
      markedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance_records/${recordId}`);
  }
}

// 7. Examinations & Marks
export async function createOrUpdateExam(
  exam: Omit<Exam, 'id' | 'createdAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('exm');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'exams', id), {
        ...exam,
        title: exam.title.slice(0, 120),
      });
    } else {
      await setDoc(doc(db, 'exams', id), {
        ...exam,
        title: exam.title.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `exams/${id}`);
  }
}

export async function saveExamMarksAndComputeRanks(
  exam: Exam,
  entries: { studentId: string; studentName: string; subjectScores: SubjectScore[]; remarks?: string }[]
): Promise<void> {
  try {
    const computed = entries.map((e) => {
      const totalMarks = e.subjectScores.reduce((sum, s) => sum + Number(s.marks || 0), 0);
      const maxTotalMarks = e.subjectScores.reduce((sum, s) => sum + Number(s.maxMarks || exam.maxMarks), 0) || 100;
      const percentage = Math.min(100, Math.round((totalMarks / maxTotalMarks) * 1000) / 10);
      return { ...e, totalMarks, maxTotalMarks, percentage };
    });

    // Sort descending by totalMarks to assign ranks (ties share rank)
    const sorted = [...computed].sort((a, b) => b.totalMarks - a.totalMarks);
    const rankMap = new Map<string, number>();
    let currentRank = 1;
    sorted.forEach((item, idx) => {
      if (idx > 0 && item.totalMarks < sorted[idx - 1].totalMarks) {
        currentRank = idx + 1;
      }
      rankMap.set(item.studentId, currentRank);
    });

    const batch = writeBatch(db);
    for (const item of computed) {
      const resultId = `${exam.id}_${sanitizeId(item.studentId)}`;
      batch.set(doc(db, 'exam_results', resultId), {
        examId: exam.id,
        examTitle: exam.title,
        classId: exam.classId,
        teacherId: exam.teacherId,
        studentId: sanitizeId(item.studentId),
        studentName: item.studentName.slice(0, 100),
        subjectScores: item.subjectScores,
        totalMarks: item.totalMarks,
        maxTotalMarks: item.maxTotalMarks,
        percentage: item.percentage,
        rank: rankMap.get(item.studentId) ?? 1,
        remarks: (item.remarks || '').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'exams', exam.id), { status: 'published' });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'exam_results');
  }
}

// 8. Assignments & Submissions
export async function createAssignment(data: Omit<Assignment, 'id' | 'createdAt'>): Promise<string> {
  const id = generateId('asg');
  try {
    await setDoc(doc(db, 'assignments', id), {
      ...data,
      title: data.title.slice(0, 120),
      description: (data.description || '').slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `assignments/${id}`);
  }
}

export async function submitStudentAssignment(
  assignment: Assignment,
  student: { uid: string; fullName: string },
  responseText: string
): Promise<void> {
  const submissionId = `${assignment.id}_${student.uid}`;
  try {
    await setDoc(doc(db, 'assignment_submissions', submissionId), {
      assignmentId: assignment.id,
      classId: assignment.classId,
      teacherId: assignment.teacherId,
      studentId: student.uid,
      studentName: student.fullName.slice(0, 100),
      responseText: responseText.slice(0, 2000),
      status: 'submitted',
      submittedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `assignment_submissions/${submissionId}`);
  }
}

export async function gradeSubmission(
  submissionId: string,
  score: number,
  feedback: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'assignment_submissions', submissionId), {
      score: Number(score),
      feedback: feedback.slice(0, 500),
      status: 'graded',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `assignment_submissions/${submissionId}`);
  }
}

// 9. Offline Financials (Cash & Bank Transfer only)
export async function recordOfflinePayment(
  adminUid: string,
  data: Omit<PaymentRecord, 'id' | 'receiptNo' | 'recordedBy' | 'paidAt'>
): Promise<string> {
  const id = generateId('pay');
  const receiptNo = `REC-${data.billingMonth.replace('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`;
  try {
    await setDoc(doc(db, 'payments', id), {
      receiptNo,
      studentId: sanitizeId(data.studentId),
      studentName: data.studentName.slice(0, 100),
      classId: sanitizeId(data.classId),
      classTitle: data.classTitle.slice(0, 120),
      billingMonth: data.billingMonth,
      amount: Number(data.amount),
      expectedFee: Number(data.expectedFee),
      method: data.method,
      bankReference: (data.bankReference || '').slice(0, 100),
      status: data.status,
      recordedBy: adminUid,
      notes: (data.notes || '').slice(0, 300),
      paidAt: serverTimestamp(),
    });
    return receiptNo;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payments/${id}`);
  }
}

// 10. Announcements, Notifications, Logs & Recovery
export async function publishAnnouncement(
  data: Omit<Announcement, 'id' | 'createdAt'>,
  recipientUserIds: string[]
): Promise<void> {
  const id = generateId('ann');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'announcements', id), {
      ...data,
      title: data.title.slice(0, 140),
      body: data.body.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
    for (const uid of recipientUserIds.slice(0, 200)) {
      const notifId = generateId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        userId: sanitizeId(uid),
        title: data.title.slice(0, 140),
        message: data.body.slice(0, 400),
        category: 'announcement',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function logActivity(
  actor: { uid: string; fullName: string; role: UserRole },
  action: string,
  details: string,
  category: string
): Promise<void> {
  const id = generateId('log');
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      actorId: actor.uid,
      actorName: actor.fullName.slice(0, 100),
      actorRole: actor.role,
      action: action.slice(0, 120),
      details: details.slice(0, 300),
      category: category.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking audit log
    console.warn('Activity log skipped:', err);
  }
}

export async function submitRecoveryRequest(
  phone: string,
  fullName: string,
  note: string
): Promise<void> {
  const id = generateId('rec');
  try {
    await setDoc(doc(db, 'password_recovery_requests', id), {
      phone: phone.slice(0, 20),
      fullName: fullName.slice(0, 100),
      note: note.slice(0, 200),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `password_recovery_requests/${id}`);
  }
}

export async function resolveRecoveryRequest(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'password_recovery_requests', id), {
      status: 'resolved',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `password_recovery_requests/${id}`);
  }
}

// 11. Real-time Subscription Helpers
export function subscribeCollection<T>(
  collectionName: string,
  constraints: Parameters<typeof query>[1][],
  onData: (items: T[]) => void
): Unsubscribe {
  const q = query(collection(db, collectionName), ...constraints);
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })) as T[];
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export { orderBy, where, limit };
