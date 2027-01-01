import { useEffect, useMemo, useState } from 'react';
import type {
  ActiveQuizSession,
  AppSettings,
  AppState,
  CardRating,
  QuizType,
  TabId,
  TestSessionResult,
} from './types/eiken';
import { ALL_QUESTIONS, QUESTION_MAP, QUESTION_SETS } from './data/questions';
import {
  computeSummary,
  createEmptyRecord,
  getTodayString,
  getWeakQuestionIds,
  shuffleArray,
} from './utils/mastery';
import { buildVocabQuizItems, isVocabQuizType } from './utils/vocabQuiz';
import { createInitialState, loadAppState, saveAppState } from './utils/storage';
import { stopSpeech } from './utils/speech';
import { Navigation } from './components/Navigation';
import { HomeView } from './components/HomeView';
import { QuizView } from './components/QuizView';
import { FlashcardView } from './components/FlashcardView';
import { ProgressView } from './components/ProgressView';

/** 学習日リストに今日を追加（重複なし） */
function addTodayStudyDate(dates: string[]): string[] {
  const today = getTodayString();
  if (dates.includes(today)) return dates;
  return [...dates, today].sort();
}

/** テスト開始時の新しいセッションを生成 */
function createSession(
  modeId: string,
  modeLabel: string,
  questionIds: string[],
  quizType: QuizType = 'fill_blank',
): ActiveQuizSession {
  const now = new Date().toISOString();
  const vocabItems = isVocabQuizType(quizType)
    ? buildVocabQuizItems(questionIds, ALL_QUESTIONS, quizType)
    : undefined;
  return {
    id: `session-${Date.now()}`,
    modeId,
    modeLabel,
    quizType,
    questionIds,
    currentIndex: 0,
    answers: {},
    ...(vocabItems ? { vocabItems } : {}),
    startedAt: now,
    updatedAt: now,
  };
}

/** 英検2級 単熟語マスター メインアプリ */
export function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [lastResult, setLastResult] = useState<TestSessionResult | null>(null);
  const [saveError, setSaveError] = useState(false);

  // 状態変更のたびにブラウザへ自動保存
  useEffect(() => {
    const ok = saveAppState(state);
    setSaveError(!ok);
  }, [state]);

  // 選択された外観テーマをルート要素に反映
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', state.settings.theme);
    }
  }, [state.settings.theme]);

  // タブ切り替え時は読み上げ音声を停止
  const handleSelectTab = (tab: TabId) => {
    stopSpeech();
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const summary = useMemo(
    () => computeSummary(ALL_QUESTIONS, QUESTION_SETS, state),
    [state],
  );

  const weakIds = useMemo(
    () => getWeakQuestionIds(ALL_QUESTIONS, state.records),
    [state.records],
  );

  const startSessionWithIds = (
    modeId: string,
    modeLabel: string,
    ids: string[],
    quizType: QuizType = 'fill_blank',
  ) => {
    if (ids.length === 0) return;
    stopSpeech();
    const session = createSession(modeId, modeLabel, ids, quizType);
    setLastResult(null);
    setState((prev) => ({ ...prev, activeSession: session }));
    setActiveTab('quiz');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleStartSet = (setId: string) => {
    const target = QUESTION_SETS.find((s) => s.id === setId);
    if (!target) return;
    startSessionWithIds(
      target.id,
      target.label,
      target.questions.map((q) => q.id),
      'fill_blank',
    );
  };

  const handleStartQuickMini = () => {
    const ids = shuffleArray(ALL_QUESTIONS.map((q) => q.id)).slice(0, 10);
    startSessionWithIds('mini-10', 'ランダム10問ミニテスト', ids, 'fill_blank');
  };

  const handleStartWordDrill = () => {
    const ids = shuffleArray(
      ALL_QUESTIONS.filter((q) => q.mainGroup === 'word').map((q) => q.id),
    ).slice(0, 10);
    startSessionWithIds('drill-word', '単語集中10問', ids, 'fill_blank');
  };

  const handleStartIdiomDrill = () => {
    const ids = shuffleArray(
      ALL_QUESTIONS.filter((q) => q.mainGroup === 'idiom').map((q) => q.id),
    ).slice(0, 10);
    startSessionWithIds('drill-idiom', '熟語集中10問', ids, 'fill_blank');
  };

  const handleStartWeakReview = () => {
    if (weakIds.length === 0) return;
    startSessionWithIds('weak-review', '弱点リベンジテスト', weakIds.slice(0, 17), 'fill_blank');
  };

  const handleStartVocabEnJa = (count: number) => {
    const ids = shuffleArray(ALL_QUESTIONS.map((q) => q.id)).slice(0, count);
    startSessionWithIds(`vocab-en-ja-${count}`, `単語テスト（英→日 ${count}問）`, ids, 'vocab_en_ja');
  };

  const handleStartVocabJaEn = (count: number) => {
    const ids = shuffleArray(ALL_QUESTIONS.map((q) => q.id)).slice(0, count);
    startSessionWithIds(`vocab-ja-en-${count}`, `単語テスト（日→英 ${count}問）`, ids, 'vocab_ja_en');
  };

  const handleStartVocabIdiomEnJa = () => {
    const ids = shuffleArray(
      ALL_QUESTIONS.filter((q) => q.mainGroup === 'idiom').map((q) => q.id),
    ).slice(0, 10);
    startSessionWithIds('vocab-idiom-en-ja-10', '熟語意味テスト（英→日 10問）', ids, 'vocab_en_ja');
  };

  const handleStartVocabWeak = () => {
    if (weakIds.length === 0) return;
    startSessionWithIds('vocab-weak-en-ja', '要復習 単語テスト（英→日）', weakIds.slice(0, 20), 'vocab_en_ja');
  };

  const handleAnswer = (questionId: string, choiceIndex: number) => {
    const question = QUESTION_MAP[questionId];
    if (!question) return;
    const now = new Date().toISOString();

    setState((prev) => {
      if (!prev.activeSession) return prev;
      if (typeof prev.activeSession.answers[questionId] === 'number') return prev;

      const correctIndex = isVocabQuizType(prev.activeSession.quizType)
        ? prev.activeSession.vocabItems?.[questionId]?.correctIndex
        : question.correctIndex;
      if (typeof correctIndex !== 'number') return prev;
      const isCorrect = choiceIndex === correctIndex;

      const existing = prev.records[questionId] ?? createEmptyRecord(questionId);
      const nextRecord = {
        ...existing,
        attempts: existing.attempts + 1,
        correctCount: existing.correctCount + (isCorrect ? 1 : 0),
        consecutiveCorrect: isCorrect ? existing.consecutiveCorrect + 1 : 0,
        lastAttemptAt: now,
        lastWasCorrect: isCorrect,
      };

      return {
        ...prev,
        records: {
          ...prev.records,
          [questionId]: nextRecord,
        },
        activeSession: {
          ...prev.activeSession,
          answers: {
            ...prev.activeSession.answers,
            [questionId]: choiceIndex,
          },
          updatedAt: now,
        },
        studyDates: addTodayStudyDate(prev.studyDates),
      };
    });
  };

  const handleNextQuestion = () => {
    stopSpeech();
    if (!state.activeSession) return;
    const session = state.activeSession;
    const isLast = session.currentIndex >= session.questionIds.length - 1;

    if (!isLast) {
      setState((prev) => {
        if (!prev.activeSession) return prev;
        return {
          ...prev,
          activeSession: {
            ...prev.activeSession,
            currentIndex: prev.activeSession.currentIndex + 1,
            updatedAt: new Date().toISOString(),
          },
        };
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    // 最終問題の終了 → スコアを集計して履歴へ保存
    let correctCount = 0;
    const wrongQuestionIds: string[] = [];
    const quizType: QuizType = session.quizType ?? 'fill_blank';
    for (const qid of session.questionIds) {
      const q = QUESTION_MAP[qid];
      const ans = session.answers[qid];
      const expectedIndex = isVocabQuizType(quizType)
        ? session.vocabItems?.[qid]?.correctIndex
        : q?.correctIndex;
      if (typeof expectedIndex === 'number' && ans === expectedIndex) {
        correctCount += 1;
      } else {
        wrongQuestionIds.push(qid);
      }
    }

    const totalQuestions = session.questionIds.length;
    const result: TestSessionResult = {
      id: `result-${Date.now()}`,
      modeId: session.modeId,
      modeLabel: session.modeLabel,
      quizType,
      totalQuestions,
      correctCount,
      scorePercent: totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0,
      completedAt: new Date().toISOString(),
      wrongQuestionIds,
    };

    setLastResult(result);
    setState((prev) => ({
      ...prev,
      activeSession: null,
      sessions: [result, ...prev.sessions].slice(0, 100),
      studyDates: addTodayStudyDate(prev.studyDates),
    }));
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleDiscardSession = () => {
    stopSpeech();
    setState((prev) => ({ ...prev, activeSession: null }));
  };

  const handleRateCard = (questionId: string, rating: CardRating) => {
    setState((prev) => {
      const existing = prev.records[questionId] ?? createEmptyRecord(questionId);
      return {
        ...prev,
        records: {
          ...prev.records,
          [questionId]: {
            ...existing,
            cardRating: rating,
          },
        },
        studyDates: addTodayStudyDate(prev.studyDates),
      };
    });
  };

  const handleToggleBookmark = (questionId: string) => {
    setState((prev) => {
      const existing = prev.records[questionId] ?? createEmptyRecord(questionId);
      return {
        ...prev,
        records: {
          ...prev.records,
          [questionId]: {
            ...existing,
            bookmarked: !existing.bookmarked,
          },
        },
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  };

  const handleRestoreState = (nextState: AppState) => {
    stopSpeech();
    setLastResult(null);
    setState(nextState);
  };

  const handleResetAll = () => {
    stopSpeech();
    setLastResult(null);
    setState(createInitialState());
  };

  return (
    <div className="app-shell">
      <Navigation activeTab={activeTab} onSelectTab={handleSelectTab} />
      <main className="app-main">
        {saveError && (
          <div className="notice-banner notice-err" role="alert">
            <span>この端末に記録を保存できませんでした。空き容量やブラウザ設定をご確認ください。</span>
            <button
              type="button"
              className="btn btn-plain btn-sm"
              style={{ color: 'inherit', padding: '0 8px' }}
              onClick={() => setSaveError(false)}
            >
              閉じる
            </button>
          </div>
        )}
        {activeTab === 'home' && (
          <HomeView
            summary={summary}
            weakCount={weakIds.length}
            targetExamDate={state.settings.targetExamDate}
            activeSession={state.activeSession}
            onResumeSession={() => handleSelectTab('quiz')}
            onDiscardSession={handleDiscardSession}
            onStartSet={handleStartSet}
            onStartQuickMini={handleStartQuickMini}
            onStartWeakReview={handleStartWeakReview}
            onStartVocabEnJa={() => handleStartVocabEnJa(10)}
            onStartVocabJaEn={() => handleStartVocabJaEn(10)}
          />
        )}

        {activeTab === 'quiz' && (
          <QuizView
            sets={QUESTION_SETS}
            questionMap={QUESTION_MAP}
            records={state.records}
            weakCount={weakIds.length}
            activeSession={state.activeSession}
            lastResult={lastResult}
            speechRate={state.settings.speechRate}
            onStartSet={handleStartSet}
            onStartQuickMini={handleStartQuickMini}
            onStartWordDrill={handleStartWordDrill}
            onStartIdiomDrill={handleStartIdiomDrill}
            onStartWeakReview={handleStartWeakReview}
            onStartVocabEnJa={handleStartVocabEnJa}
            onStartVocabJaEn={handleStartVocabJaEn}
            onStartVocabIdiomEnJa={handleStartVocabIdiomEnJa}
            onStartVocabWeak={handleStartVocabWeak}
            onStartCustomIds={startSessionWithIds}
            onAnswer={handleAnswer}
            onNextQuestion={handleNextQuestion}
            onPauseToHome={() => handleSelectTab('home')}
            onDiscardSession={handleDiscardSession}
            onClearResult={() => setLastResult(null)}
            onToggleBookmark={handleToggleBookmark}
          />
        )}

        {activeTab === 'cards' && (
          <FlashcardView
            questions={ALL_QUESTIONS}
            records={state.records}
            speechRate={state.settings.speechRate}
            onRateCard={handleRateCard}
            onToggleBookmark={handleToggleBookmark}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            summary={summary}
            sessions={state.sessions}
            state={state}
            onUpdateSettings={handleUpdateSettings}
            onRestoreState={handleRestoreState}
            onResetAll={handleResetAll}
          />
        )}
      </main>
    </div>
  );
}
export default App;
