// Contrat partagé entre le moteur, la scène et l'interface. Aucune dépendance à l'affichage.
export type Saison = 'ete' | 'hiver';
export type Meteo = 'soleil' | 'nuages' | 'gris';
/** Heure de départ d'un appareil, sur une vraie horloge : 0 à 23,5, par demi-heure (13.5 = 13 h 30). */
export type Heure = number;
/** De `debut` à `fin`, en heures. Passe minuit si fin < debut (22 → 6). fin peut valoir 24. */
export interface Plage { debut: Heure; fin: Heure }
export type FoyerId = 'martin' | 'weber' | 'diallo';
/** Résumé de la journée pour l'affichage : matin 6-11 h, midi 11-17 h, soir 17-22 h, nuit 22-6 h.
 *  Le calcul, lui, se fait par demi-heure. Ces périodes ne disent PAS si l'heure est creuse : voir `achatCreux`. */
export type Periode = 'matin' | 'midi' | 'soir' | 'nuit';
export type Appareil = 'machine' | 'ballon' | 'voiture';
/**
 * garder  : le surplus charge la batterie, qui sert d'abord aux heures chères (soir, puis matin) ; la nuit n'a que le reste.
 * vendre  : le surplus part au réseau, la batterie ne travaille pas.
 */
export type ModeBatterie = 'garder' | 'vendre';
export type Achat = 'kit' | 'panneau' | 'batterie' | 'pilotage';
export type TypeEvenement = 'canicule' | 'hiver-gris' | 'hausse-prix' | 'panne' | 'batterie-vieillit';

export interface OptionEvenement { id: string; titre: string; detail: string; cout: number }
export interface Evenement { type: TypeEvenement; titre: string; texte: string; options: OptionEvenement[] }

export interface Choix {
  appareils: Record<Appareil, Heure>;
  batterie: ModeBatterie;
  achat: Achat | null;
  /** id de l'option choisie si l'état contient un événement, sinon null */
  evenement: string | null;
}

/** kWh sur une période d'UNE journée type. */
export interface FluxPeriode {
  periode: Periode;
  production: number;
  consommation: number;
  panneauxVersMaison: number;
  panneauxVersBatterie: number;
  panneauxVersReseau: number;
  batterieVersMaison: number;
  reseauVersMaison: number;
  /** part de reseauVersMaison achetée en heures creuses */
  achatCreux: number;
  /** pertes de la batterie, comptées à la charge */
  pertes: number;
  /** contenu de la batterie à la fin de la période */
  stock: number;
}

/** kWh d'une journée type. Toujours : produite + achetee = consommee + vendue + pertes. */
export interface TotauxEnergie {
  produite: number;
  consommee: number;
  /** énergie solaire consommée directement ou via la batterie */
  solaireUtilisee: number;
  /** énergie entrée en batterie (avant pertes) */
  stockee: number;
  vendue: number;
  achetee: number;
  pertes: number;
}

export interface Bilan {
  tour: number;      // 0 à 39
  annee: number;     // 1 à 20
  saison: Saison;
  foyer: FoyerId;
  meteoPrevue: Meteo;
  meteo: Meteo;      // météo réelle
  choix: Choix;
  flux: FluxPeriode[];       // 4 périodes, dans l'ordre
  jour: TotauxEnergie;       // journée type
  semestre: TotauxEnergie;   // jour × nombre de jours de la saison (été 214, hiver 151)
  /** heures réelles des appareils : celles du joueur, ou celles du pilotage */
  heures: Record<Appareil, Heure>;
  douches: Douche[];
  /** € de la saison : facture évitée par rapport à la même maison sans panneaux, plus la vente. Peut être négatif. */
  gain: number;
  /** € de surplus vendu, avant frais */
  recetteVente: number;
  /** € de frais fixes pour pouvoir vendre son surplus ; déjà retirés du gain */
  fraisVente: number;
  /** € de courant acheté, hors abonnement */
  factureReseau: number;
  /** € d'abonnement du semestre : le même avec ou sans panneaux, donc absent du gain */
  abonnement: number;
  /** € de courant qu'aurait payé la même maison sans panneaux, hors abonnement */
  factureSansPanneaux: number;
  /** € dépensés ce tour : achat + événement (positif) */
  depense: number;
  compteAvant: number;
  compteApres: number;
  /** vrai au premier tour qui finit avec un compte >= 0 */
  passageAuVert: boolean;
  /** moral de la famille, 0 à 100 */
  moralAvant: number;
  moralApres: number;
  /** UNE phrase, en français, tirée des choix du joueur */
  phrase: string;
}

/** Une douche ou un bain de la journée type. */
export interface Douche { qui: string; heure: Heure; bain: boolean; eau: 'chaude' | 'tiede' | 'froide' }

export interface Etat {
  graine: number;
  foyer: FoyerId;
  tour: number;      // prochain tour à jouer ; 40 = partie finie
  compte: number;    // €
  puissance: number; // kWc installés
  /** nombre de panneaux dessinés (1 panneau = 0,5 kWc) */
  panneaux: number;
  /** capacité utile actuelle, vieillissement compris (kWh) */
  batterie: number;
  /** capacité neuve installée (kWh) */
  batterieNeuve: number;
  pilotage: boolean;
  voiture: boolean;
  /** moral de la famille, 0 à 100 */
  moral: number;
  prixPlein: number;  // €/kWh
  prixCreux: number;
  prixVente: number;
  prevision: { meteo: Meteo; confiance: number }; // confiance 0..1
  evenement: Evenement | null;
  anneeVert: number | null;
  historique: Bilan[];
  /** état interne du moteur, à ne pas lire dans l'affichage */
  interne: Record<string, number>;
}

export interface OffreAchat { achat: Achat; titre: string; detail: string; cout: number; possible: boolean; raison: string | null }
