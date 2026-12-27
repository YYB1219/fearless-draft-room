import { FORMATS, isViewingHistory, poolStats } from '../core/draft';
import { translate } from '../core/i18n';
import type { Locale, SeriesFormat, SeriesState, TeamInfo } from '../core/types';

interface MatchupStripProps {
  locale: Locale;
  series: SeriesState;
  teams: TeamInfo[];
  totalChampions: number;
  setupFormat: SeriesFormat;
  setupBlueId: string;
  setupRedId: string;
  setupPatch: string;
  hasPendingMatchupChange: boolean;
  preloadNoticeVisible: boolean;
  demoActive: boolean;
  demoPlaying: boolean;
  onChangeFormat: (f: SeriesFormat) => void;
  onChangeBlue: (id: string) => void;
  onChangeRed: (id: string) => void;
  onChangePatch: (p: string) => void;
  onStartNewSeries: () => void;
  onSelectGameTab: (index: number) => void;
  onReturnToLive: () => void;
  onDismissPreload: () => void;
  onDemoStep: () => void;
  onDemoTogglePlay: () => void;
}

export function MatchupStrip({
  locale,
  series,
  teams,
  totalChampions,
  setupFormat,
  setupBlueId,
  setupRedId,
  setupPatch,
  hasPendingMatchupChange,
  preloadNoticeVisible,
  demoActive,
  demoPlaying,
  onChangeFormat,
  onChangeBlue,
  onChangeRed,
  onChangePatch,
  onStartNewSeries,
  onSelectGameTab,
  onReturnToLive,
  onDismissPreload,
  onDemoStep,
  onDemoTogglePlay,
}: MatchupStripProps) {
  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const ps = poolStats(series, totalChampions, series.viewingGame);
  const maxGames = FORMATS[series.format];
  const viewingHistory = isViewingHistory(series);

  return (
    <section className="panel matchup-strip">
      <div className="matchup-row">
        <div className="setup-fields">
          <label className="setup-field">
            <span>{t('setup.format')}</span>
            <select
              className="field-select"
              value={setupFormat}
              onChange={(e) => onChangeFormat(e.target.value as SeriesFormat)}
            >
              <option value="BO1">BO1</option>
              <option value="BO3">BO3</option>
              <option value="BO5">BO5</option>
            </select>
          </label>

          <label className="setup-field">
            <span>{t('setup.blue')}</span>
            <select
              className="field-select"
              value={setupBlueId}
              onChange={(e) => onChangeBlue(e.target.value)}
            >
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name} ({tm.tag})
                </option>
              ))}
            </select>
          </label>

          <label className="setup-field">
            <span>{t('setup.red')}</span>
            <select
              className="field-select"
              value={setupRedId}
              onChange={(e) => onChangeRed(e.target.value)}
            >
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name} ({tm.tag})
                </option>
              ))}
            </select>
          </label>

          <label className="setup-field">
            <span>{t('setup.patch')}</span>
            <input
              type="text"
              className="field-input patch-input"
              value={setupPatch}
              placeholder={t('setup.patchPh')}
              onChange={(e) => onChangePatch(e.target.value)}
            />
          </label>

          <button
            type="button"
            className={`btn ${hasPendingMatchupChange ? 'btn-gold' : ''}`}
            onClick={onStartNewSeries}
          >
            {hasPendingMatchupChange ? t('setup.applyPending') : t('setup.newSeries')}
          </button>
        </div>

        <div className="series-scoreboard">
          <div className="score-readout">
            <span>{series.teams[0]}</span>
            <span className="score-num">
              {series.wins[0]} – {series.wins[1]}
            </span>
            <span>{series.teams[1]}</span>
          </div>

          <div className="game-tabs" role="group" aria-label="Series games">
            {Array.from({ length: maxGames }, (_, idx) => {
              const g = series.games[idx];
              const exists = Boolean(g);
              const isViewing = idx === series.viewingGame;
              const isDone = Boolean(g && g.actions.length >= 20);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!exists}
                  className={`game-tab ${isViewing ? 'active-view' : ''} ${isDone ? 'done' : ''} ${
                    !exists ? 'future' : ''
                  }`}
                  onClick={() => exists && onSelectGameTab(idx)}
                >
                  G{idx + 1}
                  {g?.winner ? ' ✓' : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="fearless-bar-row">
        <div className="fearless-stat">
          <span className="fearless-count-badge">
            {t('pool.lockedShort', { count: ps.fearlessCount })}
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>
            {t('pool.openShort', {
              pct: ps.percentAvailable,
              avail: ps.availableAtStart,
              total: ps.totalChampions,
            })}
          </span>
        </div>

        <div className="fearless-track" aria-hidden="true">
          <div className="fearless-fill" style={{ width: `${ps.percentAvailable}%` }} />
        </div>

        {demoActive && (
          <div className="demo-actions" style={{ marginLeft: 'auto' }}>
            <button type="button" className="btn btn-xs" onClick={onDemoStep}>
              {t('demo.step')}
            </button>
            <button type="button" className="btn btn-xs btn-gold" onClick={onDemoTogglePlay}>
              {demoPlaying ? t('demo.pause') : t('demo.autoplay')}
            </button>
          </div>
        )}
      </div>

      {viewingHistory && (
        <div className="strip-banner history-banner" role="status">
          <span>{t('draft.historyBanner', { game: series.viewingGame + 1 })}</span>
          <button type="button" className="btn btn-xs btn-gold" onClick={onReturnToLive}>
            {t('draft.returnLive', { game: series.currentGame + 1 })}
          </button>
        </div>
      )}

      {preloadNoticeVisible && !viewingHistory && (
        <div className="strip-banner" role="status">
          <span>{t('demo.preloadNotice')}</span>
          <button type="button" className="btn btn-xs btn-ghost" onClick={onDismissPreload}>
            {t('demo.dismiss')}
          </button>
        </div>
      )}
    </section>
  );
}
