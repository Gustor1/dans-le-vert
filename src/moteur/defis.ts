// Trois défis par famille : l'argent, le soleil, la vie à la maison. Les seuils viennent des simulations :
// un joueur attentif les atteint presque toujours, une stratégie toute faite en manque au moins un.
import { bruit } from './famille';
import { soucheDe } from './foyers';
import { NB_TOURS } from './partie';
import type { Bilan, Etat, FoyerId } from './types';

export type DefiId = 'argent' | 'soleil' | 'maison';
export interface Defi {
  id: DefiId;
  titre: string;
  /** où en est le joueur, en quelques mots */
  avance: string;
  /** 0 à 1, pour une jauge */
  part: number;
  etat: 'encours' | 'gagne' | 'perdu';
}
interface Seuils { argent: number; soleil: number; maison: { titre: string; max: number; compte: (b: Bilan) => boolean; mot: string } }

const froide = { titre: 'Une seule saison de douche froide, pas plus', max: 1, compte: (b: Bilan) => b.douches.some((d) => d.eau === 'froide'), mot: 'avec une douche froide' };
const reveil = (titre: string, max: number, qui: string | null) => ({
  titre, max, mot: 'de sommeil gâché',
  compte: (b: Bilan) => bruit(b.foyer, b.heures.machine).some((x) => qui === null || x.qui === qui),
});
const SEUILS_DEFIS: Record<'martin' | 'weber' | 'diallo', Seuils> = {
  martin: { argent: 4000, soleil: 0.22, maison: froide },
  weber: { argent: 1500, soleil: 0.29, maison: reveil('Le sommeil protégé, sieste comprise : 3 saisons ratées au plus', 3, null) },
  diallo: { argent: 2000, soleil: 0.21, maison: reveil('Laisse dormir Awa : 3 saisons ratées au plus', 3, 'Awa') },
};

const euros = (n: number): string => `${n < 0 ? '\u2212' : '+'}\u00a0${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u202f')}\u00a0€`;
const pct = (x: number): string => `${Math.round(x * 100)}\u00a0%`;
const borne = (x: number): number => Math.min(1, Math.max(0, x));

export function defis(etat: Pick<Etat, 'foyer' | 'compte' | 'tour' | 'historique'>): Defi[] {
  const s = SEUILS_DEFIS[soucheDe(etat.foyer) as FoyerId as keyof typeof SEUILS_DEFIS];
  const h = etat.historique, fini = etat.tour >= NB_TOURS;
  const issue = (ok: boolean, perdu = false): Defi['etat'] => (perdu ? 'perdu' : fini ? (ok ? 'gagne' : 'perdu') : 'encours');
  const total = (f: (b: Bilan) => number): number => h.reduce((x, b) => x + f(b), 0);
  const conso = total((b) => b.semestre.consommee);
  const part = conso > 0 ? total((b) => b.semestre.solaireUtilisee) / conso : 0;
  const rates = h.filter(s.maison.compte).length;
  return [
    { id: 'argent', titre: `Finis à ${euros(s.argent)} ou plus`, avance: `${euros(etat.compte)}${fini ? '' : ' pour l\'instant'}`, part: borne(etat.compte / s.argent), etat: issue(etat.compte >= s.argent) },
    { id: 'soleil', titre: `${pct(s.soleil)} de ton courant vient du soleil, en moyenne sur 20\u00a0ans`, avance: `${pct(part)}${fini ? '' : ' pour l\'instant'}`, part: borne(part / s.soleil), etat: issue(part >= s.soleil) },
    { id: 'maison', titre: s.maison.titre, avance: rates === 0 ? 'Aucune saison ratée' : `${rates} saison${rates > 1 ? 's' : ''} ${s.maison.mot}`,
      part: borne(1 - rates / (s.maison.max + 1)), etat: issue(rates <= s.maison.max, rates > s.maison.max) },
  ];
}
