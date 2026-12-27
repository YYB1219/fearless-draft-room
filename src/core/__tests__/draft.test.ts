import { describe, expect, it } from 'vitest';
import championsRaw from '../../../public/data/champions.json';
import demoRaw from '../../../public/data/demo_series.json';
import scoutingRaw from '../../../public/data/scouting.json';
import {
  advanceGame,
  applyAction,
  blueTeamName,
  createSeries,
  fearlessPool,
  fearlessVaultByRole,
  redTeamName,
  resolveSideRoles,
  resolveTeamId,
  restoreSeries,
  serializeSeries,
  setPickRole,
  setViewingGame,
  setWinner,
  swapSides,
  undo,
} from '../draft';
import type { Champion, DemoSeriesData, Role, ScoutingData } from '../types';

const championsJson = championsRaw as unknown as { champions: Champion[] };
const scoutingJson = scoutingRaw as unknown as ScoutingData;
const demoJson = demoRaw as unknown as DemoSeriesData;

const champById: Record<string, Champion> = {};
const rolesOf: Record<string, Role[]> = {};
for (const c of championsJson.champions) {
  champById[c.id] = c;
  rolesOf[c.id] = c.roles;
}

describe('draft state machine & Fearless mechanics', () => {
  it('resolves team aliases cleanly (including legacy "Gen.G" -> "Gen.G Esports")', () => {
    expect(resolveTeamId(scoutingJson, 'Gen.G')).toBe('geng');
    expect(resolveTeamId(scoutingJson, 'Gen.G Esports')).toBe('geng');
    expect(resolveTeamId(scoutingJson, 'GEN')).toBe('geng');
    expect(resolveTeamId(scoutingJson, 'Cloud9 Kia')).toBe('cloud9-kia');
    expect(demoJson.meta.redName).toBe('Gen.G Esports');
  });

  it('enforces Fearless carry-over (picks locked, bans reset) and supports clickable history review', () => {
    const s = createSeries({
      format: 'BO5',
      blueName: 'Cloud9 Kia',
      redName: 'Gen.G Esports',
      blueTeamId: 'c9',
      redTeamId: 'geng',
    });

    for (const a of demoJson.games[0].actions) applyAction(s, a.champion);
    setWinner(s, 'blue', 0);
    expect(advanceGame(s)).toBe(true);
    expect(s.currentGame).toBe(1);
    expect(s.viewingGame).toBe(1);

    // Game 1 picks (10) are fearless-locked in Game 2; Game 1 bans (Azir) are legal again
    const g2Fearless = fearlessPool(s, 1);
    expect(g2Fearless.size).toBe(10);
    expect(g2Fearless.has('KSante')).toBe(true);
    expect(g2Fearless.has('Azir')).toBe(false);
    expect(() => applyAction(s, 'KSante')).toThrow();
    expect(() => applyAction(s, 'Azir')).not.toThrow();

    // Switching viewingGame back to G1 preserves currentGame and allows Vault inspection
    setViewingGame(s, 0);
    expect(s.viewingGame).toBe(0);
    expect(s.currentGame).toBe(1);
    expect(fearlessPool(s, 0).size).toBe(0);

    const g2Vault = fearlessVaultByRole(s, champById, 1);
    const totalInVault = Object.values(g2Vault).reduce((sum, arr) => sum + arr.length, 0);
    expect(totalInVault).toBe(10);
  });

  it('infers roles smartly for flex picks and swaps cleanly on manual override', () => {
    const s = createSeries({ format: 'BO3', blueName: 'Blue', redName: 'Red' });
    // 6 bans
    ['Azir', 'Orianna', 'Kalista', 'Vi', 'Pantheon', 'Rumble'].forEach((c) => applyAction(s, c));
    // B1: Maokai (Jungle/Support/Top), R1: XinZhao, R2: Ahri, B2: Sejuani (Jungle), B3: Corki (ADC/Mid)
    applyAction(s, 'Maokai'); // B
    applyAction(s, 'XinZhao'); // R
    applyAction(s, 'Ahri'); // R
    applyAction(s, 'Sejuani'); // B
    applyAction(s, 'Corki'); // B

    const resolved = resolveSideRoles(s.games[0], 'B', rolesOf);
    const maokai = resolved.find((r) => r.championId === 'Maokai')!;
    const sej = resolved.find((r) => r.championId === 'Sejuani')!;

    // Sejuani is Jungle-only -> Maokai must automatically slide out of Jungle (Support or Top) and remain FLEX
    expect(sej.role).toBe('Jungle');
    expect(maokai.role).not.toBe('Jungle');
    expect(maokai.isFlex).toBe(true);

    // Manually assigning Maokai to Top locks it and removes FLEX ambiguity
    setPickRole(s, 'B', 'Maokai', 'Top', rolesOf, 0);
    const afterLock = resolveSideRoles(s.games[0], 'B', rolesOf);
    const maokaiLocked = afterLock.find((r) => r.championId === 'Maokai')!;
    expect(maokaiLocked.role).toBe('Top');
    expect(maokaiLocked.isManual).toBe(true);
    expect(maokaiLocked.isFlex).toBe(false);

    // Manually assigning Maokai to Jungle swaps Sejuani into Top
    setPickRole(s, 'B', 'Maokai', 'Jungle', rolesOf, 0);
    const afterSwap = resolveSideRoles(s.games[0], 'B', rolesOf);
    expect(afterSwap.find((r) => r.championId === 'Maokai')?.role).toBe('Jungle');
    expect(afterSwap.find((r) => r.championId === 'Sejuani')?.role).toBe('Top');

    // Undo clears the last action cleanly
    const popped = undo(s);
    expect(popped?.championId).toBe('Corki');
  });

  it('swaps sides before first action, preserves team-based wins, and round-trips v2 serialization', () => {
    const s = createSeries({
      format: 'BO3',
      blueName: 'Cloud9 Kia',
      redName: 'Gen.G Esports',
      blueTeamId: 'c9',
      redTeamId: 'geng',
    });
    expect(blueTeamName(s)).toBe('Cloud9 Kia');
    swapSides(s);
    expect(blueTeamName(s)).toBe('Gen.G Esports');
    expect(redTeamName(s)).toBe('Cloud9 Kia');

    setWinner(s, 'blue', 0);
    expect(s.wins).toEqual([0, 1]); // credited to Gen.G (team index 1)

    const snap = serializeSeries(s);
    const restored = restoreSeries(snap, {}, scoutingJson)!;
    expect(restored.wins).toEqual([0, 1]);
    expect(blueTeamName(restored)).toBe('Gen.G Esports');
    expect(restored.teamIds).toEqual(['c9', 'geng']);
  });
});
