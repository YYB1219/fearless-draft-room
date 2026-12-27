import { getChampionProMetrics } from './championMetrics';
import { draftBalanceEstimate, teamComposition } from './comp';
import {
  blueTeamName,
  currentGame,
  gameBreakdown,
  nextAction,
  poolStats,
  redTeamName,
  resolveSideRoles,
  shrunkWinRate,
  unavailableReason,
} from './draft';
import { roleLabel, translate } from './i18n';
import { profileOf, rolePools, teamById } from './scouting';
import type {
  Champion,
  ChampionStatsMap,
  ChampionTendency,
  CopilotAdvice,
  CopilotMode,
  Locale,
  Role,
  ScoutingData,
  SeriesState,
  Side,
  TeamCompAnalysis,
  TeamProfile,
} from './types';

export const META_MIN_GAMES = 30;
export const META_DRY_AT = 12;
export const PINCH_LEFT_AT = 2;
const BAN_PHASE2_FILLED_ROLE_PENALTY = 40;

export interface AdviseInput {
  series: SeriesState;
  scoutingData: ScoutingData | null;
  opponentId: string | null;
  ourSide: Side;
  championIds: string[];
  champById: Record<string, Champion>;
  rolesOf: Record<string, Role[]>;
  nameOf: (id: string) => string;
  locale: Locale;
}

interface ScoringContext {
  series: SeriesState;
  stats: ChampionStatsMap;
  opp: TeamProfile | null;
  oppName: string;
  ourSide: Side;
  oursPicks: string[];
  theirsPicks: string[];
  champById: Record<string, Champion>;
  rolesOf: Record<string, Role[]>;
  ourFilledRoles: Set<Role>;
  oppLockedRoles: Set<Role>;
  ourComp: TeamCompAnalysis;
  banPhase2: boolean;
  nameOf: (id: string) => string;
  locale: Locale;
}

interface ScoredCandidate {
  champion: string;
  score: number;
  games: number;
  wr: number;
  denial: number;
  roleNeed: number;
  compBonus: number;
  compTag?: string;
  role: Role | null;
  tendency: ChampionTendency | null;
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function wrPrime(stats: ChampionStatsMap, id: string) {
  const s = stats[id];
  if (!s || !s.games) return { wr: 0.5, games: 0 };
  return { wr: shrunkWinRate(s), games: s.games };
}

function phaseName(locale: Locale, actionsDone: number): string {
  const key =
    actionsDone < 6 ? 'phase.ban1' : actionsDone < 12 ? 'phase.pick1' : actionsDone < 16 ? 'phase.ban2' : 'phase.pick2';
  return translate(locale, key);
}

function tendency(ctx: ScoringContext, id: string): ChampionTendency | null {
  return ctx.opp?.tendencies?.[id] ?? null;
}

function denialValue(ctx: ScoringContext, id: string): number {
  const t = tendency(ctx, id);
  if (!t || !t.pickedGames) return 0;
  const wrWith = t.pickedWins / t.pickedGames;
  let v = (wrWith - 0.5) * 30 * Math.min(1, t.pickedGames / 12);
  const fp = ctx.opp?.firstPicks?.[id] ?? 0;
  if (fp >= 5) v += 6;
  return v;
}

/**
 * Flex-aware Ban Phase 2 penalty:
 * Only penalizes a candidate champion when ALL of its natural roles are already
 * unambiguously locked by the opponent (non-flex resolved roles or manual overrides).
 */
function banPhase2Penalty(ctx: ScoringContext, id: string): number {
  if (!ctx.banPhase2) return 0;
  const roles = ctx.rolesOf[id] || [];
  if (!roles.length) return 0;
  const hasOpenRoleForOpp = roles.some((r) => !ctx.oppLockedRoles.has(r));
  return hasOpenRoleForOpp ? 0 : BAN_PHASE2_FILLED_ROLE_PENALTY;
}

/**
 * Composition-need bonus when picking our 3rd–5th champion:
 * Rewards champions that patch structural defects (missing frontline, engage, AP/AD balance).
 */
function compPatchBonus(ctx: ScoringContext, id: string): { bonus: number; tag?: string } {
  if (ctx.oursPicks.length < 2) return { bonus: 0 };
  const m = getChampionProMetrics(ctx.champById[id]);
  if (!m) return { bonus: 0 };

  const comp = ctx.ourComp;
  let bonus = 0;
  let tagKey: string | undefined;

  if (comp.frontline < 5.0 && m.frontline >= 7.5) {
    bonus += 6.5;
    tagKey = 'copilot.compTag.frontline';
  }
  if (comp.engage < 5.5 && m.engage >= 8.0) {
    bonus += 5.0;
    if (!tagKey) tagKey = 'copilot.compTag.engage';
  }
  if (comp.adShare >= 0.75 && m.damageType === 'ap') {
    bonus += 5.5;
    if (!tagKey) tagKey = 'copilot.compTag.ap';
  } else if (comp.apShare >= 0.75 && m.damageType === 'ad') {
    bonus += 5.5;
    if (!tagKey) tagKey = 'copilot.compTag.ad';
  }

  return {
    bonus,
    tag: tagKey ? translate(ctx.locale, tagKey) : undefined,
  };
}

function scorePick(ctx: ScoringContext, id: string): ScoredCandidate {
  const w = wrPrime(ctx.stats, id);
  const base = (w.wr - 0.5) * 100;
  const denial = denialValue(ctx, id);
  const roles = ctx.rolesOf[id] || [];
  const openMatchRole = roles.find((r) => !ctx.ourFilledRoles.has(r)) ?? null;
  const roleNeed = roles.length ? (openMatchRole ? 5.5 : -7.5) : 0;
  const compPatch = compPatchBonus(ctx, id);

  return {
    champion: id,
    score: base + denial + roleNeed + compPatch.bonus,
    games: w.games,
    wr: w.wr,
    denial,
    roleNeed,
    compBonus: compPatch.bonus,
    compTag: compPatch.tag,
    role: openMatchRole ?? roles[0] ?? null,
    tendency: tendency(ctx, id),
  };
}

function scoreThreat(ctx: ScoringContext, id: string): ScoredCandidate {
  const t = tendency(ctx, id);
  const w = wrPrime(ctx.stats, id);
  const primary = (ctx.rolesOf[id] || [])[0] ?? null;

  if (!t) {
    return {
      champion: id,
      score: (w.wr - 0.5) * 100 - banPhase2Penalty(ctx, id),
      games: w.games,
      wr: w.wr,
      denial: 0,
      roleNeed: 0,
      compBonus: 0,
      role: primary,
      tendency: null,
    };
  }

  const wrWith = t.pickedGames ? t.pickedWins / t.pickedGames : 0;
  const fp = ctx.opp?.firstPicks?.[id] ?? 0;
  let score = (wrWith - 0.5) * Math.max(t.pickedGames, 0) + fp * 1.2 + (w.wr - 0.5) * 20;

  if (t.bannedAgainstGames >= 6 && ctx.opp?.games) {
    const baseline = ctx.opp.wins / ctx.opp.games;
    const wrWhenBanned = t.bannedAgainstWins / t.bannedAgainstGames;
    if (wrWhenBanned >= baseline + 0.05) score -= 25;
  }
  score -= banPhase2Penalty(ctx, id);

  return {
    champion: id,
    score,
    games: t.pickedGames,
    wr: wrWith,
    denial: 0,
    roleNeed: 0,
    compBonus: 0,
    role: primary,
    tendency: t,
  };
}

function reasonFor(ctx: ScoringContext, mode: CopilotMode, s: ScoredCandidate): string {
  const T = (k: string, p?: Record<string, string | number>) => translate(ctx.locale, k, p);
  const name = ctx.nameOf(s.champion);
  const t = s.tendency;

  if (mode === 'our-pick') {
    if (t && s.denial >= 6) {
      const base = T('reason.deny', {
        opp: ctx.oppName,
        wr: pct(t.pickedWins / t.pickedGames),
        champ: name,
        picks: t.pickedGames,
        n: t.pickedGames,
      });
      if (s.compTag) return base + T('reason.suffixComp', { tag: s.compTag });
      return base + (s.roleNeed > 0 ? T('reason.suffixRole') : T('common.period'));
    }
    if (s.compTag && s.role) {
      return T('reason.fillComp', {
        tag: s.compTag,
        role: roleLabel(ctx.locale, s.role),
        wr: pct(s.wr),
        games: s.games,
      });
    }
    if (s.roleNeed > 0 && s.role) {
      return T('reason.fillRole', {
        role: roleLabel(ctx.locale, s.role),
        wr: pct(s.wr),
        games: s.games,
      });
    }
    if (s.games > 0) {
      return s.role
        ? T('reason.highestRole', { role: roleLabel(ctx.locale, s.role), wr: pct(s.wr), games: s.games })
        : T('reason.highest', { wr: pct(s.wr), games: s.games });
    }
    return T('reason.noSample', { champ: name });
  }

  if (mode === 'our-ban') {
    if (t && t.pickedGames) {
      const wrW = t.pickedWins / t.pickedGames;
      const wrWo = t.unpickedGames ? t.unpickedWins / t.unpickedGames : 0;
      return T('reason.removeComfort', {
        opp: ctx.oppName,
        wrWith: pct(wrW),
        champ: name,
        wrWithout: pct(wrWo),
        n: t.pickedGames,
      });
    }
    if (ctx.opp?.firstPicks && (ctx.opp.firstPicks[s.champion] || 0) >= 5) {
      return T('reason.firstPickPriority', {
        count: ctx.opp.firstPicks[s.champion],
        games: ctx.opp.games,
      });
    }
    return T('reason.strongestOpen', { wr: pct(s.wr), games: s.games });
  }

  if (mode === 'watch-pick') {
    if (t && t.pickedGames) {
      return T('reason.watchComfort', {
        opp: ctx.oppName,
        champ: name,
        wr: pct(t.pickedWins / t.pickedGames),
        picks: t.pickedGames,
      });
    }
    return T('reason.watchStrongest', { champ: name, wr: pct(s.wr), games: s.games });
  }

  return s.role
    ? T('reason.protectRole', {
        champ: name,
        role: roleLabel(ctx.locale, s.role),
        wr: pct(s.wr),
        games: s.games,
        opp: ctx.oppName,
      })
    : T('reason.protect', {
        champ: name,
        wr: pct(s.wr),
        games: s.games,
        opp: ctx.oppName,
      });
}

export function advise(input: AdviseInput): CopilotAdvice {
  const { series, scoutingData, opponentId, ourSide, championIds, champById, rolesOf, nameOf, locale } = input;
  const T = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);

  const game = currentGame(series);
  const step = nextAction(series, series.currentGame);
  const stats = series.championStats || {};
  const breakdown = gameBreakdown(game);
  const oursPicks = ourSide === 'B' ? breakdown.blue.picks : breakdown.red.picks;
  const theirsPicks = ourSide === 'B' ? breakdown.red.picks : breakdown.blue.picks;
  const oppSide: Side = ourSide === 'B' ? 'R' : 'B';

  const oppTeam = opponentId ? teamById(scoutingData, opponentId) : null;
  const opp = opponentId ? profileOf(scoutingData, opponentId) : null;
  const oppName = oppTeam ? oppTeam.name : T('copilot.theOpponent');
  const ps = poolStats(series, championIds.length, series.currentGame);

  let headline = `${T('copilot.gameLabel', { game: game.number })} · ${
    step ? phaseName(locale, game.actions.length) : T('phase.draftComplete')
  } · ${T('copilot.poolPart', { pct: ps.percentAvailable, count: ps.fearlessCount })}`;

  if (step) {
    const actorName = step.side === 'B' ? blueTeamName(series) : redTeamName(series);
    const action = step.type === 'ban' ? T('common.banVerb') : T('common.pickVerb');
    headline += ` · ${
      step.side === ourSide
        ? T('copilot.turnOurs', { team: actorName, action })
        : T('copilot.turnTheirs', { team: actorName, action })
    }`;
  }

  const prob = draftBalanceEstimate(series, champById, scoutingData);
  headline += ` · ${T('copilot.heuristic', {
    blue: blueTeamName(series),
    bp: Math.round(prob.blue * 100),
    rp: Math.round(prob.red * 100),
    red: redTeamName(series),
  })}`;

  // Warnings
  const warnings: string[] = [];
  const isAvail = (id: string) => unavailableReason(series, id, series.currentGame) === null;

  if (opp && scoutingData && opponentId && game.number >= 2) {
    const pools = rolePools(scoutingData, opponentId);
    (Object.keys(pools) as Role[]).forEach((role) => {
      const pool = pools[role];
      if (!pool || pool.champions.length < 4) return;
      const left = pool.champions.filter((ch) => isAvail(ch.champion));
      const totalGames = pool.champions.reduce((s, ch) => s + ch.games, 0);
      if (left.length <= PINCH_LEFT_AT) {
        warnings.push(
          T('warn.pinch', {
            opp: oppName,
            role: roleLabel(locale, role),
            left: left.length,
            names: left.map((ch) => nameOf(ch.champion)).join(', ') || T('warn.none'),
            n: totalGames,
          }),
        );
      }
    });
  }

  if (game.number >= 4 || ps.fearlessCount >= 30) {
    const metaLeft: Partial<Record<Role, number>> = {};
    for (const id of championIds) {
      const st = stats[id];
      if (!st || st.games < META_MIN_GAMES || !isAvail(id)) continue;
      for (const r of rolesOf[id] || []) {
        metaLeft[r] = (metaLeft[r] || 0) + 1;
      }
    }
    (Object.keys(metaLeft) as Role[]).forEach((role) => {
      const left = metaLeft[role] ?? 0;
      if (left <= META_DRY_AT) {
        warnings.push(T('warn.metaDry', { role: roleLabel(locale, role), left, min: META_MIN_GAMES }));
      }
    });
  }

  if (!step) {
    return {
      complete: true,
      mode: 'complete',
      game: game.number,
      headline,
      recommendations: [],
      warnings,
    };
  }

  const mode: CopilotMode =
    step.side === ourSide
      ? step.type === 'pick'
        ? 'our-pick'
        : 'our-ban'
      : step.type === 'pick'
        ? 'watch-pick'
        : 'watch-ban';

  const ourResolved = resolveSideRoles(game, ourSide, rolesOf);
  const oppResolved = resolveSideRoles(game, oppSide, rolesOf);

  // Our filled roles: count resolved assigned roles
  const ourFilledRoles = new Set<Role>();
  for (const r of ourResolved) {
    if (r.role) ourFilledRoles.add(r.role);
  }

  // Opponent unambiguously locked roles: exclude unresolved FLEX picks so Ban Phase 2
  // does not falsely suppress bans into lanes the opponent could still flex out of.
  const oppLockedRoles = new Set<Role>();
  for (const r of oppResolved) {
    if (r.role && !r.isFlex) oppLockedRoles.add(r.role);
  }

  const ctx: ScoringContext = {
    series,
    stats,
    opp,
    oppName,
    ourSide,
    oursPicks,
    theirsPicks,
    champById,
    rolesOf,
    ourFilledRoles,
    oppLockedRoles,
    ourComp: teamComposition(champById, oursPicks),
    banPhase2: game.actions.length >= 12 && game.actions.length < 16,
    nameOf,
    locale,
  };

  const available = championIds.filter(isAvail);
  const scored =
    mode === 'our-pick' || mode === 'watch-ban'
      ? available.map((id) => scorePick(ctx, id))
      : available.map((id) => scoreThreat(ctx, id));

  scored.sort((a, b) => b.score - a.score || b.games - a.games || a.champion.localeCompare(b.champion));

  const recommendations = scored.slice(0, 3).map((s) => ({
    champion: s.champion,
    kind: (mode === 'our-pick' ? 'pick' : mode === 'our-ban' ? 'ban' : 'watch') as 'pick' | 'ban' | 'watch',
    reason: reasonFor(ctx, mode, s),
    compTag: s.compTag,
  }));

  return {
    complete: false,
    mode,
    game: game.number,
    headline,
    recommendations,
    warnings,
  };
}

export function summarizeAdvice(
  series: SeriesState,
  advice: CopilotAdvice | null,
  nameOf: (id: string) => string,
  locale: Locale = 'en',
): string {
  if (!advice) return '';
  const T = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const lines: string[] = [
    T('sum.title', {
      blue: series.teams[0],
      red: series.teams[1],
      format: series.format,
      bw: series.wins[0],
      rw: series.wins[1],
    }),
    advice.headline,
    T('sum.mode', { mode: advice.mode }),
  ];
  if (advice.recommendations.length) {
    lines.push(T('sum.recs'));
    advice.recommendations.forEach((r, i) => {
      lines.push(T('sum.recLine', { rank: i + 1, kind: r.kind, champ: nameOf(r.champion), reason: r.reason }));
    });
  }
  advice.warnings.forEach((w) => lines.push(T('sum.warning', { text: w })));
  return lines.join('\n');
}
