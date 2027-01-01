import { Fragment } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Pause,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  ActiveQuizSession,
  Question,
  QuestionRecord,
  QuestionSetMeta,
  TestSessionResult,
} from '../types/eiken';
import {
  MAIN_GROUP_LABELS,
  PASS_GUIDE_PERCENT,
  TRAP_TYPE_LABELS,
} from '../data/questions';
import { BLANK_MARKER, fillPromptBlank } from '../utils/mastery';
import { isSpeechSupported, speakEnglish } from '../utils/speech';

interface QuizViewProps {
  sets: QuestionSetMeta[];
  questionMap: Record<string, Question>;
  records: Record<string, QuestionRecord>;
  weakCount: number;
  activeSession: ActiveQuizSession | null;
  lastResult: TestSessionResult | null;
  speechRate: number;
  onStartSet: (setId: string) => void;
  onStartQuickMini: () => void;
  onStartWordDrill: () => void;
  onStartIdiomDrill: () => void;
  onStartWeakReview: () => void;
  onStartCustomIds: (modeId: string, modeLabel: string, questionIds: string[]) => void;
  onAnswer: (questionId: string, choiceIndex: number) => void;
  onNextQuestion: () => void;
  onPauseToHome: () => void;
  onDiscardSession: () => void;
  onClearResult: () => void;
  onToggleBookmark: (questionId: string) => void;
}

/** 問題文中の空所をハイライト表示して描画 */
function renderLineWithBlank(text: string, filledWord: string | null) {
  const parts = text.split(BLANK_MARKER);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => (
    <Fragment key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className={`blank-slot ${filledWord ? 'blank-slot-filled' : ''}`}>
          {filledWord ?? '　　　'}
        </span>
      )}
    </Fragment>
  ));
}

/** 単文・対話文を整形して描画 */
function PromptDisplay({ question, showAnswer }: { question: Question; showAnswer: boolean }) {
  const filledWord = showAnswer ? question.choices[question.correctIndex] : null;
  if (question.format === 'dialogue') {
    const lines = question.prompt.split('\n');
    return (
      <div className="question-prompt">
        {lines.map((line, idx) => {
          const match = line.match(/^([AB]):\s*(.*)$/);
          if (match) {
            return (
              <div key={idx} className="dialogue-line">
                <span className="dialogue-speaker">{match[1]}</span>
                <span>{renderLineWithBlank(match[2], filledWord)}</span>
              </div>
            );
          }
          return <div key={idx}>{renderLineWithBlank(line, filledWord)}</div>;
        })}
      </div>
    );
  }
  return <p className="question-prompt">{renderLineWithBlank(question.prompt, filledWord)}</p>;
}

/** 本番形式4択テスト画面（モード選択 / 演習中 / 結果画面） */
export function QuizView({
  sets,
  questionMap,
  records,
  weakCount,
  activeSession,
  lastResult,
  speechRate,
  onStartSet,
  onStartQuickMini,
  onStartWordDrill,
  onStartIdiomDrill,
  onStartWeakReview,
  onStartCustomIds,
  onAnswer,
  onNextQuestion,
  onPauseToHome,
  onDiscardSession,
  onClearResult,
  onToggleBookmark,
}: QuizViewProps) {
  const speechAvailable = isSpeechSupported();

  // 結果画面
  if (lastResult && !activeSession) {
    const passed = lastResult.scorePercent >= PASS_GUIDE_PERCENT;
    const wrongQuestions = lastResult.wrongQuestionIds
      .map((id) => questionMap[id])
      .filter((q): q is Question => Boolean(q));

    return (
      <div>
        <header className="page-header">
          <h1 className="page-title">結果</h1>
          <div className="page-meta">{lastResult.modeLabel}</div>
        </header>

        <section className="surface result-hero" aria-label="テスト結果">
          <div className="result-score-big">
            {lastResult.correctCount} / {lastResult.totalQuestions}
          </div>
          <div className="result-score-sub">100点換算：{lastResult.scorePercent}点</div>
          <div className="result-badge-wrap">
            <span className={`badge ${passed ? 'badge-green' : 'badge-orange'}`}>
              {passed
                ? `合格目安（${PASS_GUIDE_PERCENT}%）を達成`
                : `合格目安（${PASS_GUIDE_PERCENT}%）まであと少し`}
            </span>
          </div>

          <div className="result-actions">
            {wrongQuestions.length > 0 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  onStartCustomIds(
                    'wrong-retry',
                    '間違えた問題の復習',
                    wrongQuestions.map((q) => q.id),
                  )
                }
              >
                <RotateCcw size={17} aria-hidden="true" />
                間違えた{wrongQuestions.length}問をやり直す
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onStartQuickMini}>
                次の10問に挑戦
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClearResult}>
              テスト一覧に戻る
            </button>
          </div>
        </section>

        {wrongQuestions.length > 0 && (
          <section className="section" aria-label="間違えた問題の一覧">
            <div className="section-header">
              <h2 className="section-title">振り返りリスト（{wrongQuestions.length}問）</h2>
            </div>
            <div className="list-group">
              {wrongQuestions.map((q) => (
                <div key={q.id} className="list-row">
                  <div className="list-row-main">
                    <div className="list-row-title">{q.targetExpression}</div>
                    <div className="list-row-sub">
                      {q.targetMeaning}・{TRAP_TYPE_LABELS[q.trapType]}
                    </div>
                  </div>
                  <div className="list-row-side">
                    {speechAvailable && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`${q.targetExpression} を発音`}
                        onClick={() => speakEnglish(q.targetExpression, speechRate)}
                      >
                        <Volume2 size={18} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className={`icon-btn ${records[q.id]?.bookmarked ? 'icon-btn-active' : ''}`}
                      aria-label={
                        records[q.id]?.bookmarked ? 'しおりを外す' : 'しおりを付ける'
                      }
                      onClick={() => onToggleBookmark(q.id)}
                    >
                      <Bookmark
                        size={18}
                        fill={records[q.id]?.bookmarked ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // テスト実行中
  if (activeSession) {
    const currentId = activeSession.questionIds[activeSession.currentIndex];
    const question = questionMap[currentId];

    if (!question) {
      return (
        <div className="surface empty-state">
          <h2 className="empty-state-title">問題データを読み込めませんでした</h2>
          <p className="empty-state-text">
            一度このセッションを終了し、テスト一覧から選び直してください。
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ marginTop: 14 }}
            onClick={onDiscardSession}
          >
            テスト一覧へ
          </button>
        </div>
      );
    }

    const total = activeSession.questionIds.length;
    const chosenIndex = activeSession.answers[question.id];
    const isAnswered = typeof chosenIndex === 'number';
    const isCorrect = isAnswered && chosenIndex === question.correctIndex;
    const isLast = activeSession.currentIndex >= total - 1;
    const bookmarked = records[question.id]?.bookmarked === true;
    const progressPercent = Math.round(
      ((activeSession.currentIndex + (isAnswered ? 1 : 0)) / total) * 100,
    );

    return (
      <div>
        <div className="quiz-topbar">
          <button type="button" className="btn btn-plain btn-sm" onClick={onPauseToHome}>
            <Pause size={16} aria-hidden="true" />
            中断して保存
          </button>
          <span className="quiz-counter">
            {activeSession.currentIndex + 1} / {total}
          </span>
          <button
            type="button"
            className={`icon-btn ${bookmarked ? 'icon-btn-active' : ''}`}
            aria-label={bookmarked ? 'しおりを外す' : 'しおりを付ける'}
            onClick={() => onToggleBookmark(question.id)}
          >
            <Bookmark
              size={19}
              fill={bookmarked ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="progress-track" style={{ marginBottom: 14 }} aria-hidden="true">
          <div
            className="progress-fill"
            style={{ width: `${progressPercent}%`, background: 'var(--accent)' }}
          />
        </div>

        <section className="surface surface-pad" aria-label="問題文">
          <div className="question-meta-row">
            <span className="badge badge-blue">
              {MAIN_GROUP_LABELS[question.mainGroup]}・{question.partOfSpeech}
            </span>
            <span className="badge badge-neutral">
              {question.format === 'dialogue' ? '対話文' : '単文'}
            </span>
            <span className="badge badge-neutral">{question.topic}</span>
          </div>

          <PromptDisplay question={question} showAnswer={isAnswered} />

          <div className="question-actions">
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              {activeSession.modeLabel}
            </span>
            {speechAvailable && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  speakEnglish(
                    isAnswered ? fillPromptBlank(question) : question.prompt.replace(BLANK_MARKER, 'blank'),
                    speechRate,
                  )
                }
              >
                <Volume2 size={16} aria-hidden="true" />
                {isAnswered ? '英文を聞く' : '問題文を聞く'}
              </button>
            )}
          </div>
        </section>

        {/* 4択の回答ボタン */}
        <div className="choice-list" role="group" aria-label="選択肢">
          {question.choices.map((choice, idx) => {
            let className = 'choice-btn';
            if (isAnswered) {
              if (idx === question.correctIndex) className += ' choice-btn-correct';
              else if (idx === chosenIndex) className += ' choice-btn-wrong';
              else className += ' choice-btn-dim';
            }

            return (
              <button
                key={idx}
                type="button"
                className={className}
                disabled={isAnswered}
                onClick={() => onAnswer(question.id, idx)}
              >
                <span className="choice-num">{idx + 1}</span>
                <span className="choice-text">{choice}</span>
                {isAnswered && idx === question.correctIndex && (
                  <CheckCircle2 size={20} color="var(--success)" aria-hidden="true" />
                )}
                {isAnswered && idx === chosenIndex && idx !== question.correctIndex && (
                  <XCircle size={20} color="var(--danger)" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {/* 回答後の解説 */}
        {isAnswered && (
          <>
            <section className="explanation-box" aria-label="解説">
              <div className="explanation-status">
                <span
                  className="explanation-verdict"
                  style={{ color: isCorrect ? 'var(--success)' : 'var(--danger)' }}
                >
                  {isCorrect ? (
                    <>
                      <CheckCircle2 size={21} aria-hidden="true" />
                      正解
                    </>
                  ) : (
                    <>
                      <XCircle size={21} aria-hidden="true" />
                      不正解
                    </>
                  )}
                </span>
                <span className="badge badge-neutral">
                  {TRAP_TYPE_LABELS[question.trapType]}
                </span>
              </div>

              <p className="explanation-ja" style={{ whiteSpace: 'pre-line' }}>
                {question.promptJa}
              </p>

              <p className="explanation-body">{question.explanation}</p>

              {question.coreImageTip && (
                <div className="core-tip">
                  <span className="core-tip-label">覚えるコツ</span>
                  {question.coreImageTip}
                </div>
              )}

              <div className="choice-breakdown">
                <p className="choice-breakdown-title">全4選択肢の意味とポイント</p>
                {question.choiceDetails.map((detail, idx) => (
                  <div key={idx} className="choice-detail-row">
                    <div className="choice-detail-head">
                      <span
                        className="choice-detail-word"
                        style={{
                          color:
                            idx === question.correctIndex
                              ? 'var(--success)'
                              : 'var(--text-primary)',
                        }}
                      >
                        {idx + 1}. {detail.word}
                      </span>
                      <span className="choice-detail-meaning">{detail.meaning}</span>
                    </div>
                    <p className="choice-detail-note">{detail.note}</p>
                  </div>
                ))}
              </div>
            </section>

            <div className="quiz-next-wrap quiz-next-wrap-sticky">
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={onNextQuestion}
              >
                {isLast ? '結果を見る' : '次の問題へ'}
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // テスト未開始時：モード選択
  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">テスト</h1>
        <div className="page-meta">合格目安 {PASS_GUIDE_PERCENT}%</div>
      </header>

      <section aria-label="ランダム・分野別演習">
        <div className="section-header">
          <h2 className="section-title">ランダム・分野別</h2>
        </div>
        <div className="list-group">
          <button type="button" className="list-row" onClick={onStartQuickMini}>
            <div className="list-row-main">
              <div className="list-row-title">ランダム10問ミニテスト</div>
              <div className="list-row-sub">全5年分から単語・熟語をミックス出題</div>
            </div>
            <ChevronRight size={18} color="var(--text-tertiary)" aria-hidden="true" />
          </button>
          <button type="button" className="list-row" onClick={onStartWordDrill}>
            <div className="list-row-main">
              <div className="list-row-title">単語集中10問</div>
              <div className="list-row-sub">動詞・名詞・形容詞・副詞を重点チェック</div>
            </div>
            <ChevronRight size={18} color="var(--text-tertiary)" aria-hidden="true" />
          </button>
          <button type="button" className="list-row" onClick={onStartIdiomDrill}>
            <div className="list-row-main">
              <div className="list-row-title">熟語集中10問</div>
              <div className="list-row-sub">大問1の約4割を占める句動詞・前置詞句</div>
            </div>
            <ChevronRight size={18} color="var(--text-tertiary)" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="list-row"
            disabled={weakCount === 0}
            onClick={onStartWeakReview}
          >
            <div className="list-row-main">
              <div className="list-row-title">弱点リベンジテスト</div>
              <div className="list-row-sub">
                {weakCount > 0
                  ? `要復習の${weakCount}問をまとめて克服`
                  : '現在、要復習の問題はありません'}
              </div>
            </div>
            <ChevronRight size={18} color="var(--text-tertiary)" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="section" aria-label="年度別セット">
        <div className="section-header">
          <h2 className="section-title">過去5年分 傾向再現（本番形式17問）</h2>
        </div>
        <div className="list-group">
          {sets.map((set) => (
            <button
              key={set.id}
              type="button"
              className="list-row"
              onClick={() => onStartSet(set.id)}
            >
              <div className="list-row-main">
                <div className="list-row-title">{set.label}</div>
                <div className="list-row-sub">{set.description}</div>
              </div>
              <ChevronRight size={18} color="var(--text-tertiary)" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
