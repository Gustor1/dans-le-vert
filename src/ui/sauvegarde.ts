// Une partie = une famille + une graine + la liste des choix : le moteur étant pur, on la rejoue pour la retrouver.
import { FOYERS, NB_TOURS, jouer, nouvellePartie } from '../moteur';
import type { Choix, Etat, FoyerId } from '../moteur/types';

const CLE = 'dans-le-vert:partie:5';
export interface Partie { foyer: FoyerId; graine: number; choix: Choix[] }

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
    const partie = { foyer: p.foyer, graine: p.graine, choix: p.choix };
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
