import { describe, expect, it } from 'vitest';
import {
  ALL_QUESTIONS,
  CATEGORY_ORDER,
  QUESTION_MAP,
  QUESTION_SETS,
} from '../questions';
import { BLANK_MARKER } from '../../utils/mastery';

describe('問題データ整合性検証（2021〜2025年度・計85問）', () => {
  it('全5年度セット（2025〜2021年度）、各17問、計85問であること', () => {
    expect(QUESTION_SETS).toHaveLength(5);

    const years = QUESTION_SETS.map((set) => set.year);
    expect(years).toEqual([2025, 2024, 2023, 2022, 2021]);

    for (const set of QUESTION_SETS) {
      expect(set.questions, `${set.id} の問題数`).toHaveLength(17);
      expect(set.id).toBe(`year-${set.year}`);
      expect(set.label.trim().length).toBeGreaterThan(0);
      expect(set.shortLabel.trim().length).toBeGreaterThan(0);
      expect(set.description.trim().length).toBeGreaterThan(0);
    }

    expect(ALL_QUESTIONS).toHaveLength(85);
    expect(Object.keys(QUESTION_MAP)).toHaveLength(85);
  });

  it('各セットの1〜10問が単語(word)、11〜17問が熟語(idiom)であること', () => {
    for (const set of QUESTION_SETS) {
      set.questions.forEach((question, index) => {
        const expectedNumber = index + 1;
        expect(
          question.questionNumber,
          `${question.id} の問題番号が連番でない`,
        ).toBe(expectedNumber);
        expect(question.setId, `${question.id} の setId 不一致`).toBe(set.id);
        expect(question.year, `${question.id} の year 不一致`).toBe(set.year);
        expect(question.setLabel, `${question.id} の setLabel 不一致`).toBe(
          set.label,
        );

        const expectedGroup = expectedNumber <= 10 ? 'word' : 'idiom';
        expect(
          question.mainGroup,
          `${question.id}（第${expectedNumber}問）の mainGroup が ${expectedGroup} ではない`,
        ).toBe(expectedGroup);

        expect(CATEGORY_ORDER).toContain(question.category);
        if (expectedGroup === 'word') {
          expect(question.category.startsWith('word_'), `${question.id} のカテゴリ不整合`).toBe(
            true,
          );
        } else {
          expect(question.category.startsWith('idiom_'), `${question.id} のカテゴリ不整合`).toBe(
            true,
          );
        }
      });
    }
  });

  it('全85問の id および targetExpression（小文字正規化）が重複ゼロであること', () => {
    const idSet = new Set<string>();
    const exprMap = new Map<string, string>();
    const duplicateIds: string[] = [];
    const duplicateExprs: string[] = [];

    for (const q of ALL_QUESTIONS) {
      if (idSet.has(q.id)) {
        duplicateIds.push(q.id);
      }
      idSet.add(q.id);

      const normalizedExpr = q.targetExpression.trim().toLowerCase();
      const existingId = exprMap.get(normalizedExpr);
      if (existingId) {
        duplicateExprs.push(`"${q.targetExpression}" (${existingId} と ${q.id})`);
      } else {
        exprMap.set(normalizedExpr, q.id);
      }
    }

    expect(duplicateIds, `重複した id: ${duplicateIds.join(', ')}`).toEqual([]);
    expect(
      duplicateExprs,
      `重複した targetExpression: ${duplicateExprs.join(', ')}`,
    ).toEqual([]);
    expect(idSet.size).toBe(85);
    expect(exprMap.size).toBe(85);
  });

  it('全問で choices が4件、choiceDetails が4件、correctIndex が0〜3の整数であること', () => {
    for (const q of ALL_QUESTIONS) {
      expect(q.choices, `${q.id} の choices 件数`).toHaveLength(4);
      expect(q.choiceDetails, `${q.id} の choiceDetails 件数`).toHaveLength(4);
      expect(
        Number.isInteger(q.correctIndex),
        `${q.id} の correctIndex が整数ではない`,
      ).toBe(true);
      expect(
        q.correctIndex,
        `${q.id} の correctIndex が範囲外`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        q.correctIndex,
        `${q.id} の correctIndex が範囲外`,
      ).toBeLessThanOrEqual(3);

      // 同一問題内で選択肢文字列が重複していないことも確認
      const normalizedChoices = q.choices.map((c) => c.trim().toLowerCase());
      expect(
        new Set(normalizedChoices).size,
        `${q.id} の choices 内に重複あり: ${q.choices.join(' / ')}`,
      ).toBe(4);
    }
  });

  it('全問の prompt に空所 (    ) が含まれ、すべての必須文字列が空でないこと', () => {
    for (const q of ALL_QUESTIONS) {
      expect(
        q.prompt.includes(BLANK_MARKER),
        `${q.id} の prompt に空所 "${BLANK_MARKER}" が含まれていない`,
      ).toBe(true);

      const requiredFields: [string, string][] = [
        ['id', q.id],
        ['setId', q.setId],
        ['setLabel', q.setLabel],
        ['targetExpression', q.targetExpression],
        ['targetMeaning', q.targetMeaning],
        ['partOfSpeech', q.partOfSpeech],
        ['prompt', q.prompt],
        ['promptJa', q.promptJa],
        ['explanation', q.explanation],
        ['topic', q.topic],
      ];

      for (const [field, value] of requiredFields) {
        expect(
          value.trim().length,
          `${q.id} の ${field} が空文字`,
        ).toBeGreaterThan(0);
      }

      if (q.coreImageTip !== undefined) {
        expect(
          q.coreImageTip.trim().length,
          `${q.id} の coreImageTip が指定されているのに空文字`,
        ).toBeGreaterThan(0);
      }

      q.choices.forEach((choice, idx) => {
        expect(
          choice.trim().length,
          `${q.id} の choices[${idx}] が空文字`,
        ).toBeGreaterThan(0);
      });

      q.choiceDetails.forEach((detail, idx) => {
        expect(
          detail.word.trim().length,
          `${q.id} の choiceDetails[${idx}].word が空文字`,
        ).toBeGreaterThan(0);
        expect(
          detail.meaning.trim().length,
          `${q.id} の choiceDetails[${idx}].meaning が空文字`,
        ).toBeGreaterThan(0);
        expect(
          detail.note.trim().length,
          `${q.id} の choiceDetails[${idx}].note が空文字`,
        ).toBeGreaterThan(0);
      });
    }
  });

  it('対話文（format === "dialogue"）が各セット3問以上あり、A: と B: を含むこと', () => {
    for (const set of QUESTION_SETS) {
      const dialogues = set.questions.filter((q) => q.format === 'dialogue');
      expect(
        dialogues.length,
        `${set.id} の対話文が3問未満（${dialogues.length}問）`,
      ).toBeGreaterThanOrEqual(3);

      for (const q of dialogues) {
        expect(q.prompt, `${q.id} の対話文に "A:" が含まれていない`).toContain(
          'A:',
        );
        expect(q.prompt, `${q.id} の対話文に "B:" が含まれていない`).toContain(
          'B:',
        );
      }
    }
  });

  it('correctIndex の分布が極端に偏っていないこと（各選択肢 0〜3 が全体の15%以上）', () => {
    const counts = [0, 0, 0, 0];
    for (const q of ALL_QUESTIONS) {
      counts[q.correctIndex] += 1;
    }

    const total = ALL_QUESTIONS.length;
    counts.forEach((count, choiceIndex) => {
      const ratio = count / total;
      expect(
        ratio,
        `選択肢 ${choiceIndex} の割合が低すぎる: ${count}/${total} (${(ratio * 100).toFixed(1)}%)`,
      ).toBeGreaterThanOrEqual(0.15);
    });
  });

  it('QUESTION_MAP の全エントリが ALL_QUESTIONS と一致していること', () => {
    for (const q of ALL_QUESTIONS) {
      expect(QUESTION_MAP[q.id]).toBe(q);
    }
  });
});
