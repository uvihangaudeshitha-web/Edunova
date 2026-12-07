export type UserRole = 'admin' | 'teacher' | 'student';
export type AppLanguage = 'si' | 'en';
export type ThemeMode = 'light' | 'dark';
export type AccentColor = 'navy' | 'cobalt' | 'emerald' | 'indigo' | 'amber';

export interface InstituteSettings {
  appName: string;
  tagline?: string;
  academicYear: string;
  currency: string;
  accentColor: AccentColor;
  defaultLanguage: AppLanguage;
  gradesEnabled?: number[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface UserAccount {
  uid: string;
  fullName: string;
  phone: string;
  email?: string;
  role: UserRole;
  grade?: number;
  language: AppLanguage;
  theme: ThemeMode;
  accentColor?: AccentColor;
  status: 'active' | 'inactive';
  teacherSubject?: string;
  guardianPhone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ManagedProfile {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  role: 'teacher' | 'student';
  grade?: number;
  subject?: string;
  guardianPhone?: string;
  linkedUid?: string;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TuitionClass {
  id: string;
  title: string;
  subject: string;
  grade: number;
  academicYear: string;
  teacherId: string;
  teacherName: string;
  scheduleDay: string;
  startTime: string;
  endTime: string;
  room?: string;
  monthlyFee: number;
  capacity: number;
  enrolledCount: number;
  description?: string;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassSecret {
  classId: string;
  registrationCode: string;
  teacherId: string;
  updatedAt?: unknown;
}

export interface ClassCode {
  code: string;
  classId: string;
  classTitle: string;
  subject: string;
  grade: number;
  teacherId: string;
  teacherName: string;
  scheduleDay?: string;
  startTime?: string;
  endTime?: string;
  monthlyFee?: number;
  status: 'active' | 'archived';
  createdAt?: unknown;
}

export interface Enrollment {
  id: string;
  classId: string;
  classTitle: string;
  subject: string;
  grade: number;
  teacherId: string;
  studentId: string;
  studentName: string;
  studentPhone?: string;
  registrationCodeUsed?: string;
  status: 'active' | 'dropped';
  enrolledAt?: unknown;
}

export interface AttendanceSession {
  id: string;
  classId: string;
  classTitle: string;
  teacherId: string;
  date: string;
  qrToken: string;
  expiresAtMs: number;
  status: 'open' | 'closed';
  createdAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  classId: string;
  classTitle: string;
  sessionId?: string;
  date: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  status: 'present' | 'absent' | 'late';
  method: 'manual' | 'qr';
  verified: boolean;
  markedBy: string;
  markedAt?: unknown;
}

export interface Exam {
  id: string;
  title: string;
  classId: string;
  classTitle: string;
  subject: string;
  grade: number;
  teacherId: string;
  examDate: string;
  maxMarks: number;
  subjects: string[];
  status: 'scheduled' | 'completed' | 'published';
  createdAt?: unknown;
}

export interface SubjectScore {
  subject: string;
  marks: number;
  maxMarks: number;
}

export interface ExamResult {
  id: string;
  examId: string;
  examTitle: string;
  classId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  subjectScores: SubjectScore[];
  totalMarks: number;
  maxTotalMarks: number;
  percentage: number;
  rank: number;
  remarks?: string;
  updatedAt?: unknown;
}

export interface Assignment {
  id: string;
  classId: string;
  classTitle: string;
  teacherId: string;
  title: string;
  description?: string;
  dueDate: string;
  maxScore: number;
  status: 'active' | 'closed';
  createdAt?: unknown;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  classId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  responseText: string;
  score?: number;
  feedback?: string;
  status: 'submitted' | 'graded';
  submittedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  classId: string;
  classTitle: string;
  billingMonth: string;
  amount: number;
  expectedFee: number;
  method: 'cash' | 'bank_transfer';
  bankReference?: string;
  status: 'paid' | 'partial' | 'pending';
  recordedBy: string;
  notes?: string;
  paidAt?: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  targetRole: 'all' | 'teachers' | 'students' | 'class';
  classId?: string;
  classTitle?: string;
  authorId: string;
  authorName: string;
  priority: 'normal' | 'urgent';
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'announcement' | 'class' | 'exam' | 'assignment' | 'attendance' | 'payment';
  read: boolean;
  createdAt?: unknown;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  details?: string;
  category: string;
  createdAt?: unknown;
}

export interface PasswordRecoveryRequest {
  id: string;
  phone: string;
  fullName: string;
  note?: string;
  status: 'pending' | 'resolved';
  createdAt?: unknown;
}

export type NavSection =
  | 'dashboard'
  | 'classes'
  | 'attendance'
  | 'exams'
  | 'assignments'
  | 'financials'
  | 'users'
  | 'analytics'
  | 'ai_assistant'
  | 'notifications'
  | 'settings';
