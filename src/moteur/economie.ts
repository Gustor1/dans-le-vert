// Euros d'un semestre, à partir des flux d'une journée type.
import { consommationDuJour, PERIODES, type ParPeriode } from './energie';
import { JOURS_PAR_TOUR } from './hypotheses';
import type { Appareil, Creneau, FluxPeriode, Periode, Saison } from './types';

export interface Prix { plein: number; creux: number; vente: number }

export const prixAchat = (prix: Prix, periode: Periode): number => (periode === 'nuit' ? prix.creux : prix.plein);

/** Maison de référence : sans panneaux ni batterie, appareils en heures creuses.
 *  Les surcroîts d'un événement (clim...) n'y sont pas : sinon consommer plus « rapporterait ». */
export const APPAREILS_REFERENCE: Record<Appareil, Creneau> = { machine: 'soir', ballon: 'soir', voiture: 'soir' };

const facture = (achats: ParPeriode, prix: Prix): number =>
  JOURS_PAR_TOUR * PERIODES.reduce((s, p) => s + achats[p] * prixAchat(prix, p), 0);

export function factureReference(saison: Saison, voiture: boolean, prix: Prix): number {
  return facture(consommationDuJour(saison, APPAREILS_REFERENCE, voiture), prix);
}

export function compterEuros(flux: FluxPeriode[], reference: number, prix: Prix): { gain: number; recetteVente: number; factureReseau: number } {
  const achats: ParPeriode = { matin: 0, midi: 0, soir: 0, nuit: 0 };
  let vendu = 0;
  for (const f of flux) {
    achats[f.periode] += f.reseauVersMaison;
    vendu += f.panneauxVersReseau;
  }
  const factureReseau = facture(achats, prix);
  const recetteVente = vendu * JOURS_PAR_TOUR * prix.vente;
  return { gain: reference - factureReseau + recetteVente, recetteVente, factureReseau };
}
