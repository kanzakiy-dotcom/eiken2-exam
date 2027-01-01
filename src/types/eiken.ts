// 英検2級 単熟語マスター 共通データ型定義

/** 問題カテゴリ（大問1の品詞・表現分類） */
export type CategoryId =
  | 'word_verb'
  | 'word_noun'
  | 'word_adj_adv'
  | 'idiom_phrasal'
  | 'idiom_prep';

/** 大分類（単語 / 熟語） */
export type MainGroup = 'word' | 'idiom';

/** 出題形式（単文 / 短い対話文） */
export type QuestionFormat = 'sentence' | 'dialogue';

/** 高校生がつまずきやすいポイントの分類 */
export type TrapType =
  | 'polysemy'
  | 'confusing_spelling'
  | 'preposition_core'
  | 'collocation'
  | 'context';

/** 各選択肢の語彙解説 */
export interface ChoiceDetail {
  /** 選択肢の見出し語（原形など） */
  word: string;
  /** 日本語の意味 */
  meaning: string;
  /** 正誤の理由・ひっかけポイント */
  note: string;
}

/** 1問分のデータ構造 */
export interface Question {
  /** 一意ID（例: "2025-q01"） */
  id: string;
  /** 所属セットID（例: "year-2025"） */
  setId: string;
  /** セット表示名（例: "2025年度 傾向再現"） */
  setLabel: string;
  /** 再現対象年度 */
  year: number;
  /** セット内番号（1〜17） */
  questionNumber: number;
  /** 出題形式 */
  format: QuestionFormat;
  /** 詳細カテゴリ */
  category: CategoryId;
  /** 大分類（1〜10問: word, 11〜17問: idiom） */
  mainGroup: MainGroup;
  /** 学習対象の見出し語・熟語（フラッシュカード表面） */
  targetExpression: string;
  /** 見出し語の日本語訳（フラッシュカード裏面） */
  targetMeaning: string;
  /** 品詞ラベル（例: "動詞", "名詞", "句動詞"） */
  partOfSpeech: string;
  /** 問題文（空所は半角カッコ＋半角スペース4つ "(    )" で統一） */
  prompt: string;
  /** 問題文の自然な日本語訳 */
  promptJa: string;
  /** 4択の選択肢 */
  choices: [string, string, string, string];
  /** 正解インデックス（0〜3） */
  correctIndex: 0 | 1 | 2 | 3;
  /** 全体解説 */
  explanation: string;
  /** 全4選択肢の語彙解説（復習効率を高める核心データ） */
  choiceDetails: [ChoiceDetail, ChoiceDetail, ChoiceDetail, ChoiceDetail];
  /** 前置詞コアイメージ・混同防止メモ（任意） */
  coreImageTip?: string;
  /** つまずきパターン */
  trapType: TrapType;
  /** 難易度（1: 基礎, 2: 標準, 3: 応用） */
  difficulty: 1 | 2 | 3;
  /** トピック（例: "環境", "学校", "ビジネス"） */
  topic: string;
}

/** 年度別問題セットの定義 */
export interface QuestionSetMeta {
  id: string;
  year: number;
  label: string;
  shortLabel: string;
  description: string;
  questions: Question[];
}

/** 習熟度ステータス */
export type MasteryStatus = 'unseen' | 'weak' | 'learning' | 'mastered';

/** フラッシュカードでの自己評価 */
export type CardRating = 'hard' | 'unsure' | 'good';

/** 問題ごとの学習記録 */
export interface QuestionRecord {
  questionId: string;
  attempts: number;
  correctCount: number;
  consecutiveCorrect: number;
  lastAttemptAt: string | null;
  lastWasCorrect: boolean | null;
  cardRating: CardRating | null;
  bookmarked: boolean;
}

/** テストの種別（空所補充 / 英→日単語テスト / 日→英単語テスト） */
export type QuizType = 'fill_blank' | 'vocab_en_ja' | 'vocab_ja_en';

/** 単語テスト用の4択データ（途中再開時に同じ選択肢を保持） */
export interface VocabChoiceItem {
  choices: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

/** 完了したテストセッションの記録 */
export interface TestSessionResult {
  id: string;
  modeId: string;
  modeLabel: string;
  /** 省略時は fill_blank 扱い（旧データ後方互換） */
  quizType?: QuizType;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  completedAt: string;
  wrongQuestionIds: string[];
}

/** 途中再開用の進行中セッション */
export interface ActiveQuizSession {
  id: string;
  modeId: string;
  modeLabel: string;
  /** 省略時は fill_blank 扱い（旧データ後方互換） */
  quizType?: QuizType;
  questionIds: string[];
  currentIndex: number;
  answers: Record<string, number>;
  /** 単語テスト時の固定4択（問題IDごと） */
  vocabItems?: Record<string, VocabChoiceItem>;
  startedAt: string;
  updatedAt: string;
}

/** 外観テーマ設定 */
export type ThemeMode = 'system' | 'light' | 'dark';

/** アプリ設定 */
export interface AppSettings {
  theme: ThemeMode;
  speechRate: number;
  targetExamDate: string;
}

/** ブラウザ保存する全体状態 */
export interface AppState {
  version: number;
  records: Record<string, QuestionRecord>;
  sessions: TestSessionResult[];
  activeSession: ActiveQuizSession | null;
  studyDates: string[];
  settings: AppSettings;
}

/** 画面タブの識別子 */
export type TabId = 'home' | 'quiz' | 'cards' | 'progress';
