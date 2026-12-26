// Une partie = une famille + une graine + la liste des choix : le moteur étant pur, on la rejoue pour la retrouver.
import { FOYERS, NB_TOURS, jouer, nouvellePartie } from '../moteur';
import type { Choix, Etat, FoyerId } from '../moteur/types';

const CLE = 'dans-le-vert:partie:6';
/** Une partie finie, reprise à partir d'un de ses tours pour essayer autre chose. */
export interface Reprise { tour: number; score: number }
export interface Partie { foyer: FoyerId; graine: number; choix: Choix[]; reprise?: Reprise }

/** L'état obtenu en rejouant ces choix. Lève une erreur si l'un d'eux n'est plus jouable. */
export function rejouer(p: Partie): Etat {
  return p.choix.reduce((etat, c) => jouer(etat, c, { phrase: false }).etat, nouvellePartie(p.graine, p.foyer));
}

/** null si rien n'est enregistré, ou si la partie est abîmée ou d'une ancienne version. */
export function lirePartie(): { partie: Partie; etat: Etat } | null {
  try {
    const p = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partie | null;
    if (!p || !Number.isSafeInteger(p.graine) || !Object.hasOwn(FOYERS, p.foyer) || !Array.isArray(p.choix)) return null;
    if (p.choix.length === 0 || p.choix.length > NB_TOURS) return null;
    const r = p.reprise;
    const partie: Partie = { foyer: p.foyer, graine: p.graine, choix: p.choix, ...(r && Number.isInteger(r.tour) && Number.isFinite(r.score) ? { reprise: { tour: r.tour, score: r.score } } : {}) };
    return { partie, etat: rejouer(partie) };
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
