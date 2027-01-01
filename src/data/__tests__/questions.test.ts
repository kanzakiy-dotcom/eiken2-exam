import { describe, expect, it } from 'vitest';
import {
  ALL_QUESTIONS,
  AVAILABLE_YEARS,
  QUESTION_MAP,
  QUESTION_SETS,
} from '../questions';

// 過去5年分×年3回＝全15セット・255問のデータ整合性テスト
describe('問題データ整合性（過去5年分×年3回＝全15セット・255問）', () => {
  it('2025〜2021年度の各年度3セット・計15セット・255問で構成されている', () => {
    expect(QUESTION_SETS).toHaveLength(15);
    expect(AVAILABLE_YEARS).toEqual([2025, 2024, 2023, 2022, 2021]);
    expect(ALL_QUESTIONS).toHaveLength(255);

    for (const year of [2025, 2024, 2023, 2022, 2021]) {
      const setsOfYear = QUESTION_SETS.filter((set) => set.year === year);
      expect(setsOfYear).toHaveLength(3);
    }

    for (const set of QUESTION_SETS) {
      expect(set.questions).toHaveLength(17);
      expect(set.id.trim().length).toBeGreaterThan(0);
      expect(set.label.trim().length).toBeGreaterThan(0);
    }
  });

  it('各セットの1〜10問が単語（word）、11〜17問が熟語（idiom）である', () => {
    for (const set of QUESTION_SETS) {
      set.questions.forEach((q, idx) => {
        const expectedNumber = idx + 1;
        expect(q.questionNumber).toBe(expectedNumber);
        expect(q.setId).toBe(set.id);
        expect(q.year).toBe(set.year);
        if (expectedNumber <= 10) {
          expect(q.mainGroup).toBe('word');
        } else {
          expect(q.mainGroup).toBe('idiom');
        }
      });
    }
    const wordCount = ALL_QUESTIONS.filter((q) => q.mainGroup === 'word').length;
    const idiomCount = ALL_QUESTIONS.filter((q) => q.mainGroup === 'idiom').length;
    expect(wordCount).toBe(150);
    expect(idiomCount).toBe(105);
  });

  it('全255問の id および targetExpression（小文字正規化）が重複ゼロである', () => {
    const idSet = new Set<string>();
    const exprSet = new Set<string>();
    const dupIds: string[] = [];
    const dupExprs: string[] = [];

    for (const q of ALL_QUESTIONS) {
      if (idSet.has(q.id)) dupIds.push(q.id);
      idSet.add(q.id);

      const normalized = q.targetExpression.trim().toLowerCase();
      if (exprSet.has(normalized)) dupExprs.push(`${q.id}:${q.targetExpression}`);
      exprSet.add(normalized);
    }

    expect(dupIds).toEqual([]);
    expect(dupExprs).toEqual([]);
  });

  it('全問で choices / choiceDetails が4件、correctIndex が0〜3、正解のnote表記が整合する', () => {
    for (const q of ALL_QUESTIONS) {
      expect(q.choices).toHaveLength(4);
      expect(q.choiceDetails).toHaveLength(4);
      expect(Number.isInteger(q.correctIndex)).toBe(true);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThanOrEqual(3);

      const uniqueChoices = new Set(q.choices.map((c) => c.trim().toLowerCase()));
      expect(uniqueChoices.size).toBe(4);

      for (const detail of q.choiceDetails) {
        expect(detail.word.trim().length).toBeGreaterThan(0);
        expect(detail.meaning.trim().length).toBeGreaterThan(0);
        expect(detail.note.trim().length).toBeGreaterThan(0);
      }

      // 正解の解説に「正解」を含み、不正解には「正解。」を付けない
      expect(q.choiceDetails[q.correctIndex].note).toContain('正解');
      q.choiceDetails.forEach((detail, idx) => {
        if (idx !== q.correctIndex) {
          expect(detail.note.startsWith('正解。')).toBe(false);
        }
      });
    }
  });

  it('全問の prompt に半角空所 (    ) が1箇所あり、必須文字列が空でない', () => {
    const marker = '(    )';
    for (const q of ALL_QUESTIONS) {
      expect(q.prompt.trim().length).toBeGreaterThan(0);
      expect(q.prompt.split(marker).length - 1).toBe(1);
      expect(q.promptJa.trim().length).toBeGreaterThan(0);
      expect(q.targetExpression.trim().length).toBeGreaterThan(0);
      expect(q.targetMeaning.trim().length).toBeGreaterThan(0);
      expect(q.partOfSpeech.trim().length).toBeGreaterThan(0);
      expect(q.explanation.trim().length).toBeGreaterThan(0);
      expect(q.topic.trim().length).toBeGreaterThan(0);
      expect(q.choices.every((c) => c.trim().length > 0)).toBe(true);
    }
  });

  it('各セットに対話文が3問以上含まれ、A: と B: を持つ', () => {
    for (const set of QUESTION_SETS) {
      const dialogues = set.questions.filter((q) => q.format === 'dialogue');
      expect(dialogues.length).toBeGreaterThanOrEqual(3);
      for (const d of dialogues) {
        expect(d.prompt).toContain('A:');
        expect(d.prompt).toContain('B:');
      }
    }
  });

  it('correctIndex の分布が偏っていない（各選択肢が全体の15%以上）', () => {
    const counts = [0, 0, 0, 0];
    for (const q of ALL_QUESTIONS) {
      counts[q.correctIndex] += 1;
    }
    for (const count of counts) {
      expect(count / ALL_QUESTIONS.length).toBeGreaterThanOrEqual(0.15);
    }
  });

  it('QUESTION_MAP に全255問が一致して格納されている', () => {
    expect(Object.keys(QUESTION_MAP)).toHaveLength(ALL_QUESTIONS.length);
    for (const q of ALL_QUESTIONS) {
      expect(QUESTION_MAP[q.id]).toBe(q);
    }
  });
});
