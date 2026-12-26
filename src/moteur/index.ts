// Surface publique du moteur (contrat).
export * from './types';
export { NB_TOURS, saisonDuTour, anneeDuTour, nouvellePartie, choixParDefaut, jouer } from './partie';
export { ACHATS, achatRefuse, coutAchat, offres, preparer, rendementToit } from './achats';
export { coutsAppareil, rentabilite, type Rentabilite } from './rentabilite';
export {
  CONFORT_EVENEMENT, accepter, bruit, confort, confortAppareils, empechement, humeur, moralSuivant, penible, voitureLa,
  type Bruit, type Humeur,
} from './famille';
export { faireLePoint, type Correction, type Point } from './conseil';
export { defis, type Defi, type DefiId } from './defis';
export { douchesDuJour } from './eau';
export { FOYERS, LISTE_FOYERS, aVecu, foyerDe, soucheDe, type Foyer } from './foyers';
export { appareilDuFoyer, productionDuJour } from './energie';
export { SOLEIL } from './soleil';
export { direHeure, dansPlages, recouvrement } from './horloge';
export { LIMITE_DETTE, PUISSANCE_MAX, BATTERIE_MAX, JOURS, ARRETS, TOURS_POINT, TOUR_DEFIS, TOUR_INVESTIR } from './hypotheses';
export { ANS_ATELIER, BATTERIES, HAUSSES, TOITS, prixMoyen, simulerProjet, type Projet, type ResultatAtelier, type Toit } from './atelier';
