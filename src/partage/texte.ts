import type { Etat } from '../moteur/types';

export interface Resultat {
  score: number;
  /** « +4 210 € » ou « −820 € », signe toujours présent (sauf zéro) */
  scoreEcrit: string;
  annees: number;
  vert: boolean;
  /** « dans le vert en année 11 » */
  mention: string;
}

export function lireResultat(etat: Etat): Resultat {
  const score = Math.round(etat.compte) || 0; // évite « −0 »
  const signe = score > 0 ? '+' : score < 0 ? '−' : '';
  const chiffres = String(Math.abs(score)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const vert = score >= 0;
  const mention = !vert
    ? etat.anneeVert === null ? 'encore dans le rouge' : 'retour dans le rouge'
    : etat.anneeVert === null ? 'dans le vert' : `dans le vert en année ${etat.anneeVert}`;
  return { score, scoreEcrit: `${signe}${chiffres}\u00a0€`, annees: etat.historique.at(-1)?.annee ?? 0, vert, mention };
}

export function textePartage(etat: Etat, adresse: string): string {
  const r = lireResultat(etat);
  const duree = `${r.annees} an${r.annees > 1 ? 's' : ''}`;
  const suite = !r.vert
    ? etat.anneeVert === null ? 'sans jamais sortir du rouge' : 'après un passage dans le vert'
    : etat.anneeVert === null ? 'dans le vert' : `dans le vert dès l'année ${etat.anneeVert}`;
  return `${r.scoreEcrit} en ${duree} avec mes panneaux solaires, ${suite}. Tu fais mieux ?\n${adresse}`;
}
