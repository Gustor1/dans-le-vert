// Et si le joueur avait fait autrement ? La même famille, la même météo, d'autres façons de jouer.
import type { FoyerId } from '../moteur/index';
import { jouerPartie } from './partie';
import { STRATEGIES } from './politiques';

export interface Scenario { id: string; nom: string; final: number }
const NOMS: [id: string, nom: string][] = [
  ['horaires', 'Bons horaires, sans rien acheter'],
  ['kit', 'Bons horaires et un petit kit'],
  ['attentif', 'Petit kit, puis quelques panneaux'],
  ['tout', 'Tout acheter très vite'],
  ['enorme-batterie', 'Une énorme batterie'],
];

export function comparerScenarios(graine: number, foyer: FoyerId): Scenario[] {
  return NOMS.map(([id, nom]) => ({
    id, nom, final: jouerPartie(graine, STRATEGIES.find((s) => s.id === id)!.creer(graine), foyer).etat.compte,
  }));
}
