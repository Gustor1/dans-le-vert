// L'horloge du jeu : 48 demi-heures. Le pas 0 va de 0 h à 0 h 30.
import type { Heure, Periode, Plage } from './types';

export const NB_PAS = 48;
export const modulo = (i: number): number => ((i % NB_PAS) + NB_PAS) % NB_PAS;
export const pasDeLHeure = (h: Heure): number => modulo(Math.round(h * 2));
export const heureValide = (h: unknown): h is Heure => typeof h === 'number' && h >= 0 && h < 24 && Number.isInteger(h * 2);

export function dansPlage(h: Heure, p: Plage): boolean {
  return p.debut <= p.fin ? h >= p.debut && h < p.fin : h >= p.debut || h < p.fin;
}
export const dansPlages = (h: Heure, l: readonly Plage[]): boolean => l.some((p) => dansPlage(h, p));

/** Heures communes entre [debut, debut + duree[ et des plages, minuit compris. */
export function recouvrement(debut: Heure, duree: number, plages: readonly Plage[]): number {
  let n = 0;
  for (let i = 0; i < Math.round(duree * 2); i++) if (dansPlages(modulo(pasDeLHeure(debut) + i) / 2, plages)) n++;
  return n / 2;
}

export const periodeDuPas = (i: number): Periode => {
  const h = i / 2;
  return h < 6 || h >= 22 ? 'nuit' : h < 11 ? 'matin' : h < 17 ? 'midi' : 'soir';
};
/** La journée affichée commence à 6 h. */
export const PREMIER_PAS = 12;

/** « 13 h 30 », « minuit ». */
export function direHeure(h: Heure): string {
  const n = modulo(Math.round(h * 2));
  const min = n % 2 ? '\u00a030' : '';
  return n === 0 ? 'minuit' : `${Math.floor(n / 2)}\u00a0h${min}`;
}
