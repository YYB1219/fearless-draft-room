import { translate } from './i18n';
import type {
  Champion,
  ChampionStatsEntry,
  ChampionStatsMap,
  DraftAction,
  DraftStep,
  FearlessVaultEntry,
  GameState,
  Locale,
  ResolvedPickRole,
  Role,
  ScoutingData,
  SerializedSeries,
  SeriesFormat,
  SeriesState,
  Side,
} from './types';

export const ROLES: Role[] = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];

export const FORMATS: Record<SeriesFormat, number> = {
  BO1: 1,
  BO3: 3,
  BO5: 5,
};

/**
 * Standard 20-action professional League of Legends draft sequence.
 * Grouped into Ban1 (0..5), Pick1 (6..11), Ban2 (12..15), Pick2 (16..19).
 */
export const SEQUENCE: DraftStep[] = [
  // Ban Phase 1 (B R B R B R)
  { type: 'ban', side: 'B', phase: 'ban1', slotIndex: 0, label: 'B1' },
  { type: 'ban', side: 'R', phase: 'ban1', slotIndex: 0, label: 'R1' },
  { type: 'ban', side: 'B', phase: 'ban1', slotIndex: 1, label: 'B2' },
  { type: 'ban', side: 'R', phase: 'ban1', slotIndex: 1, label: 'R2' },
  { type: 'ban', side: 'B', phase: 'ban1', slotIndex: 2, label: 'B3' },
  { type: 'ban', side: 'R', phase: 'ban1', slotIndex: 2, label: 'R3' },
  // Pick Phase 1 (B1, R1-R2, B2-B3, R3)
  { type: 'pick', side: 'B', phase: 'pick1', slotIndex: 0, label: 'B1' },
  { type: 'pick', side: 'R', phase: 'pick1', slotIndex: 0, label: 'R1' },
  { type: 'pick', side: 'R', phase: 'pick1', slotIndex: 1, label: 'R2' },
  { type: 'pick', side: 'B', phase: 'pick1', slotIndex: 1, label: 'B2' },
  { type: 'pick', side: 'B', phase: 'pick1', slotIndex: 2, label: 'B3' },
  { type: 'pick', side: 'R', phase: 'pick1', slotIndex: 2, label: 'R3' },
  // Ban Phase 2 (R B R B)
  { type: 'ban', side: 'R', phase: 'ban2', slotIndex: 3, label: 'R4' },
  { type: 'ban', side: 'B', phase: 'ban2', slotIndex: 3, label: 'B4' },
  { type: 'ban', side: 'R', phase: 'ban2', slotIndex: 4, label: 'R5' },
  { type: 'ban', side: 'B', phase: 'ban2', slotIndex: 4, label: 'B5' },
  // Pick Phase 2 (R4, B4-B5, R5)
  { type: 'pick', side: 'R', phase: 'pick2', slotIndex: 3, label: 'R4' },
  { type: 'pick', side: 'B', phase: 'pick2', slotIndex: 3, label: 'B4' },
  { type: 'pick', side: 'B', phase: 'pick2', slotIndex: 4, label: 'B5' },
  { type: 'pick', side: 'R', phase: 'pick2', slotIndex: 4, label: 'R5' },
];

export class DraftError extends Error {
  code: 'invalid' | 'complete' | 'fearless' | 'used' | 'swapLocked';
  championId: string | null;

  constructor(
    code: 'invalid' | 'complete' | 'fearless' | 'used' | 'swapLocked',
    championId: string | null,
    locale: Locale = 'en',
  ) {
    super(translate(locale, `err.${code}`, { champ: championId ?? '' }));
    this.code = code;
    this.championId = championId;
  }
}

export function emptyGame(number: number, blueTeam: 0 | 1 = 0): GameState {
  const bt: 0 | 1 = blueTeam === 1 ? 1 : 0;
  return {
    number,
    actions: [],
    winner: null,
    blueTeam: bt,
    redTeam: bt === 0 ? 1 : 0,
    roleOverrides: { B: {}, R: {} },
  };
}

export function normalizeTeamName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Resolves a team name, tag, or id against the scouting dataset.
 * Eliminates synthetic duplicate dropdown items when minor naming
 * differences occur (e.g. "Gen.G" -> "geng" / "Gen.G Esports").
 */
export function resolveTeamId(scouting: ScoutingData | null, query: string | null | undefined): string | null {
  if (!scouting || !query) return null;
  const trimmed = query.trim();
  if (!trimmed) return null;

  const byId = scouting.teams.find((tm) => tm.id === trimmed);
  if (byId) return byId.id;

  const byExact = scouting.teams.find((tm) => tm.name === trimmed);
  if (byExact) return byExact.id;

  const upper = trimmed.toUpperCase();
  const byTag = scouting.teams.find((tm) => tm.tag.toUpperCase() === upper);
  if (byTag) return byTag.id;

  const norm = normalizeTeamName(trimmed);
  if (norm.length >= 2) {
    const byNorm = scouting.teams.find((tm) => {
      const tn = normalizeTeamName(tm.name);
      return tn === norm || tn.startsWith(norm) || norm.startsWith(tn);
    });
    if (byNorm) return byNorm.id;
  }
  return null;
}

export interface CreateSeriesOpts {
  format?: SeriesFormat;
  blueName?: string;
  redName?: string;
  blueTeamId?: string | null;
  redTeamId?: string | null;
  patch?: string;
  championStats?: ChampionStatsMap;
}

export function createSeries(opts: CreateSeriesOpts = {}): SeriesState {
  const format: SeriesFormat = opts.format && FORMATS[opts.format] ? opts.format : 'BO3';
  const teams: [string, string] = [opts.blueName || 'Blue', opts.redName || 'Red'];
  const teamIds: [string | null, string | null] = [opts.blueTeamId ?? null, opts.redTeamId ?? null];
  return {
    format,
    gamesToWin: Math.floor((FORMATS[format] + 1) / 2),
    teams,
    teamIds,
    patch: opts.patch || '',
    championStats: opts.championStats || {},
    games: [emptyGame(1, 0)],
    currentGame: 0,
    viewingGame: 0,
    wins: [0, 0],
  };
}

export function cloneSeries(series: SeriesState): SeriesState {
  return {
    ...series,
    teams: [series.teams[0], series.teams[1]],
    teamIds: [series.teamIds[0], series.teamIds[1]],
    wins: [series.wins[0], series.wins[1]],
    games: series.games.map((g) => ({
      ...g,
      actions: g.actions.map((a) => ({ ...a })),
      roleOverrides: {
        B: { ...g.roleOverrides.B },
        R: { ...g.roleOverrides.R },
      },
    })),
  };
}

export function currentGame(series: SeriesState): GameState {
  return series.games[series.currentGame];
}

export function activeGame(series: SeriesState): GameState {
  const idx = Math.min(Math.max(series.viewingGame, 0), series.games.length - 1);
  return series.games[idx];
}

export function isViewingHistory(series: SeriesState): boolean {
  return series.viewingGame !== series.currentGame;
}

export function gameBlueName(series: SeriesState, game: GameState): string {
  return series.teams[game.blueTeam];
}

export function gameRedName(series: SeriesState, game: GameState): string {
  return series.teams[game.redTeam];
}

export function gameBlueTeamId(series: SeriesState, game: GameState): string | null {
  return series.teamIds[game.blueTeam];
}

export function gameRedTeamId(series: SeriesState, game: GameState): string | null {
  return series.teamIds[game.redTeam];
}

export function blueTeamName(series: SeriesState): string {
  return gameBlueName(series, activeGame(series));
}

export function redTeamName(series: SeriesState): string {
  return gameRedName(series, activeGame(series));
}

/**
 * Map of championId -> 1-based game number in which it was picked before `beforeGameIndex`.
 * Only picks carry over under Fearless Draft; bans reset every game.
 */
export function fearlessPool(series: SeriesState, beforeGameIndex?: number): Map<string, number> {
  const upto = beforeGameIndex == null ? series.viewingGame : beforeGameIndex;
  const pool = new Map<string, number>();
  for (let g = 0; g < upto && g < series.games.length; g++) {
    const game = series.games[g];
    for (const a of game.actions) {
      if (a.type === 'pick' && !pool.has(a.championId)) {
        pool.set(a.championId, game.number);
      }
    }
  }
  return pool;
}

export function fearlessVaultByRole(
  series: SeriesState,
  champById: Record<string, Champion>,
  beforeGameIndex?: number,
): Record<Role, FearlessVaultEntry[]> {
  const pool = fearlessPool(series, beforeGameIndex);
  const grouped: Record<Role, FearlessVaultEntry[]> = {
    Top: [],
    Jungle: [],
    Mid: [],
    ADC: [],
    Support: [],
  };
  pool.forEach((gameNumber, championId) => {
    const champ = champById[championId];
    const roles: Role[] = champ?.roles?.length ? champ.roles : ['Mid'];
    const primaryRole = roles[0];
    grouped[primaryRole].push({
      championId,
      gameNumber,
      primaryRole,
      roles,
    });
  });
  for (const role of ROLES) {
    grouped[role].sort((a, b) => a.gameNumber - b.gameNumber || a.championId.localeCompare(b.championId));
  }
  return grouped;
}

export function usedInGame(game: GameState): Set<string> {
  const used = new Set<string>();
  for (const a of game.actions) used.add(a.championId);
  return used;
}

export function usedInCurrentGame(series: SeriesState): Set<string> {
  return usedInGame(currentGame(series));
}

export function unavailableReason(
  series: SeriesState,
  championId: string,
  gameIndex = series.currentGame,
): 'fearless' | 'used' | null {
  if (fearlessPool(series, gameIndex).has(championId)) return 'fearless';
  const game = series.games[gameIndex];
  if (game && usedInGame(game).has(championId)) return 'used';
  return null;
}

export function nextAction(series: SeriesState, gameIndex = series.currentGame): DraftStep | null {
  const game = series.games[gameIndex];
  if (!game || game.actions.length >= SEQUENCE.length) return null;
  return SEQUENCE[game.actions.length];
}

export function isGameComplete(series: SeriesState, gameIndex = series.currentGame): boolean {
  const game = series.games[gameIndex];
  return Boolean(game && game.actions.length >= SEQUENCE.length);
}

export function applyAction(series: SeriesState, championId: string, locale: Locale = 'en'): DraftStep {
  if (typeof championId !== 'string' || !championId) {
    throw new DraftError('invalid', championId ?? null, locale);
  }
  const step = nextAction(series, series.currentGame);
  if (!step) throw new DraftError('complete', championId, locale);
  const reason = unavailableReason(series, championId, series.currentGame);
  if (reason === 'fearless') throw new DraftError('fearless', championId, locale);
  if (reason === 'used') throw new DraftError('used', championId, locale);

  currentGame(series).actions.push({
    type: step.type,
    side: step.side,
    championId,
  });
  series.viewingGame = series.currentGame;
  return step;
}

export function undo(series: SeriesState): DraftAction | null {
  const game = currentGame(series);
  const removed = game.actions.pop() || null;
  if (removed && removed.type === 'pick') {
    delete game.roleOverrides[removed.side][removed.championId];
  }
  series.viewingGame = series.currentGame;
  return removed;
}

export function recomputeWins(series: SeriesState): [number, number] {
  series.wins = [0, 0];
  for (const g of series.games) {
    if (g.winner === 'blue') series.wins[g.blueTeam]++;
    if (g.winner === 'red') series.wins[g.redTeam]++;
  }
  return series.wins;
}

export function setWinner(series: SeriesState, side: 'blue' | 'red', gameIndex = series.viewingGame): void {
  const game = series.games[gameIndex];
  if (!game) return;
  game.winner = game.winner === side ? null : side;
  recomputeWins(series);
}

export function swapSides(series: SeriesState, locale: Locale = 'en'): GameState {
  const game = currentGame(series);
  if (game.actions.length > 0) {
    throw new DraftError('swapLocked', null, locale);
  }
  const prevBlue = game.blueTeam;
  game.blueTeam = game.redTeam;
  game.redTeam = prevBlue;
  series.viewingGame = series.currentGame;
  return game;
}

export function resetGame(series: SeriesState): void {
  const g = currentGame(series);
  series.games[series.currentGame] = emptyGame(g.number, g.blueTeam);
  series.viewingGame = series.currentGame;
  recomputeWins(series);
}

export function seriesDecided(series: SeriesState): boolean {
  return series.wins[0] >= series.gamesToWin || series.wins[1] >= series.gamesToWin;
}

export function advanceGame(series: SeriesState): boolean {
  if (!isGameComplete(series, series.currentGame)) return false;
  if (seriesDecided(series)) return false;
  if (series.games.length >= FORMATS[series.format]) return false;
  series.games.push(emptyGame(series.games.length + 1, currentGame(series).blueTeam));
  series.currentGame = series.games.length - 1;
  series.viewingGame = series.currentGame;
  return true;
}

export function setViewingGame(series: SeriesState, index: number): void {
  if (index >= 0 && index < series.games.length) {
    series.viewingGame = index;
  }
}

export function gameBreakdown(game: GameState): {
  blue: { picks: string[]; bans: string[] };
  red: { picks: string[]; bans: string[] };
} {
  const out = {
    blue: { picks: [] as string[], bans: [] as string[] },
    red: { picks: [] as string[], bans: [] as string[] },
  };
  for (const a of game.actions) {
    const bucket = a.side === 'B' ? out.blue : out.red;
    if (a.type === 'pick') bucket.picks.push(a.championId);
    else bucket.bans.push(a.championId);
  }
  return out;
}

/**
 * Smart role inference + flex detection for one side's picks in a game.
 * Respects manual overrides first, then solves maximum-matching assignment
 * so multi-role flex picks (e.g. Maokai, Poppy, Gragas) fill open lanes cleanly.
 */
export function resolveSideRoles(
  game: GameState,
  side: Side,
  rolesOf: Record<string, Role[]>,
): ResolvedPickRole[] {
  const picks = game.actions.filter((a) => a.type === 'pick' && a.side === side).map((a) => a.championId);
  const overrides = game.roleOverrides?.[side] || {};

  const assigned = new Map<string, Role>();
  const usedRoles = new Set<Role>();

  // 1. Honor explicit manual overrides first
  for (const cid of picks) {
    const forced = overrides[cid];
    if (forced && !usedRoles.has(forced)) {
      assigned.set(cid, forced);
      usedRoles.add(forced);
    }
  }

  // 2. Assign single-role picks next (most constrained first)
  const unassigned = picks.filter((cid) => !assigned.has(cid));
  const sortedByConstraint = [...unassigned].sort((a, b) => {
    const ra = (rolesOf[a] || []).filter((r) => !usedRoles.has(r)).length;
    const rb = (rolesOf[b] || []).filter((r) => !usedRoles.has(r)).length;
    return ra - rb;
  });

  // Backtracking matching to maximize valid role coverage across <= 5 picks
  const bestAssign = new Map<string, Role>();
  let bestCount = -1;

  function dfs(idx: number, current: Map<string, Role>, taken: Set<Role>, matched: number) {
    if (matched + (sortedByConstraint.length - idx) <= bestCount) return;
    if (idx === sortedByConstraint.length) {
      if (matched > bestCount) {
        bestCount = matched;
        bestAssign.clear();
        current.forEach((v, k) => bestAssign.set(k, v));
      }
      return;
    }
    const cid = sortedByConstraint[idx];
    const candidates = (rolesOf[cid] || []).filter((r) => !taken.has(r));
    for (const r of candidates) {
      taken.add(r);
      current.set(cid, r);
      dfs(idx + 1, current, taken, matched + 1);
      current.delete(cid);
      taken.delete(r);
    }
    // Also allow leaving unmatched if all candidate roles collide
    dfs(idx + 1, current, taken, matched);
  }

  dfs(0, new Map(), new Set(usedRoles), 0);
  bestAssign.forEach((role, cid) => {
    assigned.set(cid, role);
    usedRoles.add(role);
  });

  // Fallback for any pick whose natural roles were all taken
  const openRoles = ROLES.filter((r) => !usedRoles.has(r));
  for (const cid of picks) {
    if (!assigned.has(cid)) {
      const nextOpen = openRoles.shift() ?? null;
      if (nextOpen) {
        assigned.set(cid, nextOpen);
        usedRoles.add(nextOpen);
      }
    }
  }

  // Determine remaining open roles (plus own assigned role) to decide if a pick is still Flex
  const freeRoles = new Set<Role>(ROLES.filter((r) => !usedRoles.has(r)));

  return picks.map((cid) => {
    const possibleRoles = rolesOf[cid]?.length ? rolesOf[cid] : [];
    const role = assigned.get(cid) ?? null;
    const isManual = Boolean(overrides[cid]);
    const viableCount = possibleRoles.filter((r) => r === role || freeRoles.has(r)).length;
    // A pick is actively FLEX if it has >1 natural lane, isn't manually locked,
    // and at least one alternate natural lane is still open on the team.
    const isFlex = !isManual && possibleRoles.length > 1 && viableCount >= 2;
    return {
      championId: cid,
      role,
      isFlex,
      isManual,
      possibleRoles,
    };
  });
}

/**
 * Manually assign a picked champion to `targetRole`, swapping if another teammate
 * currently occupies `targetRole`. Passing `null` clears the manual override.
 */
export function setPickRole(
  series: SeriesState,
  side: Side,
  championId: string,
  targetRole: Role | null,
  rolesOf: Record<string, Role[]>,
  gameIndex = series.viewingGame,
): void {
  const game = series.games[gameIndex];
  if (!game) return;
  if (targetRole === null) {
    delete game.roleOverrides[side][championId];
    return;
  }
  const currentResolved = resolveSideRoles(game, side, rolesOf);
  const selfEntry = currentResolved.find((r) => r.championId === championId);
  const occupant = currentResolved.find((r) => r.championId !== championId && r.role === targetRole);

  game.roleOverrides[side][championId] = targetRole;
  if (occupant && selfEntry?.role) {
    game.roleOverrides[side][occupant.championId] = selfEntry.role;
  }
}

export function poolStats(series: SeriesState, totalChampions: number, gameIndex = series.viewingGame) {
  const fearless = fearlessPool(series, gameIndex);
  const availableAtStart = totalChampions - fearless.size;
  return {
    fearlessCount: fearless.size,
    totalChampions,
    availableAtStart,
    percentAvailable: totalChampions ? Math.round((availableAtStart / totalChampions) * 1000) / 10 : 100,
  };
}

/** Shrunk win rate with Bayesian prior m = 16 toward 50%. */
export function shrunkWinRate(stats?: ChampionStatsEntry): number {
  if (!stats || !stats.games) return 0.5;
  return (stats.wins + 8) / (stats.games + 16);
}

export function exportText(
  series: SeriesState,
  nameOf: (id: string) => string,
  locale: Locale = 'en',
): string {
  const T = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);
  const lines: string[] = [];
  lines.push(
    T('export.header', {
      blue: series.teams[0],
      red: series.teams[1],
      format: series.format,
      patchPart: series.patch ? T('export.patchPart', { patch: series.patch }) : '',
    }),
  );
  lines.push(
    T('export.score', {
      blue: series.teams[0],
      bw: series.wins[0],
      rw: series.wins[1],
      red: series.teams[1],
    }),
  );
  for (const game of series.games) {
    const b = gameBreakdown(game);
    const fmt = (ids: string[]) => ids.map(nameOf).join(', ') || '—';
    const gBlue = gameBlueName(series, game);
    const gRed = gameRedName(series, game);
    lines.push('');
    lines.push(
      T('export.game', { game: game.number }) +
        (game.winner ? T('export.winnerSuffix', { team: game.winner === 'blue' ? gBlue : gRed }) : ''),
    );
    lines.push(T('export.bans', { team: gBlue, list: fmt(b.blue.bans) }));
    lines.push(T('export.bans', { team: gRed, list: fmt(b.red.bans) }));
    lines.push(T('export.picks', { team: gBlue, list: fmt(b.blue.picks) }));
    lines.push(T('export.picks', { team: gRed, list: fmt(b.red.picks) }));
    const fearlessAfter = fearlessPool(series, game.number);
    if (fearlessAfter.size) {
      lines.push(
        T('export.fearless', {
          game: game.number,
          list: fmt(Array.from(fearlessAfter.keys())),
        }),
      );
    }
  }
  return lines.join('\n');
}

export function serializeSeries(series: SeriesState): SerializedSeries {
  return {
    version: 2,
    format: series.format,
    teams: [series.teams[0], series.teams[1]],
    teamIds: [series.teamIds[0], series.teamIds[1]],
    patch: series.patch,
    currentGame: series.currentGame,
    viewingGame: series.viewingGame,
    games: series.games.map((g) => ({
      number: g.number,
      winner: g.winner,
      blueTeam: g.blueTeam,
      redTeam: g.redTeam,
      actions: g.actions.map((a) => ({ ...a })),
      roleOverrides: {
        B: { ...g.roleOverrides.B },
        R: { ...g.roleOverrides.R },
      },
    })),
  };
}

export function restoreSeries(
  json: SerializedSeries | null | undefined,
  championStats: ChampionStatsMap,
  scouting?: ScoutingData | null,
): SeriesState | null {
  if (!json || !Array.isArray(json.games) || !json.games.length) return null;
  const teams = Array.isArray(json.teams) ? json.teams : ['Blue', 'Red'];
  const resolvedIds: [string | null, string | null] = json.teamIds
    ? [json.teamIds[0] ?? null, json.teamIds[1] ?? null]
    : [resolveTeamId(scouting ?? null, teams[0]), resolveTeamId(scouting ?? null, teams[1])];

  const series = createSeries({
    format: json.format,
    blueName: teams[0],
    redName: teams[1],
    blueTeamId: resolvedIds[0],
    redTeamId: resolvedIds[1],
    patch: json.patch || '',
    championStats,
  });

  series.games = json.games.map((g) => {
    const game = emptyGame(g.number, g.blueTeam);
    game.winner = g.winner ?? null;
    game.actions = (g.actions || []).map((a) => ({
      type: a.type,
      side: a.side,
      championId: a.championId,
    }));
    if (g.roleOverrides) {
      game.roleOverrides = {
        B: { ...(g.roleOverrides.B || {}) },
        R: { ...(g.roleOverrides.R || {}) },
      };
    }
    return game;
  });

  series.currentGame = Math.min(Math.max(json.currentGame || 0, 0), series.games.length - 1);
  series.viewingGame =
    json.viewingGame != null
      ? Math.min(Math.max(json.viewingGame, 0), series.games.length - 1)
      : series.currentGame;
  recomputeWins(series);
  return series;
}
