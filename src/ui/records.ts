// Ce que le joueur a déjà réussi, famille par famille, gardé sur son téléphone seulement.
import type { DefiId, FoyerId } from '../moteur';

const CLE = 'dans-le-vert:records:2';
export interface Record_ { score: number; defis: DefiId[] }
const DEFIS: readonly DefiId[] = ['argent', 'soleil', 'maison'];

function lireTout(): Record<string, Record_> {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    return x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, Record_> : {};
  } catch { return {}; }
}
export function lireRecord(foyer: FoyerId): Record_ | null {
  const r = lireTout()[foyer];
  return r && Number.isFinite(r.score) && Array.isArray(r.defis) ? { score: r.score, defis: DEFIS.filter((d) => r.defis.includes(d)) } : null;
}
/** Garde le meilleur score et tous les défis réussis un jour. Rend l'ancien record. */
export function noterRecord(foyer: FoyerId, score: number, reussis: DefiId[]): Record_ | null {
  const avant = lireRecord(foyer);
  const defis = DEFIS.filter((d) => reussis.includes(d) || avant?.defis.includes(d));
  try { localStorage.setItem(CLE, JSON.stringify({ ...lireTout(), [foyer]: { score: Math.max(score, avant?.score ?? -Infinity), defis } })); } catch { /* navigation privée */ }
  return avant;
}
