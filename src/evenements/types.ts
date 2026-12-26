/** Effet d'une option d'événement. Neutre : voir EFFET_NEUTRE. */
export interface EffetEvenement {
  /** Multiplie la production solaire, CETTE saison seulement. */
  facteurProduction: number;
  /**
   * Multiplie la consommation du soir de la vraie maison, CETTE saison seulement.
   * Ne pas l'appliquer à la maison de référence sans panneaux : sinon consommer plus « rapporterait ».
   */
  facteurConsoSoir: number;
  /** Hausse relative et DURABLE du prix d'achat (0,05 = +5 %), pour prixPlein, prixCreux et la référence. */
  hausseprix: number;
  /** Multiplie la capacité utile de la batterie, de façon DURABLE (sans effet si elle est remplacée). */
  facteurBatterie: number;
  /** Batterie remise à neuf : capacité utile = capacité neuve, âge = 0. */
  batterieRemplacee: boolean;
  /** Onduleur remis à neuf. */
  onduleurNeuf: boolean;
  /** kWc de panneaux ajoutés (ou perdus) pour de bon, et kWh de batterie ajoutés. */
  puissance: number;
  /** Multiplie la production, de façon DURABLE : un arbre qu'on ne taille pas. */
  ombre: number;
  batterieAjoutee: number;
  /** Changements DURABLES de ta maison seulement (voir CHANGEMENTS dans moteur/foyers.ts). La maison témoin ne les a pas. */
  /** Ce geste-là s'arrête : le vieux chauffe-eau économe part à la benne. */
  retirer: string | null;
  gestes: readonly string[];
  /** € à payer ce tour (positif), à ajouter à Bilan.depense. */
  cout: number;
}

export const EFFET_NEUTRE: Readonly<EffetEvenement> = {
  facteurProduction: 1, facteurConsoSoir: 1, hausseprix: 0, facteurBatterie: 1, batterieRemplacee: false,
  onduleurNeuf: false, puissance: 0, ombre: 1, batterieAjoutee: 0, retirer: null, gestes: [], cout: 0,
};
