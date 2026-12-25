// Achats : prix, limites, effet sur l'installation.
import { DONNEES } from '../donnees';
import { BATTERIE_MAX, KWC_PAR_PANNEAU, LIMITE_DETTE, PAS_BATTERIE, PAS_PANNEAU, PUISSANCE_MAX } from './hypotheses';
import type { Achat, Etat, OffreAchat } from './types';

export const COUT_ACHAT: Record<Achat, number> = {
  panneau: PAS_PANNEAU * DONNEES.coutPanneaux.valeur,
  batterie: PAS_BATTERIE * DONNEES.coutBatterie.valeur,
  pilotage: DONNEES.coutPilotage.valeur,
};

const euros = (n: number): string => `${Math.abs(Math.round(n)).toLocaleString('fr-FR')} €`;

/** null si l'achat est possible, sinon la raison. */
export function raisonRefus(etat: Etat, achat: Achat): string | null {
  if (achat === 'panneau' && etat.puissance + PAS_PANNEAU > PUISSANCE_MAX) return 'Le toit est plein.';
  if (achat === 'batterie' && etat.batterieNeuve + PAS_BATTERIE > BATTERIE_MAX) return 'Plus de place pour une batterie.';
  if (achat === 'pilotage' && etat.pilotage) return 'Le pilotage est déjà installé.';
  if (etat.compte - COUT_ACHAT[achat] < LIMITE_DETTE) return `Trop de dettes : la banque s'arrête à − ${euros(LIMITE_DETTE)}.`;
  return null;
}

export function offres(etat: Etat): OffreAchat[] {
  const offre = (achat: Achat, titre: string, detail: string): OffreAchat => {
    const raison = raisonRefus(etat, achat);
    return { achat, titre, detail, cout: COUT_ACHAT[achat], possible: raison === null, raison };
  };
  return [
    offre('panneau', `${PAS_PANNEAU / KWC_PAR_PANNEAU} panneaux`, 'Plus de courant en journée, surtout en été.'),
    offre('batterie', `Batterie + ${PAS_BATTERIE} kWh`, 'Garde le surplus de midi pour le soir.'),
    offre('pilotage', 'Pilotage automatique', 'Lance les appareils au meilleur moment.'),
  ];
}

/** Modifie la copie de travail reçue (interne au moteur). Le compte est débité par `jouer`. */
export function installer(etat: Etat, achat: Achat): void {
  if (achat === 'panneau') {
    const sante = etat.interne.santePanneaux ?? 1;
    etat.interne.santePanneaux = (sante * etat.puissance + PAS_PANNEAU) / (etat.puissance + PAS_PANNEAU);
    etat.puissance += PAS_PANNEAU;
    etat.panneaux = Math.round(etat.puissance / KWC_PAR_PANNEAU);
  } else if (achat === 'batterie') {
    etat.batterie += PAS_BATTERIE;
    etat.batterieNeuve += PAS_BATTERIE;
  } else {
    etat.pilotage = true;
  }
}
