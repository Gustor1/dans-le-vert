/** Effet d'une option d'événement. Neutre : 1, 1, 0, 1, false, 0. */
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
  /** € à payer ce tour (positif), à ajouter à Bilan.depense. */
  cout: number;
}

export const EFFET_NEUTRE: Readonly<EffetEvenement> = {
  facteurProduction: 1, facteurConsoSoir: 1, hausseprix: 0, facteurBatterie: 1, batterieRemplacee: false, cout: 0,
};
