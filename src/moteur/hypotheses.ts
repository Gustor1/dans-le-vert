// Hypothèses de JEU : aucun chiffre réel ici (prix, coûts, production : voir ../donnees.ts).
// Chaque valeur est une simplification assumée, à citer dans « Comment c'est calculé ».
import type { Meteo, Periode, Saison, TypeEvenement } from './types';

/** Un tour = une journée type répétée pendant un demi-an. */
export const JOURS_PAR_TOUR = 365 / 2;

/** Consommation de base (hors machine, ballon, voiture), kWh par jour. L'hiver compte plus d'éclairage,
 *  de cuisine et d'appoint. Avec la machine et le ballon, l'année tombe à moins de 5 % de DONNEES.consommationAnnuelle. */
export const BASE_PAR_JOUR: Record<Saison, number> = { ete: 5.5, hiver: 9 };
/** Répartition de cette base dans la journée. */
export const PART_BASE: Record<Periode, number> = { matin: 0.25, midi: 0.15, soir: 0.4, nuit: 0.2 };

/** Répartition de la production dans la journée. */
export const PART_SOLEIL: Record<Saison, Record<Periode, number>> = {
  ete: { matin: 0.22, midi: 0.58, soir: 0.2, nuit: 0 },
  hiver: { matin: 0.18, midi: 0.74, soir: 0.08, nuit: 0 },
};

/** Dans une période, soleil et besoins ne tombent pas toujours en même temps : part consommée en direct.
 *  Le matin, on se lève avant que le soleil soit haut ; le soir, on cuisine quand il se couche.
 *  Avec 0,85 partout, la batterie servirait moins l'été que l'hiver, à l'inverse de la réalité. */
export const SIMULTANEITE: Record<Periode, number> = { matin: 0.7, midi: 0.85, soir: 0.45, nuit: 0 };

/** Effet brut du temps sur la production, avant recalage (voir alea.ts : la moyenne de saison vaut 1). */
export const EFFET_METEO: Record<Meteo, number> = { soleil: 1.25, nuages: 1, gris: 0.65 };
export const PROBA_METEO: Record<Saison, Record<Meteo, number>> = {
  ete: { soleil: 0.45, nuages: 0.35, gris: 0.2 },
  hiver: { soleil: 0.25, nuages: 0.35, gris: 0.4 },
};
/** Pas de temps gris pendant une canicule, pas de grand soleil pendant un hiver gris. */
export const METEO_EXCLUE: Partial<Record<TypeEvenement, Meteo>> = { canicule: 'gris', 'hiver-gris': 'soleil' };
/** Part des étés avec canicule et des hivers gris, mesurée sur des parties simulées (voir tests/moteur.test.ts).
 *  Sert à recaler les autres semestres pour que la production moyenne reste DONNEES.productionAnnuelle. */
export const FREQUENCE_EXTREME: Record<Saison, number> = { ete: 0.095, hiver: 0.11 };
/** Part des prévisions « sûres » ; le reste du temps, la météo est retirée au sort. Juste environ 3 fois sur 4. */
export const SURETE_PREVISION = { min: 0.45, max: 0.77 };

/** Installation de départ. */
export const DEPART = { puissance: 0.5, batterie: 1 };
/** 1 panneau dessiné = 0,5 kWc. */
export const KWC_PAR_PANNEAU = 0.5;
/** Taille d'un achat. */
export const PAS_PANNEAU = 1;
export const PAS_BATTERIE = 2;
/** Place sur le toit et dans le garage. */
export const PUISSANCE_MAX = 9;
export const BATTERIE_MAX = 15;
/** Un achat est refusé s'il fait passer le compte sous cette limite (€). */
export const LIMITE_DETTE = -6000;

export const ANNEE_VOITURE = 6;

/** Usure de la batterie due à l'usage, en plus de l'usure calendaire (DONNEES.usureBatterie) :
 *  + 20 % si elle fait un cycle complet chaque jour. */
export const SURUSURE_USAGE = 0.2;
