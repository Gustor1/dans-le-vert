// Comparaison de stratégies sur les mêmes graines. Sert à `npm run simuler` et aux tests.
import type { FoyerId } from '../moteur/index';
import type { Politique } from './partie';
import { jouerPartie } from './partie';

export type Concurrente = { id: string; nom: string } & ({ creer: (graine: number) => Politique } | { comptes: (graine: number, foyer: FoyerId) => number[] });
export interface Ligne {
  id: string; nom: string; fins: number[];
  moyenne: number; c10: number; c90: number;
  /** année moyenne du premier compte ≥ 0, sur les parties qui y arrivent */
  anneeVert: number; partVert: number;
  gagne: number; gagneSansBonne: number;
}

const moyenne = (l: number[]): number => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN);
const centile = (l: number[], p: number): number => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))]!;

export function comparer(n: number, concurrentes: Concurrente[], foyer: FoyerId = 'martin', premiereGraine = 1): Ligne[] {
  const parties = concurrentes.map((s) =>
    Array.from({ length: n }, (_, i) => ('creer' in s ? jouerPartie(premiereGraine + i, s.creer(premiereGraine + i), foyer).comptes : s.comptes(premiereGraine + i, foyer))));
  const fins = parties.map((p) => p.map((c) => c.at(-1)!));
  const victoires = (exclue: string | null): number[] => {
    const v = concurrentes.map(() => 0);
    for (let i = 0; i < n; i++) {
      const enLice = concurrentes.flatMap((s, k) => (s.id === exclue ? [] : [k]));
      const max = Math.max(...enLice.map((k) => fins[k]![i]!));
      const premieres = enLice.filter((k) => fins[k]![i]! > max - 0.5);
      for (const k of premieres) v[k]! += 1 / premieres.length / n;
    }
    return v;
  };
  const gagne = victoires(null);
  const sansBonne = victoires('bonne');
  return concurrentes.map((s, k) => {
    const verts = parties[k]!.map((c) => c.findIndex((x) => x >= 0)).filter((t) => t > 0);
    return {
      id: s.id, nom: s.nom, fins: fins[k]!,
      moyenne: moyenne(fins[k]!), c10: centile(fins[k]!, 0.1), c90: centile(fins[k]!, 0.9),
      anneeVert: moyenne(verts.map((t) => Math.ceil(t / 2))), partVert: verts.length / n,
      gagne: gagne[k]!, gagneSansBonne: sansBonne[k]!,
    };
  });
}
