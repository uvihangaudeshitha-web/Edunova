import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(role: string, language: string, instituteName: string): string {
  const langRule =
    language === 'si'
      ? 'Respond strictly in natural, clear, accurate Sinhala Unicode (සිංහල). Do not mix unnecessary English words; only keep universal technical symbols, formulas, or proper nouns where strictly needed. Format clearly with short headings and bullet points.'
      : 'Respond strictly in clear, professional English. Format clearly with short headings and bullet points.';

  if (role === 'admin') {
    return `You are the Senior Academic & Operations AI Strategist for ${instituteName}.
Help the institute owner / super administrator analyze institute performance, identify attendance trends, summarize academic performance, evaluate monthly fee collection & outstanding balances, and produce concise executive management reports with actionable recommendations.
${langRule}`;
  }

  if (role === 'teacher') {
    return `You are the Pedagogical AI Co-Pilot for teachers at ${instituteName}.
Help teachers analyze student performance, design structured lesson plans (objectives, timing, activities, assessment), generate exam/quiz questions with answer keys, and organize class assignments for Sri Lankan tuition classes (Grades 1–13).
${langRule}`;
  }

  return `You are an encouraging, crystal-clear Personal AI Tutor for students at ${instituteName}.
Help students understand difficult concepts step-by-step, build practical revision study plans, and practice with targeted questions and worked solutions for Grades 1–13.
${langRule}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseErrorStatus(err: unknown): { status: number; cleanMessage: string } {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    const code = Number(parsed?.error?.code) || 500;
    const msg = String(parsed?.error?.message || raw);
    return { status: code, cleanMessage: msg };
  } catch {
    if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
      return { status: 503, cleanMessage: 'The AI service is momentarily busy.' };
    }
    if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
      return { status: 429, cleanMessage: 'Rate limit reached. Please try again in a moment.' };
    }
    if (raw.includes('403') || raw.includes('400') || raw.includes('API_KEY')) {
      return { status: 403, cleanMessage: 'API key authorization failed.' };
    }
    return { status: 500, cleanMessage: raw };
  }
}

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

async function generateWithResilientFallback(
  ai: GoogleGenAI,
  systemInstruction: string,
  contents: { role: 'user' | 'model'; parts: { text: string }[] }[]
): Promise<{ reply: string; model: string }> {
  const candidates: {
    model: string;
    thinkingLevel?: ThinkingLevel;
    maxAttempts: number;
  }[] = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, maxAttempts: 1 },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, maxAttempts: 1 },
    { model: 'gemini-3.5-flash', maxAttempts: 2 },
    { model: 'gemini-3.5-flash-lite', maxAttempts: 2 },
  ];

  let lastError: unknown = null;

  for (const candidate of candidates) {
    for (let attempt = 1; attempt <= candidate.maxAttempts; attempt++) {
      try {
        const config: {
          systemInstruction: string;
          thinkingConfig?: { thinkingLevel: ThinkingLevel };
        } = { systemInstruction };

        if (candidate.thinkingLevel) {
          config.thinkingConfig = { thinkingLevel: candidate.thinkingLevel };
        }

        const response = await ai.models.generateContent({
          model: candidate.model,
          contents,
          config,
        });
        const reply = response.text?.trim() ?? '';
        if (reply) {
          return { reply, model: candidate.model };
        }
        lastError = new Error('Empty response from model');
      } catch (err) {
        lastError = err;
        const { status } = parseErrorStatus(err);
        if (status === 400 || status === 401 || status === 403) {
          throw err;
        }
        await sleep(350 * attempt);
      }
    }
  }

  throw lastError ?? new Error('AI service unavailable');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'edunova-server' });
  });

  app.post('/api/ai/assist', async (req, res) => {
    const { role, language, mode, prompt, contextSummary, instituteName, history } = req.body ?? {};
    const safeLang = language === 'en' ? 'en' : 'si';

    try {
      if (typeof prompt !== 'string' || prompt.trim().length < 2 || prompt.length > 4000) {
        res.status(400).json({
          error:
            safeLang === 'si'
              ? 'කරුණාකර වලංගු ප්‍රශ්නයක් ඇතුළත් කරන්න.'
              : 'Please enter a valid prompt (2–4000 characters).',
        });
        return;
      }

      const safeRole = role === 'admin' || role === 'teacher' || role === 'student' ? role : 'student';
      const safeInstitute =
        typeof instituteName === 'string' && instituteName.trim().length > 0
          ? instituteName.trim().slice(0, 60)
          : 'EDUNOVA';

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error:
            safeLang === 'si'
              ? 'GEMINI_API_KEY වින්‍යාස කර නොමැත. කරුණාකර Settings > Secrets හි API යතුර එක් කරන්න.'
              : 'GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.',
        });
        return;
      }

      const safeMode = typeof mode === 'string' ? mode.slice(0, 40) : 'chat';
      const safeContext =
        typeof contextSummary === 'string' && contextSummary.trim().length > 0
          ? `\n\nLive Institute Context:\n${contextSummary.slice(0, 4000)}`
          : '';

      const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
      if (Array.isArray(history)) {
        for (const item of history.slice(-8) as HistoryTurn[]) {
          if (
            item &&
            (item.role === 'user' || item.role === 'model') &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0
          ) {
            contents.push({
              role: item.role,
              parts: [{ text: item.text.slice(0, 4000) }],
            });
          }
        }
      }

      const userMessage = `Task Mode: ${safeMode}\n\nRequest:\n${prompt.trim()}${safeContext}`;
      contents.push({ role: 'user', parts: [{ text: userMessage }] });

      const result = await generateWithResilientFallback(
        ai,
        buildSystemInstruction(safeRole, safeLang, safeInstitute),
        contents
      );

      res.json(result);
    } catch (err: unknown) {
      const { status, cleanMessage } = parseErrorStatus(err);
      console.error('Gemini API Error:', status, cleanMessage);

      let localizedError = cleanMessage;
      if (status === 503) {
        localizedError =
          safeLang === 'si'
            ? 'AI සේවාවට මේ මොහොතේ අධික ඉල්ලුමක් පවතී. කරුණාකර තත්පර කිහිපයකින් නැවත උත්සාහ කරන්න.'
            : 'The AI service is temporarily experiencing high demand. Please retry in a few seconds.';
      } else if (status === 429) {
        localizedError =
          safeLang === 'si'
            ? 'AI භාවිත සීමාව ඉක්මවා ඇත. මඳ වේලාවකින් නැවත උත්සාහ කරන්න හෝ Settings > Secrets හි ගෙවූ API යතුරක් තෝරන්න.'
            : 'AI quota limit reached. Please wait a moment or check your API key in Settings > Secrets.';
      } else if (status === 403 || status === 400) {
        localizedError =
          safeLang === 'si'
            ? 'API යතුර වලංගු නොවේ. කරුණාකර Settings > Secrets හි GEMINI_API_KEY පරීක්ෂා කරන්න.'
            : 'Invalid or unauthorized API key. Please check GEMINI_API_KEY in Settings > Secrets.';
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({ error: localizedError });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EDUNOVA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
