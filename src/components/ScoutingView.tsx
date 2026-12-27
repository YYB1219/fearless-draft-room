import { useMemo } from 'react';
import { briefToText, generateBrief } from '../core/brief';
import { ROLES } from '../core/draft';
import { championDisplayName, roleLabel, translate } from '../core/i18n';
import { renderSafeMarkdown } from '../core/markdown';
import {
  bannedAgainst,
  fearlessShift,
  firstPickFrequency,
  insights,
  profileOf,
  rolePools,
  sideSplits,
  teamById,
} from '../core/scouting';
import type { Champion, Locale, ScoutingData } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface ScoutingViewProps {
  locale: Locale;
  scouting: ScoutingData;
  selectedTeamId: string;
  champById: Record<string, Champion>;
  totalChampions: number;
  llmConfigured: boolean;
  llmLoading: boolean;
  llmMarkdown: string;
  onSelectTeam: (id: string) => void;
  onDraftVsTeam: (teamId: string) => void;
  onCopyBrief: (text: string) => void;
  onNarrateBrief: (text: string) => void;
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export function ScoutingView({
  locale,
  scouting,
  selectedTeamId,
  champById,
  totalChampions,
  llmConfigured,
  llmLoading,
  llmMarkdown,
  onSelectTeam,
  onDraftVsTeam,
  onCopyBrief,
  onNarrateBrief,
}: ScoutingViewProps) {
  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const nameOf = (id: string) => championDisplayName(champById, id, locale);

  const team = teamById(scouting, selectedTeamId) ?? scouting.teams[0];
  const teamId = team?.id ?? '';
  const prof = profileOf(scouting, teamId);

  const fp = useMemo(() => firstPickFrequency(scouting, teamId, 5), [scouting, teamId]);
  const ba = useMemo(() => bannedAgainst(scouting, teamId, 8), [scouting, teamId]);
  const pools = useMemo(() => rolePools(scouting, teamId), [scouting, teamId]);
  const shift = useMemo(() => fearlessShift(scouting, teamId), [scouting, teamId]);
  const splits = useMemo(() => sideSplits(scouting, teamId), [scouting, teamId]);
  const cards = useMemo(() => insights(scouting, teamId, nameOf, locale), [scouting, teamId, locale, champById]);
  const brief = useMemo(
    () => generateBrief(scouting, teamId, nameOf, totalChampions, locale),
    [scouting, teamId, totalChampions, locale, champById],
  );
  const briefPlain = useMemo(() => briefToText(brief, nameOf, locale), [brief, locale, champById]);

  const fpMax = fp.rows[0]?.count ?? 0;
  const baMax = ba.rows[0]?.count ?? 0;

  const renderBarRows = (rows: Array<{ champion: string; count: number }>, max: number, denom?: number) => (
    <table className="data-table">
      <tbody>
        {rows.map((r) => {
          const width = max ? Math.round((r.count / max) * 100) : 0;
          const name = nameOf(r.champion);
          return (
            <tr key={r.champion}>
              <td>
                <span className="champ-cell">
                  <ChampAvatar champion={champById[r.champion]} label={name} size={22} />
                  <span>{name}</span>
                </span>
              </td>
              <td>
                {r.count}
                {denom ? (
                  <span style={{ color: 'var(--text-muted)', marginLeft: 5 }}>{pct(r.count / denom)}</span>
                ) : null}
              </td>
              <td className="bar-cell">
                <div className="mini-track">
                  <div className="mini-fill" style={{ width: `${width}%` }} />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <section className="panel scouting-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label className="setup-field">
            <span>{t('scout.opponent')}</span>
            <select
              className="field-select"
              value={teamId}
              onChange={(e) => onSelectTeam(e.target.value)}
            >
              {scouting.teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name} ({tm.tag})
                </option>
              ))}
            </select>
          </label>
          {team && prof && (
            <span style={{ color: 'var(--text-secondary)', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
              {t('scout.meta', {
                team: team.name,
                games: prof.games,
                wins: prof.wins,
                pct: prof.games ? pct(prof.wins / prof.games) : '—',
              })}
            </span>
          )}
        </div>

        {team && (
          <button type="button" className="btn btn-gold" onClick={() => onDraftVsTeam(team.id)}>
            {t('scout.draftVsBtn')}
          </button>
        )}
      </section>

      <div className="scout-2col">
        <section className="panel">
          <div className="panel-head">
            <h3 className="panel-title">{t('scout.firstPicks')}</h3>
          </div>
          <div className="panel-body">{renderBarRows(fp.rows, fpMax, fp.n)}</div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3 className="panel-title">{t('scout.bannedAgainst')}</h3>
          </div>
          <div className="panel-body">{renderBarRows(ba.rows, baMax, ba.n)}</div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3 className="panel-title">{t('scout.poolsTitle')}</h3>
        </div>
        <div className="panel-body">
          <div className="role-pools-grid">
            {ROLES.map((role) => {
              const pool = pools[role];
              if (!pool) return null;
              return (
                <div key={role} className="role-pool-card">
                  <div className="role-pool-head">
                    <span>
                      {roleLabel(locale, role)}{' '}
                      {pool.player && <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{pool.player}</span>}
                    </span>
                    <span style={{ color: 'var(--gold)', fontSize: 11 }}>{t('scout.distinct', { count: pool.distinct })}</span>
                  </div>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('scout.colChampion')}</th>
                        <th>{t('scout.colGames')}</th>
                        <th>{t('scout.colWR')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pool.champions.map((c) => {
                        const name = nameOf(c.champion);
                        return (
                          <tr key={c.champion}>
                            <td>
                              <span className="champ-cell">
                                <ChampAvatar champion={champById[c.champion]} label={name} size={20} />
                                <span>{name}</span>
                              </span>
                            </td>
                            <td>{c.games}</td>
                            <td>{pct(c.winRate)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="scout-2col">
        <section className="panel">
          <div className="panel-head">
            <h3 className="panel-title">{t('scout.shiftTitle')}</h3>
          </div>
          <div className="panel-body">
            {shift.byGame.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t('scout.noShift')}</p>
            ) : (
              <>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('scout.shiftColGame')}</th>
                      <th>{t('scout.shiftColTop')}</th>
                      <th>{t('scout.shiftColOwn')}</th>
                      <th>{t('scout.shiftColShared')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shift.byGame.map((row) => (
                      <tr key={row.gameNumber}>
                        <td>
                          <strong style={{ color: 'var(--gold)' }}>G{row.gameNumber}</strong>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {row.topPicks.map((p) => {
                              const name = nameOf(p.champion);
                              return (
                                <span key={p.champion} className="depl-chip">
                                  <ChampAvatar champion={champById[p.champion]} label={name} size={18} />
                                  <span>
                                    {name} ×{p.count}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td>{row.removedCount}</td>
                        <td>{t('scout.shiftUnit', { count: row.poolRemoved })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p style={{ margin: '8px 0 0', fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {t('scout.shiftNote', { n: shift.seriesCount })}
                </p>
              </>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3 className="panel-title">{t('scout.sidesTitle')}</h3>
          </div>
          <div className="panel-body">
            {!splits ? (
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t('scout.noSides')}</p>
            ) : (
              <div className="dual-depl-grid">
                {(['blue', 'red'] as const).map((sideKey) => {
                  const s = splits[sideKey];
                  return (
                    <div key={sideKey} className="depl-side-col">
                      <div className={`depl-side-head ${sideKey}`}>
                        <span>{t(sideKey === 'blue' ? 'scout.blueSide' : 'scout.redSide')}</span>
                        <span style={{ fontSize: 12 }}>
                          {t('scout.sideRecord', {
                            games: s.games,
                            wins: s.wins,
                            wr: s.games ? pct(s.winRate) : '—',
                          })}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginTop: 4 }}>
                        {t('scout.sideFirstPicks')}
                      </div>
                      {renderBarRows(s.firstPicks, s.firstPicks[0]?.count ?? 0)}
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginTop: 4 }}>
                        {t('scout.sideBannedAgainst')}
                      </div>
                      {renderBarRows(s.bannedAgainst, s.bannedAgainst[0]?.count ?? 0)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <section>
        <h3 className="panel-title" style={{ marginBottom: 8 }}>
          {t('scout.howtoTitle')}
        </h3>
        {cards.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>{t('scout.noInsights')}</p>
        ) : (
          <div className="insights-grid">
            {cards.map((c, idx) => (
              <div key={idx} className={`insight-card ${c.type}`}>
                <div className="insight-head">
                  {c.championId && (
                    <ChampAvatar champion={champById[c.championId]} label={nameOf(c.championId)} size={24} />
                  )}
                  <span>{c.title}</span>
                </div>
                <p>{c.body}</p>
                <span className="sample-pill">{t('scout.sampleN', { n: c.n })}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h3 className="panel-title">{t('brief.title')}</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-xs" disabled={!brief} onClick={() => onCopyBrief(briefPlain)}>
              {t('brief.copy')}
            </button>
            <button
              type="button"
              className="btn btn-xs btn-gold"
              disabled={!brief || !llmConfigured || llmLoading}
              title={llmConfigured ? t('llm.hintOn') : t('llm.hintOff')}
              onClick={() => onNarrateBrief(briefPlain)}
            >
              ✦ {llmLoading ? t('llm.asking') : t('llm.narrateBtn')}
            </button>
          </div>
        </div>
        <div className="panel-body">
          {!brief ? (
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t('brief.noProfile')}</p>
          ) : (
            <div className="brief-grid">
              <div className="brief-box">
                <h4>{t('brief.sec1')}</h4>
                <p>
                  {t('brief.sec1Body', {
                    team: brief.teamName,
                    games: brief.overview.games,
                    wins: brief.overview.wins,
                    wr: pct(brief.overview.winRate),
                    fp: brief.overview.topFirstPicks
                      .map((r) => t('brief.listItem', { champ: nameOf(r.champion), count: r.count, share: pct(r.share) }))
                      .join(', '),
                    ba: brief.overview.topBannedAgainst
                      .map((r) => t('brief.listItem', { champ: nameOf(r.champion), count: r.count, share: pct(r.share) }))
                      .join(', '),
                  })}
                </p>
              </div>

              <div className="brief-box">
                <h4>{t('brief.sec2')}</h4>
                {brief.banTargets.map((tg, i) => (
                  <p key={tg.champion} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ChampAvatar champion={champById[tg.champion]} label={nameOf(tg.champion)} size={20} />
                    <span>
                      <strong>{i + 1}.</strong>{' '}
                      {t('brief.banTargetLine', {
                        champ: nameOf(tg.champion),
                        wrWith: pct(tg.wrWith),
                        picked: tg.pickedGames,
                        wrWithout: pct(tg.wrWithout),
                        diff: t('common.pts', { v: `${tg.diff >= 0 ? '+' : ''}${Math.round(tg.diff * 100)}` }),
                      })}{' '}
                      <span className="sample-pill">n={tg.n}</span>
                    </span>
                  </p>
                ))}
              </div>

              <div className="brief-box">
                <h4>{t('brief.sec3')}</h4>
                <p>
                  {brief.firstPick.priority
                    ? t('brief.sec3Priority', {
                        champ: nameOf(brief.firstPick.priority.champion),
                        count: brief.firstPick.priority.count,
                        n: brief.firstPick.priority.n,
                        share: pct(brief.firstPick.priority.teamShare),
                        ratio: Math.round(brief.firstPick.priority.ratio * 10) / 10,
                      })
                    : t('brief.sec3None', {
                        opener: brief.firstPick.rows.length
                          ? t('brief.sec3Opener', {
                              champ: nameOf(brief.firstPick.rows[0].champion),
                              count: brief.firstPick.rows[0].count,
                              n: brief.firstPick.rows[0].n,
                            })
                          : '—',
                      })}
                </p>
              </div>

              <div className="brief-box">
                <h4>{t('brief.sec4')}</h4>
                {brief.lateRisk.longSeries > 0 && (
                  <p>
                    {t('brief.exhaustion', {
                      avg: brief.lateRisk.avgTop5GoneByG4,
                      top5: brief.lateRisk.top5.map(nameOf).join(', '),
                    })}{' '}
                    ({t('brief.longSeriesN', { n: brief.lateRisk.longSeries })}).{' '}
                    {t('brief.dryRoles', {
                      roles: brief.lateRisk.dryRoles.map((r) => roleLabel(locale, r)).join(', ') || '—',
                    })}
                  </p>
                )}
                {brief.lateRisk.g3RemovedAvg != null && (
                  <p>
                    {t('brief.g3Line', {
                      removed: brief.lateRisk.g3RemovedAvg,
                      pool: brief.lateRisk.g3PoolRemovedAvg ?? 0,
                    })}{' '}
                    ({t('brief.seriesN', { n: brief.lateRisk.seriesCount })}).
                  </p>
                )}
                {brief.lateRisk.shallowRoles.map((sh) => (
                  <p key={sh.role}>
                    {t('brief.concentrated', {
                      role: roleLabel(locale, sh.role),
                      c1: nameOf(sh.champions[0]),
                      c2: nameOf(sh.champions[1]),
                      share: pct(sh.top2Share),
                    })}{' '}
                    (n={sh.n}).
                  </p>
                ))}
              </div>

              <div className="brief-box brief-wide">
                <h4>{t('brief.sec5')}</h4>
                {brief.seriesPlan.map((step) => (
                  <div key={step.game} className="brief-step">
                    <strong>{step.title}</strong>
                    <ul>
                      {step.points.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {llmMarkdown && (
            <div
              className="md-output"
              dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(llmMarkdown) }}
            />
          )}
        </div>
      </section>
    </div>
  );
}
