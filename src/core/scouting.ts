import { roleLabel, translate } from './i18n';
import type {
  ChampionStatsMap,
  Locale,
  Role,
  ScoutingData,
  ScoutingInsightCard,
  TeamInfo,
  TeamProfile,
} from './types';

export const INSIGHT_RULES = {
  comfortMinTeamGames: 20,
  comfortPickGames: 8,
  comfortWinRate: 0.7,
  comfortDiff: 0.12,
  comfortMaxCards: 3,
  firstPickMinCount: 7,
  firstPickRatio: 2.0,
  wastedBanMinBans: 6,
  wastedBanEdge: 0.05,
  wastedBanMaxCards: 3,
  shallowTop2Share: 0.7,
  shallowMinRoleGames: 20,
  fearlessMinSeries: 2,
};

export function teamById(data: ScoutingData | null | undefined, teamId: string | null | undefined): TeamInfo | null {
  if (!data || !teamId) return null;
  return data.teams.find((t) => t.id === teamId) ?? null;
}

export function profileOf(data: ScoutingData | null | undefined, teamId: string | null | undefined): TeamProfile | null {
  if (!data || !teamId) return null;
  return data.profiles?.[teamId] ?? null;
}

export function championStatsOf(data: ScoutingData | null | undefined): ChampionStatsMap {
  return data?.championStats ?? {};
}

export function sortedCounts(obj: Record<string, number> | undefined, limit = 10): Array<{ champion: string; count: number }> {
  return Object.keys(obj || {})
    .map((k) => ({ champion: k, count: obj![k] }))
    .sort((a, b) => b.count - a.count || a.champion.localeCompare(b.champion))
    .slice(0, limit);
}

export function firstPickFrequency(data: ScoutingData, teamId: string, limit = 5) {
  const p = profileOf(data, teamId);
  if (!p) return { n: 0, rows: [] as Array<{ champion: string; count: number }> };
  return { n: p.games, rows: sortedCounts(p.firstPicks, limit) };
}

export function bannedAgainst(data: ScoutingData, teamId: string, limit = 8) {
  const p = profileOf(data, teamId);
  if (!p) return { n: 0, rows: [] as Array<{ champion: string; count: number }> };
  return { n: p.games, rows: sortedCounts(p.bannedAgainst, limit) };
}

export interface RolePoolSummary {
  player: string | null;
  distinct: number;
  champions: Array<{
    champion: string;
    games: number;
    wins: number;
    winRate: number;
  }>;
}

export function rolePools(data: ScoutingData, teamId: string): Partial<Record<Role, RolePoolSummary>> {
  const team = teamById(data, teamId);
  const p = profileOf(data, teamId);
  const out: Partial<Record<Role, RolePoolSummary>> = {};
  if (!p || !p.rolePools) return out;
  (Object.keys(p.rolePools) as Role[]).forEach((role) => {
    const pool = p.rolePools![role];
    if (!pool) return;
    out[role] = {
      player: team?.players?.[role] ?? null,
      distinct: pool.distinct,
      champions: Object.keys(pool.champions)
        .map((champ) => {
          const c = pool.champions[champ];
          return {
            champion: champ,
            games: c.games,
            wins: c.wins,
            winRate: c.games ? c.wins / c.games : 0,
          };
        })
        .sort((a, b) => b.games - a.games || b.wins - a.wins || a.champion.localeCompare(b.champion))
        .slice(0, 5),
    };
  });
  return out;
}

export function sideSplits(data: ScoutingData, teamId: string) {
  const p = profileOf(data, teamId);
  if (!p || !p.sideSplits) return null;
  const norm = (s?: { games: number; wins: number; firstPicks?: Record<string, number>; bannedAgainst?: Record<string, number> }) => {
    const games = s?.games || 0;
    const wins = s?.wins || 0;
    return {
      games,
      wins,
      winRate: games ? wins / games : 0,
      firstPicks: sortedCounts(s?.firstPicks, 5),
      bannedAgainst: sortedCounts(s?.bannedAgainst, 5),
    };
  };
  return {
    blue: norm(p.sideSplits.blue),
    red: norm(p.sideSplits.red),
  };
}

export function fearlessShift(data: ScoutingData, teamId: string) {
  const p = profileOf(data, teamId);
  if (!p || !p.fearlessShift) {
    return {
      seriesCount: 0,
      byGame: [] as Array<{
        gameNumber: number;
        topPicks: Array<{ champion: string; count: number }>;
        removedCount: number;
        poolRemoved: number;
        seriesN: number;
      }>,
    };
  }
  return {
    seriesCount: p.fearlessShift.seriesCount,
    byGame: p.fearlessShift.byGame.map((row) => ({
      gameNumber: row.gameNumber,
      topPicks: sortedCounts(row.topPicks, 5),
      removedCount: row.removedAvg,
      poolRemoved: row.poolRemovedAvg,
      seriesN: row.seriesN,
    })),
  };
}

export function insights(
  data: ScoutingData,
  teamId: string,
  nameOf: (id: string) => string,
  locale: Locale = 'en',
): ScoutingInsightCard[] {
  const T = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const R = INSIGHT_RULES;
  const team = teamById(data, teamId);
  const p = profileOf(data, teamId);
  const cards: ScoutingInsightCard[] = [];
  if (!team || !p || !p.games) return cards;

  const n = p.games;
  const teamName = team.name;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const baseline = n ? p.wins / n : 0;
  const comfortChamps = new Set<string>();

  // Rule 1 — comfort pick (Ban target)
  if (n >= R.comfortMinTeamGames) {
    const comfort: Array<{
      champ: string;
      pickedGames: number;
      unpickedGames: number;
      rate: number;
      wrWith: number;
      wrWithout: number;
      diff: number;
    }> = [];
    for (const [champ, t] of Object.entries(p.tendencies || {})) {
      if (t.pickedGames < R.comfortPickGames) continue;
      const rate = t.pickedGames / n;
      const wrWith = t.pickedWins / t.pickedGames;
      const wrWithout = t.unpickedGames ? t.unpickedWins / t.unpickedGames : 0;
      if (wrWith >= R.comfortWinRate && wrWith - wrWithout >= R.comfortDiff) {
        comfort.push({
          champ,
          pickedGames: t.pickedGames,
          unpickedGames: t.unpickedGames,
          rate,
          wrWith,
          wrWithout,
          diff: wrWith - wrWithout,
        });
      }
    }
    comfort.sort((a, b) => b.diff - a.diff);
    for (const c of comfort.slice(0, R.comfortMaxCards)) {
      comfortChamps.add(c.champ);
      cards.push({
        type: 'ban-target',
        championId: c.champ,
        title: T('insight.banTitle', { champ: nameOf(c.champ) }),
        body: T('insight.banBody', {
          team: teamName,
          champ: nameOf(c.champ),
          picked: c.pickedGames,
          n,
          rate: pct(c.rate),
          wrWith: pct(c.wrWith),
          wrWithout: pct(c.wrWithout),
          unpicked: c.unpickedGames,
          diff: Math.round(c.diff * 100),
        }),
        n: c.pickedGames,
      });
    }
  }

  // Rule 2 — first-pick priority
  {
    const globalCount: Record<string, number> = {};
    let globalGames = 0;
    for (const prof of Object.values(data.profiles || {})) {
      globalGames += prof.games;
      for (const [c, cnt] of Object.entries(prof.firstPicks || {})) {
        globalCount[c] = (globalCount[c] || 0) + cnt;
      }
    }
    let best: {
      champ: string;
      count: number;
      teamShare: number;
      globalShare: number;
      ratio: number;
    } | null = null;
    for (const [champ, count] of Object.entries(p.firstPicks || {})) {
      if (count < R.firstPickMinCount || !globalGames) continue;
      const teamShare = count / n;
      const globalShare = (globalCount[champ] || 0) / globalGames;
      if (!globalShare) continue;
      const ratio = teamShare / globalShare;
      if (ratio >= R.firstPickRatio && (!best || ratio > best.ratio)) {
        best = { champ, count, teamShare, globalShare, ratio };
      }
    }
    if (best) {
      cards.push({
        type: 'first-pick',
        championId: best.champ,
        title: T('insight.fpTitle', { champ: nameOf(best.champ) }),
        body: T('insight.fpBody', {
          team: teamName,
          champ: nameOf(best.champ),
          count: best.count,
          n,
          share: pct(best.teamShare),
          ratio: Math.round(best.ratio * 10) / 10,
          global: pct(best.globalShare),
        }),
        n,
      });
    }
  }

  // Rule 3 — wasted ban
  {
    const wasted: Array<{
      champ: string;
      bans: number;
      wins: number;
      wr: number;
      edge: number;
    }> = [];
    for (const [champ, t] of Object.entries(p.tendencies || {})) {
      if (comfortChamps.has(champ)) continue;
      if (t.bannedAgainstGames < R.wastedBanMinBans) continue;
      const wr = t.bannedAgainstWins / t.bannedAgainstGames;
      if (wr >= baseline + R.wastedBanEdge) {
        wasted.push({
          champ,
          bans: t.bannedAgainstGames,
          wins: t.bannedAgainstWins,
          wr,
          edge: wr - baseline,
        });
      }
    }
    wasted.sort((a, b) => b.bans * b.edge - a.bans * a.edge);
    for (const w of wasted.slice(0, R.wastedBanMaxCards)) {
      cards.push({
        type: 'wasted-ban',
        championId: w.champ,
        title: T('insight.wastedTitle', { champ: nameOf(w.champ) }),
        body: T('insight.wastedBody', {
          champ: nameOf(w.champ),
          team: teamName,
          bans: w.bans,
          wins: w.wins,
          wr: pct(w.wr),
          baseline: pct(baseline),
        }),
        n: w.bans,
      });
    }
  }

  // Rule 4 — concentrated role pool
  const pools = rolePools(data, teamId);
  (Object.keys(pools) as Role[]).forEach((role) => {
    const pool = pools[role];
    const raw = p.rolePools?.[role];
    if (!pool || !raw || pool.champions.length < 2) return;
    const total = Object.values(raw.champions).reduce((s, c) => s + c.games, 0);
    if (total < R.shallowMinRoleGames) return;
    const share2 = (pool.champions[0].games + pool.champions[1].games) / total;
    if (share2 >= R.shallowTop2Share) {
      const params: Record<string, string | number> = {
        team: teamName,
        role: roleLabel(locale, role),
        c1: nameOf(pool.champions[0].champion),
        c2: nameOf(pool.champions[1].champion),
        share: pct(share2),
        total,
      };
      if (pool.player) params.player = pool.player;
      cards.push({
        type: 'shallow-pool',
        title: T('insight.pinchTitle', { role: roleLabel(locale, role) }),
        body: pool.player ? T('insight.pinchBodyPlayer', params) : T('insight.pinchBody', params),
        n: total,
      });
    }
  });

  // Rule 5 — Fearless depth by Game 3
  const shift = fearlessShift(data, teamId);
  if (shift.seriesCount >= R.fearlessMinSeries) {
    const g3 = shift.byGame.find((x) => x.gameNumber === 3);
    if (g3 && g3.removedCount > 0) {
      cards.push({
        type: 'fearless-depth',
        title: T('insight.fearlessTitle'),
        body: T('insight.fearlessBody', {
          series: shift.seriesCount,
          team: teamName,
          removed: g3.removedCount,
          pool: g3.poolRemoved,
        }),
        n: shift.seriesCount,
      });
    }
  }

  // Rule 6 — Late-series pool exhaustion
  const late = p.lateSeries;
  if (late && late.longSeries >= 1 && late.avgTop5GoneByG4 > 0) {
    cards.push({
      type: 'pool-exhaustion',
      title: T('insight.exhaustTitle'),
      body:
        T('insight.exhaustMain', {
          series: late.longSeries,
          avg: late.avgTop5GoneByG4,
          team: teamName,
          top5: late.top5.map(nameOf).join(', '),
        }) +
        (late.dryRoles?.length
          ? T('insight.exhaustDry', {
              roles: late.dryRoles.slice(0, 2).map((r) => roleLabel(locale, r)).join(', '),
            })
          : T('insight.exhaustNoDry')),
      n: late.longSeries,
    });
  }

  return cards;
}
