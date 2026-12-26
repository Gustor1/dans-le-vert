// Achats : prix, limites, effet sur l'installation. Et ce que la réponse à un événement change au matériel.
import { DONNEES } from '../donnees';
import { ageFragile, effetEvenement } from '../evenements/index';
import { aVecu, ajouter, retirer } from './foyers';
import {
  AGE_REMPLACEMENT, BATTERIE_MAX, KITS_MAX, KWC_PAR_PANNEAU, LIMITE_DETTE, PAS_BATTERIE, PAS_KIT, PAS_PANNEAU, PUISSANCE_MAX, TOURS_ENTRE_VISITES,
} from './hypotheses';
import type { Achat, Choix, Etat, OffreAchat } from './types';

const NB_TOURS = 40;
/** À partir de l'année 13, le temps qui reste devient la vraie question. */
const TARD = 24;
export const ACHATS: readonly Achat[] = ['kit', 'panneau', 'batterie', 'thermo', 'pilotage', 'visite', 'onduleur', 'batterie-neuve', 'panneaux-neufs'];

/** Prix de cet achat pour l'installation actuelle : remplacer coûte selon la taille. */
export function coutAchat(etat: Etat, achat: Achat): number {
  switch (achat) {
    case 'kit': return PAS_KIT * DONNEES.coutKit.valeur;
    case 'panneau': return PAS_PANNEAU * DONNEES.coutPanneaux.valeur;
    case 'batterie': return PAS_BATTERIE * DONNEES.coutBatterie.valeur;
    case 'pilotage': return DONNEES.coutPilotage.valeur;
    case 'thermo': return DONNEES.coutThermo.valeur;
    case 'visite': return DONNEES.coutVisite.valeur;
    case 'onduleur': return Math.round(etat.puissance * DONNEES.coutOnduleur.valeur);
    case 'batterie-neuve': return Math.round(etat.batterieNeuve * DONNEES.coutBatterie.valeur);
    case 'panneaux-neufs': return Math.round(etat.puissance * DONNEES.coutPanneaux.valeur);
  }
}

/** Ce que donnent les panneaux par rapport à des neufs en plein soleil : leur âge, et l'ombre de l'arbre. */
export const rendementToit = (etat: Etat): number => (etat.interne.santePanneaux ?? 1) * (etat.interne.ombre ?? 1);

const euros = (n: number): string => `${Math.abs(Math.round(n)).toLocaleString('fr-FR')} €`;
const ans = (tours: number): string => { const n = Math.max(1, Math.ceil(tours / 2)); return `${n}\u00a0an${n > 1 ? 's' : ''}`; };
const usee = (etat: Etat): number => (etat.batterieNeuve > 0 ? etat.batterie / etat.batterieNeuve : 1);

/** null si l'achat est possible, sinon la raison. */
export function raisonRefus(etat: Etat, achat: Achat): string | null {
  const refus = ((): string | null => {
    switch (achat) {
      case 'kit':
        if ((etat.interne.kits ?? 0) >= KITS_MAX) return 'Tu as déjà posé ce kit.';
        return etat.puissance + PAS_KIT > PUISSANCE_MAX ? 'Le toit est plein.' : null;
      case 'panneau': return etat.puissance + PAS_PANNEAU > PUISSANCE_MAX ? 'Le toit est plein.' : null;
      case 'batterie': return etat.batterieNeuve + PAS_BATTERIE > BATTERIE_MAX ? 'Plus de place pour une batterie.' : null;
      case 'pilotage': return etat.pilotage ? 'Le pilotage est déjà installé.' : null;
      case 'thermo': return aVecu(etat.foyer, 'thermo') ? 'Il est déjà installé.' : null;
      case 'visite': return etat.visite !== null && etat.tour - etat.visite < TOURS_ENTRE_VISITES ? 'Le technicien vient de passer.' : null;
      case 'onduleur': return etat.tour - etat.onduleurPose < AGE_REMPLACEMENT ? 'Il est encore jeune.' : null;
      case 'batterie-neuve':
        if (etat.batterieNeuve <= 0) return 'Tu n\'as pas de batterie.';
        return etat.tour - (etat.interne.batteriePose ?? 0) < AGE_REMPLACEMENT ? 'Elle est encore jeune.' : null;
      case 'panneaux-neufs': return etat.tour - (etat.interne.panneauxPose ?? 0) < AGE_REMPLACEMENT ? 'Ils sont encore jeunes.' : null;
    }
  })();
  if (refus) return refus;
  if (etat.compte - coutAchat(etat, achat) < LIMITE_DETTE) return `Trop de dettes : la banque s'arrête à −\u00a0${euros(LIMITE_DETTE)}.`;
  return null;
}

const LE: Record<Achat, string> = {
  kit: 'le', panneau: 'les', batterie: 'la', pilotage: 'le', thermo: 'le', visite: 'la', onduleur: 'le', 'batterie-neuve': 'la', 'panneaux-neufs': 'les',
};

/** Une ligne vraie et utile à ce moment de la partie, tirée de faits : jamais le conseil lui-même. */
function detail(etat: Etat, achat: Achat): string {
  switch (achat) {
    case 'visite': return 'Un technicien resserre, teste et nettoie : l\'onduleur tient environ 2\u00a0ans de plus.';
    case 'onduleur': {
      const reste = ageFragile(etat) - (etat.tour - etat.onduleurPose);
      return `Il a ${ans(etat.tour - etat.onduleurPose)}. ${reste > 0 ? `Fragile dans ${ans(reste)} environ.` : 'Il peut lâcher à tout moment.'}`;
    }
    case 'batterie-neuve': return `La tienne garde ${Math.round(usee(etat) * 100)}\u00a0% de sa capacité d'origine.`;
    case 'panneaux-neufs': return `Les tiens produisent encore ${Math.round((etat.interne.santePanneaux ?? 1) * 100)}\u00a0% de leur puissance d'origine.`;
  }
  if (etat.tour >= TARD) {
    const reste = NB_TOURS - etat.tour;
    if (reste <= 1) return `Il reste une saison pour ${LE[achat]} rembourser.`;
    return `Il reste ${ans(reste)} pour ${LE[achat]} rembourser.`;
  }
  const ete = [...etat.historique].reverse().find((b) => b.saison === 'ete')?.jour;
  if (achat === 'pilotage') {
    return etat.voiture ? 'Choisit les heures : machine, eau chaude et voiture.' : 'Choisit les heures de la machine et de l\'eau chaude.';
  }
  if (achat === 'thermo') return `Prend la chaleur de l'air : ${DONNEES.copThermo.valeur} fois moins de courant pour l'eau chaude, pendant ${DONNEES.dureeThermo.valeur} ans.`;
  if (achat === 'batterie') {
    if (!ete || ete.vendue < 0.5) return ete ? 'L\'été dernier, presque tout ton soleil a déjà servi.' : 'Garde le surplus de la journée pour le soir.';
    const kwh = (ete.vendue < 10 ? ete.vendue.toFixed(1).replace('.0', '') : String(Math.round(ete.vendue))).replace('.', ',');
    return `L'été dernier, ${kwh}\u00a0kWh par jour partaient au réseau.`;
  }
  if (achat === 'kit') return 'Tu le poses et tu le branches toi-même.';
  const part = ete && ete.produite > 0 ? ete.vendue / ete.produite : 0;
  return part >= 0.4 ? `L'été dernier, ${Math.round(part * 100)}\u00a0% de ton soleil a été vendu.` : 'Plus de courant en journée, surtout en été.';
}

const TITRES: Record<Achat, string> = {
  kit: 'Petit kit, 1 panneau', panneau: `${PAS_PANNEAU / KWC_PAR_PANNEAU} panneaux, installateur`, batterie: `Batterie + ${PAS_BATTERIE} kWh`,
  thermo: 'Chauffe-eau thermodynamique', pilotage: 'Pilotage automatique', visite: 'Visite d\'entretien', onduleur: 'Onduleur neuf',
  'batterie-neuve': 'Batterie neuve', 'panneaux-neufs': 'Panneaux neufs',
};
export function offres(etat: Etat): OffreAchat[] {
  return ACHATS.map((achat) => {
    const raison = raisonRefus(etat, achat);
    return { achat, titre: TITRES[achat], detail: detail(etat, achat), cout: coutAchat(etat, achat), possible: raison === null, raison };
  });
}

function ajouterPanneaux(etat: Etat, kwc: number): void {
  const avant = etat.puissance, apres = Math.min(PUISSANCE_MAX, Math.max(0, avant + kwc));
  if (kwc > 0 && apres > 0) {
    // Des neufs au milieu des anciens : l'âge et l'usure se mélangent.
    etat.interne.santePanneaux = ((etat.interne.santePanneaux ?? 1) * avant + apres - avant) / apres;
    etat.interne.panneauxPose = ((etat.interne.panneauxPose ?? 0) * avant + etat.tour * (apres - avant)) / apres;
  }
  etat.puissance = apres;
  etat.panneaux = Math.round(apres / KWC_PAR_PANNEAU);
}
function ajouterBatterie(etat: Etat, kwh: number): void {
  const neuve = etat.batterieNeuve + kwh;
  if (neuve > 0) etat.interne.batteriePose = ((etat.interne.batteriePose ?? 0) * etat.batterieNeuve + etat.tour * kwh) / neuve;
  etat.batterie += kwh;
  etat.batterieNeuve = neuve;
}
function renouvelerBatterie(etat: Etat): void {
  etat.batterie = etat.batterieNeuve;
  etat.interne.batteriePose = etat.tour;
}

/** Modifie la copie de travail reçue (interne au moteur). Le compte est débité par `jouer`. */
export function installer(etat: Etat, achat: Achat): void {
  switch (achat) {
    case 'kit': etat.interne.kits = (etat.interne.kits ?? 0) + 1; ajouterPanneaux(etat, PAS_KIT); break;
    case 'panneau': ajouterPanneaux(etat, PAS_PANNEAU); break;
    case 'batterie': ajouterBatterie(etat, PAS_BATTERIE); break;
    case 'pilotage': etat.pilotage = true; break;
    case 'thermo': etat.foyer = ajouter(etat.foyer, 'thermo'); break;
    case 'visite': etat.visite = etat.tour; break;
    case 'onduleur': etat.onduleurPose = etat.tour; break;
    case 'batterie-neuve': renouvelerBatterie(etat); break;
    case 'panneaux-neufs': etat.interne.santePanneaux = 1; etat.interne.panneauxPose = etat.tour; break;
  }
}

const copie = (etat: Etat): Etat => ({ ...etat, interne: { ...etat.interne } });
/** La maison juste après la réponse à l'événement et les achats du matin, avant la journée. Son compte est déjà débité. */
export function preparer(etat: Etat, choix: Pick<Choix, 'achats' | 'evenement'>): { etat: Etat; depense: number } {
  const e = copie(etat);
  if (choix.evenement !== null) {
    const effet = effetEvenement(etat, choix.evenement);
    e.prixPlein *= 1 + effet.hausseprix;
    e.prixCreux *= 1 + effet.hausseprix;
    if (effet.batterieRemplacee) renouvelerBatterie(e); else e.batterie *= effet.facteurBatterie;
    if (effet.onduleurNeuf) e.onduleurPose = e.tour;
    if (effet.ombre !== 1) e.interne.ombre = effet.ombre;
    if (effet.puissance) ajouterPanneaux(e, effet.puissance);
    if (effet.batterieAjoutee) ajouterBatterie(e, effet.batterieAjoutee);
    if (effet.retirer) e.foyer = retirer(e.foyer, effet.retirer);
    if (effet.gestes.length) e.foyer = ajouter(e.foyer, ...effet.gestes);
    e.compte -= effet.cout;
  }
  for (const a of choix.achats) {
    const cout = coutAchat(e, a);
    installer(e, a);
    e.compte -= cout;
  }
  return { etat: e, depense: etat.compte - e.compte };
}
/** Le premier achat de la liste que la banque ou la maison refuse, ou null. Une réponse trop chère, elle, est déjà refusée à la création de l'événement. */
export function achatRefuse(etat: Etat, choix: Pick<Choix, 'achats' | 'evenement'>): { achat: Achat; raison: string } | null {
  if (!choix.achats.length) return null;
  const e = preparer(etat, { achats: [], evenement: choix.evenement }).etat;
  for (const achat of choix.achats) {
    if (!ACHATS.includes(achat)) throw new Error(`Achat inconnu : ${achat}.`);
    const raison = raisonRefus(e, achat);
    if (raison) return { achat, raison };
    e.compte -= coutAchat(e, achat);
    installer(e, achat);
  }
  return null;
}
