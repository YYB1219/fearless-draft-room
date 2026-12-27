import { describe, expect, it } from 'vitest';
import championsRaw from '../../../public/data/champions.json';
import scoutingRaw from '../../../public/data/scouting.json';
import { calibratedOverrideCount, getChampionProMetrics } from '../championMetrics';
import { draftBalanceEstimate, dualPoolDepletion, teamComposition } from '../comp';
import { applyAction, createSeries } from '../draft';
import type { Champion, ScoutingData } from '../types';

const championsJson = championsRaw as unknown as { champions: Champion[] };
const scoutingJson = scoutingRaw as unknown as ScoutingData;

const champById: Record<string, Champion> = {};
for (const c of championsJson.champions) champById[c.id] = c;

describe('pro composition engine & dual-side pool depletion', () => {
  it('produces valid 0-10 6-axis metrics for ALL 173 champions in champions.json', () => {
    expect(championsJson.champions.length).toBe(173);
    expect(calibratedOverrideCount()).toBeGreaterThanOrEqual(100);

    for (const champ of championsJson.champions) {
      const m = getChampionProMetrics(champ);
      expect(m).not.toBeNull();
      for (const val of [m!.frontline, m!.engage, m!.disengage, m!.range, m!.scaling]) {
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThanOrEqual(10);
      }
      expect(m!.damageWeight.ad + m!.damageWeight.ap).toBeGreaterThan(0);
    }
  });

  it('flags structural defects (allAD, noFrontline) and penalizes balance estimate', () => {
    const allAdNoTank = teamComposition(champById, ['Jayce', 'Graves', 'Yasuo', 'Jinx', 'Pyke']);
    expect(allAdNoTank.warnings).toContain('allAD');
    expect(allAdNoTank.warnings).toContain('noFrontline');
    expect(allAdNoTank.damageMix).toBeLessThan(2);

    const balancedPro = teamComposition(champById, ['Ornn', 'Sejuani', 'Azir', 'Jinx', 'Rell']);
    expect(balancedPro.warnings).toEqual([]);
    expect(balancedPro.frontline).toBeGreaterThanOrEqual(9);
    expect(balancedPro.engage).toBeGreaterThanOrEqual(9);
    expect(balancedPro.damageMix).toBeGreaterThanOrEqual(7);

    const s = createSeries({
      format: 'BO3',
      blueName: 'Blue',
      redName: 'Red',
      championStats: scoutingJson.championStats,
    });
    // 6 bans
    ['Ahri', 'Corki', 'Vi', 'Kalista', 'Varus', 'Renata'].forEach((c) => applyAction(s, c));
    // Blue builds squishy all-AD; Red builds balanced Ornn/Sej/Azir/Jinx/Rell
    applyAction(s, 'Jayce'); // B
    applyAction(s, 'Ornn'); // R
    applyAction(s, 'Sejuani'); // R
    applyAction(s, 'Graves'); // B
    applyAction(s, 'Yasuo'); // B
    applyAction(s, 'Azir'); // R
    ['Lulu', 'Karma', 'Braum', 'Thresh'].forEach((c) => applyAction(s, c));
    applyAction(s, 'Jinx'); // R
    applyAction(s, 'Draven'); // B
    applyAction(s, 'Pyke'); // B
    applyAction(s, 'Rell'); // R

    const bal = draftBalanceEstimate(s, champById, scoutingJson);
    expect(bal.blueCompPenalty).toBeGreaterThan(0.08);
    expect(bal.redCompPenalty).toBe(0);
    expect(bal.red).toBeGreaterThan(bal.blue);
  });

  it('tracks dual-side comfort pool depletion for BOTH Blue and Red teams simultaneously', () => {
    const s = createSeries({
      format: 'BO5',
      blueName: 'Cloud9 Kia',
      redName: 'Gen.G Esports',
      blueTeamId: 'cloud9-kia',
      redTeamId: 'geng',
    });
    const dual = dualPoolDepletion(scoutingJson, s);
    expect(dual.blue.hasProfile).toBe(true);
    expect(dual.red.hasProfile).toBe(true);
    expect(dual.blue.roles.Mid.total).toBeGreaterThan(0);
    expect(dual.red.roles.Mid.total).toBeGreaterThan(0);
  });
});
