// Une partie = une graine + la liste des choix : le moteur étant pur, on la rejoue pour la retrouver.
import type { Choix } from '../moteur/types';

const CLE = 'dans-le-vert:partie:2';
export interface Partie { graine: number; choix: Choix[] }

export function lirePartie(): Partie | null {
  try {
    const p = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partie | null;
    return p && Number.isFinite(p.graine) && Array.isArray(p.choix) && p.choix.length > 0 ? p : null;
  } catch {
    return null;
  }
}
export function ecrirePartie(p: Partie): void {
  try { localStorage.setItem(CLE, JSON.stringify(p)); } catch { /* navigation privée : tant pis */ }
}
export function oublierPartie(): void {
  try { localStorage.removeItem(CLE); } catch { /* idem */ }
}
