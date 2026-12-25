// Surface publique du moteur (contrat).
export * from './types';
export { NB_TOURS, saisonDuTour, anneeDuTour, nouvellePartie, choixParDefaut, jouer } from './partie';
export { offres } from './achats';
export { CONFORT_EVENEMENT, accepter, confort, confortAppareils, humeur, moralSuivant, penible, refuse, type Humeur } from './famille';
export { LIMITE_DETTE, PUISSANCE_MAX, BATTERIE_MAX } from './hypotheses';
