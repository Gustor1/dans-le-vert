import { FOYERS, appareilDuFoyer, bruit, direHeure, recouvrement, SOLEIL } from '../moteur';
import type { Appareil, Bilan, FoyerId, Heure, Meteo, Saison } from '../moteur/types';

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
export const cetteSaison = (s: Saison): string => (s === 'ete' ? 'cet été' : 'cet hiver');
export const moisSaison = (s: Saison): string => (s === 'ete' ? 'avril à octobre' : 'novembre à mars');
export const NOMS_APPAREILS: Record<Appareil, string> = { machine: 'Machine', ballon: 'Chauffe-eau', voiture: 'Voiture' };

/** « Lili », « Lili et Paul », « Lili, Paul et Nora ». */
export const liste = (l: readonly string[]): string => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
export const finDe = (h: Heure, duree: number): Heure => (h + duree) % 24;
export const deA = (debut: Heure, fin: Heure): string => `de ${direHeure(debut)} à ${direHeure(fin)}`;

export type Tarif = 'creuses' | 'pleines' | 'cheval';
export function tarif(foyer: FoyerId, saison: Saison, h: Heure, duree: number): Tarif {
  const n = recouvrement(h, duree, FOYERS[foyer].heuresCreuses[saison]);
  return n >= duree ? 'creuses' : n > 0 ? 'cheval' : 'pleines';
}
export type Ensoleillement = 'plein' | 'peu' | 'sans';
/** Soleil moyen pendant l'appareil, comparé au meilleur moment de la journée. Sous un ciel gris, jamais « plein soleil ». */
export function ensoleillement(saison: Saison, meteo: Meteo, h: Heure, duree: number): Ensoleillement {
  const n = Math.round(duree * 2), sommet = Math.max(...SOLEIL[saison]);
  let s = 0;
  for (let k = 0; k < n; k++) s += SOLEIL[saison][(Math.round(h * 2) + k) % 48]!;
  const part = s / n / sommet;
  return part < 0.08 ? 'sans' : part >= 0.6 && meteo !== 'gris' ? 'plein' : 'peu';
}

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
  const h = b.heures.machine;
  const { duree } = appareilDuFoyer(FOYERS[b.foyer], 'machine', b.saison);
  const t = tarif(b.foyer, b.saison, h, duree);
  const soleil = ensoleillement(b.saison, b.meteo, h, duree);
  const reveilles = bruit(b.foyer, h).map((x) => x.qui);
  const prix = { creuses: 'en heures creuses, moins chères', pleines: 'en heures pleines, au prix fort', cheval: 'à cheval sur les deux prix' }[t];
  const suite = reveilles.length ? `Mais ${liste(reveilles)} ${reveilles.length > 1 ? 'ont' : 'a'} mal dormi.`
    : soleil === 'plein' ? 'Ton panneau l\'a aidée.'
    : soleil === 'peu' ? 'Ton panneau l\'a aidée un petit peu.'
    : 'Et sans soleil pour l\'aider.';
  return `Ta machine a tourné ${deA(h, finDe(h, duree))}, ${prix}. ${suite}`;
}
