import React, { useRef, useState } from 'react';
import { Bot, Check, Copy, RotateCcw, Send, Trash2 } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type {
  AppLanguage,
  AttendanceRecord,
  ExamResult,
  PaymentRecord,
  TuitionClass,
  UserAccount,
} from '../types/edunova';

interface AiAssistantViewProps {
  language: AppLanguage;
  instituteName: string;
  currentUser: UserAccount;
  classes: TuitionClass[];
  attendanceRecords: AttendanceRecord[];
  examResults: ExamResult[];
  payments: PaymentRecord[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, pIdx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={pIdx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={pIdx}>{part}</React.Fragment>;
  });
}

function FormattedAiText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1.5" />;

        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-bold text-sm pt-1">
              {line.slice(4).replace(/\*\*/g, '')}
            </h4>
          );
        }
        if (line.startsWith('## ') || line.startsWith('# ')) {
          return (
            <h3 key={idx} className="font-bold text-base pt-1.5">
              {line.replace(/^#+\s*/, '').replace(/\*\*/g, '')}
            </h3>
          );
        }

        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-current opacity-60 shrink-0" />
              <p className="flex-1">{renderInlineBold(line.slice(2))}</p>
            </div>
          );
        }

        return (
          <p key={idx} className="whitespace-pre-wrap">
            {renderInlineBold(rawLine)}
          </p>
        );
      })}
    </div>
  );
}

export function AiAssistantView({
  language,
  instituteName,
  currentUser,
  classes,
  attendanceRecords,
  examResults,
  payments,
}: AiAssistantViewProps) {
  const t = getTranslations(language);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastAttempt, setLastAttempt] = useState<{ prompt: string; mode: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const quickTemplates =
    currentUser.role === 'admin'
      ? language === 'si'
        ? [
            { mode: 'institute_report', label: 'ආයතන කාර්යසාධන වාර්තාවක් සාදන්න', prompt: 'අපගේ ආයතනයේ වත්මන් පන්ති, පැමිණීම සහ මාසික ආදායම් දත්ත ඇසුරෙන් විධායක කළමනාකරණ වාර්තාවක් සකසන්න.' },
            { mode: 'attendance_analysis', label: 'පැමිණීමේ ප්‍රවණතා විශ්ලේෂණය', prompt: 'ශිෂ්‍ය පැමිණීමේ රටා විශ්ලේෂණය කර පැමිණීම වැඩි දියුණු කිරීමට යෝජනා 5ක් ලබා දෙන්න.' },
            { mode: 'academic_summary', label: 'අධ්‍යයන ප්‍රගති සාරාංශය', prompt: 'විභාග ලකුණු සහ පන්ති කාර්යසාධනය පිළිබඳ සාරාංශයක් ලබා දෙන්න.' },
          ]
        : [
            { mode: 'institute_report', label: 'Generate Management Report', prompt: 'Prepare an executive institute performance report based on our current classes, attendance, and revenue data.' },
            { mode: 'attendance_analysis', label: 'Identify Attendance Trends', prompt: 'Analyze attendance trends across classes and suggest 5 concrete actions to improve daily attendance.' },
            { mode: 'academic_summary', label: 'Summarize Academic Performance', prompt: 'Summarize overall exam results and highlight high-performing and at-risk areas.' },
          ]
      : currentUser.role === 'teacher'
      ? language === 'si'
        ? [
            { mode: 'lesson_plan', label: 'පාඩම් සැලැස්මක් සාදන්න', prompt: 'විනාඩි 90ක පන්තියක් සඳහා අරමුණු, ඉගැන්වීම් පියවර සහ ඇගයීම ඇතුළත් සවිස්තරාත්මක පාඩම් සැලැස්මක් සාදන්න.' },
            { mode: 'quiz_generator', label: 'ප්‍රශ්න පත්‍රයක් සාදන්න', prompt: 'බහුවරණ ප්‍රශ්න 5ක් සහ ව්‍යුහගත ප්‍රශ්න 2ක් පිළිතුරු සමඟ සකසන්න.' },
            { mode: 'student_performance', label: 'ශිෂ්‍ය කාර්යසාධන විශ්ලේෂණය', prompt: 'මගේ පන්තිවල සිසුන්ගේ විභාග ලකුණු හා පැමිණීම වැඩිදියුණු කිරීමට උපාය මාර්ග යෝජනා කරන්න.' },
          ]
        : [
            { mode: 'lesson_plan', label: 'Generate Lesson Plan', prompt: 'Design a structured 90-minute lesson plan with learning objectives, guided activities, and formative assessment.' },
            { mode: 'quiz_generator', label: 'Prepare Practice Quiz', prompt: 'Create a 5-question multiple choice and 2-question structured quiz with an answer key.' },
            { mode: 'student_performance', label: 'Analyze Student Performance', prompt: 'Analyze my students’ exam marks and attendance patterns and recommend targeted interventions.' },
          ]
      : language === 'si'
      ? [
          { mode: 'explain_lesson', label: 'අමාරු පාඩමක් පැහැදිලි කරන්න', prompt: 'ගණිතයේ හෝ විද්‍යාවේ සංකීර්ණ සංකල්පයක් සරල උදාහරණ සමඟ පියවරෙන් පියවර පැහැදිලි කරන්න.' },
          { mode: 'revision_plan', label: 'පුනරීක්ෂණ සැලැස්මක් සාදන්න', prompt: 'ඉදිරි විභාගය සඳහා දින 7ක ප්‍රායෝගික පුනරීක්ෂණ අධ්‍යයන සැලැස්මක් සකසන්න.' },
          { mode: 'practice_questions', label: 'පුහුණු ප්‍රශ්න ලබා ගන්න', prompt: 'මගේ ශ්‍රේණියට ගැළපෙන පුහුණු ප්‍රශ්න 5ක් සහ පියවරෙන් පියවර විසඳුම් ලබා දෙන්න.' },
        ]
      : [
          { mode: 'explain_lesson', label: 'Explain a Difficult Lesson', prompt: 'Explain a challenging core concept step-by-step with clear real-world examples.' },
          { mode: 'revision_plan', label: 'Create Revision Plan', prompt: 'Build a focused 7-day exam revision timetable balanced across my enrolled subjects.' },
          { mode: 'practice_questions', label: 'Generate Practice Questions', prompt: 'Generate 5 exam-style practice questions for my grade with worked solutions.' },
        ];

  const buildSanitizedContext = () => {
    const presentCount = attendanceRecords.filter((r) => r.status !== 'absent').length;
    const totalAtt = attendanceRecords.length;
    const avgPct =
      examResults.length > 0
        ? Math.round(examResults.reduce((s, r) => s + r.percentage, 0) / examResults.length)
        : 0;
    const totalRevenue = payments.reduce((s, p) => s + p.amount, 0);

    return JSON.stringify({
      role: currentUser.role,
      grade: currentUser.grade || null,
      classesCount: classes.length,
      attendanceRatePercent: totalAtt > 0 ? Math.round((presentCount / totalAtt) * 100) : null,
      averageExamPercent: avgPct,
      totalRecordedPayments: currentUser.role === 'admin' ? totalRevenue : undefined,
      classTitles: classes.slice(0, 8).map((c) => `${c.title} (Grade ${c.grade})`),
    });
  };

  const sendPrompt = async (textToSend: string, mode = 'chat', isRetry = false) => {
    const clean = textToSend.trim();
    if (!clean || busy) return;

    setErrorMsg('');
    setLastAttempt({ prompt: clean, mode });

    const historyPayload = messages.slice(-8).map((m) => ({
      role: m.sender === 'user' ? ('user' as const) : ('model' as const),
      text: m.text,
    }));

    if (!isRetry) {
      const userMsg: ChatMessage = { id: `u_${Date.now()}`, sender: 'user', text: clean };
      setMessages((prev) => [...prev, userMsg]);
      setPrompt('');
    }
    setBusy(true);

    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 50);

    try {
      const resp = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: currentUser.role,
          language,
          mode,
          prompt: clean,
          instituteName,
          contextSummary: buildSanitizedContext(),
          history: historyPayload,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || t.errGeneric);
        return;
      }
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, sender: 'assistant', text: data.reply },
      ]);
      setTimeout(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
      }, 50);
    } catch {
      setErrorMsg(t.errNetwork);
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <Bot className="w-5 h-5 accent-text" />
          <span>{t.aiAssistantTitle}</span>
        </h1>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setErrorMsg('');
            }}
            className="glass-panel px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.aiClearChat}</span>
          </button>
        )}
      </div>

      {/* Quick Role-Based AI Actions */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <p className="text-xs font-bold text-slate-500">{t.aiTemplatesTitle}</p>
        <div className="flex flex-wrap gap-2">
          {quickTemplates.map((tpl) => (
            <button
              key={tpl.mode}
              type="button"
              disabled={busy}
              onClick={() => sendPrompt(tpl.prompt, tpl.mode)}
              className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 hover:border-blue-500/50 text-xs font-semibold cursor-pointer transition-colors"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Viewport */}
      <div
        ref={scrollRef}
        className="glass-panel rounded-2xl p-5 min-h-[340px] max-h-[540px] overflow-y-auto space-y-4"
      >
        {messages.length === 0 ? (
          <div className="h-60 flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2">
            <Bot className="w-8 h-8 accent-text opacity-80" />
            <p className="max-w-md">{t.aiPromptPlaceholder}</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                  msg.sender === 'user'
                    ? 'accent-btn text-sm whitespace-pre-wrap'
                    : 'bg-white/95 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-700 space-y-2'
                }`}
              >
                {msg.sender === 'user' ? msg.text : <FormattedAiText text={msg.text} />}
                {msg.sender === 'assistant' && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.text)}
                      className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === msg.id ? (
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
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {busy && (
          <div className="text-xs font-medium accent-text">{t.aiGenerating}</div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{errorMsg}</span>
            {lastAttempt && (
              <button
                type="button"
                disabled={busy}
                onClick={() => sendPrompt(lastAttempt.prompt, lastAttempt.mode, true)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 w-fit"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{language === 'si' ? 'නැවත උත්සාහ කරන්න' : 'Retry'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Prompt Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(prompt);
        }}
        className="glass-panel rounded-2xl p-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t.aiPromptPlaceholder}
          className="flex-1 px-3 py-2 bg-transparent text-sm focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !prompt.trim()}
          className="accent-btn px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{t.aiSendBtn}</span>
        </button>
      </form>
    </div>
  );
}
