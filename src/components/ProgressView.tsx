import { useMemo, useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type { AppSettings, AppState, TestSessionResult, ThemeMode } from '../types/eiken';
import { PASS_GUIDE_PERCENT } from '../data/questions';
import type { SummaryStats } from '../utils/mastery';
import { createBackupContent, parseBackupText } from '../utils/storage';
import { getQuizTypeLabel, isVocabQuizType } from '../utils/vocabQuiz';

type HistoryFilter = 'all' | 'fill_blank' | 'vocab';

interface ProgressViewProps {
  summary: SummaryStats;
  sessions: TestSessionResult[];
  state: AppState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreState: (nextState: AppState) => void;
  onResetAll: () => void;
}

/** 日時を「1/1 15:30」形式で短く表示 */
function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

/** 点数推移の軽量SVG折れ線グラフ */
function ScoreTrendChart({ sessions }: { sessions: TestSessionResult[] }) {
  const recent = [...sessions].slice(0, 10).reverse();
  if (recent.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '24px 12px' }}>
        <p className="empty-state-title">まだテスト履歴がありません</p>
        <p className="empty-state-text">
          テストを1回終えると、ここに点数の推移が表示されます。
        </p>
      </div>
    );
  }

  const width = 520;
  const height = 164;
  const padL = 34;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const getX = (idx: number) =>
    recent.length === 1 ? padL + innerW / 2 : padL + (innerW * idx) / (recent.length - 1);
  const getY = (score: number) => padT + innerH * (1 - score / 100);

  const linePoints = recent.map((s, i) => `${getX(i)},${getY(s.scorePercent)}`).join(' ');
  const passY = getY(PASS_GUIDE_PERCENT);

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        role="img"
        aria-label="直近のテスト点数推移グラフ"
      >
        {[0, 50, 100].map((tick) => (
          <g key={tick}>
            <line
              x1={padL}
              x2={width - padR}
              y1={getY(tick)}
              y2={getY(tick)}
              stroke="var(--separator)"
              strokeWidth="1"
            />
            <text
              x={padL - 8}
              y={getY(tick) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--text-tertiary)"
            >
              {tick}
            </text>
          </g>
        ))}

        {/* 合格目安60%ライン */}
        <line
          x1={padL}
          x2={width - padR}
          y1={passY}
          y2={passY}
          stroke="var(--success-ring)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {recent.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
          />
        )}

        {recent.map((s, i) => {
          const cx = getX(i);
          const cy = getY(s.scorePercent);
          return (
            <g key={s.id}>
              <circle cx={cx} cy={cy} r="5" fill="var(--accent)" />
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                {s.scorePercent}
              </text>
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                fontSize="10"
                fill="var(--text-tertiary)"
              >
                #{i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** 記録・習熟度分析・設定画面 */
export function ProgressView({
  summary,
  sessions,
  state,
  onUpdateSettings,
  onRestoreState,
  onResetAll,
}: ProgressViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [importing, setImporting] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const filteredSessions = useMemo(() => {
    if (historyFilter === 'all') return sessions;
    if (historyFilter === 'vocab') {
      return sessions.filter((s) => isVocabQuizType(s.quizType));
    }
    return sessions.filter((s) => !isVocabQuizType(s.quizType));
  }, [sessions, historyFilter]);

  const handleExport = () => {
    try {
      const content = createBackupContent(state);
      const blob = new Blob([content], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      anchor.href = url;
      anchor.download = `eiken2-backup-${stamp}.txt`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setNotice({ kind: 'ok', text: 'バックアップファイルを保存しました。' });
    } catch {
      setNotice({
        kind: 'err',
        text: 'ファイルの保存に失敗しました。もう一度お試しください。',
      });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importing) return;

    setImporting(true);
    try {
      const text = await file.text();
      const result = parseBackupText(text);
      if (!result.ok) {
        setNotice({ kind: 'err', text: result.message });
        return;
      }
      onRestoreState(result.state);
      setNotice({ kind: 'ok', text: 'バックアップから学習記録を復元しました。' });
    } catch {
      setNotice({
        kind: 'err',
        text: 'ファイルを読み取れませんでした。別のファイルを選んでお試しください。',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">記録</h1>
        <div className="page-meta">
          累計回答 {summary.totalAttempts}回
        </div>
      </header>

      {notice && (
        <div
          className={`notice-banner ${notice.kind === 'ok' ? 'notice-ok' : 'notice-err'}`}
          role="status"
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="btn btn-plain btn-sm"
            style={{ color: 'inherit', padding: '0 8px' }}
            onClick={() => setNotice(null)}
          >
            閉じる
          </button>
        </div>
      )}

      {/* 単語 vs 熟語 */}
      <section aria-label="単語と熟語の習熟度">
        <div className="section-header">
          <h2 className="section-title">単語 / 熟語のバランス</h2>
        </div>
        <div className="list-group">
          {summary.mainGroups.map((g) => (
            <div key={g.id} className="stat-row">
              <div className="stat-row-top">
                <span className="stat-row-title">{g.label}</span>
                <span className="stat-row-numbers">
                  定着 {g.masteryPercent}%・正答率{' '}
                  {g.accuracyPercent !== null ? `${g.accuracyPercent}%` : '--'}
                </span>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{
                    width: `${g.masteryPercent}%`,
                    background: g.id === 'word' ? 'var(--accent)' : 'var(--success-ring)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 品詞・表現別の習熟度 */}
      <section className="section" aria-label="カテゴリ別習熟度">
        <div className="section-header">
          <h2 className="section-title">カテゴリ別の定着度</h2>
        </div>
        <div className="list-group">
          {summary.categories.map((cat) => (
            <div key={cat.id} className="stat-row">
              <div className="stat-row-top">
                <span className="stat-row-title">{cat.label}</span>
                <span className="stat-row-numbers">
                  マスター {cat.mastered}/{cat.total}・要復習 {cat.weak}
                </span>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{
                    width: `${cat.masteryPercent}%`,
                    background:
                      cat.masteryPercent >= 70
                        ? 'var(--success-ring)'
                        : cat.weak > 0
                          ? 'var(--warning-bar)'
                          : 'var(--accent)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 点数推移グラフ */}
      <section className="section" aria-label="テスト点数推移">
        <div className="section-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="section-title">直近の点数推移（緑の点線：目安{PASS_GUIDE_PERCENT}点）</h2>
        </div>
        <div style={{ marginBottom: 10 }}>
          <div className="segmented segmented-full" role="group" aria-label="成績の絞り込み">
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={historyFilter === 'all'}
              onClick={() => setHistoryFilter('all')}
            >
              すべて
            </button>
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={historyFilter === 'fill_blank'}
              onClick={() => setHistoryFilter('fill_blank')}
            >
              空所補充
            </button>
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={historyFilter === 'vocab'}
              onClick={() => setHistoryFilter('vocab')}
            >
              単語テスト
            </button>
          </div>
        </div>
        <div className="surface surface-pad">
          <ScoreTrendChart sessions={filteredSessions} />
        </div>
      </section>

      {/* テスト履歴 */}
      {filteredSessions.length > 0 && (
        <section className="section" aria-label="テスト履歴">
          <div className="section-header">
            <h2 className="section-title">テスト履歴</h2>
          </div>
          <div className="list-group">
            {filteredSessions.slice(0, 12).map((s) => {
              const passed = s.scorePercent >= PASS_GUIDE_PERCENT;
              const isVocab = isVocabQuizType(s.quizType);
              return (
                <div key={s.id} className="list-row">
                  <div className="list-row-main">
                    <div className="list-row-title">{s.modeLabel}</div>
                    <div className="list-row-sub">
                      {formatShortDate(s.completedAt)}・{s.correctCount}/{s.totalQuestions}問正解
                    </div>
                  </div>
                  <div className="list-row-side">
                    <span className={`badge ${isVocab ? 'badge-blue' : 'badge-neutral'}`}>
                      {getQuizTypeLabel(s.quizType)}
                    </span>
                    <span className={`badge ${passed ? 'badge-green' : 'badge-orange'}`}>
                      {s.scorePercent}点
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 設定 */}
      <section className="section" aria-label="設定">
        <div className="section-header">
          <h2 className="section-title">表示・学習設定</h2>
        </div>
        <div className="list-group">
          <div className="list-row">
            <div className="list-row-main">
              <div className="list-row-title">外観モード</div>
            </div>
            <select
              className="setting-select"
              aria-label="外観モード"
              value={state.settings.theme}
              onChange={(e) => onUpdateSettings({ theme: e.target.value as ThemeMode })}
            >
              <option value="system">端末に合わせる</option>
              <option value="light">ライト</option>
              <option value="dark">ダーク</option>
            </select>
          </div>

          <div className="list-row">
            <div className="list-row-main">
              <div className="list-row-title">英語の読み上げ速度</div>
            </div>
            <select
              className="setting-select"
              aria-label="英語の読み上げ速度"
              value={String(state.settings.speechRate)}
              onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
            >
              <option value="0.8">ゆっくり</option>
              <option value="0.95">標準</option>
              <option value="1.1">少し速め</option>
            </select>
          </div>

          <div className="list-row">
            <div className="list-row-main">
              <div className="list-row-title">目標の試験日</div>
              <div className="list-row-sub">ホームに残り日数を表示します</div>
            </div>
            <input
              type="date"
              className="setting-date"
              aria-label="目標の試験日"
              value={state.settings.targetExamDate}
              onChange={(e) => onUpdateSettings({ targetExamDate: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* データ引き継ぎ */}
      <section className="section" aria-label="データ引き継ぎ">
        <div className="section-header">
          <h2 className="section-title">記録の保存・引き継ぎ</h2>
        </div>
        <div className="list-group">
          <button type="button" className="list-row" onClick={handleExport}>
            <div className="list-row-main">
              <div className="list-row-title">バックアップファイルを保存</div>
              <div className="list-row-sub">スマホとPCの間で記録を移すときに使います</div>
            </div>
            <Download size={19} color="var(--accent)" aria-hidden="true" />
          </button>

          <button
            type="button"
            className="list-row"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="list-row-main">
              <div className="list-row-title">
                {importing ? '読み込み中...' : 'ファイルから記録を復元'}
              </div>
              <div className="list-row-sub">保存済みのバックアップを読み込みます</div>
            </div>
            <Upload size={19} color="var(--accent)" aria-hidden="true" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,text/plain"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />

          {!confirmingReset ? (
            <button
              type="button"
              className="list-row"
              onClick={() => setConfirmingReset(true)}
            >
              <div className="list-row-main">
                <div className="list-row-title" style={{ color: 'var(--danger)' }}>
                  学習記録をすべて消去
                </div>
                <div className="list-row-sub">記録を初期化して最初の状態に戻します</div>
              </div>
              <RotateCcw size={18} color="var(--danger)" aria-hidden="true" />
            </button>
          ) : (
            <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="list-row-sub" style={{ color: 'var(--text-primary)' }}>
                本当にすべての学習記録を消去しますか？元に戻すことはできません。
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setConfirmingReset(false)}
                >
                  やめる
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    onResetAll();
                    setConfirmingReset(false);
                    setNotice({ kind: 'ok', text: '学習記録を消去しました。' });
                  }}
                >
                  消去する
                </button>
              </div>
            </div>
          )}
        </div>
        <p style={{ margin: '10px 6px 0', fontSize: 12, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
          学習の途中経過や点数は、この端末のブラウザに自動で保存されます。
        </p>
      </section>

      {/* このアプリについて（利用上の注意・プライバシー） */}
      <section className="section" aria-label="このアプリについて">
        <div className="section-header">
          <h2 className="section-title">このアプリについて</h2>
        </div>
        <div className="list-group">
          <div className="list-row">
            <div className="list-row-main">
              <div className="list-row-title">問題と著作権</div>
              <div className="list-row-sub">
                収録問題は過去5年分の出題傾向をもとに独自作成した学習用問題です。公式試験の過去問の転載ではありません。
              </div>
            </div>
          </div>
          <div className="list-row">
            <div className="list-row-main">
              <div className="list-row-title">プライバシーと料金</div>
              <div className="list-row-sub">
                学習記録や設定はお使いの端末のブラウザ内にのみ保存され、外部へ送信されません。課金や商用取引のない無料アプリです。
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
