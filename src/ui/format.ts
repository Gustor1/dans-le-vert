import type { Bilan, Meteo, Saison } from '../moteur/types';

const entier = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const FINE = '\u00a0';

/** « − 1 540 € », signe toujours écrit (sauf zéro). */
export function eurosSignes(v: number): string {
  const n = Math.round(v);
  const signe = n > 0 ? '+' : n < 0 ? '\u2212' : '';
  return `${signe}${signe ? FINE : ''}${entier.format(Math.abs(n))}${FINE}€`;
}
export const euros = (v: number): string => `${entier.format(Math.round(v))}${FINE}€`;
export const kwh = (v: number): string => entier.format(Math.max(0, Math.round(v)));

export const nomSaison = (s: Saison): string => (s === 'ete' ? 'Été' : 'Hiver');

const PREVUE: Record<Meteo, [string, string]> = {
  soleil: ['Soleil prévu', 'sûr'],
  nuages: ['Nuages prévus', 'sûrs'],
  gris: ['Ciel gris prévu', 'sûr'],
};
export function phraseMeteo(m: Meteo, confiance: number): string {
  const [nom, sur] = PREVUE[m];
  return `${nom}, ${sur} à ${Math.round(confiance * 100)}${FINE}%`;
}
const REELLE: Record<Meteo, string> = { soleil: 'du soleil', nuages: 'des nuages', gris: 'un ciel gris' };
export const meteoReelle = (prevue: Meteo, reelle: Meteo): string =>
  prevue === reelle ? `${REELLE[reelle]}, comme prévu` : `surprise, ${REELLE[reelle]}`;

const TROUS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Échappe le texte et lie la ponctuation double au mot qui précède. */
export const txt = (s: string): string => s.replace(/ (?=[:;?!€%])/g, FINE).replace(/[&<>"']/g, (c) => TROUS[c] ?? c);

/** Gain arrondi pour que la somme tombe juste avec le compteur, à l'euro près. */
export const gainAffiche = (b: Bilan): number =>
  Math.round(b.compteApres) - Math.round(b.compteAvant) + Math.round(b.depense);

/** Au premier tour, le joueur n'a réglé que la machine : la phrase ne parle que d'elle. */
export function phraseDuPremierTour(b: Bilan): string {
  switch (b.choix.appareils.machine) {
    case 'matin': return 'Ta machine a tourné le matin, au prix fort : ton panneau produit encore peu à cette heure.';
    case 'midi': return (b.flux.find((f) => f.periode === 'midi')?.reseauVersMaison ?? 0) >= 0.1
      ? 'Ta machine a tourné à midi : ton panneau ne suffisait pas, tu as acheté le reste au prix fort.'
      : 'Ta machine a tourné à midi, avec le courant de ton panneau.';
    case 'soir': return 'Ta machine a tourné la nuit : le courant était moins cher, mais Lili a mal dormi.';
  }
}
