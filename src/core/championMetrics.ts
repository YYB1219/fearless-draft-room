import type { Champion, ChampionProMetrics, DamageType } from './types';

interface MetricSpec {
  frontline: number;
  engage: number;
  disengage: number;
  range: number;
  scaling: number;
  damageType: DamageType;
}

function damageWeights(type: DamageType): { ad: number; ap: number } {
  switch (type) {
    case 'ad':
      return { ad: 1.0, ap: 0.0 };
    case 'ap':
      return { ad: 0.0, ap: 1.0 };
    case 'hybrid':
      return { ad: 0.55, ap: 0.45 };
    case 'utility':
      return { ad: 0.15, ap: 0.25 };
  }
}

/**
 * Curated pro-play dimension table covering LCK/LEC/LPL/LTA meta champions
 * and distinct archetypes. Values are on a 0–10 scale reflecting competitive
 * 5v5 draft function (NOT Data Dragon newbie ratings).
 */
const PRO_OVERRIDES: Record<string, MetricSpec> = {
  // === TOP / TANKS / BRUISERS ===
  KSante: { frontline: 9.5, engage: 7.5, disengage: 8.0, range: 2.5, scaling: 7.5, damageType: 'ad' },
  Ornn: { frontline: 10.0, engage: 9.5, disengage: 6.5, range: 4.5, scaling: 9.0, damageType: 'hybrid' },
  Sion: { frontline: 9.5, engage: 8.5, disengage: 5.5, range: 3.0, scaling: 7.5, damageType: 'ad' },
  Malphite: { frontline: 9.0, engage: 10.0, disengage: 4.0, range: 3.5, scaling: 6.5, damageType: 'ap' },
  Gnar: { frontline: 7.5, engage: 8.5, disengage: 6.0, range: 6.5, scaling: 7.5, damageType: 'ad' },
  Rumble: { frontline: 4.5, engage: 7.5, disengage: 6.5, range: 7.5, scaling: 7.0, damageType: 'ap' },
  Renekton: { frontline: 7.0, engage: 6.5, disengage: 4.0, range: 2.0, scaling: 4.0, damageType: 'ad' },
  Aatrox: { frontline: 7.5, engage: 6.0, disengage: 4.5, range: 4.5, scaling: 6.5, damageType: 'ad' },
  Jax: { frontline: 7.0, engage: 6.5, disengage: 5.0, range: 2.0, scaling: 9.0, damageType: 'hybrid' },
  Camille: { frontline: 5.5, engage: 8.5, disengage: 4.5, range: 3.0, scaling: 8.5, damageType: 'ad' },
  Jayce: { frontline: 3.0, engage: 3.5, disengage: 5.5, range: 9.0, scaling: 6.0, damageType: 'ad' },
  Ambessa: { frontline: 6.5, engage: 8.0, disengage: 4.5, range: 3.5, scaling: 7.5, damageType: 'ad' },
  Kennen: { frontline: 3.5, engage: 9.0, disengage: 6.0, range: 6.5, scaling: 7.5, damageType: 'ap' },
  Gwen: { frontline: 5.5, engage: 4.0, disengage: 5.5, range: 3.0, scaling: 9.5, damageType: 'ap' },
  Fiora: { frontline: 5.0, engage: 3.5, disengage: 5.0, range: 2.0, scaling: 9.0, damageType: 'ad' },
  Gragas: { frontline: 7.5, engage: 8.0, disengage: 9.5, range: 5.5, scaling: 6.5, damageType: 'ap' },
  Poppy: { frontline: 8.5, engage: 6.5, disengage: 10.0, range: 3.0, scaling: 5.5, damageType: 'ad' },
  Shen: { frontline: 8.5, engage: 7.0, disengage: 8.0, range: 2.0, scaling: 6.0, damageType: 'hybrid' },
  Gangplank: { frontline: 3.5, engage: 4.0, disengage: 6.0, range: 7.5, scaling: 9.0, damageType: 'ad' },
  Darius: { frontline: 7.5, engage: 4.0, disengage: 4.5, range: 2.5, scaling: 5.5, damageType: 'ad' },
  Kayle: { frontline: 2.5, engage: 2.0, disengage: 7.0, range: 6.5, scaling: 10.0, damageType: 'ap' },
  Vladimir: { frontline: 5.5, engage: 5.0, disengage: 4.5, range: 5.0, scaling: 9.5, damageType: 'ap' },
  DrMundo: { frontline: 9.5, engage: 3.0, disengage: 4.0, range: 4.5, scaling: 8.5, damageType: 'hybrid' },
  Chogath: { frontline: 9.5, engage: 5.5, disengage: 6.5, range: 4.5, scaling: 8.0, damageType: 'ap' },
  Mordekaiser: { frontline: 7.5, engage: 5.0, disengage: 6.0, range: 3.5, scaling: 6.5, damageType: 'ap' },
  Olaf: { frontline: 7.0, engage: 6.0, disengage: 3.0, range: 3.5, scaling: 5.0, damageType: 'ad' },
  Sett: { frontline: 8.0, engage: 7.0, disengage: 6.5, range: 2.0, scaling: 5.5, damageType: 'ad' },
  Urgot: { frontline: 7.5, engage: 5.0, disengage: 5.5, range: 4.0, scaling: 7.5, damageType: 'ad' },
  Yorick: { frontline: 7.0, engage: 3.5, disengage: 5.0, range: 4.0, scaling: 7.0, damageType: 'ad' },
  Kled: { frontline: 7.0, engage: 9.0, disengage: 3.5, range: 2.5, scaling: 5.0, damageType: 'ad' },
  Volibear: { frontline: 8.0, engage: 7.0, disengage: 4.5, range: 2.5, scaling: 5.0, damageType: 'hybrid' },
  Udyr: { frontline: 8.5, engage: 6.0, disengage: 6.5, range: 3.5, scaling: 6.5, damageType: 'ap' },
  Zaahen: { frontline: 6.5, engage: 6.5, disengage: 5.0, range: 3.0, scaling: 7.5, damageType: 'ad' },

  // === JUNGLE ===
  Sejuani: { frontline: 9.5, engage: 9.5, disengage: 7.0, range: 4.0, scaling: 6.0, damageType: 'ap' },
  Skarner: { frontline: 9.5, engage: 9.0, disengage: 7.5, range: 4.0, scaling: 6.5, damageType: 'ad' },
  Maokai: { frontline: 8.5, engage: 9.0, disengage: 8.5, range: 6.5, scaling: 6.5, damageType: 'ap' },
  Vi: { frontline: 6.5, engage: 9.5, disengage: 4.5, range: 2.5, scaling: 5.5, damageType: 'ad' },
  XinZhao: { frontline: 7.0, engage: 7.5, disengage: 6.5, range: 3.0, scaling: 5.0, damageType: 'ad' },
  JarvanIV: { frontline: 7.0, engage: 9.0, disengage: 4.5, range: 3.5, scaling: 5.5, damageType: 'ad' },
  MonkeyKing: { frontline: 6.5, engage: 8.5, disengage: 5.0, range: 2.5, scaling: 6.5, damageType: 'ad' },
  LeeSin: { frontline: 5.5, engage: 7.5, disengage: 7.0, range: 3.5, scaling: 4.0, damageType: 'ad' },
  Viego: { frontline: 5.0, engage: 5.5, disengage: 4.5, range: 3.0, scaling: 7.5, damageType: 'ad' },
  Kindred: { frontline: 2.5, engage: 3.0, disengage: 8.5, range: 6.5, scaling: 8.5, damageType: 'ad' },
  Graves: { frontline: 4.5, engage: 3.0, disengage: 5.0, range: 5.5, scaling: 8.0, damageType: 'ad' },
  Nidalee: { frontline: 2.0, engage: 3.0, disengage: 4.5, range: 8.5, scaling: 4.5, damageType: 'ap' },
  Lillia: { frontline: 4.5, engage: 7.5, disengage: 6.5, range: 6.0, scaling: 8.0, damageType: 'ap' },
  Karthus: { frontline: 2.0, engage: 2.5, disengage: 4.0, range: 8.0, scaling: 9.0, damageType: 'ap' },
  Zyra: { frontline: 2.0, engage: 5.5, disengage: 8.5, range: 8.0, scaling: 6.5, damageType: 'ap' },
  Brand: { frontline: 2.0, engage: 4.0, disengage: 5.5, range: 7.5, scaling: 7.5, damageType: 'ap' },
  Ivern: { frontline: 4.0, engage: 5.0, disengage: 9.0, range: 6.0, scaling: 7.0, damageType: 'utility' },
  Nocturne: { frontline: 5.5, engage: 9.0, disengage: 3.5, range: 3.0, scaling: 5.5, damageType: 'ad' },
  Pantheon: { frontline: 5.5, engage: 7.5, disengage: 5.5, range: 4.0, scaling: 4.5, damageType: 'ad' },
  Zac: { frontline: 9.0, engage: 9.5, disengage: 6.5, range: 4.0, scaling: 7.0, damageType: 'ap' },
  Amumu: { frontline: 8.5, engage: 10.0, disengage: 6.0, range: 3.5, scaling: 6.5, damageType: 'ap' },
  Trundle: { frontline: 7.5, engage: 5.5, disengage: 7.5, range: 3.5, scaling: 6.0, damageType: 'ad' },
  Elise: { frontline: 3.0, engage: 6.0, disengage: 4.5, range: 5.0, scaling: 3.5, damageType: 'ap' },
  Hecarim: { frontline: 6.5, engage: 9.0, disengage: 4.0, range: 2.5, scaling: 6.5, damageType: 'ad' },
  RekSai: { frontline: 6.5, engage: 7.0, disengage: 4.5, range: 2.5, scaling: 4.5, damageType: 'ad' },
  Diana: { frontline: 5.5, engage: 8.5, disengage: 3.0, range: 4.5, scaling: 7.0, damageType: 'ap' },
  Fiddlesticks: { frontline: 3.5, engage: 9.0, disengage: 7.5, range: 6.0, scaling: 7.5, damageType: 'ap' },
  Belveth: { frontline: 4.5, engage: 5.5, disengage: 3.5, range: 2.5, scaling: 8.5, damageType: 'ad' },
  Naafiri: { frontline: 4.0, engage: 7.0, disengage: 3.0, range: 4.5, scaling: 6.0, damageType: 'ad' },
  Nunu: { frontline: 8.5, engage: 8.0, disengage: 6.0, range: 3.0, scaling: 5.0, damageType: 'ap' },

  // === MID ===
  Azir: { frontline: 3.0, engage: 7.5, disengage: 8.5, range: 8.5, scaling: 9.5, damageType: 'ap' },
  Orianna: { frontline: 2.5, engage: 7.5, disengage: 8.0, range: 8.5, scaling: 8.5, damageType: 'ap' },
  Taliyah: { frontline: 2.5, engage: 6.5, disengage: 9.0, range: 8.0, scaling: 7.5, damageType: 'ap' },
  Ahri: { frontline: 2.5, engage: 7.0, disengage: 6.5, range: 7.0, scaling: 6.5, damageType: 'ap' },
  Sylas: { frontline: 5.5, engage: 7.5, disengage: 4.5, range: 4.0, scaling: 7.5, damageType: 'ap' },
  Viktor: { frontline: 2.5, engage: 4.0, disengage: 7.5, range: 8.5, scaling: 9.5, damageType: 'ap' },
  Syndra: { frontline: 2.0, engage: 5.5, disengage: 7.5, range: 8.5, scaling: 8.5, damageType: 'ap' },
  Hwei: { frontline: 2.0, engage: 4.5, disengage: 8.0, range: 9.5, scaling: 8.0, damageType: 'ap' },
  Aurora: { frontline: 3.0, engage: 7.5, disengage: 6.5, range: 6.5, scaling: 7.5, damageType: 'ap' },
  Mel: { frontline: 2.0, engage: 4.5, disengage: 8.0, range: 9.0, scaling: 8.0, damageType: 'ap' },
  Galio: { frontline: 8.0, engage: 8.5, disengage: 8.5, range: 4.5, scaling: 6.5, damageType: 'ap' },
  Yone: { frontline: 5.0, engage: 8.5, disengage: 4.0, range: 3.5, scaling: 9.0, damageType: 'hybrid' },
  Yasuo: { frontline: 4.5, engage: 6.5, disengage: 6.5, range: 3.0, scaling: 8.5, damageType: 'ad' },
  Leblanc: { frontline: 2.0, engage: 6.0, disengage: 5.5, range: 6.5, scaling: 5.5, damageType: 'ap' },
  Akali: { frontline: 3.5, engage: 6.5, disengage: 4.5, range: 4.0, scaling: 7.0, damageType: 'ap' },
  Ryze: { frontline: 5.0, engage: 6.5, disengage: 6.0, range: 6.0, scaling: 9.0, damageType: 'ap' },
  Anivia: { frontline: 3.5, engage: 4.5, disengage: 9.5, range: 8.0, scaling: 8.5, damageType: 'ap' },
  Cassiopeia: { frontline: 4.0, engage: 5.0, disengage: 8.0, range: 6.5, scaling: 9.5, damageType: 'ap' },
  AurelionSol: { frontline: 3.0, engage: 6.5, disengage: 7.0, range: 8.5, scaling: 10.0, damageType: 'ap' },
  Lissandra: { frontline: 4.5, engage: 9.0, disengage: 8.0, range: 5.5, scaling: 6.5, damageType: 'ap' },
  TwistedFate: { frontline: 2.5, engage: 7.5, disengage: 6.0, range: 7.0, scaling: 6.5, damageType: 'ap' },
  Zoe: { frontline: 1.5, engage: 5.5, disengage: 5.5, range: 9.5, scaling: 6.5, damageType: 'ap' },
  Xerath: { frontline: 1.5, engage: 3.0, disengage: 5.5, range: 10.0, scaling: 8.0, damageType: 'ap' },
  Ziggs: { frontline: 1.5, engage: 3.0, disengage: 7.0, range: 10.0, scaling: 7.5, damageType: 'ap' },
  Veigar: { frontline: 2.0, engage: 5.5, disengage: 8.5, range: 7.5, scaling: 9.5, damageType: 'ap' },
  Vex: { frontline: 3.0, engage: 8.0, disengage: 8.0, range: 7.0, scaling: 6.5, damageType: 'ap' },
  Kassadin: { frontline: 3.5, engage: 5.0, disengage: 4.0, range: 4.0, scaling: 10.0, damageType: 'ap' },
  Neeko: { frontline: 3.5, engage: 9.0, disengage: 7.0, range: 7.0, scaling: 6.0, damageType: 'ap' },
  Annie: { frontline: 2.5, engage: 8.5, disengage: 6.5, range: 6.5, scaling: 6.5, damageType: 'ap' },
  Locke: { frontline: 3.0, engage: 6.5, disengage: 5.0, range: 6.0, scaling: 7.0, damageType: 'ap' },

  // === ADC / MARKSMEN ===
  Varus: { frontline: 1.5, engage: 7.0, disengage: 5.5, range: 9.0, scaling: 7.0, damageType: 'hybrid' },
  Corki: { frontline: 2.5, engage: 3.5, disengage: 5.5, range: 8.0, scaling: 8.0, damageType: 'ad' },
  Kaisa: { frontline: 2.0, engage: 5.5, disengage: 5.0, range: 6.5, scaling: 9.0, damageType: 'hybrid' },
  Ezreal: { frontline: 2.0, engage: 2.5, disengage: 6.5, range: 9.5, scaling: 7.5, damageType: 'ad' },
  Ashe: { frontline: 1.5, engage: 8.5, disengage: 7.0, range: 8.5, scaling: 7.0, damageType: 'ad' },
  Kalista: { frontline: 2.0, engage: 6.5, disengage: 7.5, range: 5.5, scaling: 4.5, damageType: 'ad' },
  Jinx: { frontline: 1.5, engage: 3.0, disengage: 5.5, range: 8.5, scaling: 9.5, damageType: 'ad' },
  Zeri: { frontline: 2.0, engage: 3.5, disengage: 6.5, range: 7.0, scaling: 9.5, damageType: 'ad' },
  Xayah: { frontline: 2.0, engage: 3.0, disengage: 9.0, range: 6.5, scaling: 8.5, damageType: 'ad' },
  Aphelios: { frontline: 1.5, engage: 4.5, disengage: 6.0, range: 8.0, scaling: 9.5, damageType: 'ad' },
  Smolder: { frontline: 1.5, engage: 2.5, disengage: 6.0, range: 8.5, scaling: 10.0, damageType: 'hybrid' },
  Caitlyn: { frontline: 1.5, engage: 3.0, disengage: 6.5, range: 9.5, scaling: 8.0, damageType: 'ad' },
  Jhin: { frontline: 1.5, engage: 6.5, disengage: 5.5, range: 9.0, scaling: 7.0, damageType: 'ad' },
  Lucian: { frontline: 2.0, engage: 4.0, disengage: 5.0, range: 5.5, scaling: 5.5, damageType: 'ad' },
  Draven: { frontline: 2.0, engage: 3.0, disengage: 4.5, range: 6.0, scaling: 5.0, damageType: 'ad' },
  MissFortune: { frontline: 1.5, engage: 4.5, disengage: 4.5, range: 8.0, scaling: 7.0, damageType: 'ad' },
  Sivir: { frontline: 1.5, engage: 6.5, disengage: 7.0, range: 6.5, scaling: 9.0, damageType: 'ad' },
  Tristana: { frontline: 2.0, engage: 4.5, disengage: 7.5, range: 8.0, scaling: 8.5, damageType: 'ad' },
  Senna: { frontline: 1.5, engage: 4.0, disengage: 7.5, range: 9.5, scaling: 9.0, damageType: 'ad' },
  KogMaw: { frontline: 1.5, engage: 2.0, disengage: 3.5, range: 8.5, scaling: 10.0, damageType: 'hybrid' },
  Twitch: { frontline: 1.0, engage: 4.0, disengage: 3.0, range: 8.5, scaling: 9.5, damageType: 'ad' },
  Vayne: { frontline: 2.0, engage: 2.5, disengage: 6.0, range: 5.5, scaling: 9.5, damageType: 'ad' },
  Yunara: { frontline: 1.5, engage: 3.5, disengage: 5.5, range: 8.0, scaling: 9.0, damageType: 'ad' },

  // === SUPPORT ===
  Rell: { frontline: 8.5, engage: 10.0, disengage: 6.5, range: 3.0, scaling: 6.0, damageType: 'utility' },
  Nautilus: { frontline: 8.0, engage: 9.5, disengage: 7.0, range: 4.5, scaling: 5.0, damageType: 'utility' },
  Leona: { frontline: 8.5, engage: 10.0, disengage: 5.5, range: 4.0, scaling: 5.0, damageType: 'utility' },
  Rakan: { frontline: 5.5, engage: 9.5, disengage: 8.0, range: 4.0, scaling: 6.5, damageType: 'utility' },
  Alistar: { frontline: 9.0, engage: 9.5, disengage: 8.5, range: 2.5, scaling: 6.0, damageType: 'utility' },
  Braum: { frontline: 8.5, engage: 6.0, disengage: 10.0, range: 4.0, scaling: 6.0, damageType: 'utility' },
  Thresh: { frontline: 6.0, engage: 8.0, disengage: 9.0, range: 5.5, scaling: 6.0, damageType: 'utility' },
  Renata: { frontline: 2.5, engage: 5.5, disengage: 10.0, range: 6.5, scaling: 8.0, damageType: 'utility' },
  Lulu: { frontline: 2.0, engage: 3.0, disengage: 9.5, range: 6.5, scaling: 8.0, damageType: 'utility' },
  Karma: { frontline: 2.5, engage: 5.0, disengage: 8.0, range: 8.5, scaling: 5.5, damageType: 'ap' },
  Milio: { frontline: 2.0, engage: 2.5, disengage: 10.0, range: 7.5, scaling: 8.5, damageType: 'utility' },
  Nami: { frontline: 2.0, engage: 6.0, disengage: 8.5, range: 7.0, scaling: 6.5, damageType: 'utility' },
  Janna: { frontline: 2.0, engage: 3.0, disengage: 10.0, range: 6.5, scaling: 7.5, damageType: 'utility' },
  Bard: { frontline: 4.5, engage: 8.5, disengage: 8.0, range: 6.0, scaling: 7.0, damageType: 'utility' },
  Blitzcrank: { frontline: 6.5, engage: 9.0, disengage: 5.0, range: 5.0, scaling: 4.5, damageType: 'utility' },
  TahmKench: { frontline: 9.0, engage: 6.5, disengage: 9.5, range: 4.0, scaling: 6.5, damageType: 'utility' },
  Taric: { frontline: 7.5, engage: 5.5, disengage: 10.0, range: 3.0, scaling: 8.5, damageType: 'utility' },
  Seraphine: { frontline: 2.0, engage: 7.0, disengage: 8.0, range: 8.5, scaling: 8.5, damageType: 'ap' },
  Soraka: { frontline: 1.5, engage: 2.0, disengage: 9.0, range: 7.0, scaling: 8.5, damageType: 'utility' },
  Sona: { frontline: 1.5, engage: 5.5, disengage: 8.0, range: 7.0, scaling: 9.0, damageType: 'utility' },
  Yuumi: { frontline: 1.0, engage: 3.5, disengage: 7.5, range: 6.5, scaling: 8.5, damageType: 'utility' },
  Pyke: { frontline: 2.5, engage: 8.0, disengage: 4.5, range: 4.5, scaling: 3.5, damageType: 'ad' },
  Morgana: { frontline: 2.5, engage: 6.0, disengage: 9.0, range: 7.5, scaling: 6.0, damageType: 'ap' },
  Lux: { frontline: 1.5, engage: 5.5, disengage: 6.5, range: 9.5, scaling: 7.0, damageType: 'ap' },
  Zilean: { frontline: 2.0, engage: 4.5, disengage: 9.5, range: 7.0, scaling: 8.5, damageType: 'utility' },
};

/**
 * Deterministic role + tag archetype fallback so ALL 173 champions
 * have realistic, pro-aligned 6-axis metrics without touching Data Dragon info.
 */
function inferArchetype(champ: Champion): MetricSpec {
  const primary = champ.roles[0] ?? 'Mid';
  const tags = champ.tags || [];
  const has = (tag: string) => tags.includes(tag);

  if (has('Tank')) {
    if (primary === 'Support') {
      return { frontline: 8.0, engage: 8.5, disengage: 7.5, range: 3.5, scaling: 5.5, damageType: 'utility' };
    }
    return {
      frontline: 8.8,
      engage: 7.8,
      disengage: 6.5,
      range: 3.5,
      scaling: 6.8,
      damageType: has('Mage') ? 'ap' : 'ad',
    };
  }

  if (has('Marksman')) {
    return {
      frontline: 1.8,
      engage: 3.5,
      disengage: 5.2,
      range: 7.8,
      scaling: 8.2,
      damageType: has('Mage') ? 'hybrid' : 'ad',
    };
  }

  if (primary === 'Support' || (has('Support') && !has('Mage'))) {
    return {
      frontline: 2.5,
      engage: 4.5,
      disengage: 8.5,
      range: 6.8,
      scaling: 7.0,
      damageType: has('Mage') ? 'ap' : 'utility',
    };
  }

  if (has('Mage')) {
    return {
      frontline: 2.5,
      engage: has('Assassin') ? 6.2 : 5.2,
      disengage: has('Support') ? 7.5 : 6.2,
      range: has('Assassin') ? 5.8 : 8.0,
      scaling: 7.6,
      damageType: 'ap',
    };
  }

  if (has('Assassin')) {
    return {
      frontline: 3.2,
      engage: 6.2,
      disengage: 3.8,
      range: 4.2,
      scaling: 5.8,
      damageType: has('Mage') ? 'ap' : 'ad',
    };
  }

  // Default Fighter / Skirmisher
  return {
    frontline: 6.2,
    engage: 6.0,
    disengage: 4.8,
    range: 3.2,
    scaling: 6.8,
    damageType: has('Mage') ? 'ap' : 'ad',
  };
}

export function getChampionProMetrics(champ: Champion | undefined): ChampionProMetrics | null {
  if (!champ) return null;
  const override = PRO_OVERRIDES[champ.id];
  const spec = override ?? inferArchetype(champ);
  return {
    ...spec,
    damageWeight: damageWeights(spec.damageType),
    calibrated: Boolean(override),
  };
}

export function calibratedOverrideCount(): number {
  return Object.keys(PRO_OVERRIDES).length;
}
