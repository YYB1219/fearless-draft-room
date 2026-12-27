import { useEffect, useMemo, useRef, useState } from 'react';
import { activeGame, fearlessPool, isViewingHistory } from '../core/draft';
import { championDisplayName, translate } from '../core/i18n';
import { championStatsOf } from '../core/scouting';
import type { Champion, Locale, ScoutingData, SeriesState } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface ShowcaseHeroProps {
  locale: Locale;
  series: SeriesState;
  scouting: ScoutingData;
  champById: Record<string, Champion>;
  canLock: boolean;
  onSelectChampion: (championId: string) => void;
}

const RING_COUNT = 22;

export function ShowcaseHero({
  locale,
  series,
  scouting,
  champById,
  canLock,
  onSelectChampion,
}: ShowcaseHeroProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [docHidden, setDocHidden] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const t = (k: string) => translate(locale, k);

  useEffect(() => {
    const onVis = () => setDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || collapsed || typeof IntersectionObserver !== 'function') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setOffscreen(!entries[0].isIntersecting);
      },
      { threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [collapsed]);

  const topChampions = useMemo(() => {
    const stats = championStatsOf(scouting);
    return Object.keys(stats)
      .filter((id) => Boolean(champById[id]))
      .map((id) => ({
        id,
        games: stats[id].games || 0,
        wins: stats[id].wins || 0,
      }))
      .sort((a, b) => b.games - a.games || b.wins - a.wins || a.id.localeCompare(b.id))
      .slice(0, RING_COUNT);
  }, [scouting, champById]);

  const { fearless, picked, banned } = useMemo(() => {
    const f = fearlessPool(series, series.viewingGame);
    const p = new Set<string>();
    const b = new Set<string>();
    const g = activeGame(series);
    for (const a of g.actions) {
      if (a.type === 'pick') p.add(a.championId);
      else b.add(a.championId);
    }
    return { fearless: f, picked: p, banned: b };
  }, [series]);

  const stepDeg = topChampions.length ? 360 / topChampions.length : 16;
  const viewingHistory = isViewingHistory(series);

  if (collapsed) {
    return (
      <section className="panel showcase-hero is-collapsed">
        <div className="showcase-collapsed-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="showcase-eyebrow">{t('hero.eyebrow')}</span>
            <span className="showcase-collapsed-title">{t('hero.title')}</span>
          </div>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => setCollapsed(false)}>
            ▾ {t('hero.expand')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel showcase-hero">
      <div className="showcase-copy">
        <span className="showcase-eyebrow">{t('hero.eyebrow')}</span>
        <h2 className="showcase-title">{t('hero.title')}</h2>
        <div className="showcase-meta-row">
          <span className="showcase-tip">{t('hero.tip')}</span>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => setCollapsed(true)}>
            ▴ {t('hero.collapse')}
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`showcase-stage ${docHidden || offscreen ? 'is-paused' : ''}`}
        aria-label="3D Champion Showcase"
      >
        <div className="showcase-tilt">
          <div className="showcase-rotor">
            {topChampions.map((entry, idx) => {
              const champ = champById[entry.id];
              const name = championDisplayName(champById, entry.id, locale);
              const fGame = fearless.get(entry.id);
              const isFearless = fGame != null;
              const isBanned = !isFearless && banned.has(entry.id);
              const isPicked = !isFearless && !isBanned && picked.has(entry.id);
              const clickable = canLock && !viewingHistory && !isFearless && !isBanned && !isPicked;

              const badgeText = isFearless
                ? `F·G${fGame}`
                : isBanned
                  ? t('kind.ban')
                  : isPicked
                    ? t('kind.pick')
                    : '';

              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={!clickable}
                  className={[
                    'showcase-card',
                    isFearless ? 'is-fearless' : '',
                    isBanned ? 'is-banned' : '',
                    isPicked ? 'is-picked' : '',
                    clickable ? 'is-clickable' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    transform: `rotateY(${(idx * stepDeg).toFixed(1)}deg) translateZ(var(--ring-r))`,
                  }}
                  title={name}
                  onClick={() => clickable && onSelectChampion(entry.id)}
                >
                  {badgeText && <span className="showcase-badge">{badgeText}</span>}
                  <ChampAvatar champion={champ} label={name} size={36} />
                  <span className="showcase-name">{name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
