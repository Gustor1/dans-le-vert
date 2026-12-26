// Deux réponses simples pour le joueur : « combien coûte cet appareil à cette heure ? » et « en combien d'années
// cet achat se rembourse ? ». Rien ne regarde l'avenir de la partie : ni sa météo, ni ses événements.
import { DONNEES } from '../donnees';
import { coutAchat, installer, rendementToit } from './achats';
import { facteurMeteo } from './alea';
import { appareilDuFoyer, consommationDuJour, echangesDuJour, pasCreux, productionDuJour, repartirProduction } from './energie';
import { accepter } from './famille';
import { foyerDe } from './foyers';
import { JOURS } from './hypotheses';
import { jouer, saisonDuTour } from './partie';
import type { Achat, Appareil, Choix, Etat, Heure } from './types';

type Heures = Record<Appareil, Heure>;

/** Ce que l'appareil ajoute à la facture de la saison, en €, pour chacun des 48 départs possibles, avec la météo prévue. */
export function coutsAppareil(etat: Etat, heures: Heures, a: Appareil, mode: Choix['batterie']): number[] {
  const saison = saisonDuTour(etat.tour);
  const f = foyerDe(etat.foyer);
  const creux = pasCreux(etat.foyer, saison);
  const facteur = facteurMeteo(saison, etat.prevision.meteo, etat.evenement?.type ?? null) * rendementToit(etat);
  const production = repartirProduction(saison, productionDuJour(saison, etat.puissance, facteur));
  const facture = (conso: ReturnType<typeof consommationDuJour>): number => {
    const j = echangesDuJour(production, conso, creux, etat.batterie, mode);
    return JOURS[saison] * (j.achatPlein * etat.prixPlein + j.achatCreux * etat.prixCreux - j.vendu * etat.prixVente);
  };
  const { kwh, duree } = appareilDuFoyer(f, a, saison);
  const n = Math.round(duree * 2);
  const sans = consommationDuJour(etat.foyer, saison, { ...heures, [a]: 0 }, etat.voiture).slice();
  for (let k = 0; k < n; k++) sans[k] = Math.max(0, sans[k]! - kwh / n);
  const base = facture(sans);
  return Array.from({ length: 48 }, (_, i) => facture(consommationDuJour(etat.foyer, saison, { ...heures, [a]: i / 2 }, etat.voiture)) - base);
}

export interface Rentabilite { parAn: number; /** null : jamais dans les 30 ans */ ans: number | null }

/** Météos tirées ailleurs que dans la partie en cours. */
const MONDES = [710001, 710002, 710003, 710004, 710005, 710006];
const ANS_MAX = 30;

/** `etat` : la maison avec les achats déjà choisis (voir `preparer`). Ce qu'un achat rapporterait en plus chaque année avec les réglages actuels du joueur, pannes et usure non comptées. */
export function rentabilite(etat: Etat, choix: Choix, achat: Achat): Rentabilite {
  const debut = etat.tour;
  const autreSaison = etat.historique.at(-1)?.choix;
  const uneAnnee = (e: Etat, graine: number): number => [debut, debut + 1].reduce((somme, tour) => {
    const c = tour === debut ? choix : (autreSaison ?? choix);
    const s: Etat = { ...e, graine, tour, evenement: null };
    return somme + jouer(s, { appareils: accepter(s, c.appareils), batterie: c.batterie, achats: [], evenement: null }, { phrase: false }).bilan.gain;
  }, 0);
  const avec: Etat = { ...etat, interne: { ...etat.interne } };
  installer(avec, achat);
  const parAn = MONDES.reduce((s, g) => s + uneAnnee(avec, g) - uneAnnee(etat, g), 0) / MONDES.length;
  let reste = coutAchat(etat, achat), ans = 0, gain = parAn;
  while (reste > 0 && ans < ANS_MAX && gain > 0) { reste -= gain; gain *= 1 + DONNEES.haussePrix.valeur; ans++; }
  return { parAn, ans: reste > 0 ? null : ans };
}
