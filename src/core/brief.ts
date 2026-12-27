import { roleLabel, translate } from './i18n';
import { profileOf, sortedCounts, teamById } from './scouting';
import type {
  BriefBanTarget,
  BriefData,
  BriefSideSplit,
  Locale,
  Role,
  ScoutingData,
  TeamProfile,
} from './types';

export const BRIEF_RULES = {
  banTargetMinPicked: 5,
  banTargetFallbacks: [3, 1],
  shallowTop2Share: 0.7,
  shallowMinRoleGames: 20,
  sideMinGamesPerSide: 10,
  sideWrGap: 0.15,
  sideFpMinEach: 5,
};

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function pts(locale: Locale, x: number): string {
  return translate(locale, 'common.pts', { v: `${x >= 0 ? '+' : ''}${Math.round(x * 100)}` });
}

function banTargets(p: TeamProfile): BriefBanTarget[] {
  const floors = [BRIEF_RULES.banTargetMinPicked, ...BRIEF_RULES.banTargetFallbacks];
  for (const floor of floors) {
    const out: BriefBanTarget[] = [];
    for (const [champ, t] of Object.entries(p.tendencies || {})) {
      if (t.pickedGames < floor || !t.pickedGames) continue;
      const wrWith = t.pickedWins / t.pickedGames;
      const wrWithout = t.unpickedGames ? t.unpickedWins / t.unpickedGames : 0;
      out.push({
        champion: champ,
        pickedGames: t.pickedGames,
        pickedWins: t.pickedWins,
        wrWith,
        unpickedGames: t.unpickedGames,
        wrWithout,
        diff: wrWith - wrWithout,
        bannedAgainstGames: t.bannedAgainstGames,
        n: t.pickedGames,
      });
    }
    out.sort((a, b) => b.diff - a.diff || b.pickedGames - a.pickedGames || a.champion.localeCompare(b.champion));
    if (out.length) return out.slice(0, 3);
  }
  return [];
}

function firstPickPriority(data: ScoutingData, p: TeamProfile, n: number) {
  const globalCount: Record<string, number> = {};
  let globalGames = 0;
  for (const prof of Object.values(data.profiles || {})) {
    globalGames += prof.games;
    for (const [c, cnt] of Object.entries(prof.firstPicks || {})) {
      globalCount[c] = (globalCount[c] || 0) + cnt;
    }
  }
  let best: {
    champion: string;
    count: number;
    teamShare: number;
    globalShare: number;
    ratio: number;
    n: number;
  } | null = null;
  for (const [champ, count] of Object.entries(p.firstPicks || {})) {
    if (count < 7 || !globalGames) continue;
    const globalShare = (globalCount[champ] || 0) / globalGames;
    if (!globalShare) continue;
    const ratio = count / n / globalShare;
    if (ratio >= 2.0 && (!best || ratio > best.ratio)) {
      best = { champion: champ, count, teamShare: count / n, globalShare, ratio, n };
    }
  }
  return best;
}

function sideSplit(p: TeamProfile): BriefSideSplit | null {
  const ss = p.sideSplits;
  if (!ss?.blue || !ss?.red) return null;
  const b = ss.blue;
  const r = ss.red;
  if (!b.games || !r.games) return null;
  const wrB = b.wins / b.games;
  const wrR = r.wins / r.games;
  const gap = Math.abs(wrB - wrR);
  const wrMaterial =
    b.games >= BRIEF_RULES.sideMinGamesPerSide &&
    r.games >= BRIEF_RULES.sideMinGamesPerSide &&
    gap >= BRIEF_RULES.sideWrGap;
  const topB = sortedCounts(b.firstPicks, 1)[0] ?? null;
  const topR = sortedCounts(r.firstPicks, 1)[0] ?? null;
  const fpMaterial =
    Boolean(topB && topR) &&
    topB!.champion !== topR!.champion &&
    topB!.count >= BRIEF_RULES.sideFpMinEach &&
    topR!.count >= BRIEF_RULES.sideFpMinEach;

  if (!wrMaterial && !fpMaterial) return null;
  return {
    blue: { games: b.games, wins: b.wins, winRate: wrB },
    red: { games: r.games, wins: r.wins, winRate: wrR },
    gap,
    wrMaterial,
    fpMaterial,
    blueTopFp: topB,
    redTopFp: topR,
    n: Math.min(b.games, r.games),
  };
}

function lateRisk(p: TeamProfile) {
  const late = p.lateSeries ?? null;
  const shift = p.fearlessShift ?? { seriesCount: 0, byGame: [] };
  const g3 = shift.byGame.find((r) => r.gameNumber === 3) ?? null;
  const g5 = shift.byGame.find((r) => r.gameNumber === 5) ?? null;

  const shallowRoles: BriefData['lateRisk']['shallowRoles'] = [];
  (Object.keys(p.rolePools || {}) as Role[]).forEach((role) => {
    const raw = p.rolePools![role];
    if (!raw) return;
    const champs = Object.keys(raw.champions)
      .map((k) => ({ champion: k, games: raw.champions[k].games, wins: raw.champions[k].wins }))
      .sort((a, b) => b.games - a.games);
    const total = champs.reduce((s, c) => s + c.games, 0);
    if (total < BRIEF_RULES.shallowMinRoleGames || champs.length < 2) return;
    const share2 = (champs[0].games + champs[1].games) / total;
    if (share2 >= BRIEF_RULES.shallowTop2Share) {
      shallowRoles.push({
        role,
        total,
        top2Share: share2,
        champions: [champs[0].champion, champs[1].champion],
        n: total,
      });
    }
  });

  const depth = (Object.keys(p.rolePools || {}) as Role[])
    .map((role) => ({ role, distinct: p.rolePools![role]!.distinct }))
    .sort((a, b) => a.distinct - b.distinct);

  return {
    longSeries: late ? late.longSeries : 0,
    avgTop5GoneByG4: late ? late.avgTop5GoneByG4 : 0,
    top5: late ? late.top5 : [],
    dryRoles: late ? (late.dryRoles || []).slice(0, 2) : [],
    seriesCount: shift.seriesCount || 0,
    g3RemovedAvg: g3 ? g3.removedAvg : null,
    g3PoolRemovedAvg: g3 ? g3.poolRemovedAvg : null,
    g5PoolRemovedAvg: g5 ? g5.poolRemovedAvg : null,
    shallowRoles,
    thinnestRoles: depth.slice(0, 2),
  };
}

export function generateBrief(
  data: ScoutingData,
  teamId: string,
  nameOf: (id: string) => string,
  totalChampions: number | null,
  locale: Locale = 'en',
): BriefData | null {
  const T = (k: string, params?: Record<string, string | number>) => translate(locale, k, params);
  const team = teamById(data, teamId);
  const p = profileOf(data, teamId);
  if (!team || !p || !p.games) return null;

  const n = p.games;
  const total =
    totalChampions && totalChampions > 0
      ? totalChampions
      : data.totalChampions && data.totalChampions > 0
        ? data.totalChampions
        : null;

  const fpRows = sortedCounts(p.firstPicks, 3).map((r) => ({
    champion: r.champion,
    count: r.count,
    share: r.count / n,
    n,
  }));
  const baRows = sortedCounts(p.bannedAgainst, 3).map((r) => ({
    champion: r.champion,
    count: r.count,
    share: r.count / n,
    n,
  }));
  const targets = banTargets(p);
  const fp = { rows: fpRows, priority: firstPickPriority(data, p, n) };
  const risk = lateRisk(p);

  const shift = p.fearlessShift ?? { seriesCount: 0, byGame: [] };
  const g1Row = shift.byGame.find((r) => r.gameNumber === 1);
  const g3Row = shift.byGame.find((r) => r.gameNumber === 3);

  // Build Game 1-5 plan
  const g1: string[] = [];
  if (targets.length) {
    g1.push(
      T('plan.g1Ban', {
        champ: nameOf(targets[0].champion),
        team: team.name,
        wrWith: pct(targets[0].wrWith),
        picked: targets[0].pickedGames,
        wrWithout: pct(targets[0].wrWithout),
        diff: pts(locale, targets[0].diff),
        n: targets[0].pickedGames,
      }),
    );
  }
  if (fp.priority) {
    g1.push(
      T('plan.g1Deny', {
        champ: nameOf(fp.priority.champion),
        count: fp.priority.count,
        n,
        ratio: Math.round(fp.priority.ratio * 10) / 10,
      }),
    );
  } else if (fp.rows.length) {
    g1.push(T('plan.g1Opener', { champ: nameOf(fp.rows[0].champion), count: fp.rows[0].count, n }));
  }
  g1.push(total ? T('plan.g1Full', { total }) : T('plan.g1FullBare'));

  const g2: string[] = [];
  if (g1Row?.topPicks) {
    const gone = sortedCounts(g1Row.topPicks, 3)
      .map((r) => `${nameOf(r.champion)} ×${r.count}`)
      .join(', ');
    g2.push(T('plan.g2Gone', { series: g1Row.seriesN || risk.seriesCount, gone }));
  }
  if (targets.length > 1) {
    g2.push(
      T('plan.g2Promote', {
        champ: nameOf(targets[1].champion),
        diff: pts(locale, targets[1].diff),
        n: targets[1].pickedGames,
      }),
    );
  }
  g2.push(T('plan.g2Slide'));

  const g3: string[] = [];
  if (g3Row) {
    g3.push(
      T('plan.g3Shift', {
        removed: g3Row.removedAvg,
        pool: g3Row.poolRemovedAvg,
        series: g3Row.seriesN || risk.seriesCount,
      }),
    );
    const g3Top = sortedCounts(g3Row.topPicks, 3)
      .map((r) => `${nameOf(r.champion)} ×${r.count}`)
      .join(', ');
    if (g3Top) g3.push(T('plan.g3Migrate', { list: g3Top }));
  }
  if (risk.shallowRoles.length) {
    const sh = risk.shallowRoles[0];
    g3.push(
      T('plan.g3Pinch', {
        role: roleLabel(locale, sh.role),
        c1: nameOf(sh.champions[0]),
        c2: nameOf(sh.champions[1]),
        share: pct(sh.top2Share),
        total: sh.total,
        n: sh.n,
      }),
    );
  }

  const g4: string[] = [];
  if (risk.longSeries > 0 && risk.avgTop5GoneByG4 > 0) {
    g4.push(
      T('plan.g4Exhaust', {
        series: risk.longSeries,
        avg: risk.avgTop5GoneByG4,
        top5: risk.top5.map(nameOf).join(', '),
        n: risk.longSeries,
      }),
    );
  }
  if (risk.dryRoles.length) {
    g4.push(T('plan.g4Dry', { roles: risk.dryRoles.map((r) => roleLabel(locale, r)).join(', ') }));
  }
  if (risk.thinnestRoles.length) {
    g4.push(
      T('plan.g4Thin', {
        list: risk.thinnestRoles
          .map((r) => T('plan.thinItem', { role: roleLabel(locale, r.role), distinct: r.distinct }))
          .join(', '),
      }),
    );
  }

  const g5: string[] = [];
  g5.push(
    T('plan.g5Gone', {
      extra: risk.g5PoolRemovedAvg != null ? T('plan.g5Extra', { pool: risk.g5PoolRemovedAvg }) : '',
    }),
  );
  if (risk.dryRoles.length) {
    g5.push(
      T('plan.g5Pocket', {
        roles: risk.dryRoles.map((r) => roleLabel(locale, r)).join(T('common.andJoin')),
      }),
    );
  }
  if (targets.length > 2) {
    g5.push(
      T('plan.g5Target', {
        champ: nameOf(targets[2].champion),
        diff: pts(locale, targets[2].diff),
        n: targets[2].pickedGames,
      }),
    );
  }
  g5.push(T('plan.g5Comfort'));

  return {
    teamId,
    teamName: team.name,
    tag: team.tag,
    datasetKind: data.meta?.kind ?? null,
    overview: {
      games: n,
      wins: p.wins,
      winRate: p.wins / n,
      topFirstPicks: fpRows,
      topBannedAgainst: baRows,
      n,
    },
    sideSplit: sideSplit(p),
    banTargets: targets,
    firstPick: fp,
    lateRisk: risk,
    seriesPlan: [
      { game: 1, title: T('plan.g1Title'), points: g1 },
      { game: 2, title: T('plan.g2Title'), points: g2 },
      { game: 3, title: T('plan.g3Title'), points: g3.length ? g3 : [T('plan.g3None')] },
      { game: 4, title: T('plan.g4Title'), points: g4.length ? g4 : [T('plan.g4None')] },
      { game: 5, title: T('plan.g5Title'), points: g5 },
    ],
  };
}

export function briefToText(brief: BriefData | null, nameOf: (id: string) => string, locale: Locale = 'en'): string {
  if (!brief) return '';
  const T = (k: string, params?: Record<string, string | number>) => translate(locale, k, params);
  const o = brief.overview;
  const lines: string[] = [];
  lines.push(T('brief.textTitle', { team: brief.teamName, tag: brief.tag }));
  lines.push(T('brief.textDataset', { games: o.games, wins: o.wins, wr: pct(o.winRate) }));
  lines.push('');
  lines.push(T('brief.textSec1'));
  lines.push(
    T('brief.textFpLine', {
      list: o.topFirstPicks
        .map((r) => T('brief.fpItem', { champ: nameOf(r.champion), count: r.count, share: pct(r.share), n: r.n }))
        .join(', '),
    }),
  );
  lines.push(
    T('brief.textBaLine', {
      list: o.topBannedAgainst
        .map((r) => T('brief.baItem', { champ: nameOf(r.champion), count: r.count, share: pct(r.share) }))
        .join(', '),
    }),
  );
  if (brief.sideSplit) {
    const sb = brief.sideSplit;
    let sideLine = sb.wrMaterial
      ? T('brief.textSideWrLine', {
          wrB: pct(sb.blue.winRate),
          gamesB: sb.blue.games,
          wrR: pct(sb.red.winRate),
          gamesR: sb.red.games,
          gap: Math.round(sb.gap * 100),
        })
      : T('brief.textSideFpLine', {
          champB: nameOf(sb.blueTopFp!.champion),
          countB: sb.blueTopFp!.count,
          gamesB: sb.blue.games,
          champR: nameOf(sb.redTopFp!.champion),
          countR: sb.redTopFp!.count,
          gamesR: sb.red.games,
        });
    if (sb.wrMaterial && sb.fpMaterial) {
      sideLine += T('brief.textSideFpClause', {
        champB: nameOf(sb.blueTopFp!.champion),
        champR: nameOf(sb.redTopFp!.champion),
      });
    }
    lines.push(sideLine);
  }
  lines.push('');
  lines.push(T('brief.textSec2'));
  brief.banTargets.forEach((tg, i) => {
    lines.push(
      T('brief.textBanLine', {
        rank: i + 1,
        champ: nameOf(tg.champion),
        picked: tg.pickedGames,
        wrWith: pct(tg.wrWith),
        wrWithout: pct(tg.wrWithout),
        diff: pts(locale, tg.diff),
        n: tg.n,
      }),
    );
  });
  lines.push('');
  lines.push(T('brief.textSec3'));
  if (brief.firstPick.priority) {
    const pr = brief.firstPick.priority;
    lines.push(
      T('brief.textPriority', {
        champ: nameOf(pr.champion),
        count: pr.count,
        n: pr.n,
        share: pct(pr.teamShare),
        ratio: Math.round(pr.ratio * 10) / 10,
        global: pct(pr.globalShare),
      }),
    );
  } else {
    lines.push(
      T('brief.textNoPriority', {
        opener: brief.firstPick.rows.length
          ? T('brief.sec3Opener', {
              champ: nameOf(brief.firstPick.rows[0].champion),
              count: brief.firstPick.rows[0].count,
              n: brief.firstPick.rows[0].n,
            })
          : '—',
      }),
    );
  }
  lines.push('');
  lines.push(T('brief.textSec4'));
  const r = brief.lateRisk;
  if (r.longSeries > 0) {
    lines.push(
      T('brief.textExhaustion', {
        avg: r.avgTop5GoneByG4,
        top5: r.top5.map(nameOf).join(', '),
        n: r.longSeries,
        roles: r.dryRoles.length ? r.dryRoles.map((role) => roleLabel(locale, role)).join(', ') : '—',
      }),
    );
  }
  if (r.g3RemovedAvg != null) {
    lines.push(T('brief.textG3', { removed: r.g3RemovedAvg, pool: r.g3PoolRemovedAvg ?? 0, n: r.seriesCount }));
  }
  r.shallowRoles.forEach((sh) => {
    lines.push(
      T('brief.textConcentrated', {
        role: roleLabel(locale, sh.role),
        c1: nameOf(sh.champions[0]),
        c2: nameOf(sh.champions[1]),
        share: pct(sh.top2Share),
        total: sh.total,
        n: sh.n,
      }),
    );
  });
  lines.push('');
  lines.push(T('brief.textSec5'));
  brief.seriesPlan.forEach((step) => {
    lines.push(`   ${step.title}`);
    step.points.forEach((pt) => lines.push(`     - ${pt}`));
  });
  return lines.join('\n');
}
