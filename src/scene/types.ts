import type { Bilan, Meteo, Saison } from '../moteur/types';
export interface VueMaison { panneaux: number; batterie: number; pilotage: boolean; voiture: boolean }
export interface Lecture { fini: Promise<void>; passer(): void }
export interface Scene {
  reglerMaison(m: VueMaison, anime?: boolean): void;
  /** décor du matin, avant la journée */
  reglerMatin(saison: Saison, meteoPrevue: Meteo): void;
  /** joue les flux réels du bilan ; appelle surPeriode au début de chaque période */
  jouerJournee(b: Bilan, o?: { dureeMs?: number; surPeriode?: (p: Bilan['flux'][number]) => void }): Lecture;
  detruire(): void;
}
// à fournir par src/scene/index.ts : export function creerScene(hote: HTMLElement): Scene
