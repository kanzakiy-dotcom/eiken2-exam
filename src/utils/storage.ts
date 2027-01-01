import type {
  AppSettings,
  AppState,
  CardRating,
  QuestionRecord,
  QuizType,
  TestSessionResult,
  ThemeMode,
  VocabChoiceItem,
} from '../types/eiken';

const STORAGE_KEY = 'eiken2_master_state_v1';
const CURRENT_VERSION = 1;

/** 初期設定値 */
export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  speechRate: 0.95,
  targetExamDate: '',
};

/** 初期アプリ状態 */
export function createInitialState(): AppState {
  return {
    version: CURRENT_VERSION,
    records: {},
    sessions: [],
    activeSession: null,
    studyDates: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeTheme(value: unknown): ThemeMode {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return 'system';
}

function normalizeCardRating(value: unknown): CardRating | null {
  if (value === 'hard' || value === 'unsure' || value === 'good') return value;
  return null;
}

function normalizeQuizType(value: unknown): QuizType {
  if (value === 'vocab_en_ja' || value === 'vocab_ja_en' || value === 'fill_blank') {
    return value;
  }
  return 'fill_blank';
}

function normalizeVocabItem(raw: unknown): VocabChoiceItem | null {
  if (!isObject(raw)) return null;
  if (!Array.isArray(raw.choices) || raw.choices.length !== 4) return null;
  if (!raw.choices.every((c) => typeof c === 'string' && c.length > 0)) return null;
  if (
    typeof raw.correctIndex !== 'number' ||
    !Number.isInteger(raw.correctIndex) ||
    raw.correctIndex < 0 ||
    raw.correctIndex > 3
  ) {
    return null;
  }
  return {
    choices: raw.choices as [string, string, string, string],
    correctIndex: raw.correctIndex as 0 | 1 | 2 | 3,
  };
}

function normalizeRecord(questionId: string, raw: unknown): QuestionRecord | null {
  if (!isObject(raw)) return null;
  const attempts = typeof raw.attempts === 'number' && Number.isFinite(raw.attempts) && raw.attempts >= 0 ? Math.floor(raw.attempts) : 0;
  const correctCount = typeof raw.correctCount === 'number' && Number.isFinite(raw.correctCount) && raw.correctCount >= 0 ? Math.floor(raw.correctCount) : 0;
  const consecutiveCorrect = typeof raw.consecutiveCorrect === 'number' && Number.isFinite(raw.consecutiveCorrect) && raw.consecutiveCorrect >= 0 ? Math.floor(raw.consecutiveCorrect) : 0;

  return {
    questionId,
    attempts,
    correctCount: Math.min(correctCount, attempts),
    consecutiveCorrect,
    lastAttemptAt: typeof raw.lastAttemptAt === 'string' ? raw.lastAttemptAt : null,
    lastWasCorrect: typeof raw.lastWasCorrect === 'boolean' ? raw.lastWasCorrect : null,
    cardRating: normalizeCardRating(raw.cardRating),
    bookmarked: raw.bookmarked === true,
  };
}

function normalizeSession(raw: unknown): TestSessionResult | null {
  if (!isObject(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.modeId !== 'string' || typeof raw.modeLabel !== 'string') {
    return null;
  }
  const totalQuestions =
    typeof raw.totalQuestions === 'number' && Number.isFinite(raw.totalQuestions) && raw.totalQuestions > 0
      ? Math.floor(raw.totalQuestions)
      : 0;
  if (totalQuestions === 0) return null;
  const correctCount =
    typeof raw.correctCount === 'number' && Number.isFinite(raw.correctCount) && raw.correctCount >= 0
      ? Math.min(Math.floor(raw.correctCount), totalQuestions)
      : 0;
  const scorePercent = Math.round((correctCount / totalQuestions) * 100);
  const wrongQuestionIds = Array.isArray(raw.wrongQuestionIds)
    ? raw.wrongQuestionIds.filter((id): id is string => typeof id === 'string')
    : [];

  return {
    id: raw.id,
    modeId: raw.modeId,
    modeLabel: raw.modeLabel,
    quizType: normalizeQuizType(raw.quizType),
    totalQuestions,
    correctCount,
    scorePercent,
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : new Date().toISOString(),
    wrongQuestionIds,
  };
}

/** 生データを検証・補完して安全な AppState を返す */
export function sanitizeAppState(raw: unknown): AppState | null {
  if (!isObject(raw)) return null;

  const records: Record<string, QuestionRecord> = {};
  if (isObject(raw.records)) {
    for (const [key, val] of Object.entries(raw.records)) {
      const normalized = normalizeRecord(key, val);
      if (normalized) {
        records[key] = normalized;
      }
    }
  }

  const sessions: TestSessionResult[] = Array.isArray(raw.sessions)
    ? raw.sessions.map(normalizeSession).filter((s): s is TestSessionResult => s !== null).slice(0, 100)
    : [];

  let activeSession: AppState['activeSession'] = null;
  if (isObject(raw.activeSession)) {
    const a = raw.activeSession;
    const questionIds = Array.isArray(a.questionIds)
      ? a.questionIds.filter((id): id is string => typeof id === 'string')
      : [];
    if (
      typeof a.id === 'string' &&
      typeof a.modeId === 'string' &&
      typeof a.modeLabel === 'string' &&
      questionIds.length > 0
    ) {
      const answers: Record<string, number> = {};
      const validIds = new Set(questionIds);
      if (isObject(a.answers)) {
        for (const [qid, choice] of Object.entries(a.answers)) {
          if (validIds.has(qid) && typeof choice === 'number' && Number.isInteger(choice) && choice >= 0 && choice <= 3) {
            answers[qid] = choice;
          }
        }
      }
      const rawIdx = typeof a.currentIndex === 'number' && Number.isFinite(a.currentIndex) ? Math.floor(a.currentIndex) : 0;
      const quizType = normalizeQuizType(a.quizType);
      const isVocab = quizType === 'vocab_en_ja' || quizType === 'vocab_ja_en';

      let vocabItems: Record<string, VocabChoiceItem> | undefined;
      let validVocab = true;
      if (isVocab) {
        if (!isObject(a.vocabItems)) {
          validVocab = false;
        } else {
          const parsedItems: Record<string, VocabChoiceItem> = {};
          for (const qid of questionIds) {
            const item = normalizeVocabItem(a.vocabItems[qid]);
            if (!item) {
              validVocab = false;
              break;
            }
            parsedItems[qid] = item;
          }
          if (validVocab) {
            vocabItems = parsedItems;
          }
        }
      }

      if (validVocab) {
        activeSession = {
          id: a.id,
          modeId: a.modeId,
          modeLabel: a.modeLabel,
          quizType,
          questionIds,
          currentIndex: Math.max(0, Math.min(rawIdx, questionIds.length - 1)),
          answers,
          ...(vocabItems ? { vocabItems } : {}),
          startedAt: typeof a.startedAt === 'string' ? a.startedAt : new Date().toISOString(),
          updatedAt: typeof a.updatedAt === 'string' ? a.updatedAt : new Date().toISOString(),
        };
      }
    }
  }

  const studyDates = Array.isArray(raw.studyDates)
    ? Array.from(new Set(raw.studyDates.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort()
    : [];

  const rawSettings = isObject(raw.settings) ? raw.settings : {};
  const rawRate = typeof rawSettings.speechRate === 'number' ? rawSettings.speechRate : DEFAULT_SETTINGS.speechRate;
  const clampedRate = Math.max(0.7, Math.min(1.25, rawRate));

  const settings: AppSettings = {
    theme: normalizeTheme(rawSettings.theme),
    speechRate: Number.isFinite(clampedRate) ? clampedRate : DEFAULT_SETTINGS.speechRate,
    targetExamDate:
      typeof rawSettings.targetExamDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawSettings.targetExamDate)
        ? rawSettings.targetExamDate
        : '',
  };

  return {
    version: CURRENT_VERSION,
    records,
    sessions,
    activeSession,
    studyDates,
    settings,
  };
}

/** ブラウザから学習データを読み込む */
export function loadAppState(): AppState {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return createInitialState();
    const parsed: unknown = JSON.parse(saved);
    return sanitizeAppState(parsed) ?? createInitialState();
  } catch {
    return createInitialState();
  }
}

/** ブラウザへ学習データを自動保存する */
export function saveAppState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** バックアップファイル用データを生成 */
export function createBackupContent(state: AppState): string {
  return JSON.stringify(
    {
      app: 'eiken2-master',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2,
  );
}

/** バックアップファイル文字列を検証して復元データを返す */
export function parseBackupText(
  text: string,
): { ok: true; state: AppState } | { ok: false; message: string } {
  try {
    const parsed: unknown = JSON.parse(text);
    // 無関係なファイルによる記録の上書き・消去を防ぐため、アプリ識別子を必須検証する
    if (!isObject(parsed) || parsed.app !== 'eiken2-master' || !isObject(parsed.data)) {
      return {
        ok: false,
        message: '読み込めないファイルです。このアプリで保存したバックアップファイルを選んでください。',
      };
    }
    const sanitized = sanitizeAppState(parsed.data);
    if (!sanitized) {
      return {
        ok: false,
        message: '読み込めないファイルです。このアプリで保存したバックアップファイルを選んでください。',
      };
    }
    return { ok: true, state: sanitized };
  } catch {
    return {
      ok: false,
      message: 'ファイル形式を確認できませんでした。別のファイルを選んで試してください。',
    };
  }
}
