import { useMemo, useState } from 'react';
import {
  activeGame,
  fearlessPool,
  fearlessVaultByRole,
  isGameComplete,
  isViewingHistory,
  ROLES,
  seriesDecided,
  FORMATS,
} from '../core/draft';
import { championDisplayName, roleLabel, translate } from '../core/i18n';
import type { Champion, Locale, RoleFilter, SeriesState } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface ChampionPoolProps {
  locale: Locale;
  series: SeriesState;
  champions: Champion[];
  champById: Record<string, Champion>;
  onSelectChampion: (championId: string) => void;
  onUndo: () => void;
  onSwapSides: () => void;
  onResetGame: () => void;
  onNextGame: () => void;
  onResetSeries: () => void;
}

const FILTER_ROLES: RoleFilter[] = ['All', 'Top', 'Jungle', 'Mid', 'ADC', 'Support'];

export function ChampionPool({
  locale,
  series,
  champions,
  champById,
  onSelectChampion,
  onUndo,
  onSwapSides,
  onResetGame,
  onNextGame,
  onResetSeries,
}: ChampionPoolProps) {
  const [poolTab, setPoolTab] = useState<'available' | 'vault'>('available');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('All');

  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const game = activeGame(series);
  const viewingHistory = isViewingHistory(series);
  const fearless = useMemo(() => fearlessPool(series, series.viewingGame), [series]);
  const vault = useMemo(() => fearlessVaultByRole(series, champById, series.viewingGame), [series, champById]);

  const { pickedBy, bannedSet } = useMemo(() => {
    const picked: Record<string, 'blue' | 'red'> = {};
    const banned = new Set<string>();
    for (const a of game.actions) {
      if (a.type === 'pick') picked[a.championId] = a.side === 'B' ? 'blue' : 'red';
      else banned.add(a.championId);
    }
    return { pickedBy: picked, bannedSet: banned };
  }, [game]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return champions.filter((c) => {
      if (roleFilter !== 'All' && !c.roles.includes(roleFilter)) return false;
      if (q) {
        const hay = `${c.name}\n${c.nameZh || ''}\n${c.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [champions, roleFilter, search]);

  const availableCount = champions.length - fearless.size - game.actions.length;
  const canNextGame =
    !viewingHistory &&
    isGameComplete(series, series.currentGame) &&
    !seriesDecided(series) &&
    series.games.length < FORMATS[series.format];
  const canSwap = !viewingHistory && game.actions.length === 0;

  return (
    <section className="panel pool-panel">
      <div className="pool-toolbar">
        <div className="pool-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={poolTab === 'available'}
            className={`pool-mode-btn ${poolTab === 'available' ? 'active' : ''}`}
            onClick={() => setPoolTab('available')}
          >
            {t('pool.tabAvailable', { avail: Math.max(0, availableCount) })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={poolTab === 'vault'}
            className={`pool-mode-btn ${poolTab === 'vault' ? 'active' : ''}`}
            onClick={() => setPoolTab('vault')}
          >
            {t('pool.tabVault', { count: fearless.size })}
          </button>
        </div>

        {poolTab === 'available' && (
          <div className="pool-filters">
            <input
              type="search"
              className="field-input pool-search"
              value={search}
              placeholder={t('grid.searchPh')}
              aria-label={t('grid.searchPh')}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="role-chips" role="group" aria-label={t('grid.roleFilterLabel')}>
              {FILTER_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={roleFilter === r}
                  className={`role-chip ${roleFilter === r ? 'active' : ''}`}
                  onClick={() => setRoleFilter(r)}
                >
                  {roleLabel(locale, r)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {poolTab === 'available' ? (
        <div className="grid-scroll">
          {filtered.length === 0 ? (
            <p style={{ margin: '12px 4px', color: 'var(--text-muted)' }}>{t('grid.noMatch')}</p>
          ) : (
            <div className="champ-grid">
              {filtered.map((c) => {
                const fGame = fearless.get(c.id);
                const pickSide = pickedBy[c.id];
                const isBanned = bannedSet.has(c.id);
                const disabled = viewingHistory || fGame != null || Boolean(pickSide) || isBanned;
                const display = championDisplayName(champById, c.id, locale);
                const cls = [
                  'champ-tile',
                  fGame != null ? 'fearless' : '',
                  pickSide ? 'used picked' : '',
                  isBanned ? 'used banned' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <button
                    key={c.id}
                    type="button"
                    className={cls}
                    disabled={disabled}
                    title={`${display} — ${c.roles.map((r) => roleLabel(locale, r)).join('/')}`}
                    onClick={() => onSelectChampion(c.id)}
                  >
                    <ChampAvatar champion={c} label={display} size={40} />
                    {fGame != null && <span className="tile-badge fearless">F·G{fGame}</span>}
                    {fGame == null && pickSide && (
                      <span className={`tile-badge ${pickSide}`}>{pickSide === 'blue' ? 'B' : 'R'}</span>
                    )}
                    {fGame == null && !pickSide && isBanned && (
                      <span className="tile-badge banned">{t('kind.ban')}</span>
                    )}
                    <span className="tile-name">{display}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="vault-wrap">
          {fearless.size === 0 ? (
            <p className="vault-subtitle">{t('vault.empty')}</p>
          ) : (
            <>
              <p className="vault-subtitle">{t('vault.subtitle')}</p>
              <div className="vault-lanes">
                {ROLES.map((role) => {
                  const entries = vault[role];
                  return (
                    <div key={role} className="vault-lane">
                      <div className="vault-lane-head">
                        <span>{roleLabel(locale, role)}</span>
                        <span className="vault-lane-count">{t('vault.laneCount', { count: entries.length })}</span>
                      </div>
                      <div className="vault-chips">
                        {entries.length === 0 ? (
                          <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>
                        ) : (
                          entries.map((item) => {
                            const name = championDisplayName(champById, item.championId, locale);
                            return (
                              <span key={item.championId} className="vault-chip">
                                <ChampAvatar champion={champById[item.championId]} label={name} size={18} />
                                <span>{name}</span>
                                <span className="vault-g-tag">G{item.gameNumber}</span>
                              </span>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <div className="draft-controls">
        <div className="controls-group">
          <button
            type="button"
            className="btn"
            disabled={viewingHistory || game.actions.length === 0}
            onClick={onUndo}
          >
            ↩ {t('draft.undo')}
          </button>
          <button type="button" className="btn" disabled={!canSwap} onClick={onSwapSides}>
            ⇄ {t('draft.swapSides')}
          </button>
          <button
            type="button"
            className="btn"
            disabled={viewingHistory || (game.actions.length === 0 && !game.winner)}
            onClick={onResetGame}
          >
            {t('draft.resetGame')}
          </button>
        </div>

        <div className="controls-group">
          <button type="button" className="btn btn-gold" disabled={!canNextGame} onClick={onNextGame}>
            {t('draft.nextGame')}
          </button>
          <button type="button" className="btn btn-danger" onClick={onResetSeries}>
            {t('draft.resetSeries')}
          </button>
        </div>
      </div>
    </section>
  );
}
