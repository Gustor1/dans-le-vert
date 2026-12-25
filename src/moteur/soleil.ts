// Répartition de la production d'une journée moyenne, par demi-heure d'horloge (heure légale), somme 1.
import type { Saison } from './types';
const cloche = (lever: number, midi: number, coucher: number): number[] => {
  const l = Array.from({ length: 48 }, (_, i) => {
    const h = i / 2 + 0.25;
    return h <= lever || h >= coucher ? 0 : Math.max(0, Math.cos((Math.PI / 2) * (h < midi ? (midi - h) / (midi - lever) : (h - midi) / (coucher - midi)))) ** 1.4;
  });
  const s = l.reduce((a, b) => a + b, 0);
  return l.map((x) => x / s);
};
export const SOLEIL: Record<Saison, readonly number[]> = { ete: cloche(6.5, 13.5, 20.5), hiver: cloche(8, 12.6, 17) };
