import type { Question, QuizType, VocabChoiceItem } from '../types/eiken';
import { shuffleArray } from './mastery';

/** 単語テスト種別かどうかを判定 */
export function isVocabQuizType(
  quizType?: QuizType,
): quizType is 'vocab_en_ja' | 'vocab_ja_en' {
  return quizType === 'vocab_en_ja' || quizType === 'vocab_ja_en';
}

/** テスト種別の表示ラベルを返す */
export function getQuizTypeLabel(quizType?: QuizType): string {
  if (quizType === 'vocab_en_ja') return '英→日テスト';
  if (quizType === 'vocab_ja_en') return '日→英テスト';
  return '空所補充';
}

/** 問題から単語テストの選択肢テキストを取得 */
function getChoiceText(question: Question, quizType: 'vocab_en_ja' | 'vocab_ja_en'): string {
  return quizType === 'vocab_en_ja' ? question.targetMeaning : question.targetExpression;
}

/** 1問分の自然なダミー3択を「同カテゴリ → 同大分類 → 全体」の優先順で抽出 */
function buildSingleVocabItem(
  target: Question,
  allQuestions: Question[],
  quizType: 'vocab_en_ja' | 'vocab_ja_en',
): VocabChoiceItem {
  const correctText = getChoiceText(target, quizType);
  const used = new Set<string>([correctText.toLowerCase()]);
  const distractors: string[] = [];

  const pools = [
    allQuestions.filter((q) => q.id !== target.id && q.category === target.category),
    allQuestions.filter(
      (q) => q.id !== target.id && q.category !== target.category && q.mainGroup === target.mainGroup,
    ),
    allQuestions.filter((q) => q.id !== target.id && q.mainGroup !== target.mainGroup),
  ];

  for (const pool of pools) {
    if (distractors.length >= 3) break;
    for (const candidate of shuffleArray(pool)) {
      if (distractors.length >= 3) break;
      const text = getChoiceText(candidate, quizType);
      const normalized = text.toLowerCase();
      if (!used.has(normalized)) {
        used.add(normalized);
        distractors.push(text);
      }
    }
  }

  const mixed = shuffleArray([correctText, ...distractors]) as [string, string, string, string];
  const correctIndex = mixed.findIndex((item) => item === correctText) as 0 | 1 | 2 | 3;

  return {
    choices: mixed,
    correctIndex,
  };
}

/** 単語テスト全体の固定4択マップを生成（途中再開でも同じ選択肢を維持） */
export function buildVocabQuizItems(
  questionIds: string[],
  allQuestions: Question[],
  quizType: 'vocab_en_ja' | 'vocab_ja_en',
): Record<string, VocabChoiceItem> {
  const byId = new Map(allQuestions.map((q) => [q.id, q]));
  const items: Record<string, VocabChoiceItem> = {};

  for (const qid of questionIds) {
    const question = byId.get(qid);
    if (question) {
      items[qid] = buildSingleVocabItem(question, allQuestions, quizType);
    }
  }

  return items;
}
