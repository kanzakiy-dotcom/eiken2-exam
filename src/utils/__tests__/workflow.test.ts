import { describe, expect, it } from 'vitest';
import { ALL_QUESTIONS, QUESTION_MAP, QUESTION_SETS } from '../../data/questions';
import type {
  ActiveQuizSession,
  AppState,
  CardRating,
  QuestionRecord,
  TestSessionResult,
} from '../../types/eiken';
import {
  computeSummary,
  createEmptyRecord,
  getMasteryStatus,
  getWeakQuestionIds,
} from '../mastery';
import {
  DEFAULT_SETTINGS,
  createBackupContent,
  createInitialState,
  parseBackupText,
  sanitizeAppState,
} from '../storage';

/** App.tsx の回答処理と同等の純粋ヘルパー */
function applyAnswer(
  state: AppState,
  questionId: string,
  choiceIndex: number,
  timestamp: string,
  studyDate: string,
): AppState {
  const question = QUESTION_MAP[questionId];
  if (!question || !state.activeSession) return state;
  if (typeof state.activeSession.answers[questionId] === 'number') return state;

  const isCorrect = choiceIndex === question.correctIndex;
  const existing = state.records[questionId] ?? createEmptyRecord(questionId);
  const nextRecord: QuestionRecord = {
    ...existing,
    attempts: existing.attempts + 1,
    correctCount: existing.correctCount + (isCorrect ? 1 : 0),
    consecutiveCorrect: isCorrect ? existing.consecutiveCorrect + 1 : 0,
    lastAttemptAt: timestamp,
    lastWasCorrect: isCorrect,
  };

  const studyDates = state.studyDates.includes(studyDate)
    ? state.studyDates
    : [...state.studyDates, studyDate].sort();

  return {
    ...state,
    records: {
      ...state.records,
      [questionId]: nextRecord,
    },
    activeSession: {
      ...state.activeSession,
      answers: {
        ...state.activeSession.answers,
        [questionId]: choiceIndex,
      },
      updatedAt: timestamp,
    },
    studyDates,
  };
}

/** App.tsx の単語帳評価処理と同等の純粋ヘルパー */
function applyCardRating(
  state: AppState,
  questionId: string,
  rating: CardRating,
  studyDate: string,
): AppState {
  const existing = state.records[questionId] ?? createEmptyRecord(questionId);
  const studyDates = state.studyDates.includes(studyDate)
    ? state.studyDates
    : [...state.studyDates, studyDate].sort();

  return {
    ...state,
    records: {
      ...state.records,
      [questionId]: {
        ...existing,
        cardRating: rating,
      },
    },
    studyDates,
  };
}

/** テスト用の不正解インデックスを取得 */
function wrongChoiceOf(questionId: string): number {
  return (QUESTION_MAP[questionId].correctIndex + 1) % 4;
}

/** テスト用のセッションを作成 */
function makeSession(
  modeId: string,
  modeLabel: string,
  questionIds: string[],
  currentIndex = 0,
): ActiveQuizSession {
  return {
    id: `session-${modeId}`,
    modeId,
    modeLabel,
    quizType: 'fill_blank',
    questionIds,
    currentIndex,
    answers: {},
    startedAt: '2026-05-01T09:00:00.000Z',
    updatedAt: '2026-05-01T09:00:00.000Z',
  };
}

/** ユーザー画面に表示してはいけない技術用語 */
const FORBIDDEN_TECH_TERMS = [
  'JSON',
  'localStorage',
  'API',
  'CSV',
  'Exception',
  'TypeError',
  'SyntaxError',
  'ReferenceError',
  'undefined',
  'null',
  'parse',
  'stack',
];

describe('学習セッション途中保存と再読み込み復元', () => {
  it('進行中セッションの回答・現在位置・設定をそのまま復元できる', () => {
    const q1 = ALL_QUESTIONS[0];
    const q2 = ALL_QUESTIONS[1];
    const q3 = ALL_QUESTIONS[2];

    let state = createInitialState();
    state = {
      ...state,
      activeSession: makeSession('year-2025', '2025年度 傾向再現', [q1.id, q2.id, q3.id], 0),
      settings: {
        theme: 'dark',
        speechRate: 1.1,
        targetExamDate: '2026-10-12',
      },
    };

    // 1問目正解、2問目不正解で途中離脱
    state = applyAnswer(state, q1.id, q1.correctIndex, '2026-05-01T09:01:00.000Z', '2026-05-01');
    state = {
      ...state,
      activeSession: { ...state.activeSession!, currentIndex: 1 },
    };
    state = applyAnswer(state, q2.id, wrongChoiceOf(q2.id), '2026-05-01T09:02:00.000Z', '2026-05-01');
    state = {
      ...state,
      activeSession: { ...state.activeSession!, currentIndex: 2 },
    };

    // 保存形式（直列化→再読み込み）を通して sanitizeAppState で復元
    const rawSaved: unknown = JSON.parse(JSON.stringify(state));
    const restored = sanitizeAppState(rawSaved);

    expect(restored).not.toBeNull();
    expect(restored!.activeSession).toEqual(state.activeSession);
    expect(restored!.activeSession!.currentIndex).toBe(2);
    expect(restored!.activeSession!.answers[q1.id]).toBe(q1.correctIndex);
    expect(restored!.activeSession!.answers[q2.id]).toBe(wrongChoiceOf(q2.id));
    expect(restored!.activeSession!.answers[q3.id]).toBeUndefined();
    expect(restored!.records[q1.id].consecutiveCorrect).toBe(1);
    expect(restored!.records[q2.id].lastWasCorrect).toBe(false);
    expect(restored!.studyDates).toEqual(['2026-05-01']);
    expect(restored!.settings).toEqual(state.settings);
  });

  it('currentIndex が範囲外や小数のとき安全な範囲に丸める', () => {
    const ids = ['2025-q01', '2025-q02', '2025-q03'];
    const base = {
      id: 's1',
      modeId: 'year-2025',
      modeLabel: '2025年度 傾向再現',
      questionIds: ids,
      answers: {},
      startedAt: '2026-05-01T09:00:00.000Z',
      updatedAt: '2026-05-01T09:00:00.000Z',
    };

    const tooLow = sanitizeAppState({ activeSession: { ...base, currentIndex: -5 } });
    const tooHigh = sanitizeAppState({ activeSession: { ...base, currentIndex: 99 } });
    const floatIdx = sanitizeAppState({ activeSession: { ...base, currentIndex: 1.9 } });
    const strIdx = sanitizeAppState({ activeSession: { ...base, currentIndex: '2' } });
    const nanIdx = sanitizeAppState({ activeSession: { ...base, currentIndex: Number.NaN } });

    expect(tooLow?.activeSession?.currentIndex).toBe(0);
    expect(tooHigh?.activeSession?.currentIndex).toBe(ids.length - 1);
    expect(floatIdx?.activeSession?.currentIndex).toBe(1);
    expect(strIdx?.activeSession?.currentIndex).toBe(0);
    expect(nanIdx?.activeSession?.currentIndex).toBe(0);
  });

  it('answers 内の不正な選択肢値のみを除外し、有効な回答は維持する', () => {
    const raw = {
      activeSession: {
        id: 's2',
        modeId: 'mini-10',
        modeLabel: 'ランダム10問',
        questionIds: ['2025-q01', '2025-q02', '2025-q03', '2025-q04'],
        currentIndex: 1,
        answers: {
          '2025-q01': 0,
          '2025-q02': 3,
          '2025-q03': -1,
          '2025-q04': 4,
          '2025-q05': '2',
          '2025-q06': null,
          '2025-q07': true,
          '2025-q04-float': 1.5,
          stray: 2,
        },
      },
    };

    const restored = sanitizeAppState(raw);
    expect(restored?.activeSession?.answers).toEqual({
      '2025-q01': 0,
      '2025-q02': 3,
    });
  });

  it('必須情報が欠落した activeSession は安全に null に戻す', () => {
    expect(
      sanitizeAppState({
        activeSession: {
          id: 's-empty',
          modeId: 'year-2025',
          modeLabel: '2025年度',
          questionIds: [],
          currentIndex: 0,
          answers: {},
        },
      })?.activeSession,
    ).toBeNull();

    expect(
      sanitizeAppState({
        activeSession: {
          id: 123,
          modeId: 'year-2025',
          modeLabel: '2025年度',
          questionIds: ['2025-q01'],
          currentIndex: 0,
          answers: {},
        },
      })?.activeSession,
    ).toBeNull();

    expect(
      sanitizeAppState({
        activeSession: {
          id: 's-bad-ids',
          modeId: 'year-2025',
          modeLabel: '2025年度',
          questionIds: [1, null, {}],
          currentIndex: 0,
          answers: {},
        },
      })?.activeSession,
    ).toBeNull();
  });
});

describe('回答・復習・弱点抽出・集計の連動', () => {
  it('不正解→正解→連続正解→苦手評価でステータスと弱点一覧が正しく遷移する', () => {
    const wordQ = ALL_QUESTIONS.find((q) => q.mainGroup === 'word')!;
    const idiomQ = ALL_QUESTIONS.find((q) => q.mainGroup === 'idiom')!;
    const hardCardQ = ALL_QUESTIONS.find(
      (q) => q.id !== wordQ.id && q.id !== idiomQ.id,
    )!;

    let state = createInitialState();

    // 初期状態はすべて未挑戦・弱点なし
    expect(getWeakQuestionIds(ALL_QUESTIONS, state.records)).toEqual([]);
    const initialSummary = computeSummary(ALL_QUESTIONS, QUESTION_SETS, state, '2026-05-03');
    expect(initialSummary.overallAccuracyPercent).toBeNull();
    expect(initialSummary.weak).toBe(0);
    expect(initialSummary.unseen).toBe(ALL_QUESTIONS.length);

    // 1日目: wordQ を不正解、idiomQ を正解
    state = {
      ...state,
      activeSession: makeSession('year-2025', '2025年度 傾向再現', [wordQ.id, idiomQ.id]),
    };
    state = applyAnswer(state, wordQ.id, wrongChoiceOf(wordQ.id), '2026-05-01T10:00:00.000Z', '2026-05-01');
    state = applyAnswer(state, idiomQ.id, idiomQ.correctIndex, '2026-05-01T10:01:00.000Z', '2026-05-01');
    // hardCardQ は単語帳のみ「苦手」
    state = applyCardRating(state, hardCardQ.id, 'hard', '2026-05-01');

    expect(getMasteryStatus(state.records[wordQ.id])).toBe('weak');
    expect(getMasteryStatus(state.records[idiomQ.id])).toBe('learning');
    expect(getMasteryStatus(state.records[hardCardQ.id])).toBe('weak');

    // 弱点抽出は「テスト不正解」が「単語帳の苦手」より優先される
    expect(getWeakQuestionIds(ALL_QUESTIONS, state.records)).toEqual([wordQ.id, hardCardQ.id]);

    let summary = computeSummary(ALL_QUESTIONS, QUESTION_SETS, state, '2026-05-01');
    expect(summary.totalAttempts).toBe(2);
    expect(summary.totalCorrect).toBe(1);
    expect(summary.overallAccuracyPercent).toBe(50);
    expect(summary.weak).toBe(2);
    expect(summary.learning).toBe(1);
    expect(summary.streakDays).toBe(1);

    // 2日目: wordQ を1回正解 → learning に昇格し弱点から外れる（正答率 2/3 = 67%）
    state = {
      ...state,
      activeSession: makeSession('weak-review', '弱点リベンジテスト', [wordQ.id]),
    };
    state = applyAnswer(state, wordQ.id, wordQ.correctIndex, '2026-05-02T10:00:00.000Z', '2026-05-02');
    expect(state.records[wordQ.id].consecutiveCorrect).toBe(1);
    expect(getMasteryStatus(state.records[wordQ.id])).toBe('learning');
    expect(getWeakQuestionIds(ALL_QUESTIONS, state.records)).toEqual([hardCardQ.id]);

    // 3日目: wordQ をさらに正解 → 2連続正解で mastered に昇格（正答率 3/4 = 75%）
    state = {
      ...state,
      activeSession: makeSession('weak-review', '弱点リベンジテスト', [wordQ.id]),
    };
    state = applyAnswer(state, wordQ.id, wordQ.correctIndex, '2026-05-03T10:00:00.000Z', '2026-05-03');
    expect(state.records[wordQ.id].consecutiveCorrect).toBe(2);
    expect(getMasteryStatus(state.records[wordQ.id])).toBe('mastered');

    // セッション履歴とブックマークも反映
    const completedSession: TestSessionResult = {
      id: 'res-1',
      modeId: 'year-2025',
      modeLabel: '2025年度 傾向再現',
      totalQuestions: 17,
      correctCount: 12,
      scorePercent: 71,
      completedAt: '2026-05-03T10:05:00.000Z',
      wrongQuestionIds: [hardCardQ.id],
    };
    state = {
      ...state,
      activeSession: null,
      sessions: [completedSession],
      records: {
        ...state.records,
        [wordQ.id]: { ...state.records[wordQ.id], bookmarked: true },
      },
    };

    summary = computeSummary(ALL_QUESTIONS, QUESTION_SETS, state, '2026-05-03');
    expect(summary.totalAttempts).toBe(4);
    expect(summary.totalCorrect).toBe(3);
    expect(summary.overallAccuracyPercent).toBe(75);
    expect(summary.mastered).toBe(1);
    expect(summary.learning).toBe(1);
    expect(summary.weak).toBe(1);
    expect(summary.bookmarkedCount).toBe(1);
    expect(summary.streakDays).toBe(3);

    // 単語・熟語の大分類集計とセット集計が連動していること
    const wordGroup = summary.mainGroups.find((g) => g.id === 'word')!;
    const idiomGroup = summary.mainGroups.find((g) => g.id === 'idiom')!;
    expect(wordGroup.mastered).toBe(1);
    expect(wordGroup.accuracyPercent).toBe(67);
    expect(idiomGroup.learning).toBe(1);
    expect(idiomGroup.accuracyPercent).toBe(100);

    const year2025 = summary.sets.find((s) => s.setId === 'year-2025')!;
    expect(year2025.attemptsCount).toBe(1);
    expect(year2025.bestScorePercent).toBe(71);
    expect(year2025.bestCorrectCount).toBe(12);
    expect(year2025.latestCompletedAt).toBe('2026-05-03T10:05:00.000Z');

    // マスター後に単語帳で「苦手」を付けると再び要復習・弱点抽出へ戻る
    state = applyCardRating(state, wordQ.id, 'hard', '2026-05-03');
    expect(getMasteryStatus(state.records[wordQ.id])).toBe('weak');
    expect(getWeakQuestionIds(ALL_QUESTIONS, state.records)).toContain(wordQ.id);
  });

  it('複数のテスト不正解問題がある場合、正答率の低い順に弱点抽出される', () => {
    const qA = ALL_QUESTIONS[0];
    const qB = ALL_QUESTIONS[1];
    const records: Record<string, QuestionRecord> = {
      [qA.id]: {
        questionId: qA.id,
        attempts: 4,
        correctCount: 2,
        consecutiveCorrect: 0,
        lastAttemptAt: '2026-05-03T10:00:00.000Z',
        lastWasCorrect: false,
        cardRating: null,
        bookmarked: false,
      },
      [qB.id]: {
        questionId: qB.id,
        attempts: 4,
        correctCount: 1,
        consecutiveCorrect: 0,
        lastAttemptAt: '2026-05-01T10:00:00.000Z',
        lastWasCorrect: false,
        cardRating: null,
        bookmarked: false,
      },
    };

    expect(getWeakQuestionIds(ALL_QUESTIONS, records)).toEqual([qB.id, qA.id]);
  });
});

describe('バックアップ出力・復元のラウンドトリップ検証', () => {
  it('createBackupContent の出力を parseBackupText で完全復元できる', () => {
    const q1 = ALL_QUESTIONS[0];
    const q2 = ALL_QUESTIONS[1];
    const state: AppState = {
      version: 1,
      records: {
        [q1.id]: {
          questionId: q1.id,
          attempts: 3,
          correctCount: 2,
          consecutiveCorrect: 2,
          lastAttemptAt: '2026-05-02T12:00:00.000Z',
          lastWasCorrect: true,
          cardRating: 'good',
          bookmarked: true,
        },
        [q2.id]: {
          questionId: q2.id,
          attempts: 1,
          correctCount: 0,
          consecutiveCorrect: 0,
          lastAttemptAt: '2026-05-02T12:05:00.000Z',
          lastWasCorrect: false,
          cardRating: 'hard',
          bookmarked: false,
        },
      },
      sessions: [
        {
          id: 'res-roundtrip',
          modeId: 'year-2024',
          modeLabel: '2024年度 傾向再現',
          quizType: 'fill_blank',
          totalQuestions: 17,
          correctCount: 13,
          scorePercent: 76,
          completedAt: '2026-05-02T12:10:00.000Z',
          wrongQuestionIds: [q2.id],
        },
      ],
      activeSession: makeSession('year-2025', '2025年度 傾向再現', [q1.id, q2.id], 1),
      studyDates: ['2026-05-01', '2026-05-02'],
      settings: {
        theme: 'light',
        speechRate: 0.8,
        targetExamDate: '2026-10-04',
      },
    };

    const backupText = createBackupContent(state);
    const parsed = parseBackupText(backupText);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state).toEqual(state);
    }
  });

  it('不正なバックアップ入力時のエラー文に技術用語が含まれず平易な日本語になる', () => {
    const invalidInputs = [
      '',
      'これはバックアップではありません',
      '{broken',
      'null',
      '12345',
      '"hello"',
      '[]',
      'true',
      '{"hello":"world"}',
      '{"app":"other","data":{}}',
    ];

    for (const input of invalidInputs) {
      const result = parseBackupText(input);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message.trim().length).toBeGreaterThan(0);
        // 日本語文字（ひらがな・カタカナ・漢字）を含むこと
        expect(result.message).toMatch(/[\u3040-\u30ff\u4e00-\u9faf]/);
        for (const term of FORBIDDEN_TECH_TERMS) {
          expect(result.message.toLowerCase()).not.toContain(term.toLowerCase());
        }
      }
    }
  });
});

describe('sanitizeAppState の破損データ・不正型フォールバック', () => {
  it('オブジェクト以外のルート値を渡すと null を返す', () => {
    expect(sanitizeAppState(null)).toBeNull();
    expect(sanitizeAppState(undefined)).toBeNull();
    expect(sanitizeAppState('text')).toBeNull();
    expect(sanitizeAppState(42)).toBeNull();
    expect(sanitizeAppState(true)).toBeNull();
    expect(sanitizeAppState([])).toBeNull();
  });

  it('破損した records・sessions・studyDates・settings を安全に補完する', () => {
    const corrupted: unknown = {
      version: 999,
      records: {
        '2025-q01': {
          attempts: 2.9,
          correctCount: 99, // attempts を超える値は丸められる
          consecutiveCorrect: -3,
          lastAttemptAt: 12345,
          lastWasCorrect: 'yes',
          cardRating: 'invalid',
          bookmarked: 'true',
        },
        '2025-q02': {
          attempts: Number.NaN,
          correctCount: Number.POSITIVE_INFINITY,
          consecutiveCorrect: 'abc',
          lastAttemptAt: '2026-05-01T00:00:00.000Z',
          lastWasCorrect: false,
          cardRating: 'hard',
          bookmarked: true,
        },
        'broken-entry': 'not-an-object',
        'array-entry': [],
      },
      sessions: [
        null,
        { id: 'bad-total', modeId: 'm', modeLabel: 'L', totalQuestions: 0, correctCount: 0 },
        { id: 'bad-infinity', modeId: 'm', modeLabel: 'L', totalQuestions: Number.POSITIVE_INFINITY, correctCount: 0 },
        { id: 'bad-types', modeId: 123, modeLabel: 'L', totalQuestions: 5, correctCount: 3 },
        {
          id: 'clamp-score',
          modeId: 'year-2025',
          modeLabel: '2025年度 傾向再現',
          totalQuestions: 10,
          correctCount: 15, // totalQuestions を超える値はクランプ
          wrongQuestionIds: ['2025-q01', 999, null],
        },
      ],
      activeSession: 'broken',
      studyDates: ['2026-05-02', 'invalid-date', '2026-05-01', '2026-05-02', 123],
      settings: {
        theme: 'purple',
        speechRate: 9.9,
        targetExamDate: '2026/05/01',
      },
    };

    const sanitized = sanitizeAppState(corrupted);
    expect(sanitized).not.toBeNull();

    // records の検証
    expect(sanitized!.records['2025-q01']).toEqual({
      questionId: '2025-q01',
      attempts: 2,
      correctCount: 2,
      consecutiveCorrect: 0,
      lastAttemptAt: null,
      lastWasCorrect: null,
      cardRating: null,
      bookmarked: false,
    });
    expect(sanitized!.records['2025-q02']).toEqual({
      questionId: '2025-q02',
      attempts: 0,
      correctCount: 0,
      consecutiveCorrect: 0,
      lastAttemptAt: '2026-05-01T00:00:00.000Z',
      lastWasCorrect: false,
      cardRating: 'hard',
      bookmarked: true,
    });
    expect(sanitized!.records['broken-entry']).toBeUndefined();
    expect(sanitized!.records['array-entry']).toBeUndefined();

    // sessions の検証
    expect(sanitized!.sessions).toHaveLength(1);
    expect(sanitized!.sessions[0].id).toBe('clamp-score');
    expect(sanitized!.sessions[0].correctCount).toBe(10);
    expect(sanitized!.sessions[0].scorePercent).toBe(100);
    expect(sanitized!.sessions[0].wrongQuestionIds).toEqual(['2025-q01']);

    // activeSession / studyDates / settings の検証
    expect(sanitized!.activeSession).toBeNull();
    expect(sanitized!.studyDates).toEqual(['2026-05-01', '2026-05-02']);
    expect(sanitized!.settings).toEqual({
      theme: DEFAULT_SETTINGS.theme,
      speechRate: 1.25,
      targetExamDate: '',
    });

    // speechRate が NaN の場合は初期値にフォールバック
    const nanRate = sanitizeAppState({ settings: { speechRate: Number.NaN } });
    expect(nanRate?.settings.speechRate).toBe(DEFAULT_SETTINGS.speechRate);

    // speechRate が下限未満の場合は 0.7 にクランプ
    const lowRate = sanitizeAppState({ settings: { speechRate: 0.1 } });
    expect(lowRate?.settings.speechRate).toBe(0.7);
  });

  it('単語テストの途中セッションと旧バックアップ互換を正しく復元する', () => {
    const q1 = ALL_QUESTIONS[0];
    const validVocabSession = {
      id: 'vocab-s1',
      modeId: 'vocab-en-ja-10',
      modeLabel: '単語テスト（英→日 10問）',
      quizType: 'vocab_en_ja',
      questionIds: [q1.id],
      currentIndex: 0,
      answers: { [q1.id]: 2 },
      vocabItems: {
        [q1.id]: {
          choices: ['a', 'b', q1.targetMeaning, 'd'],
          correctIndex: 2,
        },
      },
      startedAt: '2026-05-05T10:00:00.000Z',
      updatedAt: '2026-05-05T10:01:00.000Z',
    };

    const restored = sanitizeAppState({ activeSession: validVocabSession });
    expect(restored?.activeSession?.quizType).toBe('vocab_en_ja');
    expect(restored?.activeSession?.vocabItems?.[q1.id].correctIndex).toBe(2);

    // vocabItems が欠損している単語テストセッションは安全に null へフォールバック
    const brokenVocab = sanitizeAppState({
      activeSession: {
        ...validVocabSession,
        vocabItems: {},
      },
    });
    expect(brokenVocab?.activeSession).toBeNull();

    // quizType 未定義の旧履歴データは fill_blank として互換復元される
    const legacy = sanitizeAppState({
      sessions: [
        {
          id: 'legacy-1',
          modeId: 'year-2025',
          modeLabel: '2025年度 傾向再現',
          totalQuestions: 17,
          correctCount: 11,
          wrongQuestionIds: [],
        },
      ],
    });
    expect(legacy?.sessions[0].quizType).toBe('fill_blank');
  });
});
