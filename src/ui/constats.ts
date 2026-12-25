// Ce que l'atelier dit d'un projet, en une à trois phrases tirées du calcul.
import { DONNEES } from '../donnees';
import { simulerProjet, type Projet, type ResultatAtelier } from '../moteur';
import { euros } from './format';

const pct = (x: number): string => `${Math.round(x * 100)} %`;

export type Avis = 'rapide' | 'lent' | 'jamais' | 'rien';
/** Repère : le contrat de vente dure 20 ans, les panneaux environ 30. */
export function avis(p: Projet, r: ResultatAtelier): Avis {
  if (r.investi <= 0) return 'rien';
  return r.rembourse === null || !p.toit.panneaux ? 'jamais' : r.rembourse <= 20 ? 'rapide' : 'lent';
}

/** Ce que la batterie rapporte pendant sa vie, face à son prix. */
export function bilanBatterie(p: Projet): { cout: number; apport: number } {
  const vie = DONNEES.vieBatterie.valeur;
  const moyen: Projet = { ...p, prixPaye: undefined };
  const cout = p.batterie * DONNEES.coutBatterie.valeur;
  return { cout, apport: simulerProjet(moyen).comptes[vie]! + cout - simulerProjet({ ...moyen, batterie: 0 }).comptes[vie]! };
}

export function constats(p: Projet, r: ResultatAtelier): string[] {
  if (!p.toit.panneaux) {
    return [p.batterie ? 'Sans panneau, la batterie reste vide : ici, elle ne se charge qu\'au soleil.' : 'Sans rien acheter, tu ne risques rien. Ta facture ne bouge pas.'];
  }
  const dit: string[] = [];
  const { produite, vendue } = r.energie;
  const vendu = vendue / produite;
  dit.push(vendu < 0.05 ? 'Presque tout ton soleil sert chez toi : rien ne se perd.' : vendu < 0.4
    ? `Seulement ${pct(vendu)} de ton soleil part au réseau. Le reste sert chez toi, et c'est ça qui rapporte.`
    : `${pct(vendu)} de ton soleil part au réseau, ${p.toit.kit ? 'sans être payé' : 'presque pour rien'}. C'est ce qui ralentit le remboursement.`);
  const autre = simulerProjet({ ...p, habitudes: p.habitudes === 'avant' ? 'soleil' : 'avant' });
  const ecart = Math.round(Math.abs(autre.parAn - r.parAn));
  if (ecart >= 10) {
    dit.push(p.habitudes === 'avant'
      ? `Lancer les appareils au soleil rapporterait ${euros(ecart)} de plus par an, sans rien acheter.`
      : `Tes bons horaires rapportent ${euros(ecart)} par an à eux seuls.`);
  }
  if (p.batterie) {
    const { cout, apport } = bilanBatterie(p);
    const verdict = apport < 0.85 * cout ? 'elle ne se rembourse pas' : apport <= 1.15 * cout ? 'elle se rembourse tout juste' : 'elle se rembourse';
    dit.push(`La batterie coûte ${euros(cout)} et rapporte environ ${euros(Math.round(apport / 50) * 50)} pendant ses ${DONNEES.vieBatterie.valeur} ans de vie : ${verdict}.`);
  }
  return dit;
}
