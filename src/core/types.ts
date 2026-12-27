export type Locale = 'en' | 'zh';
export type Role = 'Top' | 'Jungle' | 'Mid' | 'ADC' | 'Support';
export type RoleFilter = 'All' | Role;
export type Side = 'B' | 'R';
export type WinnerSide = 'blue' | 'red' | null;
export type ActionType = 'ban' | 'pick';
export type SeriesFormat = 'BO1' | 'BO3' | 'BO5';
export type DraftPhaseKey = 'ban1' | 'pick1' | 'ban2' | 'pick2';
export type DamageType = 'ad' | 'ap' | 'hybrid' | 'utility';

export interface Champion {
  id: string;
  key: number;
  name: string;
  nameZh?: string;
  title?: string;
  tags: string[];
  info?: {
    attack: number;
    defense: number;
    magic: number;
  };
  roles: Role[];
  icon: string;
}

export interface ChampionStatsEntry {
  games: number;
  wins: number;
}

export type ChampionStatsMap = Record<string, ChampionStatsEntry>;

export interface DraftStep {
  type: ActionType;
  side: Side;
  phase: DraftPhaseKey;
  slotIndex: number; // 0..4 within that side's bans or picks
  label: string; // e.g., B1, R1, P1
}

export interface DraftAction {
  type: ActionType;
  side: Side;
  championId: string;
}

export interface GameState {
  number: number;
  actions: DraftAction[];
  winner: WinnerSide;
  blueTeam: 0 | 1;
  redTeam: 0 | 1;
  roleOverrides: {
    B: Record<string, Role>;
    R: Record<string, Role>;
  };
}

export interface SeriesState {
  format: SeriesFormat;
  gamesToWin: number;
  teams: [string, string];
  teamIds: [string | null, string | null];
  patch: string;
  championStats: ChampionStatsMap;
  games: GameState[];
  currentGame: number;
  viewingGame: number;
  wins: [number, number];
}

export interface SerializedSeries {
  version?: number;
  format: SeriesFormat;
  teams: [string, string];
  teamIds?: [string | null, string | null];
  patch: string;
  currentGame: number;
  viewingGame?: number;
  games: Array<{
    number: number;
    winner: WinnerSide;
    blueTeam: 0 | 1;
    redTeam: 0 | 1;
    actions: DraftAction[];
    roleOverrides?: {
      B: Record<string, Role>;
      R: Record<string, Role>;
    };
  }>;
}

export interface ResolvedPickRole {
  championId: string;
  role: Role | null;
  isFlex: boolean;
  isManual: boolean;
  possibleRoles: Role[];
}

export interface FearlessVaultEntry {
  championId: string;
  gameNumber: number;
  primaryRole: Role;
  roles: Role[];
}

export interface TeamInfo {
  id: string;
  name: string;
  tag: string;
  players?: Partial<Record<Role, string>>;
}

export interface ChampionTendency {
  pickedGames: number;
  pickedWins: number;
  unpickedGames: number;
  unpickedWins: number;
  bannedAgainstGames: number;
  bannedAgainstWins: number;
}

export interface SideSplitRaw {
  games: number;
  wins: number;
  firstPicks?: Record<string, number>;
  bannedAgainst?: Record<string, number>;
}

export interface TeamProfile {
  games: number;
  wins: number;
  firstPicks?: Record<string, number>;
  bannedAgainst?: Record<string, number>;
  rolePools?: Partial<
    Record<
      Role,
      {
        distinct: number;
        champions: Record<string, ChampionStatsEntry>;
      }
    >
  >;
  tendencies?: Record<string, ChampionTendency>;
  fearlessShift?: {
    seriesCount: number;
    byGame: Array<{
      gameNumber: number;
      topPicks: Record<string, number>;
      removedAvg: number;
      poolRemovedAvg: number;
      seriesN: number;
    }>;
  };
  lateSeries?: {
    longSeries: number;
    avgTop5GoneByG4: number;
    avgTop5GoneByG5?: number;
    top5: string[];
    dryRoles: Role[];
  };
  sideSplits?: {
    blue?: SideSplitRaw;
    red?: SideSplitRaw;
  };
}

export interface ScoutingData {
  meta?: {
    kind?: string;
    label?: string;
    source?: string;
    note?: string;
    seriesProcessed?: number;
    gamesProcessed?: number;
  };
  teams: TeamInfo[];
  profiles: Record<string, TeamProfile>;
  championStats: ChampionStatsMap;
  totalChampions?: number;
}

export interface DemoSeriesData {
  format: SeriesFormat;
  patch: string;
  meta: {
    blueName: string;
    redName: string;
    kind: string;
    label: string;
  };
  games: Array<{
    winner: 'blue' | 'red';
    actions: Array<{
      champion: string;
      side: Side;
      type: ActionType;
    }>;
  }>;
}

export interface ChampionProMetrics {
  frontline: number;
  engage: number;
  disengage: number;
  range: number;
  scaling: number;
  damageType: DamageType;
  damageWeight: {
    ad: number;
    ap: number;
  };
  calibrated: boolean;
}

export type CompDimensionKey =
  | 'frontline'
  | 'engage'
  | 'disengage'
  | 'range'
  | 'scaling'
  | 'damageMix';

export interface CompContributor {
  championId: string;
  value: number;
  note?: string;
}

export type StructuralWarningCode =
  | 'allAD'
  | 'allAP'
  | 'noFrontline'
  | 'noEngage'
  | 'lowScaling';

export interface TeamCompAnalysis {
  picks: number;
  frontline: number;
  engage: number;
  disengage: number;
  range: number;
  scaling: number;
  damageMix: number;
  adShare: number;
  apShare: number;
  breakdown: Record<CompDimensionKey, CompContributor[]>;
  warnings: StructuralWarningCode[];
}

export interface BalanceBreakdown {
  blue: number;
  red: number;
  champDiff: number;
  blueCompPenalty: number;
  redCompPenalty: number;
  sideEdge: number;
  blueWarnings: StructuralWarningCode[];
  redWarnings: StructuralWarningCode[];
}

export interface DepletionChampStatus {
  champion: string;
  games: number;
  wins: number;
  available: boolean;
  reason: 'fearless' | 'picked' | 'banned' | null;
}

export interface RoleDepletion {
  champions: DepletionChampStatus[];
  total: number;
  remaining: number;
  alert: boolean;
}

export interface SideDepletion {
  teamId: string | null;
  teamName: string;
  hasProfile: boolean;
  roles: Record<Role, RoleDepletion>;
}

export interface DualDepletionResult {
  blue: SideDepletion;
  red: SideDepletion;
}

export type CopilotMode = 'our-pick' | 'our-ban' | 'watch-pick' | 'watch-ban' | 'complete';

export interface CopilotRecommendation {
  champion: string;
  kind: 'pick' | 'ban' | 'watch';
  reason: string;
  compTag?: string;
}

export interface CopilotAdvice {
  complete: boolean;
  mode: CopilotMode;
  game: number;
  headline: string;
  recommendations: CopilotRecommendation[];
  warnings: string[];
}

export interface ScoutingInsightCard {
  type: 'ban-target' | 'first-pick' | 'wasted-ban' | 'shallow-pool' | 'fearless-depth' | 'pool-exhaustion';
  title: string;
  body: string;
  n: number;
  championId?: string;
}

export interface BriefBanTarget {
  champion: string;
  pickedGames: number;
  pickedWins: number;
  wrWith: number;
  unpickedGames: number;
  wrWithout: number;
  diff: number;
  bannedAgainstGames: number;
  n: number;
}

export interface BriefSideSplit {
  blue: { games: number; wins: number; winRate: number };
  red: { games: number; wins: number; winRate: number };
  gap: number;
  wrMaterial: boolean;
  fpMaterial: boolean;
  blueTopFp: { champion: string; count: number } | null;
  redTopFp: { champion: string; count: number } | null;
  n: number;
}

export interface BriefData {
  teamId: string;
  teamName: string;
  tag: string;
  datasetKind: string | null;
  overview: {
    games: number;
    wins: number;
    winRate: number;
    topFirstPicks: Array<{ champion: string; count: number; share: number; n: number }>;
    topBannedAgainst: Array<{ champion: string; count: number; share: number; n: number }>;
    n: number;
  };
  sideSplit: BriefSideSplit | null;
  banTargets: BriefBanTarget[];
  firstPick: {
    rows: Array<{ champion: string; count: number; share: number; n: number }>;
    priority: {
      champion: string;
      count: number;
      teamShare: number;
      globalShare: number;
      ratio: number;
      n: number;
    } | null;
  };
  lateRisk: {
    longSeries: number;
    avgTop5GoneByG4: number;
    top5: string[];
    dryRoles: Role[];
    seriesCount: number;
    g3RemovedAvg: number | null;
    g3PoolRemovedAvg: number | null;
    g5PoolRemovedAvg: number | null;
    shallowRoles: Array<{
      role: Role;
      total: number;
      top2Share: number;
      champions: [string, string];
      n: number;
    }>;
    thinnestRoles: Array<{ role: Role; distinct: number }>;
  };
  seriesPlan: Array<{
    game: number;
    title: string;
    points: string[];
  }>;
}

export type LLMPresetKey = 'openai' | 'openrouter' | 'gemini' | 'bailian' | 'custom';
export type LLMStorageMode = 'session' | 'local';

export interface LLMConfig {
  preset: LLMPresetKey;
  baseUrl: string;
  apiKey: string;
  model: string;
  storage: LLMStorageMode;
}
