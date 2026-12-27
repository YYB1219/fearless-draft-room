import { useState } from 'react';
import { COMP_DIMENSIONS } from '../core/comp';
import { championDisplayName, translate } from '../core/i18n';
import type { Champion, CompDimensionKey, Locale, TeamCompAnalysis } from '../core/types';

interface CompositionRadarProps {
  locale: Locale;
  blueName: string;
  redName: string;
  blueComp: TeamCompAnalysis;
  redComp: TeamCompAnalysis;
  champById: Record<string, Champion>;
}

const CX = 155;
const CY = 104;
const RADIUS = 68;

function hexPoint(index: number, frac: number): [number, number] {
  const angle = (-90 + index * 60) * (Math.PI / 180);
  return [CX + RADIUS * frac * Math.cos(angle), CY + RADIUS * frac * Math.sin(angle)];
}

function polyString(comp: TeamCompAnalysis): string {
  if (!comp.picks) return '';
  return COMP_DIMENSIONS.map((dim, idx) => {
    const [x, y] = hexPoint(idx, comp[dim] / 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

export function CompositionRadar({
  locale,
  blueName,
  redName,
  blueComp,
  redComp,
  champById,
}: CompositionRadarProps) {
  const [showAudit, setShowAudit] = useState(false);
  const t = (k: string) => translate(locale, k);
  const hasAny = blueComp.picks > 0 || redComp.picks > 0;

  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="panel-title">{t('comp.title')}</h3>
        {hasAny && (
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setShowAudit((v) => !v)}
          >
            {showAudit ? t('comp.breakdownHide') : t('comp.breakdownShow')}
          </button>
        )}
      </div>

      <div className="panel-body">
        {!hasAny ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 12 }}>{t('comp.empty')}</p>
        ) : (
          <div className="radar-stage">
            <svg className="radar-svg" viewBox="0 0 310 212" role="img" aria-label={t('comp.radarLabel')}>
              <title>{t('comp.radarLabel')}</title>
              {[0.25, 0.5, 0.75, 1].map((f) => (
                <polygon
                  key={f}
                  className="radar-grid"
                  points={COMP_DIMENSIONS.map((_, i) => hexPoint(i, f).map((v) => v.toFixed(1)).join(',')).join(' ')}
                />
              ))}
              {COMP_DIMENSIONS.map((dim, i) => {
                const [ax, ay] = hexPoint(i, 1);
                const [lx, ly] = hexPoint(i, 1.24);
                const anchor = lx > CX + 8 ? 'start' : lx < CX - 8 ? 'end' : 'middle';
                return (
                  <g key={dim}>
                    <line className="radar-axis" x1={CX} y1={CY} x2={ax.toFixed(1)} y2={ay.toFixed(1)} />
                    <text
                      className="radar-label"
                      x={lx.toFixed(1)}
                      y={(ly + 3.5).toFixed(1)}
                      textAnchor={anchor}
                    >
                      {t(`comp.dim.${dim}`)}
                    </text>
                  </g>
                );
              })}
              {redComp.picks > 0 && <polygon className="radar-poly red" points={polyString(redComp)} />}
              {blueComp.picks > 0 && <polygon className="radar-poly blue" points={polyString(blueComp)} />}
            </svg>

            <div className="radar-legend">
              <span>
                <span className="legend-dot blue" />
                {blueName} (AD {Math.round(blueComp.adShare * 100)}% / AP {Math.round(blueComp.apShare * 100)}%)
              </span>
              <span>
                <span className="legend-dot red" />
                {redName} (AD {Math.round(redComp.adShare * 100)}% / AP {Math.round(redComp.apShare * 100)}%)
              </span>
            </div>

            {(blueComp.warnings.length > 0 || redComp.warnings.length > 0) && (
              <div className="comp-warn-row">
                {blueComp.warnings.map((w) => (
                  <span key={`b-${w}`} className="comp-warn-chip blue-warn">
                    {blueName}: {t(`comp.warn.${w}`)}
                  </span>
                ))}
                {redComp.warnings.map((w) => (
                  <span key={`r-${w}`} className="comp-warn-chip">
                    {redName}: {t(`comp.warn.${w}`)}
                  </span>
                ))}
              </div>
            )}

            {showAudit && (
              <div className="comp-audit-grid">
                {COMP_DIMENSIONS.map((dim: CompDimensionKey) => (
                  <div key={dim} className="audit-cell">
                    <div className="audit-cell-head">
                      <span>{t(`comp.dim.${dim}`)}</span>
                      <span>
                        <span style={{ color: 'var(--blue)' }}>{blueComp[dim]}</span>
                        {' / '}
                        <span style={{ color: 'var(--red)' }}>{redComp[dim]}</span>
                      </span>
                    </div>
                    <div className="audit-contrib">
                      B:{' '}
                      {blueComp.breakdown[dim]
                        .slice(0, 2)
                        .map((c) => `${championDisplayName(champById, c.championId, locale)}(${c.note || c.value})`)
                        .join(', ') || '—'}
                    </div>
                    <div className="audit-contrib">
                      R:{' '}
                      {redComp.breakdown[dim]
                        .slice(0, 2)
                        .map((c) => `${championDisplayName(champById, c.championId, locale)}(${c.note || c.value})`)
                        .join(', ') || '—'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="comp-note">{t('comp.note')}</p>
          </div>
        )}
      </div>
    </section>
  );
}
