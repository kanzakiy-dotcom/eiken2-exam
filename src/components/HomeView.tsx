import { useMemo, useState } from 'react';
import { BookCheck, ChevronRight, Flame, Languages, Play, RotateCcw } from 'lucide-react';
import type { ActiveQuizSession } from '../types/eiken';
import { AVAILABLE_YEARS, PASS_GUIDE_PERCENT } from '../data/questions';
import type { SummaryStats } from '../utils/mastery';
import { getQuizTypeLabel } from '../utils/vocabQuiz';

interface HomeViewProps {
  summary: SummaryStats;
  weakCount: number;
  targetExamDate: string;
  activeSession: ActiveQuizSession | null;
  onResumeSession: () => void;
  onDiscardSession: () => void;
  onStartSet: (setId: string) => void;
  onStartQuickMini: () => void;
  onStartWeakReview: () => void;
  onStartVocabEnJa: () => void;
  onStartVocabJaEn: () => void;
}

/** 目標試験日までの残り日数を返す */
function getDaysUntilExam(dateString: string): number | null {
  if (!dateString) return null;
  const target = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/** ホーム＆習熟度ダッシュボード */
export function HomeView({
  summary,
  weakCount,
  targetExamDate,
  activeSession,
  onResumeSession,
  onDiscardSession,
  onStartSet,
  onStartQuickMini,
  onStartWeakReview,
  onStartVocabEnJa,
  onStartVocabJaEn,
}: HomeViewProps) {
  const [selectedYear, setSelectedYear] = useState<number>(AVAILABLE_YEARS[0] ?? 2025);
  const daysLeft = getDaysUntilExam(targetExamDate);
  const visibleSets = useMemo(
    () => summary.sets.filter((set) => set.year === selectedYear),
    [summary.sets, selectedYear],
  );
  const ringSize = 108;
  const strokeWidth = 10;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - summary.masteryPercent / 100);

  const answeredInActive = activeSession ? Object.keys(activeSession.answers).length : 0;
  const totalInActive = activeSession ? activeSession.questionIds.length : 0;

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">ホーム</h1>
        <div className="page-meta">
          {daysLeft !== null && daysLeft >= 0
            ? `試験まであと ${daysLeft}日`
            : `全 ${summary.total}語`}
        </div>
      </header>

      {/* 途中再開エリア */}
      {activeSession && (
        <section className="resume-surface" aria-label="前回の続き">
          <div className="resume-top">
            <div>
              <h2 className="resume-title">前回の続きから再開</h2>
              <p className="resume-sub">
                {activeSession.modeLabel}・{getQuizTypeLabel(activeSession.quizType)}・{answeredInActive}/{totalInActive}問 回答済み
              </p>
            </div>
            <span className="badge badge-blue">途中保存</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className="progress-fill"
              style={{
                width: `${totalInActive > 0 ? Math.round((answeredInActive / totalInActive) * 100) : 0}%`,
                background: 'var(--accent)',
              }}
            />
          </div>
          <div className="resume-actions">
            <button type="button" className="btn btn-primary" onClick={onResumeSession}>
              <Play size={17} aria-hidden="true" />
              続きを解く
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onDiscardSession}>
              終了
            </button>
          </div>
        </section>
      )}

      {/* 習熟度サマリー */}
      <section className={activeSession ? 'section' : ''} aria-label="習熟度サマリー">
        <div className="surface surface-pad">
          <div className="hero-summary">
            <div className="ring-wrap" aria-label={`定着度 ${summary.masteryPercent}パーセント`}>
              <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="var(--bg-surface-muted)"
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
                  style={{ transition: 'stroke-dashoffset 0.4s ease' }}
                />
              </svg>
              <div className="ring-center">
                <span className="ring-value">{summary.masteryPercent}%</span>
                <span className="ring-label">定着度</span>
              </div>
            </div>

            <div className="status-grid">
              <div>
                <div className="status-metric-label">
                  <span className="status-dot" style={{ background: 'var(--success-ring)' }} />
                  マスター
                </div>
                <div className="status-metric-value">{summary.mastered}</div>
              </div>
              <div>
                <div className="status-metric-label">
                  <span className="status-dot" style={{ background: 'var(--accent)' }} />
                  定着中
                </div>
                <div className="status-metric-value">{summary.learning}</div>
              </div>
              <div>
                <div className="status-metric-label">
                  <span className="status-dot" style={{ background: 'var(--danger-bar)' }} />
                  要復習
                </div>
                <div className="status-metric-value">{summary.weak}</div>
              </div>
              <div>
                <div className="status-metric-label">
                  <span className="status-dot" style={{ background: 'var(--text-tertiary)' }} />
                  未学習
                </div>
                <div className="status-metric-value">{summary.unseen}</div>
              </div>
            </div>
          </div>

          <div className="summary-footer">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Flame size={15} color="var(--warning-bar)" aria-hidden="true" />
              連続学習 <strong>{summary.streakDays}日</strong>
            </span>
            <span>
              正答率{' '}
              <strong>
                {summary.overallAccuracyPercent !== null
                  ? `${summary.overallAccuracyPercent}%`
                  : '--'}
              </strong>
            </span>
          </div>
        </div>
      </section>

      {/* クイック演習 */}
      <section className="section" aria-label="クイック演習">
        <div className="section-header">
          <h2 className="section-title">すぐ始める</h2>
        </div>
        <div className="quick-grid">
          <button type="button" className="quick-tile" onClick={onStartVocabEnJa}>
            <BookCheck size={20} color="var(--accent)" aria-hidden="true" />
            <div>
              <div className="quick-tile-title">単語テスト（英→日）</div>
              <div className="quick-tile-meta">英語を見て意味を4択・10問</div>
            </div>
          </button>

          <button type="button" className="quick-tile" onClick={onStartVocabJaEn}>
            <Languages size={20} color="var(--success)" aria-hidden="true" />
            <div>
              <div className="quick-tile-title">単語テスト（日→英）</div>
              <div className="quick-tile-meta">意味を見て英語を4択・10問</div>
            </div>
          </button>

          <button type="button" className="quick-tile" onClick={onStartQuickMini}>
            <Play size={20} color="var(--accent)" aria-hidden="true" />
            <div>
              <div className="quick-tile-title">10問ミニテスト</div>
              <div className="quick-tile-meta">空所補充をランダム出題</div>
            </div>
          </button>

          <button
            type="button"
            className="quick-tile"
            disabled={weakCount === 0}
            onClick={onStartWeakReview}
          >
            <RotateCcw
              size={20}
              color={weakCount > 0 ? 'var(--danger)' : 'var(--text-tertiary)'}
              aria-hidden="true"
            />
            <div>
              <div className="quick-tile-title">弱点リベンジ</div>
              <div className="quick-tile-meta">
                {weakCount > 0 ? `要復習 ${weakCount}問をやり直し` : '要復習の問題はありません'}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 過去5年分の傾向再現セット（年度ごとに表示して迷わず選べるように整理） */}
      <section className="section" aria-label="過去5年分の傾向再現セット">
        <div className="section-header">
          <h2 className="section-title">過去5年分 傾向再現テスト（全{summary.sets.length}回・各17問）</h2>
        </div>
        <div className="filter-scroll" role="group" aria-label="年度の選択" style={{ marginBottom: 10 }}>
          {AVAILABLE_YEARS.map((year) => (
            <button
              key={year}
              type="button"
              className="filter-chip"
              aria-pressed={selectedYear === year}
              onClick={() => setSelectedYear(year)}
            >
              {year}年度
            </button>
          ))}
        </div>
        <div className="list-group">
          {visibleSets.map((set) => {
            const passed =
              set.bestScorePercent !== null && set.bestScorePercent >= PASS_GUIDE_PERCENT;
            return (
              <button
                key={set.setId}
                type="button"
                className="list-row"
                onClick={() => onStartSet(set.setId)}
              >
                <div className="list-row-main">
                  <div className="list-row-title">{set.label}</div>
                  <div className="list-row-sub">
                    {set.bestCorrectCount !== null
                      ? `最高 ${set.bestCorrectCount}/${set.totalQuestions}問（${set.bestScorePercent}点）・定着 ${set.masteryPercent}%`
                      : `未挑戦・定着 ${set.masteryPercent}%`}
                  </div>
                </div>
                <div className="list-row-side">
                  {set.bestScorePercent !== null && (
                    <span className={`badge ${passed ? 'badge-green' : 'badge-orange'}`}>
                      {passed ? '目安達成' : 'あと少し'}
                    </span>
                  )}
                  <ChevronRight size={18} color="var(--text-tertiary)" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
