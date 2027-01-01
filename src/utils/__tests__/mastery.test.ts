import { describe, expect, it } from 'vitest';
import type {
  AppState,
  Question,
  QuestionRecord,
  QuestionSetMeta,
} from '../../types/eiken';
import {
  calculateStreak,
  computeSummary,
  createEmptyRecord,
  fillPromptBlank,
  getMasteryStatus,
  getWeakQuestionIds,
} from '../mastery';

/** テスト用のダミー問題生成ヘルパー */
function makeQuestion(overrides: Partial<Question> & { id: string }): Question {
  return {
    setId: 'year-2025',
    setLabel: '2025年度 傾向再現',
    year: 2025,
    questionNumber: 1,
    format: 'sentence',
    category: 'word_verb',
    mainGroup: 'word',
    targetExpression: `word-${overrides.id}`,
    targetMeaning: '意味',
    partOfSpeech: '動詞',
    prompt: 'She decided to (    ) the plan.',
    promptJa: '彼女はその計画を実行することに決めた。',
    choices: ['adopt', 'avoid', 'cancel', 'delay'],
    correctIndex: 0,
    explanation: '文脈上 adopt が適切。',
    choiceDetails: [
      { word: 'adopt', meaning: '採用する', note: '正解。' },
      { word: 'avoid', meaning: '避ける', note: '不適切。' },
      { word: 'cancel', meaning: '中止する', note: '不適切。' },
      { word: 'delay', meaning: '遅らせる', note: '不適切。' },
    ],
    trapType: 'context',
    difficulty: 2,
    topic: '学校',
    ...overrides,
  };
}

/** テスト用の学習記録生成ヘルパー */
function makeRecord(
  questionId: string,
  overrides: Partial<QuestionRecord> = {},
): QuestionRecord {
  return {
    ...createEmptyRecord(questionId),
    ...overrides,
  };
}

/** テスト用の初期 AppState 生成ヘルパー */
function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    version: 1,
    records: {},
    sessions: [],
    activeSession: null,
    studyDates: [],
    settings: {
      theme: 'system',
      speechRate: 1,
      targetExamDate: '',
    },
    ...overrides,
  };
}

describe('getMasteryStatus（習熟度判定の全境界）', () => {
  it('記録なし・未着手の場合は unseen を返す', () => {
    expect(getMasteryStatus(undefined)).toBe('unseen');
    expect(getMasteryStatus(makeRecord('q1'))).toBe('unseen');
    // テスト履歴も単語帳評価もなければ他の数値が入っていても unseen
    expect(
      getMasteryStatus(
        makeRecord('q1', {
          attempts: 0,
          cardRating: null,
          consecutiveCorrect: 2,
          lastWasCorrect: true,
        }),
      ),
    ).toBe('unseen');
  });

  it('直近テスト不正解または単語帳「苦手」は最優先で weak を返す', () => {
    expect(
      getMasteryStatus(
        makeRecord('q1', {
          attempts: 1,
          correctCount: 0,
          consecutiveCorrect: 0,
          lastWasCorrect: false,
          cardRating: null,
        }),
      ),
    ).toBe('weak');

    // 単語帳が「覚えた」でも直近テスト不正解なら weak
    expect(
      getMasteryStatus(
        makeRecord('q2', {
          attempts: 3,
          correctCount: 2,
          consecutiveCorrect: 0,
          lastWasCorrect: false,
          cardRating: 'good',
        }),
      ),
    ).toBe('weak');

    // 連続正解中でも単語帳で「苦手」なら weak
    expect(
      getMasteryStatus(
        makeRecord('q3', {
          attempts: 3,
          correctCount: 3,
          consecutiveCorrect: 3,
          lastWasCorrect: true,
          cardRating: 'hard',
        }),
      ),
    ).toBe('weak');

    // テスト未受験でも単語帳が「苦手」なら weak
    expect(
      getMasteryStatus(
        makeRecord('q4', {
          attempts: 0,
          cardRating: 'hard',
        }),
      ),
    ).toBe('weak');
  });

  it('2回以上連続正解、または1回正解かつ単語帳「覚えた」で mastered を返す', () => {
    expect(
      getMasteryStatus(
        makeRecord('q1', {
          attempts: 2,
          correctCount: 2,
          consecutiveCorrect: 2,
          lastWasCorrect: true,
          cardRating: null,
        }),
      ),
    ).toBe('mastered');

    expect(
      getMasteryStatus(
        makeRecord('q2', {
          attempts: 1,
          correctCount: 1,
          consecutiveCorrect: 1,
          lastWasCorrect: true,
          cardRating: 'good',
        }),
      ),
    ).toBe('mastered');

    // 連続2回正解していれば単語帳が「微妙」でも mastered
    expect(
      getMasteryStatus(
        makeRecord('q3', {
          attempts: 4,
          correctCount: 3,
          consecutiveCorrect: 2,
          lastWasCorrect: true,
          cardRating: 'unsure',
        }),
      ),
    ).toBe('mastered');
  });

  it('1回正解のみ・単語帳のみの「覚えた／微妙」は learning を返す', () => {
    expect(
      getMasteryStatus(
        makeRecord('q1', {
          attempts: 1,
          correctCount: 1,
          consecutiveCorrect: 1,
          lastWasCorrect: true,
          cardRating: null,
        }),
      ),
    ).toBe('learning');

    expect(
      getMasteryStatus(
        makeRecord('q2', {
          attempts: 1,
          correctCount: 1,
          consecutiveCorrect: 1,
          lastWasCorrect: true,
          cardRating: 'unsure',
        }),
      ),
    ).toBe('learning');

    expect(
      getMasteryStatus(
        makeRecord('q3', {
          attempts: 0,
          cardRating: 'good',
        }),
      ),
    ).toBe('learning');

    expect(
      getMasteryStatus(
        makeRecord('q4', {
          attempts: 0,
          cardRating: 'unsure',
        }),
      ),
    ).toBe('learning');
  });
});

describe('calculateStreak（連続学習日数）', () => {
  it('学習日がない場合は 0 を返す', () => {
    expect(calculateStreak([], '2026-05-10')).toBe(0);
  });

  it('今日のみ学習している場合は 1 を返す', () => {
    expect(calculateStreak(['2026-05-10'], '2026-05-10')).toBe(1);
  });

  it('今日を含めて連続している日数を正しく数える（月・年またぎ含む）', () => {
    expect(
      calculateStreak(
        ['2026-02-27', '2026-02-28', '2026-03-01'],
        '2026-03-01',
      ),
    ).toBe(3);

    expect(
      calculateStreak(['2025-12-30', '2025-12-31', '2026-01-01'], '2026-01-01'),
    ).toBe(3);
  });

  it('今日未学習でも昨日まで連続していればストリークを維持する', () => {
    expect(
      calculateStreak(
        ['2026-05-07', '2026-05-08', '2026-05-09'],
        '2026-05-10',
      ),
    ).toBe(3);
  });

  it('今日・昨日とも未学習（2日以上空き）なら 0 を返す', () => {
    expect(
      calculateStreak(['2026-05-07', '2026-05-08'], '2026-05-10'),
    ).toBe(0);
  });

  it('途中に空白日がある場合・重複日・順不同でも正しく数える', () => {
    expect(
      calculateStreak(
        ['2026-05-10', '2026-05-09', '2026-05-09', '2026-05-07', '2026-05-06'],
        '2026-05-10',
      ),
    ).toBe(2);
  });
});

describe('getWeakQuestionIds（要復習・弱点問題の優先抽出）', () => {
  const questions = [
    makeQuestion({ id: 'q-unseen' }),
    makeQuestion({ id: 'q-learning' }),
    makeQuestion({ id: 'q-mastered' }),
    makeQuestion({ id: 'q-card-hard' }),
    makeQuestion({ id: 'q-wrong-high-acc' }),
    makeQuestion({ id: 'q-wrong-low-acc-old' }),
    makeQuestion({ id: 'q-wrong-low-acc-new' }),
  ];

  it('weak のみを抽出し、直近不正解→正答率の低い順→最終回答が新しい順に並べる', () => {
    const records: Record<string, QuestionRecord> = {
      'q-learning': makeRecord('q-learning', {
        attempts: 1,
        correctCount: 1,
        consecutiveCorrect: 1,
        lastWasCorrect: true,
      }),
      'q-mastered': makeRecord('q-mastered', {
        attempts: 2,
        correctCount: 2,
        consecutiveCorrect: 2,
        lastWasCorrect: true,
      }),
      // priority 1（単語帳のみ「苦手」、正答率0だが直近不正解が優先される）
      'q-card-hard': makeRecord('q-card-hard', {
        attempts: 0,
        correctCount: 0,
        cardRating: 'hard',
      }),
      // priority 2, accuracy 0.5
      'q-wrong-high-acc': makeRecord('q-wrong-high-acc', {
        attempts: 2,
        correctCount: 1,
        lastWasCorrect: false,
        lastAttemptAt: '2026-05-10T10:00:00.000Z',
      }),
      // priority 2, accuracy 0.25, 古い
      'q-wrong-low-acc-old': makeRecord('q-wrong-low-acc-old', {
        attempts: 4,
        correctCount: 1,
        lastWasCorrect: false,
        lastAttemptAt: '2026-05-08T10:00:00.000Z',
      }),
      // priority 2, accuracy 0.25, 新しい
      'q-wrong-low-acc-new': makeRecord('q-wrong-low-acc-new', {
        attempts: 4,
        correctCount: 1,
        lastWasCorrect: false,
        lastAttemptAt: '2026-05-09T10:00:00.000Z',
      }),
    };

    expect(getWeakQuestionIds(questions, records)).toEqual([
      'q-wrong-low-acc-new',
      'q-wrong-low-acc-old',
      'q-wrong-high-acc',
      'q-card-hard',
    ]);
  });

  it('weak が1件もない場合は空配列を返す', () => {
    expect(getWeakQuestionIds(questions, {})).toEqual([]);
  });
});

describe('computeSummary（全体・カテゴリ・年度別集計）', () => {
  const q1 = makeQuestion({
    id: '2025-q01',
    setId: 'year-2025',
    year: 2025,
    mainGroup: 'word',
    category: 'word_verb',
  });
  const q2 = makeQuestion({
    id: '2025-q02',
    setId: 'year-2025',
    year: 2025,
    mainGroup: 'word',
    category: 'word_noun',
  });
  const q3 = makeQuestion({
    id: '2024-q01',
    setId: 'year-2024',
    setLabel: '2024年度 傾向再現',
    year: 2024,
    mainGroup: 'idiom',
    category: 'idiom_phrasal',
  });
  const q4 = makeQuestion({
    id: '2024-q02',
    setId: 'year-2024',
    setLabel: '2024年度 傾向再現',
    year: 2024,
    mainGroup: 'idiom',
    category: 'idiom_prep',
  });
  const questions = [q1, q2, q3, q4];
  const sets: QuestionSetMeta[] = [
    {
      id: 'year-2025',
      year: 2025,
      label: '2025年度 傾向再現',
      shortLabel: '2025年度',
      description: 'テスト2025',
      questions: [q1, q2],
    },
    {
      id: 'year-2024',
      year: 2024,
      label: '2024年度 傾向再現',
      shortLabel: '2024年度',
      description: 'テスト2024',
      questions: [q3, q4],
    },
  ];

  it('未学習状態のサマリーを正しく返す', () => {
    const summary = computeSummary(questions, sets, makeState(), '2026-05-10');

    expect(summary.total).toBe(4);
    expect(summary.mastered).toBe(0);
    expect(summary.learning).toBe(0);
    expect(summary.weak).toBe(0);
    expect(summary.unseen).toBe(4);
    expect(summary.masteryPercent).toBe(0);
    expect(summary.bookmarkedCount).toBe(0);
    expect(summary.totalAttempts).toBe(0);
    expect(summary.totalCorrect).toBe(0);
    expect(summary.overallAccuracyPercent).toBeNull();
    expect(summary.streakDays).toBe(0);
    expect(summary.sets[0].bestScorePercent).toBeNull();
    expect(summary.sets[0].attemptsCount).toBe(0);
  });

  it('全ステータス混在時に加重定着度・正答率・ブックマーク・セット別ベストを正しく集計する', () => {
    const state = makeState({
      records: {
        // mastered（2回連続正解, bookmarked）
        '2025-q01': makeRecord('2025-q01', {
          attempts: 2,
          correctCount: 2,
          consecutiveCorrect: 2,
          lastWasCorrect: true,
          bookmarked: true,
        }),
        // learning（1回正解）
        '2025-q02': makeRecord('2025-q02', {
          attempts: 1,
          correctCount: 1,
          consecutiveCorrect: 1,
          lastWasCorrect: true,
        }),
        // weak（直近不正解, bookmarked）
        '2024-q01': makeRecord('2024-q01', {
          attempts: 1,
          correctCount: 0,
          consecutiveCorrect: 0,
          lastWasCorrect: false,
          bookmarked: true,
        }),
        // 2024-q02 は unseen
      },
      sessions: [
        {
          id: 's1',
          modeId: 'year-2025',
          modeLabel: '2025年度 傾向再現',
          totalQuestions: 2,
          correctCount: 1,
          scorePercent: 50,
          completedAt: '2026-05-09T09:00:00.000Z',
          wrongQuestionIds: ['2025-q02'],
        },
        {
          id: 's2',
          modeId: 'year-2025',
          modeLabel: '2025年度 傾向再現',
          totalQuestions: 2,
          correctCount: 2,
          scorePercent: 100,
          completedAt: '2026-05-10T09:00:00.000Z',
          wrongQuestionIds: [],
        },
        {
          id: 's3',
          modeId: 'weak-review',
          modeLabel: '弱点復習',
          totalQuestions: 1,
          correctCount: 0,
          scorePercent: 0,
          completedAt: '2026-05-10T10:00:00.000Z',
          wrongQuestionIds: ['2024-q01'],
        },
      ],
      studyDates: ['2026-05-09', '2026-05-10'],
    });

    const summary = computeSummary(questions, sets, state, '2026-05-10');

    // mastered=1, learning=1, weak=1, unseen=1 → (1 + 0.5 + 0.15) / 4 = 0.4125 → 41%
    expect(summary.mastered).toBe(1);
    expect(summary.learning).toBe(1);
    expect(summary.weak).toBe(1);
    expect(summary.unseen).toBe(1);
    expect(summary.masteryPercent).toBe(41);
    expect(summary.bookmarkedCount).toBe(2);
    // attempts: 2+1+1=4, correct: 2+1+0=3 → 75%
    expect(summary.totalAttempts).toBe(4);
    expect(summary.totalCorrect).toBe(3);
    expect(summary.overallAccuracyPercent).toBe(75);
    expect(summary.streakDays).toBe(2);

    // 大分類（word / idiom）
    const wordGroup = summary.mainGroups.find((g) => g.id === 'word');
    const idiomGroup = summary.mainGroups.find((g) => g.id === 'idiom');
    // word: mastered=1, learning=1 → (1 + 0.5) / 2 = 75%
    expect(wordGroup?.masteryPercent).toBe(75);
    expect(wordGroup?.accuracyPercent).toBe(100);
    // idiom: weak=1, unseen=1 → 0.15 / 2 = 0.075 → 8%
    expect(idiomGroup?.masteryPercent).toBe(8);
    expect(idiomGroup?.accuracyPercent).toBe(0);

    // セット別集計
    const set2025 = summary.sets.find((s) => s.setId === 'year-2025');
    const set2024 = summary.sets.find((s) => s.setId === 'year-2024');
    expect(set2025?.attemptsCount).toBe(2);
    expect(set2025?.bestScorePercent).toBe(100);
    expect(set2025?.bestCorrectCount).toBe(2);
    expect(set2025?.latestCompletedAt).toBe('2026-05-10T09:00:00.000Z');
    expect(set2024?.attemptsCount).toBe(0);
    expect(set2024?.bestScorePercent).toBeNull();
    expect(set2024?.bestCorrectCount).toBeNull();
    expect(set2024?.latestCompletedAt).toBeNull();
  });

  it('問題配列が空でもゼロ除算せず安全な値を返す', () => {
    const summary = computeSummary([], [], makeState(), '2026-05-10');
    expect(summary.total).toBe(0);
    expect(summary.masteryPercent).toBe(0);
    expect(summary.overallAccuracyPercent).toBeNull();
  });
});

describe('fillPromptBlank（空所への正解埋め込み）', () => {
  it('correctIndex 0〜3 のそれぞれで空所を正解選択肢に置換する', () => {
    const choices: [string, string, string, string] = [
      'look up',
      'give up',
      'put off',
      'turn down',
    ];
    for (const idx of [0, 1, 2, 3] as const) {
      const q = makeQuestion({
        id: `blank-${idx}`,
        prompt: 'Please (    ) the word in the dictionary.',
        choices,
        correctIndex: idx,
      });
      expect(fillPromptBlank(q)).toBe(
        `Please ${choices[idx]} the word in the dictionary.`,
      );
    }
  });

  it('対話文でも元の改行や話者ラベルを維持したまま空所だけを置換する', () => {
    const q = makeQuestion({
      id: 'blank-dialogue',
      format: 'dialogue',
      prompt: 'A: Can we meet today?\nB: Sorry, I have to (    ) our meeting.',
      choices: ['adopt', 'postpone', 'repeat', 'share'],
      correctIndex: 1,
    });
    expect(fillPromptBlank(q)).toBe(
      'A: Can we meet today?\nB: Sorry, I have to postpone our meeting.',
    );
  });
});
