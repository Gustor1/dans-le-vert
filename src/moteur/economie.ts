// Euros d'une saison, à partir de la journée type.
import { DONNEES } from '../donnees';
import { consommationDuJour, pasCreux, type Journee } from './energie';
import { NB_PAS } from './horloge';
import { JOURS } from './hypotheses';
import type { Appareil, FoyerId, Heure, Saison } from './types';

export interface Prix { plein: number; creux: number; vente: number }

/** Les réglages d'avant le jeu : ce que la famille faisait sans panneaux, déjà en profitant des heures creuses la nuit. */
export const APPAREILS_REFERENCE: Record<FoyerId, Record<Appareil, Heure>> = {
  martin: { machine: 4, ballon: 2, voiture: 2 },
  weber: { machine: 5, ballon: 3, voiture: 3 },
  diallo: { machine: 5, ballon: 2, voiture: 14 },
};

/** Maison de référence : sans panneaux ni batterie, appareils en heures creuses.
 *  Les surcroîts d'un événement (clim...) n'y sont pas : sinon consommer plus « rapporterait ». */
export function factureReference(foyer: FoyerId, saison: Saison, voiture: boolean, prix: Prix): number {
  const c = consommationDuJour(foyer, saison, APPAREILS_REFERENCE[foyer], voiture);
  const creux = pasCreux(foyer, saison);
  let s = 0;
  for (let i = 0; i < NB_PAS; i++) s += c[i]! * (creux[i] ? prix.creux : prix.plein);
  return s * JOURS[saison];
}

/** Vendre son surplus a un prix fixe : des frais de gestion ajoutés à l'abonnement, même si on vend très peu. */
export const fraisVente = (saison: Saison): number => (DONNEES.fraisVente.valeur * JOURS[saison]) / 365;

export function compterEuros(j: Journee, saison: Saison, reference: number, prix: Prix): { gain: number; recetteVente: number; factureReseau: number } {
  const factureReseau = (j.achatPlein * prix.plein + j.achatCreux * prix.creux) * JOURS[saison];
  const recetteVente = j.vendu * JOURS[saison] * prix.vente;
  return { gain: reference - factureReseau + recetteVente - fraisVente(saison), recetteVente, factureReseau };
}
