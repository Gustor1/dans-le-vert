// Répartition de la production d'une journée moyenne, par demi-heure d'horloge (heure légale, donc décalée l'été).
// Calcul de géométrie solaire fait pour le jeu : Strasbourg (48,58° N, 7,75° E), plein sud, 35°, moyenne sur la saison.
// Ce n'est pas une mesure. Midi solaire : vers 13 h 30 l'été, 12 h 30 l'hiver.
import type { Saison } from './types';

const table: Record<Saison, readonly number[]> = {
  ete: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0005, 0.0014, 0.0031, 0.0075, 0.0134, 0.0201, 0.0271, 0.0342, 0.0412, 0.0479, 0.0539, 0.059, 0.0631, 0.0658, 0.0672, 0.0669, 0.0653, 0.0623, 0.0581, 0.0528, 0.0467, 0.0399, 0.0329, 0.0258, 0.0189, 0.0127, 0.0073, 0.0031, 0.0014, 0.0005, 0, 0, 0, 0, 0, 0],
  hiver: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0002, 0.0014, 0.0048, 0.0119, 0.0234, 0.0352, 0.0465, 0.0572, 0.0667, 0.0745, 0.08, 0.0831, 0.0832, 0.0811, 0.0762, 0.069, 0.06, 0.0496, 0.0385, 0.0265, 0.0156, 0.0089, 0.0043, 0.0015, 0.0005, 0.0002, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
const ramener = (l: readonly number[]): readonly number[] => { const s = l.reduce((a, b) => a + b, 0); return l.map((x) => x / s); };
/** 48 parts, somme 1. */
export const SOLEIL: Record<Saison, readonly number[]> = { ete: ramener(table.ete), hiver: ramener(table.hiver) };
