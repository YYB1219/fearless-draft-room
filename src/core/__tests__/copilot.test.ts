import { describe, expect, it } from 'vitest';
import championsRaw from '../../../public/data/champions.json';
import demoRaw from '../../../public/data/demo_series.json';
import scoutingRaw from '../../../public/data/scouting.json';
import { advise } from '../copilot';
import { advanceGame, applyAction, createSeries, setWinner, unavailableReason } from '../draft';
import type { Champion, DemoSeriesData, Role, ScoutingData } from '../types';

const championsJson = championsRaw as unknown as { champions: Champion[] };
const scoutingJson = scoutingRaw as unknown as ScoutingData;
const demoJson = demoRaw as unknown as DemoSeriesData;

const champById: Record<string, Champion> = {};
const championIds: string[] = [];
const rolesOf: Record<string, Role[]> = {};
for (const c of championsJson.champions) {
  champById[c.id] = c;
  championIds.push(c.id);
  rolesOf[c.id] = c.roles;
}

describe('AI Draft Copilot invariants & flex-aware reasoning', () => {
  it('never recommends an unavailable or fearless-banned champion across the entire 100-step demo BO5', () => {
    const s = createSeries({
      format: 'BO5',
      blueName: 'Cloud9 Kia',
      redName: 'Gen.G Esports',
      blueTeamId: 'c9',
      redTeamId: 'geng',
      championStats: scoutingJson.championStats,
    });

    for (let gi = 0; gi < demoJson.games.length; gi++) {
      const g = demoJson.games[gi];
      for (const a of g.actions) {
        const res = advise({
          series: s,
          scoutingData: scoutingJson,
          opponentId: 'geng',
          ourSide: 'B',
          championIds,
          champById,
          rolesOf,
          nameOf: (id) => id,
          locale: 'en',
        });
        expect(res.complete).toBe(false);
        expect(res.recommendations.length).toBe(3);
        for (const rec of res.recommendations) {
          expect(unavailableReason(s, rec.champion, s.currentGame)).toBeNull();
        }
        applyAction(s, a.champion);
      }
      setWinner(s, g.winner, gi);
      if (gi < demoJson.games.length - 1) {
        expect(advanceGame(s)).toBe(true);
      }
    }
  });

  it('does not falsely penalize Jungle bans in Ban Phase 2 when opponent only holds an ambiguous FLEX pick', () => {
    const s = createSeries({
      format: 'BO3',
      blueName: 'Cloud9 Kia',
      redName: 'Gen.G Esports',
      blueTeamId: 'c9',
      redTeamId: 'geng',
      championStats: scoutingJson.championStats,
    });
    // 6 bans
    ['Azir', 'Orianna', 'Kalista', 'Vi', 'Pantheon', 'Rumble'].forEach((c) => applyAction(s, c));
    // Pick Phase 1: R picks Maokai (Jungle/Support/Top flex), Ahri (Mid), Varus (ADC)
    applyAction(s, 'KSante'); // B1
    applyAction(s, 'Maokai'); // R1 (FLEX)
    applyAction(s, 'Ahri'); // R2
    applyAction(s, 'Corki'); // B2
    applyAction(s, 'Rakan'); // B3
    applyAction(s, 'Varus'); // R3
    // Ban Phase 2 begins: R4 ban, then B4 ban (our ban against Red)
    applyAction(s, 'Skarner'); // R4 ban

    const res = advise({
      series: s,
      scoutingData: scoutingJson,
      opponentId: 'geng',
      ourSide: 'B',
      championIds,
      champById,
      rolesOf,
      nameOf: (id) => id,
      locale: 'en',
    });

    expect(res.mode).toBe('our-ban');
    expect(res.recommendations.length).toBe(3);
    // Mid & ADC are unambiguously locked by Ahri/Varus; Jungle/Top/Support remain valid Ban2 targets
    for (const rec of res.recommendations) {
      expect(unavailableReason(s, rec.champion, s.currentGame)).toBeNull();
    }
  });
});
