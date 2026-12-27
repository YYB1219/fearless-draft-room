import { getChampionProMetrics } from './championMetrics';
import {
  activeGame,
  fearlessPool,
  gameBlueName,
  gameBlueTeamId,
  gameBreakdown,
  gameRedName,
  gameRedTeamId,
  ROLES,
  shrunkWinRate,
} from './draft';
import type {
  BalanceBreakdown,
  Champion,
  CompContributor,
  CompDimensionKey,
  DualDepletionResult,
  Role,
  RoleDepletion,
  ScoutingData,
  SeriesState,
  SideDepletion,
  StructuralWarningCode,
  TeamCompAnalysis,
  TeamProfile,
} from './types';

export const COMP_DIMENSIONS: CompDimensionKey[] = [
  'frontline',
  'engage',
  'disengage',
  'range',
  'scaling',
  'damageMix',
];

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function mean(vals: number[]): number {
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function topN(items: Array<{ championId: string; value: number }>, n: number): CompContributor[] {
  return [...items].sort((a, b) => b.value - a.value).slice(0, n);
}

/**
 * 6-axis pro composition analysis with transparent per-champion breakdown
 * and structural defect detection.
 */
export function teamComposition(
  champById: Record<string, Champion>,
  pickIds: string[],
): TeamCompAnalysis {
  const entries: Array<{
    championId: string;
    frontline: number;
    engage: number;
    disengage: number;
    range: number;
    scaling: number;
    ad: number;
    ap: number;
    damageType: string;
  }> = [];

  let sumAd = 0;
  let sumAp = 0;

  for (const id of pickIds) {
    const m = getChampionProMetrics(champById[id]);
    if (!m) continue;
    entries.push({
      championId: id,
      frontline: m.frontline,
      engage: m.engage,
      disengage: m.disengage,
      range: m.range,
      scaling: m.scaling,
      ad: m.damageWeight.ad,
      ap: m.damageWeight.ap,
      damageType: m.damageType,
    });
    sumAd += m.damageWeight.ad;
    sumAp += m.damageWeight.ap;
  }

  if (!entries.length) {
    return {
      picks: 0,
      frontline: 0,
      engage: 0,
      disengage: 0,
      range: 0,
      scaling: 0,
      damageMix: 0,
      adShare: 0.5,
      apShare: 0.5,
      breakdown: {
        frontline: [],
        engage: [],
        disengage: [],
        range: [],
        scaling: [],
        damageMix: [],
      },
      warnings: [],
    };
  }

  const topFrontline = topN(
    entries.map((e) => ({ championId: e.championId, value: e.frontline })),
    2,
  );
  const topEngage = topN(
    entries.map((e) => ({ championId: e.championId, value: e.engage })),
    2,
  );
  const topDisengage = topN(
    entries.map((e) => ({ championId: e.championId, value: e.disengage })),
    2,
  );
  const allRange = topN(
    entries.map((e) => ({ championId: e.championId, value: e.range })),
    5,
  );
  const topScaling = topN(
    entries.map((e) => ({ championId: e.championId, value: e.scaling })),
    3,
  );

  const totalDmg = sumAd + sumAp;
  const adShare = totalDmg > 0 ? sumAd / totalDmg : 0.5;
  const apShare = totalDmg > 0 ? sumAp / totalDmg : 0.5;
  // Ideal pro split is ~50/50 (or 60/40); mild tolerance keeps 60/40 near 9+
  const imbalance = Math.abs(adShare - apShare);
  const damageMix = round1(Math.max(0, Math.min(10, (1 - Math.max(0, imbalance - 0.1) / 0.9) * 10)));

  const frontline = round1(mean(topFrontline.map((c) => c.value)));
  const engage = round1(mean(topEngage.map((c) => c.value)));
  const disengage = round1(mean(topDisengage.map((c) => c.value)));
  const range = round1(mean(entries.map((e) => e.range)));
  const scaling = round1(mean(topScaling.map((c) => c.value)));

  // Structural warnings activate once a team has >= 3 picks
  const warnings: StructuralWarningCode[] = [];
  if (entries.length >= 3) {
    if (adShare >= 0.8) warnings.push('allAD');
    else if (apShare >= 0.8) warnings.push('allAP');
    if (frontline < 5.0 && entries.length >= 4) warnings.push('noFrontline');
    if (engage < 5.0 && entries.length >= 4) warnings.push('noEngage');
    if (scaling < 5.5 && entries.length >= 4) warnings.push('lowScaling');
  }

  const damageBreakdown: CompContributor[] = entries.map((e) => ({
    championId: e.championId,
    value: round1((e.ad + e.ap) * 5),
    note: e.damageType.toUpperCase(),
  }));

  return {
    picks: entries.length,
    frontline,
    engage,
    disengage,
    range,
    scaling,
    damageMix,
    adShare,
    apShare,
    breakdown: {
      frontline: topFrontline,
      engage: topEngage,
      disengage: topDisengage,
      range: allRange.slice(0, 3),
      scaling: topScaling,
      damageMix: damageBreakdown,
    },
    warnings,
  };
}

function structuralPenalty(warnings: StructuralWarningCode[]): number {
  let pen = 0;
  for (const w of warnings) {
    if (w === 'allAD' || w === 'allAP') pen += 0.045;
    else if (w === 'noFrontline') pen += 0.04;
    else if (w === 'noEngage') pen += 0.025;
    else if (w === 'lowScaling') pen += 0.015;
  }
  return pen;
}

/**
 * Pro-calibrated draft balance estimate combining:
 *  1) Shrunk champion win-rate differential (prior m=16)
 *  2) Structural composition defect penalties (all-AD, no frontline, etc.)
 *  3) Mild side-split adjustment when team profiles carry blue/red records
 */
export function draftBalanceEstimate(
  series: SeriesState,
  champById: Record<string, Champion>,
  scouting?: ScoutingData | null,
): BalanceBreakdown {
  const game = activeGame(series);
  const b = gameBreakdown(game);

  let scoreB = 0;
  let scoreR = 0;
  for (const id of b.blue.picks) scoreB += shrunkWinRate(series.championStats[id]) - 0.5;
  for (const id of b.red.picks) scoreR += shrunkWinRate(series.championStats[id]) - 0.5;
  const champDiff = scoreB - scoreR;

  const blueComp = teamComposition(champById, b.blue.picks);
  const redComp = teamComposition(champById, b.red.picks);
  const blueCompPenalty = structuralPenalty(blueComp.warnings);
  const redCompPenalty = structuralPenalty(redComp.warnings);

  // Subtle side-split adjustment from team profiles (shrunk toward 0)
  let sideEdge = 0;
  if (scouting) {
    const bId = gameBlueTeamId(series, game);
    const rId = gameRedTeamId(series, game);
    const bProf = bId ? scouting.profiles?.[bId] : null;
    const rProf = rId ? scouting.profiles?.[rId] : null;
    if (bProf?.sideSplits?.blue && bProf.sideSplits.blue.games >= 10) {
      const bSideWr = bProf.sideSplits.blue.wins / bProf.sideSplits.blue.games;
      const bBase = bProf.games ? bProf.wins / bProf.games : 0.5;
      sideEdge += (bSideWr - bBase) * 0.15;
    }
    if (rProf?.sideSplits?.red && rProf.sideSplits.red.games >= 10) {
      const rSideWr = rProf.sideSplits.red.wins / rProf.sideSplits.red.games;
      const rBase = rProf.games ? rProf.wins / rProf.games : 0.5;
      sideEdge -= (rSideWr - rBase) * 0.15;
    }
    sideEdge = Math.max(-0.03, Math.min(0.03, sideEdge));
  }

  const totalDiff = champDiff - blueCompPenalty + redCompPenalty + sideEdge;
  const pBlue = 1 / (1 + Math.exp(-5.8 * totalDiff));

  return {
    blue: pBlue,
    red: 1 - pBlue,
    champDiff,
    blueCompPenalty,
    redCompPenalty,
    sideEdge,
    blueWarnings: blueComp.warnings,
    redWarnings: redComp.warnings,
  };
}

function emptyRolesDepletion(): Record<Role, RoleDepletion> {
  return {
    Top: { champions: [], total: 0, remaining: 0, alert: false },
    Jungle: { champions: [], total: 0, remaining: 0, alert: false },
    Mid: { champions: [], total: 0, remaining: 0, alert: false },
    ADC: { champions: [], total: 0, remaining: 0, alert: false },
    Support: { champions: [], total: 0, remaining: 0, alert: false },
  };
}

export function singleSideDepletion(
  profile: TeamProfile | null | undefined,
  series: SeriesState,
  teamId: string | null,
  teamName: string,
): SideDepletion {
  if (!profile) {
    return {
      teamId,
      teamName,
      hasProfile: false,
      roles: emptyRolesDepletion(),
    };
  }
  const fearless = fearlessPool(series, series.viewingGame);
  const game = activeGame(series);
  const pickedNow = new Set<string>();
  const bannedNow = new Set<string>();
  for (const a of game.actions) {
    if (a.type === 'pick') pickedNow.add(a.championId);
    else bannedNow.add(a.championId);
  }

  const roles = emptyRolesDepletion();
  for (const role of ROLES) {
    const pool = profile.rolePools?.[role];
    const champs = pool?.champions
      ? Object.keys(pool.champions)
          .map((id) => ({
            champion: id,
            games: pool.champions[id].games,
            wins: pool.champions[id].wins,
          }))
          .sort((a, b) => b.games - a.games || b.wins - a.wins || a.champion.localeCompare(b.champion))
          .slice(0, 5)
          .map((c) => {
            const reason: 'fearless' | 'picked' | 'banned' | null = fearless.has(c.champion)
              ? 'fearless'
              : pickedNow.has(c.champion)
                ? 'picked'
                : bannedNow.has(c.champion)
                  ? 'banned'
                  : null;
            return {
              ...c,
              available: !reason,
              reason,
            };
          })
      : [];
    const remaining = champs.filter((c) => c.available).length;
    roles[role] = {
      champions: champs,
      total: champs.length,
      remaining,
      alert: champs.length > 0 && remaining <= 1,
    };
  }

  return {
    teamId,
    teamName,
    hasProfile: true,
    roles,
  };
}

/**
 * Dual-side pool depletion monitor: tracks BOTH Blue and Red teams' top-5
 * comfort pools simultaneously across the Fearless series.
 */
export function dualPoolDepletion(
  scouting: ScoutingData | null,
  series: SeriesState,
  overrideOppSide?: { side: 'blue' | 'red'; teamId: string | null },
): DualDepletionResult {
  const game = activeGame(series);
  let blueId = gameBlueTeamId(series, game);
  let redId = gameRedTeamId(series, game);
  let blueName = gameBlueName(series, game);
  let redName = gameRedName(series, game);

  if (overrideOppSide && scouting && overrideOppSide.teamId) {
    const tm = scouting.teams.find((t) => t.id === overrideOppSide.teamId);
    if (tm) {
      if (overrideOppSide.side === 'blue') {
        blueId = tm.id;
        blueName = tm.name;
      } else {
        redId = tm.id;
        redName = tm.name;
      }
    }
  }

  const blueProfile = blueId && scouting ? scouting.profiles?.[blueId] : null;
  const redProfile = redId && scouting ? scouting.profiles?.[redId] : null;

  return {
    blue: singleSideDepletion(blueProfile, series, blueId, blueName),
    red: singleSideDepletion(redProfile, series, redId, redName),
  };
}
