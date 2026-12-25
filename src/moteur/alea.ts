// Hasard déterministe : tout dépend de la graine et du tour, jamais des choix du joueur.
// Deux stratégies jouées avec la même graine vivent la même météo, sauf si leurs événements diffèrent.
import { HYPOTHESES } from '../evenements/index';
import { EFFET_METEO, FREQUENCE_EXTREME, METEO_EXCLUE, PROBA_METEO, SURETE_PREVISION } from './hypotheses';
import type { Meteo, Saison, TypeEvenement } from './types';

export function mulberry32(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un flux de hasard indépendant par tour et par usage. */
export function aleaDuTour(graine: number, tour: number, canal: 'meteo' | 'evenement'): () => number {
  const sel = Math.imul(tour + 1, 0x9e3779b1) ^ (canal === 'meteo' ? 0x51ed270b : 0x2545f491);
  const melange = mulberry32((Math.imul(graine | 0, 0x85ebca6b) ^ sel) >>> 0);
  return mulberry32(Math.floor(melange() * 4294967296));
}

const METEOS: readonly Meteo[] = ['soleil', 'nuages', 'gris'];

/** Probabilités du tour ; un événement météo exclut un temps qui le contredirait. */
export function probabilites(saison: Saison, evenement: TypeEvenement | null): Record<Meteo, number> {
  const exclue = evenement ? METEO_EXCLUE[evenement] : undefined;
  const p = { ...PROBA_METEO[saison] };
  if (!exclue) return p;
  p[exclue] = 0;
  const total = METEOS.reduce((s, m) => s + p[m], 0);
  for (const m of METEOS) p[m] /= total;
  return p;
}

function tirerMeteo(p: Record<Meteo, number>, x: number): Meteo {
  let reste = x;
  for (const m of METEOS) {
    reste -= p[m];
    if (reste < 0) return m;
  }
  return p.gris > 0 ? 'gris' : 'nuages';
}

const moyenne = (p: Record<Meteo, number>, f: (m: Meteo) => number): number => METEOS.reduce((s, m) => s + p[m] * f(m), 0);
const brut = (saison: Saison, m: Meteo): number => EFFET_METEO[m] / moyenne(PROBA_METEO[saison], (x) => EFFET_METEO[x]);

/** Semestres ordinaires : corrigés pour compenser les canicules et les hivers gris. */
function recalage(saison: Saison): number {
  const type: TypeEvenement = saison === 'ete' ? 'canicule' : 'hiver-gris';
  const effet = saison === 'ete' ? HYPOTHESES.productionCanicule : HYPOTHESES.productionGris;
  const extreme = effet * moyenne(probabilites(saison, type), (m) => brut(saison, m));
  const f = FREQUENCE_EXTREME[saison];
  return (1 - f * extreme) / (1 - f);
}
const RECALAGE: Record<Saison, number> = { ete: recalage('ete'), hiver: recalage('hiver') };

/** Facteur de production dû au temps, hors effet propre de l'événement. Vaut 1 en moyenne à long terme, événements compris. */
export function facteurMeteo(saison: Saison, meteo: Meteo, evenement: TypeEvenement | null): number {
  return brut(saison, meteo) * (evenement && METEO_EXCLUE[evenement] ? 1 : RECALAGE[saison]);
}

/**
 * La prévision suit les probabilités du tour. Avec la probabilité « sûreté » elle se réalise ;
 * sinon la météo est retirée au sort. La météo réelle garde ainsi les mêmes probabilités,
 * et `confiance` est la vraie probabilité que la prévision soit juste.
 */
export function meteoDuTour(graine: number, tour: number, saison: Saison, evenement: TypeEvenement | null): { prevue: Meteo; reelle: Meteo; confiance: number } {
  const alea = aleaDuTour(graine, tour, 'meteo');
  const p = probabilites(saison, evenement);
  const surete = SURETE_PREVISION.min + alea() * (SURETE_PREVISION.max - SURETE_PREVISION.min);
  const prevue = tirerMeteo(p, alea());
  const seRealise = alea() < surete;
  const autre = tirerMeteo(p, alea());
  return { prevue, reelle: seRealise ? prevue : autre, confiance: surete + (1 - surete) * p[prevue] };
}
