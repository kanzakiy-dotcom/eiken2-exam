import { useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import type { CardRating, MasteryStatus, Question, QuestionRecord } from '../types/eiken';
import { CATEGORY_LABELS, MAIN_GROUP_LABELS } from '../data/questions';
import { fillPromptBlank, getMasteryStatus } from '../utils/mastery';
import { isSpeechSupported, speakEnglish } from '../utils/speech';

interface FlashcardViewProps {
  questions: Question[];
  records: Record<string, QuestionRecord>;
  speechRate: number;
  onRateCard: (questionId: string, rating: CardRating) => void;
  onToggleBookmark: (questionId: string) => void;
}

type CardFilter = 'all' | 'word' | 'idiom' | 'weak' | 'bookmarked';

const FILTER_OPTIONS: { id: CardFilter; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'word', label: '単語' },
  { id: 'idiom', label: '熟語' },
  { id: 'weak', label: '要復習' },
  { id: 'bookmarked', label: 'しおり' },
];

const STATUS_BADGE: Record<MasteryStatus, { label: string; className: string }> = {
  unseen: { label: '未学習', className: 'badge-neutral' },
  weak: { label: '要復習', className: 'badge-red' },
  learning: { label: '定着中', className: 'badge-blue' },
  mastered: { label: 'マスター', className: 'badge-green' },
};

/** 単語・熟語フラッシュカード＆一覧画面 */
export function FlashcardView({
  questions,
  records,
  speechRate,
  onRateCard,
  onToggleBookmark,
}: FlashcardViewProps) {
  const [filter, setFilter] = useState<CardFilter>('all');
  const [query, setQuery] = useState('');
  const [displayMode, setDisplayMode] = useState<'card' | 'list'>('card');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const speechAvailable = isSpeechSupported();

  const filteredQuestions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return questions.filter((q) => {
      const rec = records[q.id];
      const status = getMasteryStatus(rec);

      if (filter === 'word' && q.mainGroup !== 'word') return false;
      if (filter === 'idiom' && q.mainGroup !== 'idiom') return false;
      if (filter === 'weak' && status !== 'weak') return false;
      if (filter === 'bookmarked' && !rec?.bookmarked) return false;

      if (trimmed) {
        const hay = `${q.targetExpression} ${q.targetMeaning} ${CATEGORY_LABELS[q.category]} ${q.topic}`.toLowerCase();
        if (!hay.includes(trimmed)) return false;
      }
      return true;
    });
  }, [questions, records, filter, query]);

  const safeIndex =
    filteredQuestions.length > 0
      ? Math.min(currentIndex, filteredQuestions.length - 1)
      : 0;
  const activeQuestion = filteredQuestions[safeIndex] ?? null;

  const handleFilterChange = (next: CardFilter) => {
    setFilter(next);
    setCurrentIndex(0);
    setFlipped(false);
  };

  const handleMove = (delta: number) => {
    if (filteredQuestions.length === 0) return;
    const next = (safeIndex + delta + filteredQuestions.length) % filteredQuestions.length;
    setCurrentIndex(next);
    setFlipped(false);
  };

  const handleRate = (rating: CardRating) => {
    if (!activeQuestion) return;
    onRateCard(activeQuestion.id, rating);
    if (safeIndex < filteredQuestions.length - 1) {
      setCurrentIndex(safeIndex + 1);
      setFlipped(false);
    } else {
      setFlipped(false);
    }
  };

  const handleSpeak = (text: string, e: React.MouseEvent) => {
    e.stopPropagation();
    speakEnglish(text, speechRate);
  };

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">単語帳</h1>
        <div className="segmented" role="group" aria-label="表示形式">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={displayMode === 'card'}
            onClick={() => setDisplayMode('card')}
          >
            カード
          </button>
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={displayMode === 'list'}
            onClick={() => setDisplayMode('list')}
          >
            一覧
          </button>
        </div>
      </header>

      {/* 絞り込みチップ */}
      <div className="filter-scroll" role="group" aria-label="絞り込み">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className="filter-chip"
            aria-pressed={filter === opt.id}
            onClick={() => handleFilterChange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* 検索ボックス */}
      <div className="search-box">
        <Search size={17} className="search-icon" aria-hidden="true" />
        <input
          type="text"
          className="search-input"
          placeholder="単語・意味で検索"
          value={query}
          aria-label="単語や意味で検索"
          onChange={(e) => {
            setQuery(e.target.value);
            setCurrentIndex(0);
            setFlipped(false);
          }}
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="検索をクリア"
            onClick={() => {
              setQuery('');
              setCurrentIndex(0);
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 空状態 */}
      {filteredQuestions.length === 0 ? (
        <div className="surface empty-state" style={{ marginTop: 16 }}>
          <h2 className="empty-state-title">該当する単語・熟語がありません</h2>
          <p className="empty-state-text">
            条件を切り替えるか、検索の文字を短くしてみてください。
          </p>
          <button
            type="button"
            className="btn btn-tint btn-sm"
            style={{ marginTop: 14 }}
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
          >
            すべて表示
          </button>
        </div>
      ) : displayMode === 'card' && activeQuestion ? (
        <div className="flashcard-stage">
          {(() => {
            const rec = records[activeQuestion.id];
            const status = getMasteryStatus(rec);
            const badge = STATUS_BADGE[status];
            const bookmarked = rec?.bookmarked === true;
            const filledExample = fillPromptBlank(activeQuestion);

            return (
              <>
                <div
                  role="button"
                  tabIndex={0}
                  className="flashcard"
                  aria-label={flipped ? '表面に戻す' : '答えと例文を表示'}
                  onClick={() => setFlipped((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setFlipped((prev) => !prev);
                    }
                  }}
                >
                  <div className="flashcard-top">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span className="badge badge-neutral">
                        {MAIN_GROUP_LABELS[activeQuestion.mainGroup]}・{activeQuestion.partOfSpeech}
                      </span>
                      <span className={`badge ${badge.className}`}>{badge.label}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {speechAvailable && (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="見出し語を発音"
                          onClick={(e) => handleSpeak(activeQuestion.targetExpression, e)}
                        >
                          <Volume2 size={19} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`icon-btn ${bookmarked ? 'icon-btn-active' : ''}`}
                        aria-label={bookmarked ? 'しおりを外す' : 'しおりを付ける'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(activeQuestion.id);
                        }}
                      >
                        <Bookmark
                          size={19}
                          fill={bookmarked ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  <div className="flashcard-body">
                    <div className="flashcard-word">{activeQuestion.targetExpression}</div>
                    {flipped ? (
                      <>
                        <div className="flashcard-meaning">{activeQuestion.targetMeaning}</div>
                        <div className="flashcard-example">
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: 10,
                            }}
                          >
                            <div style={{ whiteSpace: 'pre-line', flex: 1, minWidth: 0, wordBreak: 'break-word' }}>{filledExample}</div>
                            {speechAvailable && (
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label="例文を発音"
                                onClick={(e) => handleSpeak(filledExample, e)}
                              >
                                <Volume2 size={18} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <div className="flashcard-example-ja" style={{ whiteSpace: 'pre-line' }}>
                            {activeQuestion.promptJa}
                          </div>
                          {activeQuestion.coreImageTip && (
                            <div className="core-tip">
                              <span className="core-tip-label">コツ</span>
                              {activeQuestion.coreImageTip}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div
                        className="flashcard-example"
                        style={{ color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}
                      >
                        {activeQuestion.prompt}
                      </div>
                    )}
                  </div>

                  <div className="flashcard-hint">
                    {flipped ? 'タップして表に戻す' : 'タップして意味と解説を表示'}
                  </div>
                </div>

                {/* 3段階評価ボタン */}
                <div className="rating-grid" role="group" aria-label="覚え具合の評価">
                  <button
                    type="button"
                    className="rating-btn rating-btn-hard"
                    onClick={() => handleRate('hard')}
                  >
                    苦手
                  </button>
                  <button
                    type="button"
                    className="rating-btn rating-btn-unsure"
                    onClick={() => handleRate('unsure')}
                  >
                    不安
                  </button>
                  <button
                    type="button"
                    className="rating-btn rating-btn-good"
                    onClick={() => handleRate('good')}
                  >
                    覚えた
                  </button>
                </div>

                {/* 前後ナビ */}
                <div className="card-nav-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMove(-1)}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    前へ
                  </button>
                  <span className="page-meta">
                    {safeIndex + 1} / {filteredQuestions.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMove(1)}
                  >
                    次へ
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        <div className="list-group" style={{ marginTop: 14 }}>
          {filteredQuestions.map((q) => {
            const rec = records[q.id];
            const status = getMasteryStatus(rec);
            const badge = STATUS_BADGE[status];
            const bookmarked = rec?.bookmarked === true;
            return (
              <div key={q.id} className="list-row">
                <div className="list-row-main">
                  <div className="list-row-title">{q.targetExpression}</div>
                  <div className="list-row-sub">
                    {q.targetMeaning}（{q.partOfSpeech}・{q.year}年度）
                  </div>
                </div>
                <div className="list-row-side">
                  <span className={`badge ${badge.className}`}>{badge.label}</span>
                  {speechAvailable && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`${q.targetExpression} を発音`}
                      onClick={(e) => handleSpeak(q.targetExpression, e)}
                    >
                      <Volume2 size={18} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`icon-btn ${bookmarked ? 'icon-btn-active' : ''}`}
                    aria-label={bookmarked ? 'しおりを外す' : 'しおりを付ける'}
                    onClick={() => onToggleBookmark(q.id)}
                  >
                    <Bookmark
                      size={18}
                      fill={bookmarked ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
