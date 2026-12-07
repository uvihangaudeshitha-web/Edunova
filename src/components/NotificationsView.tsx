import React, { useState } from 'react';
import { Bell, CheckCheck, Megaphone, Plus } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import {
  logActivity,
  markNotificationRead,
  publishAnnouncement,
} from '../services/firestoreService';
import type {
  Announcement,
  AppLanguage,
  Enrollment,
  NotificationItem,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface NotificationsViewProps {
  language: AppLanguage;
  currentUser: UserAccount;
  classes: TuitionClass[];
  enrollments: Enrollment[];
  registeredUsers: UserAccount[];
  announcements: Announcement[];
  notifications: NotificationItem[];
}

export function NotificationsView({
  language,
  currentUser,
  classes,
  enrollments,
  registeredUsers,
  announcements,
  notifications,
}: NotificationsViewProps) {
  const t = getTranslations(language);
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'teacher';

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetRole, setTargetRole] = useState<'all' | 'teachers' | 'students' | 'class'>(
    currentUser.role === 'teacher' ? 'class' : 'all'
  );
  const [classId, setClassId] = useState(classes[0]?.id || '');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [busy, setBusy] = useState(false);

  const myNotifications = notifications.filter((n) => n.userId === currentUser.uid);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    try {
      const targetClass = classes.find((c) => c.id === classId);
      let recipientIds: string[] = [];
      if (targetRole === 'class' && targetClass) {
        recipientIds = enrollments
          .filter((e) => e.classId === targetClass.id && e.status === 'active')
          .map((e) => e.studentId);
      } else if (targetRole === 'students') {
        recipientIds = registeredUsers.filter((u) => u.role === 'student').map((u) => u.uid);
      } else if (targetRole === 'teachers') {
        recipientIds = registeredUsers.filter((u) => u.role === 'teacher').map((u) => u.uid);
      } else {
        recipientIds = registeredUsers.map((u) => u.uid);
      }

      await publishAnnouncement(
        {
          title: title.trim(),
          body: body.trim(),
          targetRole,
          classId: targetRole === 'class' ? targetClass?.id || '' : '',
          classTitle: targetRole === 'class' ? targetClass?.title || '' : '',
          authorId: currentUser.uid,
          authorName: currentUser.fullName,
          priority,
        },
        Array.from(new Set(recipientIds))
      );
      await logActivity(currentUser, 'Published announcement', title.trim(), 'announcements');
      setShowForm(false);
      setTitle('');
      setBody('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <Bell className="w-5 h-5 accent-text" />
          <span>{t.navNotifications}</span>
        </h1>
        {isStaff && (
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.publishAnnouncementBtn}</span>
          </button>
        )}
      </div>

      {showForm && isStaff && (
        <form onSubmit={handlePublish} className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-2">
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
              <label className="text-xs font-semibold">{t.targetAudienceLabel}</label>
              <select
                value={targetRole}
                onChange={(e) =>
                  setTargetRole(e.target.value as 'all' | 'teachers' | 'students' | 'class')
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {currentUser.role === 'admin' && (
                  <>
                    <option value="all">{t.all}</option>
                    <option value="students">{t.studentsTab}</option>
                    <option value="teachers">{t.teachersTab}</option>
                  </>
                )}
                <option value="class">{t.selectClassLabel}</option>
              </select>
            </div>
          </div>

          {targetRole === 'class' && (
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.selectClassLabel}</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.descriptionLabel}</label>
            <textarea
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'normal' | 'urgent')}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="normal">{t.priorityNormal}</option>
              <option value="urgent">{t.priorityUrgent}</option>
            </select>
            <div className="flex gap-2">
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
                {busy ? t.loading : t.submit}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 accent-text" />
            <span>{t.announcementsTitle}</span>
          </h2>
          {announcements.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {announcements.map((ann) => (
                <div key={ann.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{ann.title}</p>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {ann.priority === 'urgent' ? t.priorityUrgent : t.priorityNormal}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{ann.body}</p>
                  <p className="text-[11px] text-slate-400">
                    {ann.authorName} {ann.classTitle ? `· ${ann.classTitle}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">{t.notificationFeedTitle}</h2>
          </div>
          {myNotifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {myNotifications.map((ntf) => (
                <div key={ntf.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-xs ${ntf.read ? 'font-medium' : 'font-bold'}`}>
                      {ntf.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ntf.message}</p>
                  </div>
                  {!ntf.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(ntf.id)}
                      className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      title={t.markAllRead}
                    >
                      <CheckCheck className="w-4 h-4 accent-text" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
