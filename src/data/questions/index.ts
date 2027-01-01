import type { CategoryId, MainGroup, Question, QuestionSetMeta, TrapType } from '../../types/eiken';
import { YEAR_2025_QUESTIONS } from './year2025';
import { YEAR_2024_QUESTIONS } from './year2024';
import { YEAR_2023_QUESTIONS } from './year2023';
import { YEAR_2022_QUESTIONS } from './year2022';
import { YEAR_2021_QUESTIONS } from './year2021';

/** 過去5年分の年度別問題セット（新しい年度順） */
export const QUESTION_SETS: QuestionSetMeta[] = [
  {
    id: 'year-2025',
    year: 2025,
    label: '2025年度 傾向再現',
    shortLabel: '2025年度',
    description: '新形式17問（単語10・熟語7）と対話文4問を反映した最新セット',
    questions: YEAR_2025_QUESTIONS,
  },
  {
    id: 'year-2024',
    year: 2024,
    label: '2024年度 傾向再現',
    shortLabel: '2024年度',
    description: '混同しやすい語や句動詞の対比を重視したリニューアル対応セット',
    questions: YEAR_2024_QUESTIONS,
  },
  {
    id: 'year-2023',
    year: 2023,
    label: '2023年度 傾向再現',
    shortLabel: '2023年度',
    description: '多義語（object / absorb / patient）と前置詞の識別が試されるセット',
    questions: YEAR_2023_QUESTIONS,
  },
  {
    id: 'year-2022',
    year: 2022,
    label: '2022年度 傾向再現',
    shortLabel: '2022年度',
    description: '高校基礎〜標準の定番動詞・コロケーションをバランスよく収録',
    questions: YEAR_2022_QUESTIONS,
  },
  {
    id: 'year-2021',
    year: 2021,
    label: '2021年度 傾向再現',
    shortLabel: '2021年度',
    description: '頻出の名詞・副詞・句動詞を押さえて土台を固めるセット',
    questions: YEAR_2021_QUESTIONS,
  },
];

/** 全問題リスト（計85問） */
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
