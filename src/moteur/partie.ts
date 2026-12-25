// Déroulé de la partie : état de départ, choix par défaut, un tour.
import { DONNEES } from '../donnees';
import { effetEvenement, tirerEvenement } from '../evenements/index';
import { COUT_ACHAT, installer, raisonRefus } from './achats';
import { aleaDuTour, facteurMeteo, meteoDuTour } from './alea';
import { APPAREILS_REFERENCE, compterEuros, factureReference, type Prix } from './economie';
import { consommationDuJour, multiplier, productionDuJour, repartirProduction, simulerJournee, totaliser } from './energie';
import { ANNEE_VOITURE, DEPART, JOURS_PAR_TOUR, KWC_PAR_PANNEAU, SURUSURE_USAGE } from './hypotheses';
import { phraseDuBilan } from './phrases';
import type { Achat, Appareil, Bilan, Choix, Creneau, Etat, Evenement, ModeBatterie, Saison } from './types';

export const NB_TOURS = 40;
export function saisonDuTour(tour: number): Saison { return tour % 2 === 0 ? 'ete' : 'hiver'; }
export function anneeDuTour(tour: number): number { return Math.floor(tour / 2) + 1; }

const CRENEAUX: readonly Creneau[] = ['soir', 'midi', 'matin'];
const MODES: readonly ModeBatterie[] = ['garder', 'utiliser', 'vendre'];
const ACHATS: readonly Achat[] = ['panneau', 'batterie', 'pilotage'];
const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];

function previsionDuTour(graine: number, tour: number, evenement: Evenement | null): Etat['prevision'] {
  const m = meteoDuTour(graine, tour, saisonDuTour(tour), evenement?.type ?? null);
  return { meteo: m.prevue, confiance: m.confiance };
}

export function nouvellePartie(graine: number): Etat {
  return {
    graine,
    tour: 0,
    compte: -(DEPART.puissance * DONNEES.coutPanneaux.valeur + DEPART.batterie * DONNEES.coutBatterie.valeur),
    puissance: DEPART.puissance,
    panneaux: Math.round(DEPART.puissance / KWC_PAR_PANNEAU),
    batterie: DEPART.batterie,
    batterieNeuve: DEPART.batterie,
    pilotage: false,
    voiture: ANNEE_VOITURE <= 1,
    prixPlein: DONNEES.prixPlein.valeur,
    prixCreux: DONNEES.prixCreux.valeur,
    prixVente: DONNEES.prixVente.valeur,
    prevision: previsionDuTour(graine, 0, null),
    evenement: null,
    anneeVert: null,
    historique: [],
    interne: { santePanneaux: 1 },
  };
}

/** Réglages du tour précédent, sans achat. Pour un événement : l'option gratuite, sauf une panne, qu'on répare
 *  (sinon rejouer « mêmes réglages » laisserait l'installation en panne jusqu'à la fin). */
export function choixParDefaut(etat: Etat): Choix {
  const dernier = etat.historique.at(-1)?.choix;
  const options = etat.evenement?.options ?? [];
  return {
    appareils: { ...(dernier?.appareils ?? APPAREILS_REFERENCE) },
    batterie: dernier?.batterie ?? 'garder',
    achat: null,
    evenement: ((etat.evenement?.type === 'panne' ? undefined : options.find((o) => o.cout === 0)) ?? options[0])?.id ?? null,
  };
}

function valider(etat: Etat, choix: Choix): void {
  if (etat.tour >= NB_TOURS) throw new Error('La partie est finie : il n\'y a plus de tour à jouer.');
  for (const a of APPAREILS) {
    if (!CRENEAUX.includes(choix.appareils?.[a])) throw new Error(`Créneau inconnu pour « ${a} » : choisis matin, midi ou soir.`);
  }
  if (!MODES.includes(choix.batterie)) throw new Error('Réglage de batterie inconnu : choisis garder, utiliser ou vendre.');
  if (choix.achat !== null) {
    if (!ACHATS.includes(choix.achat)) throw new Error('Achat inconnu : choisis panneau, batterie ou pilotage.');
    const raison = raisonRefus(etat, choix.achat);
    if (raison) throw new Error(`Achat impossible. ${raison}`);
  }
  if (etat.evenement) {
    if (!etat.evenement.options.some((o) => o.id === choix.evenement)) throw new Error(`Choisis une des options de l'événement « ${etat.evenement.titre} ».`);
  } else if (choix.evenement !== null) {
    throw new Error('Il n\'y a pas d\'événement à ce tour.');
  }
}

/** Pure : ne modifie pas `etat`. Même graine + mêmes choix = même partie. */
export function jouer(etat: Etat, choix: Choix, options: { phrase?: boolean } = {}): { etat: Etat; bilan: Bilan } {
  valider(etat, choix);
  const { tour, graine } = etat;
  const saison = saisonDuTour(tour);
  const typeEvenement = etat.evenement?.type ?? null;
  const e: Etat = { ...etat, interne: { ...etat.interne } };

  // 1. Événement, puis achat : les deux comptent dès ce tour. Le coût d'un événement passe même au-delà de la limite de dette.
  const effet = choix.evenement === null ? null : effetEvenement(etat, choix.evenement);
  if (effet) {
    e.prixPlein *= 1 + effet.hausseprix;
    e.prixCreux *= 1 + effet.hausseprix;
    e.batterie = effet.batterieRemplacee ? e.batterieNeuve : e.batterie * effet.facteurBatterie;
  }
  if (choix.achat) installer(e, choix.achat);
  const depense = (effet?.cout ?? 0) + (choix.achat ? COUT_ACHAT[choix.achat] : 0);

  // 2. La journée.
  const meteo = meteoDuTour(graine, tour, saison, typeEvenement).reelle;
  const facteur = facteurMeteo(saison, meteo, typeEvenement) * (e.interne.santePanneaux ?? 1) * (effet?.facteurProduction ?? 1);
  const production = repartirProduction(saison, productionDuJour(saison, e.puissance, facteur));
  const prix: Prix = { plein: e.prixPlein, creux: e.prixCreux, vente: e.prixVente };
  const reference = factureReference(saison, e.voiture, prix);
  const essayer = (appareils: Choix['appareils']) => {
    const consommation = consommationDuJour(saison, appareils, e.voiture, effet?.facteurConsoSoir ?? 1);
    const flux = simulerJournee(production, consommation, e.batterie, choix.batterie);
    return { flux, euros: compterEuros(flux, reference, prix) };
  };
  let journee = essayer({ machine: choix.appareils.machine, ballon: choix.appareils.ballon, voiture: choix.appareils.voiture });
  if (e.pilotage) {
    // Le pilotage connaît la météo réelle : il garde le meilleur placement.
    for (const machine of CRENEAUX) for (const ballon of CRENEAUX) for (const voiture of e.voiture ? CRENEAUX : CRENEAUX.slice(0, 1)) {
      const essai = essayer({ machine, ballon, voiture });
      if (essai.euros.gain > journee.euros.gain + 1e-9) journee = essai;
    }
  }
  const jour = totaliser(journee.flux);

  // 3. Le compte.
  const compteApres = etat.compte - depense + journee.euros.gain;
  const passageAuVert = etat.anneeVert === null && compteApres >= 0;
  const sansPhrase: Omit<Bilan, 'phrase'> = {
    tour,
    annee: anneeDuTour(tour),
    saison,
    meteoPrevue: etat.prevision.meteo,
    meteo,
    // Les heures demandées par le joueur ; avec le pilotage, les flux montrent les heures réelles.
    choix: { appareils: { ...choix.appareils }, batterie: choix.batterie, achat: choix.achat, evenement: choix.evenement },
    flux: journee.flux,
    jour,
    semestre: multiplier(jour, JOURS_PAR_TOUR),
    ...journee.euros,
    depense,
    compteAvant: etat.compte,
    compteApres,
    passageAuVert,
  };
  const bilan: Bilan = { ...sansPhrase, phrase: options.phrase === false ? '' : phraseDuBilan(sansPhrase, etat) };

  // 4. Le temps passe : usure, prix, voiture, événement suivant, puis prévision.
  const cycles = e.batterieNeuve > 0 ? Math.min(1, jour.stockee / e.batterieNeuve) : 0;
  const usure = (DONNEES.usureBatterie.valeur / 2) * (1 + SURUSURE_USAGE * cycles);
  e.batterie = Math.max(0, e.batterie - e.batterieNeuve * usure);
  e.interne.santePanneaux = (e.interne.santePanneaux ?? 1) * Math.sqrt(1 - DONNEES.usurePanneaux.valeur);
  e.compte = compteApres;
  if (passageAuVert) e.anneeVert = bilan.annee;
  e.historique = [...etat.historique, bilan];
  e.tour = tour + 1;
  if (saisonDuTour(e.tour) === 'ete') {
    e.prixPlein *= 1 + DONNEES.haussePrix.valeur;
    e.prixCreux *= 1 + DONNEES.haussePrix.valeur;
    e.prixVente *= 1 + DONNEES.indexationVente.valeur;
  }
  e.voiture = etat.voiture || anneeDuTour(e.tour) >= ANNEE_VOITURE;
  e.evenement = null;
  if (e.tour < NB_TOURS) e.evenement = tirerEvenement(e, aleaDuTour(graine, e.tour, 'evenement'));
  e.prevision = previsionDuTour(graine, e.tour, e.evenement);
  return { etat: e, bilan };
}
