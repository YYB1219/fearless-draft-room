import { exportText, fearlessPool, gameBlueName, gameBreakdown, gameRedName } from '../core/draft';
import { championDisplayName, translate } from '../core/i18n';
import type { Champion, Locale, SeriesState } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface SeriesSummaryProps {
  locale: Locale;
  series: SeriesState;
  champById: Record<string, Champion>;
  onCopyText: (text: string) => void;
}

export function SeriesSummary({ locale, series, champById, onCopyText }: SeriesSummaryProps) {
  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const nameOf = (id: string) => championDisplayName(champById, id, locale);
  const text = exportText(series, nameOf, locale);

  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="panel-title">{t('summary.title')}</h3>
        <button type="button" className="btn btn-xs" onClick={() => onCopyText(text)}>
          {t('summary.copy')}
        </button>
      </div>

      <div className="panel-body">
        <div className="summary-grid">
          {series.games.map((g) => {
            const b = gameBreakdown(g);
            const gBlue = gameBlueName(series, g);
            const gRed = gameRedName(series, g);
            const fearlessAfter = fearlessPool(series, g.number);
            return (
              <div key={g.number} className="summary-game-card">
                <div className="summary-game-head">
                  <span>{t('summary.game', { game: g.number })}</span>
                  {g.winner && (
                    <span style={{ color: 'var(--gold)' }}>
                      {t('summary.wonSuffix', { team: g.winner === 'blue' ? gBlue : gRed })}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ color: 'var(--blue)', fontWeight: 700, minWidth: 52 }}>{gBlue}</span>
                  <div className="summary-portraits">
                    {b.blue.picks.length === 0 ? (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    ) : (
                      b.blue.picks.map((id) => (
                        <ChampAvatar key={id} champion={champById[id]} label={nameOf(id)} size={22} />
                      ))
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ color: 'var(--red)', fontWeight: 700, minWidth: 52 }}>{gRed}</span>
                  <div className="summary-portraits">
                    {b.red.picks.length === 0 ? (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    ) : (
                      b.red.picks.map((id) => (
                        <ChampAvatar key={id} champion={champById[id]} label={nameOf(id)} size={22} />
                      ))
                    )}
                  </div>
                </div>

                {fearlessAfter.size > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--gold)' }}>
                    {t('pool.lockedShort', { count: fearlessAfter.size })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <textarea className="export-textarea" readOnly value={text} spellCheck={false} aria-label={t('summary.title')} />
      </div>
    </section>
  );
}
