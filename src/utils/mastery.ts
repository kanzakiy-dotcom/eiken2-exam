import type {
  AppState,
  CategoryId,
  MainGroup,
  MasteryStatus,
  Question,
  QuestionRecord,
  QuestionSetMeta,
} from '../types/eiken';
import { CATEGORY_LABELS, CATEGORY_ORDER, MAIN_GROUP_LABELS } from '../data/questions';

/** 空所マーカー */
export const BLANK_MARKER = '(    )';

/** 日付を YYYY-MM-DD（ローカル時刻）で返す */
export function getTodayString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 問題ごとの習熟度ステータスを判定 */
export function getMasteryStatus(record?: QuestionRecord): MasteryStatus {
  if (!record) return 'unseen';
  const hasAttempt = record.attempts > 0;
  const hasCard = record.cardRating !== null;
  if (!hasAttempt && !hasCard) return 'unseen';

  // 直近テストで不正解、または単語帳で「苦手」なら要復習を最優先
  if (record.lastWasCorrect === false || record.cardRating === 'hard') {
    return 'weak';
  }

  // テストで2回以上連続正解、または1回正解かつ単語帳で「覚えた」ならマスター
  if (
    record.consecutiveCorrect >= 2 ||
    (record.lastWasCorrect === true && record.cardRating === 'good')
  ) {
    return 'mastered';
  }

  // テスト未挑戦でも単語帳で「覚えた」なら定着中としてカウント（再テストでマスター昇格）
  if (record.cardRating === 'good' || record.lastWasCorrect === true || record.cardRating === 'unsure') {
    return 'learning';
  }

  return 'learning';
}

/** 空所を正解選択肢で埋めた完全英文を返す（音声読み上げ・解説表示用） */
export function fillPromptBlank(question: Question): string {
  const answer = question.choices[question.correctIndex];
  return question.prompt.replace(BLANK_MARKER, answer);
}

/** 学習の連続日数（ストリーク）を算出 */
export function calculateStreak(studyDates: string[], today: string = getTodayString()): number {
  if (studyDates.length === 0) return 0;
  const dateSet = new Set(studyDates);

  const cursor = new Date(`${today}T00:00:00`);
  // 今日まだ学習していなくても、昨日まで続いていればストリークを維持して数える
  if (!dateSet.has(today)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dateSet.has(getTodayString(cursor))) {
      return 0;
    }
  }

  let count = 0;
  while (dateSet.has(getTodayString(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

/** 要復習・弱点問題のID一覧を優先順位つきで返す */
export function getWeakQuestionIds(
  questions: Question[],
  records: Record<string, QuestionRecord>,
): string[] {
  const scored: { id: string; priority: number; accuracy: number; last: string }[] = [];

  for (const q of questions) {
    const rec = records[q.id];
    const status = getMasteryStatus(rec);
    if (status !== 'weak') continue;

    const accuracy = rec.attempts > 0 ? rec.correctCount / rec.attempts : 0;
    const priority = rec.lastWasCorrect === false ? 2 : 1;
    scored.push({
      id: q.id,
      priority,
      accuracy,
      last: rec.lastAttemptAt ?? '',
    });
  }

  scored.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return b.last.localeCompare(a.last);
  });

  return scored.map((item) => item.id);
}

/** カテゴリ別の集計結果 */
export interface GroupStat {
  id: string;
  label: string;
  total: number;
  mastered: number;
  learning: number;
  weak: number;
  unseen: number;
  attempts: number;
  correctCount: number;
  accuracyPercent: number | null;
  masteryPercent: number;
}

/** 年度別セットの集計結果 */
export interface SetStat {
  setId: string;
  year: number;
  label: string;
  shortLabel: string;
  description: string;
  totalQuestions: number;
  attemptsCount: number;
  bestScorePercent: number | null;
  bestCorrectCount: number | null;
  latestCompletedAt: string | null;
  masteryPercent: number;
}

/** アプリ全体の習熟度サマリー */
export interface SummaryStats {
  total: number;
  mastered: number;
  learning: number;
  weak: number;
  unseen: number;
  /** 定着度（マスター100%、定着中50%、要復習15%で計算した見やすい指標） */
  masteryPercent: number;
  bookmarkedCount: number;
  totalAttempts: number;
  totalCorrect: number;
  overallAccuracyPercent: number | null;
  streakDays: number;
  mainGroups: GroupStat[];
  categories: GroupStat[];
  sets: SetStat[];
}

function buildGroupStat(
  id: string,
  label: string,
  questions: Question[],
  records: Record<string, QuestionRecord>,
): GroupStat {
  let mastered = 0;
  let learning = 0;
  let weak = 0;
  let unseen = 0;
  let attempts = 0;
  let correctCount = 0;

  for (const q of questions) {
    const rec = records[q.id];
    const status = getMasteryStatus(rec);
    if (status === 'mastered') mastered += 1;
    else if (status === 'learning') learning += 1;
    else if (status === 'weak') weak += 1;
    else unseen += 1;

    if (rec) {
      attempts += rec.attempts;
      correctCount += rec.correctCount;
    }
  }

  const total = questions.length;
  const weighted = mastered + learning * 0.5 + weak * 0.15;
  const masteryPercent = total > 0 ? Math.round((weighted / total) * 100) : 0;
  const accuracyPercent = attempts > 0 ? Math.round((correctCount / attempts) * 100) : null;

  return {
    id,
    label,
    total,
    mastered,
    learning,
    weak,
    unseen,
    attempts,
    correctCount,
    accuracyPercent,
    masteryPercent,
  };
}

/** 全体の習熟度サマリーを計算 */
export function computeSummary(
  questions: Question[],
  sets: QuestionSetMeta[],
  state: AppState,
  today: string = getTodayString(),
): SummaryStats {
  const overall = buildGroupStat('all', '全体', questions, state.records);
  const bookmarkedCount = questions.filter((q) => state.records[q.id]?.bookmarked).length;

  const mainGroupOrder: MainGroup[] = ['word', 'idiom'];
  const mainGroups = mainGroupOrder.map((groupId) =>
    buildGroupStat(
      groupId,
      MAIN_GROUP_LABELS[groupId],
      questions.filter((q) => q.mainGroup === groupId),
      state.records,
    ),
  );

  const categories = CATEGORY_ORDER.map((categoryId: CategoryId) =>
    buildGroupStat(
      categoryId,
      CATEGORY_LABELS[categoryId],
      questions.filter((q) => q.category === categoryId),
      state.records,
    ),
  );

  const setStats: SetStat[] = sets.map((set) => {
    const group = buildGroupStat(set.id, set.label, set.questions, state.records);
    const matching = state.sessions.filter((s) => s.modeId === set.id);
    let bestScorePercent: number | null = null;
    let bestCorrectCount: number | null = null;
    let latestCompletedAt: string | null = null;

    for (const s of matching) {
      if (bestScorePercent === null || s.scorePercent > bestScorePercent) {
        bestScorePercent = s.scorePercent;
        bestCorrectCount = s.correctCount;
      }
      if (!latestCompletedAt || s.completedAt > latestCompletedAt) {
        latestCompletedAt = s.completedAt;
      }
    }

    return {
      setId: set.id,
      year: set.year,
      label: set.label,
      shortLabel: set.shortLabel,
      description: set.description,
      totalQuestions: set.questions.length,
      attemptsCount: matching.length,
      bestScorePercent,
      bestCorrectCount,
      latestCompletedAt,
      masteryPercent: group.masteryPercent,
    };
  });

  return {
    total: overall.total,
    mastered: overall.mastered,
    learning: overall.learning,
    weak: overall.weak,
    unseen: overall.unseen,
    masteryPercent: overall.masteryPercent,
    bookmarkedCount,
    totalAttempts: overall.attempts,
    totalCorrect: overall.correctCount,
    overallAccuracyPercent: overall.accuracyPercent,
    streakDays: calculateStreak(state.studyDates, today),
    mainGroups,
    categories,
    sets: setStats,
  };
}

/** 空の学習記録を生成 */
export function createEmptyRecord(questionId: string): QuestionRecord {
  return {
    questionId,
    attempts: 0,
    correctCount: 0,
    consecutiveCorrect: 0,
    lastAttemptAt: null,
    lastWasCorrect: null,
    cardRating: null,
    bookmarked: false,
  };
}

/** 配列をシャッフルして返す（元配列は変更しない） */
export function shuffleArray<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
