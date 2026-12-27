// Hypothèses de JEU : aucun chiffre réel ici (prix, coûts, production : voir ../donnees.ts).
// Chaque valeur est une simplification assumée, à citer dans « Comment c'est calculé ».
import type { Meteo, Saison, TypeEvenement } from './types';

/** Un tour = une journée type répétée toute la saison. Les saisons sont celles des heures creuses :
 *  été du 1er avril au 31 octobre, hiver du 1er novembre au 31 mars (CRE). */
export const JOURS: Record<Saison, number> = { ete: 214, hiver: 151 };

/** Dans une demi-heure, soleil et besoins ne tombent pas toujours ensemble : un nuage passe, la bouilloire démarre.
 *  Part du soleil disponible que la maison utilise vraiment en direct. */
export const SIMULTANEITE = 0.8;

/** Une saison mélange des jours clairs, moyens et sombres, un tiers chacun : part de la production moyenne. Sans ce mélange,
 *  un jour moyen ferait croire qu'on utilise presque tout son soleil et flatterait les petites batteries. Moyenne 1. */
export const CIELS: Record<Saison, readonly number[]> = { ete: [1.5, 1, 0.5], hiver: [1.9, 0.8, 0.3] };
/** Une batterie ne rattrape qu'une partie des décalages de quelques minutes. */
export const LISSAGE = 0.5;

/** Durée d'une tournée de machine (lave-linge, lave-vaisselle) et d'une recharge de voiture, en heures. */
export const DUREE_MACHINE = 2;
export const DUREE_VOITURE = 2;

/** Effet brut du temps de la saison sur la production, avant recalage (voir alea.ts : la moyenne vaut 1).
 *  Exagéré pour le jeu : d'une année à l'autre, une vraie saison varie plutôt de 5 à 10 %. */
export const EFFET_METEO: Record<Meteo, number> = { soleil: 1.18, nuages: 1, gris: 0.75 };
export const PROBA_METEO: Record<Saison, Record<Meteo, number>> = {
  ete: { soleil: 0.45, nuages: 0.35, gris: 0.2 },
  hiver: { soleil: 0.25, nuages: 0.35, gris: 0.4 },
};
/** Pas de temps gris pendant une canicule, pas de grand soleil pendant un hiver gris. */
export const METEO_EXCLUE: Partial<Record<TypeEvenement, Meteo>> = { canicule: 'gris', 'hiver-gris': 'soleil' };
/** Part des étés avec canicule et des hivers gris, mesurée sur des parties simulées (voir tests/moteur.test.ts).
 *  Sert à recaler les autres semestres pour que la production moyenne reste DONNEES.productionAnnuelle. */
export const FREQUENCE_EXTREME: Record<Saison, number> = { ete: 0.055, hiver: 0.053 };
/** Part des prévisions « sûres » ; le reste du temps, la météo est retirée au sort. Juste environ 3 fois sur 4. */
export const SURETE_PREVISION = { min: 0.45, max: 0.77 };

/** Installation de départ. */
export const DEPART = { puissance: 0.5, batterie: 1 };
/** 1 panneau dessiné = 0,5 kWc. */
export const KWC_PAR_PANNEAU = 0.5;
/** Taille d'un achat. */
export const PAS_PANNEAU = 1;
export const PAS_BATTERIE = 2;
/** Tours où le joueur règle sa maison lui-même. Entre deux, ses habitudes continuent et les années défilent.
 *  D'abord une nouveauté par tour : machine, chauffe-eau, batterie, achats. Le tour 10 est celui de la voiture. */
export const ARRETS: readonly number[] = [0, 1, 2, 3, 6, 10, 14, 22, 30];
/** Arrêts où l'on fait le point : à quel rythme, et où part l'argent. */
export const TOURS_POINT: readonly number[] = [14, 22, 30];
/** Les bases sont acquises : le jeu donne ses trois défis. */
export const TOUR_DEFIS = 6;
/** Premier arrêt où l'on peut investir. */
export const TOUR_INVESTIR = 3;
/** Un kit à brancher soi-même = 1 panneau. Un seul de plus que celui du départ : au-delà, on passe par un installateur. */
export const PAS_KIT = 0.5;
export const KITS_MAX = 1;
/** Place sur le toit et dans le garage. Au-delà de 6 kWc, il faudrait souvent changer l'arrivée électrique. */
export const PUISSANCE_MAX = 6;
export const BATTERIE_MAX = 15;
/** Un achat est refusé s'il fait passer le compte sous cette limite (€). */
export const LIMITE_DETTE = -6000;
/** La banque ne regarde pas les petites dépenses. */
export const PETITE_DEPENSE = 200;

/** Le matériel se remplace à partir d'un certain âge (tours) ; une visite d'entretien au plus tous les 3 ans. */
export const AGE_REMPLACEMENT = 10;
export const TOURS_ENTRE_VISITES = 6;

export const ANNEE_VOITURE = 6;

/** Les hausses surprises du prix (5 %, une ou deux fois par partie) ajoutent environ ceci par an. La hausse régulière est
 *  réduite d'autant : au total, DONNEES.haussePrix en moyenne. */
export const HAUSSE_SURPRISE = 0.003;

/** Usure de la batterie due à l'usage, en plus de l'usure calendaire (DONNEES.usureBatterie) :
 *  + 20 % si elle fait un cycle complet chaque jour. */
export const SURUSURE_USAGE = 0.2;
