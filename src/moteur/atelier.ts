// L'atelier : un vrai projet, payé en une fois au départ, avec un temps moyen et sans surprise.
// Même calcul d'énergie que le jeu ; seules les tailles et leurs prix changent.
import { DONNEES } from '../donnees';
import { APPAREILS_REFERENCE, compterEuros, factureReference, type Prix } from './economie';
import { consommationDuJour, pasCreux, productionDuJour, repartirProduction, multiplier, simulerJournee, totaliser } from './energie';
import { confort, empechement, penible } from './famille';
import { JOURS, KWC_PAR_PANNEAU, SURUSURE_USAGE } from './hypotheses';
import type { Appareil, FoyerId, Heure, Saison, TotauxEnergie } from './types';

export const ANS_ATELIER = 30;
const SAISONS = ['ete', 'hiver'] as const satisfies readonly Saison[];
type Heures = Record<Appareil, Heure>;

export interface Toit { id: string; panneaux: number; kwc: number; cout: number; /** posé soi-même : pas de contrat pour vendre */ kit: boolean; /** € pour changer l'onduleur (ou le kit entier) */ onduleur: number }
export const TOITS: readonly Toit[] = [
  { id: 'aucun', panneaux: 0, kwc: 0, cout: 0, kit: false, onduleur: 0 },
  { id: 'kit', panneaux: 1, kwc: KWC_PAR_PANNEAU, cout: KWC_PAR_PANNEAU * DONNEES.coutKit.valeur, kit: true, onduleur: KWC_PAR_PANNEAU * DONNEES.coutKit.valeur },
  { id: 'kit2', panneaux: 2, kwc: 2 * KWC_PAR_PANNEAU, cout: 2 * KWC_PAR_PANNEAU * DONNEES.coutKit.valeur, kit: true, onduleur: 2 * KWC_PAR_PANNEAU * DONNEES.coutKit.valeur },
  { id: 'moyen', panneaux: 6, kwc: 3, cout: DONNEES.coutPose3.valeur, kit: false, onduleur: 3 * DONNEES.coutOnduleur.valeur },
  { id: 'grand', panneaux: 12, kwc: 6, cout: DONNEES.coutPose6.valeur, kit: false, onduleur: 6 * DONNEES.provisionOnduleur.valeur },
];
export const BATTERIES: readonly number[] = [0, 5, 10];
/** Hausse du prix du courant, par an : stable, celle du jeu, celle des dix dernières années. */
export const HAUSSES: readonly number[] = [0, DONNEES.haussePrix.valeur, 0.029];

export interface Projet {
  foyer: FoyerId;
  toit: Toit;
  /** kWh */
  batterie: number;
  /** 'avant' : les appareils tournent la nuit, comme avant les panneaux ; 'soleil' : à la meilleure heure, sans réveiller personne */
  habitudes: 'avant' | 'soleil';
  voiture: boolean;
  hausse: number;
  /** prix réellement payé, si différent du prix moyen (devis) */
  prixPaye?: number;
}
export interface ResultatAtelier {
  investi: number;
  /** compte à la fin de chaque année ; [0] = le jour de l'achat */
  comptes: number[];
  /** € gagnés la première année */
  parAn: number;
  /** première année où le compte repasse au-dessus de zéro pour de bon ; null si jamais en 30 ans */
  rembourse: number | null;
  /** kWh de la première année */
  energie: TotauxEnergie & Record<Saison, TotauxEnergie>;
  heures: Record<Saison, Heures>;
  remplacements: { an: number; quoi: 'onduleur'; cout: number }[];
}

/** Une saison mélange des jours clairs, moyens et sombres, un tiers chacun. Sans ce mélange, une journée moyenne
 *  ferait croire qu'on utilise presque tout son soleil et flatterait les petites batteries. Hypothèse, moyenne 1. */
const CIELS: Record<Saison, readonly number[]> = { ete: [1.5, 1, 0.5], hiver: [1.9, 0.8, 0.3] };
/** Une batterie ne rattrape qu'une partie des décalages de quelques minutes. Hypothèse. */
const LISSAGE = 0.5;

export const prixMoyen = (p: Pick<Projet, 'toit' | 'batterie'>): number => p.toit.cout + p.batterie * DONNEES.coutBatterie.valeur;

function saisonType(p: Projet, saison: Saison, heures: Heures, sante: number, capacite: number) {
  const conso = consommationDuJour(p.foyer, saison, heures, p.voiture);
  const total = productionDuJour(saison, p.toit.kwc, sante);
  const jours = CIELS[saison].map((c) => simulerJournee(repartirProduction(saison, total * c), conso, pasCreux(p.foyer, saison), capacite, 'garder', LISSAGE));
  const n = jours.length;
  return {
    echanges: {
      flux: [], vendu: jours.reduce((s, j) => s + j.vendu, 0) / n,
      achatPlein: jours.reduce((s, j) => s + j.achatPlein, 0) / n, achatCreux: jours.reduce((s, j) => s + j.achatCreux, 0) / n,
    },
    energie: jours.map((j) => multiplier(totaliser(j.flux), 1 / n)).reduce(somme),
  };
}

/** La meilleure heure de chaque appareil, un par un, sans gâcher le sommeil ni les douches plus qu'avant. */
const dejaTrouvees = new Map<string, Heures>();
function meilleuresHeures(p: Projet, saison: Saison, prix: Prix, capacite: number): Heures {
  // Les prix du premier jour sont toujours les mêmes : ces cinq réglages suffisent à reconnaître un calcul déjà fait.
  const cle = [p.foyer, p.voiture, p.toit.id, capacite, saison].join();
  const connues = dejaTrouvees.get(cle) ?? chercherHeures(p, saison, prix, capacite);
  dejaTrouvees.set(cle, connues);
  return connues;
}
function chercherHeures(p: Projet, saison: Saison, prix: Prix, capacite: number): Heures {
  const { foyer } = p;
  const avant = APPAREILS_REFERENCE[foyer];
  const gain = (h: Heures): number => compterEuros(saisonType(p, saison, h, 1, capacite).echanges, saison, 0, prix).gain;
  const convient = (a: Appareil, h: Heure): boolean => h === avant[a]
    || (!empechement({ moral: 0, foyer }, a, saison, h) && !penible(foyer, a, saison, h) && !(a === 'machine' && confort(foyer, a, saison, h) < 0));
  const appareils: Appareil[] = p.voiture ? ['voiture', 'ballon', 'machine'] : ['ballon', 'machine'];
  const auSoleil = Object.fromEntries(Object.entries(avant).map(([a, h]) => [a, [12, 11, 13, 14, 10, 15].find((x) => convient(a as Appareil, x)) ?? h])) as Heures;
  let retenu: Heures = { ...avant }, record = -Infinity;
  for (const depart of [avant, auSoleil]) {
    let heures: Heures = { ...depart }, mieux = gain(heures);
    for (let passe = 0; passe < 2; passe++) for (const a of appareils) {
      const base = heures;
      for (let h = 0; h < 24; h += 0.5) {
        if (!convient(a, h)) continue;
        const essai = { ...base, [a]: h };
        const g = gain(essai);
        if (g > mieux + 1e-9) { mieux = g; heures = essai; }
      }
    }
    if (mieux > record + 1e-9) { record = mieux; retenu = heures; }
  }
  return retenu;
}

const somme = (a: TotauxEnergie, b: TotauxEnergie): TotauxEnergie =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + b[k as keyof TotauxEnergie]])) as unknown as TotauxEnergie;

export function simulerProjet(p: Projet): ResultatAtelier {
  const prix: Prix = { plein: DONNEES.prixPlein.valeur, creux: DONNEES.prixCreux.valeur, vente: p.toit.kit ? 0 : DONNEES.prixVente.valeur };
  const choisir = (capacite: number) => Object.fromEntries(SAISONS.map((s) => [s, p.habitudes === 'avant' ? { ...APPAREILS_REFERENCE[p.foyer] } : meilleuresHeures(p, s, { ...prix }, capacite)])) as Record<Saison, Heures>;
  const heures = choisir(p.batterie);
  const sansBatterie = p.batterie > 0 ? choisir(0) : heures;
  const investi = p.prixPaye ?? prixMoyen(p);
  const comptes = [-investi];
  const parSaison = {} as Record<Saison, TotauxEnergie>;
  const remplacements: ResultatAtelier['remplacements'] = [];
  let compte = -investi, sante = 1, capacite = p.batterie, parAn = 0;
  for (let an = 1; an <= ANS_ATELIER; an++) {
    // La batterie n'est pas remplacée : après sa durée de vie, on ne compte plus sur elle.
    if (an > DONNEES.vieBatterie.valeur) capacite = 0;
    let gain = 0;
    for (const s of SAISONS) {
      const j = saisonType(p, s, (capacite > 0 ? heures : sansBatterie)[s], sante, capacite);
      const e = compterEuros(j.echanges, s, factureReference(p.foyer, s, p.voiture, prix), prix);
      gain += e.gain + (p.toit.panneaux ? 0 : (DONNEES.fraisVente.valeur * JOURS[s]) / 365);
      const jour = j.energie;
      if (an === 1) parSaison[s] = multiplier(jour, JOURS[s]);
      const cycles = p.batterie > 0 ? Math.min(1, jour.stockee / p.batterie) : 0;
      capacite = Math.max(0, capacite - p.batterie * ((DONNEES.usureBatterie.valeur * JOURS[s]) / 365) * (1 + SURUSURE_USAGE * cycles));
    }
    if (an === 1) parAn = gain;
    compte += gain;
    if (p.toit.panneaux && an % DONNEES.vieOnduleurMoyenne.valeur === 0 && an < ANS_ATELIER) {
      compte -= p.toit.onduleur;
      remplacements.push({ an, quoi: 'onduleur', cout: p.toit.onduleur });
    }
    comptes.push(compte);
    sante *= 1 - DONNEES.usurePanneaux.valeur;
    prix.plein *= 1 + p.hausse;
    prix.creux *= 1 + p.hausse;
    prix.vente *= 1 + DONNEES.indexationVente.valeur;
  }
  let rembourse: number | null = null;
  if (investi > 0) for (let an = ANS_ATELIER; an > 0 && comptes[an]! >= 0; an--) rembourse = an;
  return { investi, comptes, parAn, rembourse, energie: { ...somme(parSaison.ete, parSaison.hiver), ...parSaison }, heures, remplacements };
}
