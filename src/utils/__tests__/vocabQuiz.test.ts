import { describe, expect, it } from 'vitest';
import { ALL_QUESTIONS } from '../../data/questions';
import { buildVocabQuizItems, getQuizTypeLabel, isVocabQuizType } from '../vocabQuiz';

describe('単語テスト4択生成ユーティリティ', () => {
  it('種別判定と日本語ラベルが正しい', () => {
    expect(isVocabQuizType('vocab_en_ja')).toBe(true);
    expect(isVocabQuizType('vocab_ja_en')).toBe(true);
    expect(isVocabQuizType('fill_blank')).toBe(false);
    expect(isVocabQuizType(undefined)).toBe(false);

    expect(getQuizTypeLabel('vocab_en_ja')).toBe('英→日テスト');
    expect(getQuizTypeLabel('vocab_ja_en')).toBe('日→英テスト');
    expect(getQuizTypeLabel('fill_blank')).toBe('空所補充');
    expect(getQuizTypeLabel(undefined)).toBe('空所補充');
  });

  it('全85語句で英→日・日→英ともに重複のない4択と正しい正解位置を生成できる', () => {
    const ids = ALL_QUESTIONS.map((q) => q.id);

    for (const quizType of ['vocab_en_ja', 'vocab_ja_en'] as const) {
      const items = buildVocabQuizItems(ids, ALL_QUESTIONS, quizType);
      expect(Object.keys(items)).toHaveLength(ALL_QUESTIONS.length);

      for (const q of ALL_QUESTIONS) {
        const item = items[q.id];
        expect(item).toBeDefined();
        expect(item.choices).toHaveLength(4);
        expect(Number.isInteger(item.correctIndex)).toBe(true);
        expect(item.correctIndex).toBeGreaterThanOrEqual(0);
        expect(item.correctIndex).toBeLessThanOrEqual(3);

        const expected = quizType === 'vocab_en_ja' ? q.targetMeaning : q.targetExpression;
        expect(item.choices[item.correctIndex]).toBe(expected);

        const unique = new Set(item.choices.map((c) => c.toLowerCase()));
        expect(unique.size).toBe(4);
      }
    }
  });

  it('同カテゴリの語句を優先してダミー選択肢を選ぶ', () => {
    const verb = ALL_QUESTIONS.find((q) => q.category === 'word_verb')!;
    const verbMeanings = new Set(
      ALL_QUESTIONS.filter((q) => q.category === 'word_verb').map((q) => q.targetMeaning),
    );
    const items = buildVocabQuizItems([verb.id], ALL_QUESTIONS, 'vocab_en_ja');
    const chosen = items[verb.id].choices;

    // 動詞は30問あるため、全4択が動詞の意味から選ばれる
    for (const choice of chosen) {
      expect(verbMeanings.has(choice)).toBe(true);
    }
  });
});
