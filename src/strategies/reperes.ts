// Ce à quoi on compare le joueur : la bonne stratégie et cinq autres façons de jouer, dans la même partie.
import type { FoyerId } from '../moteur/index';
import { bonneStrategie } from './bonne';
import { comparerScenarios, type Scenario } from './scenarios';

export interface Reperes { bonne: number[]; scenarios: Scenario[] }
export const calculerReperes = (graine: number, foyer: FoyerId): Reperes => ({
  bonne: bonneStrategie(graine, foyer).comptes, scenarios: comparerScenarios(graine, foyer),
});
