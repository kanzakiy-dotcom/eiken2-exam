import type { CategoryId, MainGroup, Question, QuestionSetMeta, TrapType } from '../../types/eiken';
import { YEAR_2025_QUESTIONS } from './year2025';
import { YEAR_2025_2_QUESTIONS } from './year2025_2';
import { YEAR_2025_3_QUESTIONS } from './year2025_3';
import { YEAR_2024_QUESTIONS } from './year2024';
import { YEAR_2024_2_QUESTIONS } from './year2024_2';
import { YEAR_2024_3_QUESTIONS } from './year2024_3';
import { YEAR_2023_QUESTIONS } from './year2023';
import { YEAR_2023_2_QUESTIONS } from './year2023_2';
import { YEAR_2023_3_QUESTIONS } from './year2023_3';
import { YEAR_2022_QUESTIONS } from './year2022';
import { YEAR_2022_2_QUESTIONS } from './year2022_2';
import { YEAR_2022_3_QUESTIONS } from './year2022_3';
import { YEAR_2021_QUESTIONS } from './year2021';
import { YEAR_2021_2_QUESTIONS } from './year2021_2';
import { YEAR_2021_3_QUESTIONS } from './year2021_3';

/** 過去5年分×年3回の問題セット（全15セット・255問、新しい年度順） */
export const QUESTION_SETS: QuestionSetMeta[] = [
  {
    id: 'year-2025',
    year: 2025,
    label: '2025年度 第1回',
    shortLabel: '2025年第1回',
    description: '新形式17問（単語10・熟語7）と対話文4問を反映した基本セット',
    questions: YEAR_2025_QUESTIONS,
  },
  {
    id: 'year-2025-2',
    year: 2025,
    label: '2025年度 第2回',
    shortLabel: '2025年第2回',
    description: 'ビジネス・社会系動詞と句動詞の使い分けを鍛えるセット',
    questions: YEAR_2025_2_QUESTIONS,
  },
  {
    id: 'year-2025-3',
    year: 2025,
    label: '2025年度 第3回',
    shortLabel: '2025年第3回',
    description: '環境・健康・日常生活で頻出の語彙と熟語を網羅したセット',
    questions: YEAR_2025_3_QUESTIONS,
  },
  {
    id: 'year-2024',
    year: 2024,
    label: '2024年度 第1回',
    shortLabel: '2024年第1回',
    description: '混同しやすい語や句動詞の対比を重視したリニューアル対応セット',
    questions: YEAR_2024_QUESTIONS,
  },
  {
    id: 'year-2024-2',
    year: 2024,
    label: '2024年度 第2回',
    shortLabel: '2024年第2回',
    description: '重要名詞と前置詞・副詞つきの定型表現を固めるセット',
    questions: YEAR_2024_2_QUESTIONS,
  },
  {
    id: 'year-2024-3',
    year: 2024,
    label: '2024年度 第3回',
    shortLabel: '2024年第3回',
    description: '動作・評価を表す動詞と実践的な句動詞を収録したセット',
    questions: YEAR_2024_3_QUESTIONS,
  },
  {
    id: 'year-2023',
    year: 2023,
    label: '2023年度 第1回',
    shortLabel: '2023年第1回',
    description: '多義語（object / absorb / patient）と前置詞の識別が試されるセット',
    questions: YEAR_2023_QUESTIONS,
  },
  {
    id: 'year-2023-2',
    year: 2023,
    label: '2023年度 第2回',
    shortLabel: '2023年第2回',
    description: '社会・環境テーマの名詞と日常頻出の句動詞をバランスよく収録',
    questions: YEAR_2023_2_QUESTIONS,
  },
  {
    id: 'year-2023-3',
    year: 2023,
    label: '2023年度 第3回',
    shortLabel: '2023年第3回',
    description: '形容詞・副詞のニュアンス識別と重要熟語を押さえるセット',
    questions: YEAR_2023_3_QUESTIONS,
  },
  {
    id: 'year-2022',
    year: 2022,
    label: '2022年度 第1回',
    shortLabel: '2022年第1回',
    description: '高校基礎〜標準の定番動詞・コロケーションをバランスよく収録',
    questions: YEAR_2022_QUESTIONS,
  },
  {
    id: 'year-2022-2',
    year: 2022,
    label: '2022年度 第2回',
    shortLabel: '2022年第2回',
    description: '交通・職場・学校シーンの語彙と3語句動詞を強化するセット',
    questions: YEAR_2022_2_QUESTIONS,
  },
  {
    id: 'year-2022-3',
    year: 2022,
    label: '2022年度 第3回',
    shortLabel: '2022年第3回',
    description: '健康・コミュニティ・学習テーマの定番表現を網羅したセット',
    questions: YEAR_2022_3_QUESTIONS,
  },
  {
    id: 'year-2021',
    year: 2021,
    label: '2021年度 第1回',
    shortLabel: '2021年第1回',
    description: '頻出の名詞・副詞・句動詞を押さえて土台を固めるセット',
    questions: YEAR_2021_QUESTIONS,
  },
  {
    id: 'year-2021-2',
    year: 2021,
    label: '2021年度 第2回',
    shortLabel: '2021年第2回',
    description: '思考・発見に関する動詞と重要接続表現をまとめたセット',
    questions: YEAR_2021_2_QUESTIONS,
  },
  {
    id: 'year-2021-3',
    year: 2021,
    label: '2021年度 第3回',
    shortLabel: '2021年第3回',
    description: '頻出の準否定語・生活句動詞・前置詞句で総仕上げするセット',
    questions: YEAR_2021_3_QUESTIONS,
  },
];

/** 年度一覧（新しい順・重複なし） */
export const AVAILABLE_YEARS: number[] = Array.from(
  new Set(QUESTION_SETS.map((set) => set.year)),
).sort((a, b) => b - a);

/** 全問題リスト（計255問） */
export const ALL_QUESTIONS: Question[] = QUESTION_SETS.flatMap((set) => set.questions);

/** IDから問題を高速検索するマップ */
export const QUESTION_MAP: Record<string, Question> = Object.fromEntries(
  ALL_QUESTIONS.map((q) => [q.id, q]),
);

/** 詳細カテゴリの日本語ラベル */
export const CATEGORY_LABELS: Record<CategoryId, string> = {
  word_verb: '動詞',
  word_noun: '名詞',
  word_adj_adv: '形容詞・副詞',
  idiom_phrasal: '句動詞',
  idiom_prep: '前置詞句・イディオム',
};

/** 表示順のカテゴリ一覧 */
export const CATEGORY_ORDER: CategoryId[] = [
  'word_verb',
  'word_noun',
  'word_adj_adv',
  'idiom_phrasal',
  'idiom_prep',
];

/** 大分類の日本語ラベル */
export const MAIN_GROUP_LABELS: Record<MainGroup, string> = {
  word: '単語',
  idiom: '熟語',
};

/** つまずきパターンの日本語ラベル */
export const TRAP_TYPE_LABELS: Record<TrapType, string> = {
  polysemy: '多義語',
  confusing_spelling: '似た語に注意',
  preposition_core: '前置詞イメージ',
  collocation: '決まった結びつき',
  context: '文脈判断',
};

/** 合格目安ライン（60%＝17問中11問以上） */
export const PASS_GUIDE_PERCENT = 60;
