import { FOYERS, soucheDe } from '../moteur/foyers';
import { defis } from '../moteur/defis';
import type { Etat } from '../moteur/types';

/** Toujours l'adresse publique, même si on joue sur une version d'essai. */
export const ADRESSE = 'https://dans-le-vert.vercel.app';

export interface Resultat {
  score: number;
  /** « +4 210 € » ou « −820 € », signe toujours présent (sauf zéro) */
  scoreEcrit: string;
  annees: number;
  vert: boolean;
  /** « dans le vert en année 11 » */
  mention: string;
  /** « Nora, Paul et Lili » : les personnages joués, jamais le joueur */
  chez: string;
}

export function lireResultat(etat: Etat): Resultat {
  const score = Math.round(etat.compte) || 0; // évite « −0 »
  const signe = score > 0 ? '+' : score < 0 ? '−' : '';
  const chiffres = String(Math.abs(score)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const vert = score >= 0;
  const mention = !vert
    ? etat.anneeVert === null ? 'encore dans le rouge' : 'retour dans le rouge'
    : etat.anneeVert === null ? 'dans le vert' : `dans le vert en année ${etat.anneeVert}`;
  return { score, scoreEcrit: `${signe}${chiffres}\u00a0€`, annees: etat.historique.at(-1)?.annee ?? 0, vert, mention, chez: FOYERS[soucheDe(etat.foyer)].nom };
}

export function textePartage(etat: Etat, adresse = ADRESSE): string {
  const r = lireResultat(etat);
  const duree = `${r.annees} an${r.annees > 1 ? 's' : ''}`;
  const suite = !r.vert
    ? etat.anneeVert === null ? 'sans jamais sortir du rouge' : 'après un passage dans le vert'
    : etat.anneeVert === null ? 'dans le vert' : `dans le vert en année ${etat.anneeVert}`;
  const n = defis(etat).filter((d) => d.etat === 'gagne').length;
  const reussis = n ? ` ${n} défi${n > 1 ? 's' : ''} sur 3 réussi${n > 1 ? 's' : ''}.` : '';
  return `Jeu « Dans le vert » : ${r.scoreEcrit} en ${duree} de panneaux solaires chez ${r.chez}, ${suite}.${reussis} Tu fais mieux ?\n${adresse}`;
}
