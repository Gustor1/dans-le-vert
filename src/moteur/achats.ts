// Achats : prix, limites, effet sur l'installation.
import { DONNEES } from '../donnees';
import { BATTERIE_MAX, KWC_PAR_PANNEAU, KITS_MAX, LIMITE_DETTE, PAS_BATTERIE, PAS_KIT, PAS_PANNEAU, PUISSANCE_MAX } from './hypotheses';
import type { Achat, Etat, OffreAchat } from './types';

const NB_TOURS = 40;
/** À partir de l'année 13, le temps qui reste devient la vraie question. */
const TARD = 24;

export const COUT_ACHAT: Record<Achat, number> = {
  kit: PAS_KIT * DONNEES.coutKit.valeur,
  panneau: PAS_PANNEAU * DONNEES.coutPanneaux.valeur,
  batterie: PAS_BATTERIE * DONNEES.coutBatterie.valeur,
  pilotage: DONNEES.coutPilotage.valeur,
};

const euros = (n: number): string => `${Math.abs(Math.round(n)).toLocaleString('fr-FR')} €`;

/** null si l'achat est possible, sinon la raison. */
export function raisonRefus(etat: Etat, achat: Achat): string | null {
  if (achat === 'kit' && etat.historique.filter((b) => b.choix.achat === 'kit').length >= KITS_MAX) return 'Tu as déjà posé ce kit.';
  if (achat === 'kit' && etat.puissance + PAS_KIT > PUISSANCE_MAX) return 'Le toit est plein.';
  if (achat === 'panneau' && etat.puissance + PAS_PANNEAU > PUISSANCE_MAX) return 'Le toit est plein.';
  if (achat === 'batterie' && etat.batterieNeuve + PAS_BATTERIE > BATTERIE_MAX) return 'Plus de place pour une batterie.';
  if (achat === 'pilotage' && etat.pilotage) return 'Le pilotage est déjà installé.';
  if (etat.compte - COUT_ACHAT[achat] < LIMITE_DETTE) return `Trop de dettes : la banque s'arrête à − ${euros(LIMITE_DETTE)}.`;
  return null;
}

const LE: Record<Achat, string> = { kit: 'le', panneau: 'les', batterie: 'la', pilotage: 'le' };

/** Une ligne vraie et utile à ce moment de la partie, tirée de faits : jamais le conseil lui-même. */
function detail(etat: Etat, achat: Achat): string {
  if (etat.tour >= TARD) {
    const reste = NB_TOURS - etat.tour;
    if (reste <= 1) return `Il reste une saison pour ${LE[achat]} rembourser.`;
    const ans = Math.ceil(reste / 2);
    return `Il reste ${ans}\u00a0an${ans > 1 ? 's' : ''} pour ${LE[achat]} rembourser.`;
  }
  const ete = [...etat.historique].reverse().find((b) => b.saison === 'ete')?.jour;
  if (achat === 'pilotage') {
    return etat.voiture ? 'Choisit les heures : machine, eau chaude et voiture.' : 'Choisit les heures de la machine et de l\'eau chaude.';
  }
  if (achat === 'batterie') {
    if (!ete || ete.vendue < 0.5) return ete ? 'L\'été dernier, presque tout ton soleil a déjà servi.' : 'Garde le surplus de la journée pour le soir.';
    const kwh = (ete.vendue < 10 ? ete.vendue.toFixed(1).replace('.0', '') : String(Math.round(ete.vendue))).replace('.', ',');
    return `L'été dernier, ${kwh}\u00a0kWh par jour partaient au réseau.`;
  }
  if (achat === 'kit') return 'Tu le poses et tu le branches toi-même.';
  const part = ete && ete.produite > 0 ? ete.vendue / ete.produite : 0;
  return part >= 0.4 ? `L'été dernier, ${Math.round(part * 100)}\u00a0% de ton soleil a été vendu.` : 'Plus de courant en journée, surtout en été.';
}

export function offres(etat: Etat): OffreAchat[] {
  const offre = (achat: Achat, titre: string): OffreAchat => {
    const raison = raisonRefus(etat, achat);
    return { achat, titre, detail: detail(etat, achat), cout: COUT_ACHAT[achat], possible: raison === null, raison };
  };
  return [
    offre('kit', 'Petit kit, 1 panneau'),
    offre('panneau', `${PAS_PANNEAU / KWC_PAR_PANNEAU} panneaux, installateur`),
    offre('batterie', `Batterie + ${PAS_BATTERIE} kWh`),
    offre('pilotage', 'Pilotage automatique'),
  ];
}

/** Modifie la copie de travail reçue (interne au moteur). Le compte est débité par `jouer`. */
export function installer(etat: Etat, achat: Achat): void {
  if (achat === 'panneau' || achat === 'kit') {
    const pas = achat === 'kit' ? PAS_KIT : PAS_PANNEAU;
    const sante = etat.interne.santePanneaux ?? 1;
    etat.interne.santePanneaux = (sante * etat.puissance + pas) / (etat.puissance + pas);
    etat.puissance += pas;
    etat.panneaux = Math.round(etat.puissance / KWC_PAR_PANNEAU);
  } else if (achat === 'batterie') {
    etat.batterie += PAS_BATTERIE;
    etat.batterieNeuve += PAS_BATTERIE;
  } else {
    etat.pilotage = true;
  }
}
