// Déroulé de la partie : état de départ, choix par défaut, un tour.
import { DONNEES } from '../donnees';
import { effetEvenement, tirerEvenement, vivre } from '../evenements/index';
import { achatRefuse, preparer, rendementToit } from './achats';
import { aleaDuTour, facteurMeteo, meteoDuTour } from './alea';
import { appareilsReference, compterEuros, factureReference, fraisVente, type Prix } from './economie';
import { douchesDuJour } from './eau';
import { consommationDuJour, multiplier, pasCreux, productionDuJour, simulerSaison, totaliser } from './energie';
import { CONFORT_EVENEMENT, CONFORT_VERT, MORAL_DEPART, accepter, confort, confortAppareils, empechement, facteurFamille, moralSuivant, penible } from './famille';
import { foyerDe } from './foyers';
import { heureValide, NB_PAS } from './horloge';
import { ANNEE_VOITURE, DEPART, JOURS, KWC_PAR_PANNEAU, SURUSURE_USAGE, HAUSSE_SURPRISE } from './hypotheses';
import { phraseDuBilan } from './phrases';
import type { Appareil, Bilan, Choix, Etat, Evenement, FoyerId, Heure, ModeBatterie, Saison } from './types';

export const NB_TOURS = 40;
export function saisonDuTour(tour: number): Saison { return tour % 2 === 0 ? 'ete' : 'hiver'; }
export function anneeDuTour(tour: number): number { return Math.floor(tour / 2) + 1; }

const MODES: readonly ModeBatterie[] = ['garder', 'vendre'];
const APPAREILS: readonly Appareil[] = ['machine', 'ballon', 'voiture'];

function previsionDuTour(graine: number, tour: number, evenement: Evenement | null): Etat['prevision'] {
  const m = meteoDuTour(graine, tour, saisonDuTour(tour), evenement?.type ?? null);
  return { meteo: m.prevue, confiance: m.confiance };
}

export function nouvellePartie(graine: number, foyer: FoyerId = 'martin'): Etat {
  return {
    graine,
    foyer,
    temoin: foyer,
    tour: 0,
    compte: -(DEPART.puissance * DONNEES.coutKit.valeur + DEPART.batterie * DONNEES.coutBatterie.valeur),
    puissance: DEPART.puissance,
    panneaux: Math.round(DEPART.puissance / KWC_PAR_PANNEAU),
    batterie: DEPART.batterie,
    batterieNeuve: DEPART.batterie,
    pilotage: false,
    onduleurPose: 0,
    visite: null,
    voiture: ANNEE_VOITURE <= 1,
    moral: MORAL_DEPART,
    prixPlein: DONNEES.prixPlein.valeur,
    prixCreux: DONNEES.prixCreux.valeur,
    prixVente: DONNEES.prixVente.valeur,
    prevision: previsionDuTour(graine, 0, null),
    evenement: null,
    anneeVert: null,
    historique: [],
    interne: { santePanneaux: 1, kits: 0, batteriePose: 0, panneauxPose: 0 },
  };
}

/** Les habitudes d'avant les panneaux, sauf la machine : une heure de journée où personne ne dort. */
const habitudes = (foyer: FoyerId): Record<Appareil, Heure> => ({ ...appareilsReference(foyer), machine: foyerDe(foyer).machineDepart });
/** Un événement où l'option gratuite laisserait une vraie perte s'installer. */
const REPARER: Record<string, string> = { panne: 'panne-reparer', grele: 'grele-assurance' };

/** Réglages du tour précédent, sans achat. Pour un événement : la première option gratuite, sauf ce qui est cassé, qu'on répare
 *  (sinon rejouer « mêmes réglages » laisserait l'installation en panne jusqu'à la fin). */
export function choixParDefaut(etat: Etat): Choix {
  const dernier = etat.historique.at(-1)?.choix;
  const options = etat.evenement?.options ?? [];
  return {
    // Au départ : les habitudes d'avant les panneaux, sauf la machine, qui réveillait la famille.
    appareils: accepter(etat, dernier?.appareils ?? habitudes(etat.foyer)),
    batterie: dernier?.batterie ?? 'garder',
    achats: [],
    evenement: (etat.evenement && REPARER[etat.evenement.cle]) ?? (options.find((o) => o.cout === 0) ?? options.find((o) => !o.refus) ?? options[0])?.id ?? null,
  };
}

function valider(etat: Etat, choix: Choix): void {
  if (etat.tour >= NB_TOURS) throw new Error('La partie est finie : il n\'y a plus de tour à jouer.');
  for (const a of APPAREILS) {
    if (!heureValide(choix.appareils?.[a])) throw new Error(`Heure inconnue pour « ${a} » : choisis une demi-heure entre 0 et 23,5.`);
    if (etat.pilotage || (a === 'voiture' && !etat.voiture)) continue;
    const non = empechement(etat, a, saisonDuTour(etat.tour), choix.appareils[a]);
    if (non) throw new Error(non === 'absente' ? 'La voiture n\'est pas là à cette heure.' : `La famille refuse cette heure pour « ${a} ».`);
  }
  if (!MODES.includes(choix.batterie)) throw new Error('Réglage de batterie inconnu : choisis garder ou vendre.');
  if (etat.evenement) {
    const voulue = etat.evenement.options.find((o) => o.id === choix.evenement);
    if (!voulue) throw new Error(`Choisis une des options de l'événement « ${etat.evenement.titre} ».`);
    if (voulue.refus) throw new Error(`« ${voulue.titre} » est impossible. ${voulue.refus}`);
  } else if (choix.evenement !== null) {
    throw new Error('Il n\'y a pas d\'événement à ce tour.');
  }
  const refus = achatRefuse(etat, choix);
  if (refus) throw new Error(`Achat impossible. ${refus.raison}`);
}

/** Pure : ne modifie pas `etat`. Même graine + mêmes choix = même partie. */
export function jouer(etat: Etat, choix: Choix, options: { phrase?: boolean } = {}): { etat: Etat; bilan: Bilan } {
  valider(etat, choix);
  const { tour, graine } = etat;
  const saison = saisonDuTour(tour);
  const typeEvenement = etat.evenement?.type ?? null;

  // 1. Événement, puis achats : tout compte dès ce tour. Le coût d'un événement passe même au-delà de la limite de dette.
  const effet = choix.evenement === null ? null : effetEvenement(etat, choix.evenement);
  const { etat: e, depense } = preparer(etat, choix);

  // 2. La journée.
  const meteo = meteoDuTour(graine, tour, saison, typeEvenement).reelle;
  const facteur = facteurMeteo(saison, meteo, typeEvenement) * rendementToit(e) * (effet?.facteurProduction ?? 1);
  const production = productionDuJour(saison, e.puissance, facteur);
  const prix: Prix = { plein: e.prixPlein, creux: e.prixCreux, vente: e.prixVente };
  const { foyer, temoin } = e;
  const reference = factureReference(temoin, saison, e.voiture, prix);
  const facteurSoir = (effet?.facteurConsoSoir ?? 1) * facteurFamille(etat.moral);
  const creux = pasCreux(foyer, saison);
  const essayer = (appareils: Choix['appareils']) => {
    const consommation = consommationDuJour(foyer, saison, appareils, e.voiture, facteurSoir);
    const j = simulerSaison(saison, production, consommation, creux, e.batterie, choix.batterie);
    return { appareils, flux: j.flux, euros: compterEuros(j, saison, reference, prix) };
  };
  let journee = essayer(e.pilotage ? accepter({ moral: 0, tour, foyer }, habitudes(foyer)) : choix.appareils);
  if (e.pilotage) {
    // Le pilotage connaît la météo réelle : il cherche la meilleure heure, un appareil à la fois, le plus gros d'abord,
    // sans jamais gâcher la vie de la famille.
    for (let passe = 0; passe < 2; passe++) {
      for (const a of e.voiture ? (['voiture', 'ballon', 'machine'] as const) : (['ballon', 'machine'] as const)) {
        const depart = journee.appareils;
        for (let i = 0; i < NB_PAS; i++) {
          const h = i / 2;
          if (h === depart[a] || empechement({ moral: 0, foyer }, a, saison, h) || penible(foyer, a, saison, h)) continue;
          if (a === 'machine' && confort(foyer, a, saison, h) < 0) continue;
          const essai = essayer({ ...depart, [a]: h });
          if (essai.euros.gain > journee.euros.gain + 1e-9) journee = essai;
        }
      }
    }
  }
  const jour = totaliser(journee.flux);

  // 3. Le compte.
  const compteApres = etat.compte - depense + journee.euros.gain;
  const passageAuVert = etat.anneeVert === null && compteApres >= 0;
  const effetMoral = confortAppareils(foyer, journee.appareils, saison, e.voiture)
    + (CONFORT_EVENEMENT[choix.evenement ?? ''] ?? 0) + (passageAuVert ? CONFORT_VERT : 0);
  const moralApres = moralSuivant(etat.moral, effetMoral);
  const sansPhrase: Omit<Bilan, 'phrase'> = {
    tour,
    annee: anneeDuTour(tour),
    saison,
    foyer,
    temoin,
    histoire: etat.evenement && { cle: etat.evenement.cle, titre: etat.evenement.titre, reponse: etat.evenement.options.find((o) => o.id === choix.evenement)!.titre },
    meteoPrevue: etat.prevision.meteo,
    meteo,
    // Les heures demandées par le joueur ; avec le pilotage, les flux montrent les heures réelles.
    choix: { appareils: { ...choix.appareils }, batterie: choix.batterie, achats: [...choix.achats], evenement: choix.evenement },
    flux: journee.flux,
    jour,
    semestre: multiplier(jour, JOURS[saison]),
    heures: { ...journee.appareils },
    douches: douchesDuJour(foyer, saison, journee.appareils.ballon),
    ...journee.euros,
    gainGestes: reference - factureReference(foyer, saison, e.voiture, prix),
    fraisVente: fraisVente(saison),
    abonnement: (DONNEES.abonnement.valeur * JOURS[saison]) / 365,
    factureSansPanneaux: reference,
    depense,
    compteAvant: etat.compte,
    compteApres,
    passageAuVert,
    moralAvant: etat.moral,
    moralApres,
  };
  const bilan: Bilan = { ...sansPhrase, phrase: options.phrase === false ? '' : phraseDuBilan(sansPhrase, etat) };

  // 4. Le temps passe : usure, prix, voiture, événement suivant, puis prévision.
  const cycles = e.batterieNeuve > 0 ? Math.min(1, jour.stockee / e.batterieNeuve) : 0;
  const usure = ((DONNEES.usureBatterie.valeur * JOURS[saison]) / 365) * (1 + SURUSURE_USAGE * cycles);
  e.batterie = Math.max(0, e.batterie - e.batterieNeuve * usure);
  e.interne.santePanneaux = (e.interne.santePanneaux ?? 1) * Math.sqrt(1 - DONNEES.usurePanneaux.valeur);
  e.compte = compteApres;
  e.moral = moralApres;
  if (passageAuVert) e.anneeVert = bilan.annee;
  e.historique = [...etat.historique, bilan];
  e.tour = tour + 1;
  if (saisonDuTour(e.tour) === 'ete') {
    e.prixPlein *= 1 + DONNEES.haussePrix.valeur - HAUSSE_SURPRISE;
    e.prixCreux *= 1 + DONNEES.haussePrix.valeur - HAUSSE_SURPRISE;
    e.prixVente *= 1 + DONNEES.indexationVente.valeur;
  }
  e.voiture = etat.voiture || anneeDuTour(e.tour) >= ANNEE_VOITURE;
  e.evenement = null;
  if (e.tour < NB_TOURS) e.evenement = tirerEvenement(e, aleaDuTour(graine, e.tour, 'evenement'));
  // La vie change la maison dès qu'elle frappe à la porte, pour la maison témoin aussi.
  e.foyer = vivre(e.foyer, e.evenement);
  e.temoin = vivre(e.temoin, e.evenement);
  e.prevision = previsionDuTour(graine, e.tour, e.evenement);
  return { etat: e, bilan };
}
