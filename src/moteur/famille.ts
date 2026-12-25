// La famille : un moral de 0 à 100, que les heures des appareils font monter ou descendre.
// Tout ce fichier est une hypothèse de JEU, sans source : à citer dans « Comment c'est calculé ».
// Un point est réel, et ne doit pas être inversé : un chauffe-eau chauffé la nuit donne une douche chaude au réveil.
import type { Appareil, Creneau, Etat, Saison } from './types';

export const MORAL_DEPART = 70;
/** Sans rien de particulier, le moral revient vers cette valeur : on se remet d'un mauvais semestre. */
const MORAL_REPOS = 60;
const RETOUR = 0.15;
/** Points de moral par semestre, selon l'heure de chaque appareil. */
export const CONFORT: Record<Appareil, Record<Saison, Record<Creneau, number>>> = {
  machine: { ete: { matin: 1, midi: 2, soir: -12 }, hiver: { matin: 1, midi: 2, soir: -12 } },
  ballon: { ete: { matin: -4, midi: 0, soir: 2 }, hiver: { matin: -10, midi: -3, soir: 3 } },
  voiture: { ete: { matin: -8, midi: -4, soir: 2 }, hiver: { matin: -8, midi: -4, soir: 2 } },
};
/** À partir de là, le réglage gâche vraiment la vie : une famille à bout le refuse, le pilotage l'évite. */
const PENIBLE = -8;
export const CONFORT_EVENEMENT: Record<string, number> = {
  'canicule-clim': 4, 'canicule-ventilateur': -3, 'gris-film': 4, 'gris-rien': -5, 'prix-veilles': -2, 'panne-attendre': -3,
};
export const CONFORT_VERT = 10;

export type Humeur = 'forme' | 'bien' | 'fatigue' | 'bout';
export const SEUILS = { forme: 75, bien: 45, fatigue: 25 } as const;
export const humeur = (moral: number): Humeur =>
  moral >= SEUILS.forme ? 'forme' : moral >= SEUILS.bien ? 'bien' : moral >= SEUILS.fatigue ? 'fatigue' : 'bout';
/** Une famille en forme fait attention ; une famille fatiguée compense : écrans, plats au four, petit chauffage. */
export const CONSO_SOIR: Record<Humeur, number> = { forme: 0.95, bien: 1, fatigue: 1.15, bout: 1.35 };
export const facteurFamille = (moral: number): number => CONSO_SOIR[humeur(moral)];

export const confort = (a: Appareil, saison: Saison, c: Creneau): number => CONFORT[a][saison][c];
export const penible = (a: Appareil, saison: Saison, c: Creneau): boolean => confort(a, saison, c) <= PENIBLE;

const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];
export function confortAppareils(heures: Record<Appareil, Creneau>, saison: Saison, voiture: boolean): number {
  return APPAREILS.reduce((s, a) => s + (a === 'voiture' && !voiture ? 0 : confort(a, saison, heures[a])), 0);
}
export function moralSuivant(moral: number, effet: number): number {
  return Math.min(100, Math.max(0, moral + (MORAL_REPOS - moral) * RETOUR + effet));
}

/** Vrai si la famille, à bout, refuse cet appareil à cette heure. */
export const refuse = (moral: number, a: Appareil, saison: Saison, c: Creneau): boolean =>
  humeur(moral) === 'bout' && penible(a, saison, c);
const REPLI: Record<Appareil, Creneau> = { machine: 'midi', ballon: 'soir', voiture: 'soir' };
/** Remplace les heures refusées par la famille. */
export function accepter(etat: Pick<Etat, 'moral' | 'tour'>, heures: Record<Appareil, Creneau>): Record<Appareil, Creneau> {
  const saison: Saison = etat.tour % 2 === 0 ? 'ete' : 'hiver';
  const h = { ...heures };
  for (const a of APPAREILS) if (refuse(etat.moral, a, saison, h[a])) h[a] = REPLI[a];
  return h;
}
