// npm run simuler [nombre de graines] : compare les stratégies sur les mêmes parties.
import { bonneStrategie } from '../src/strategies/bonne';
import { STRATEGIES } from '../src/strategies/politiques';
import { comparer } from '../src/strategies/comparaison';

const n = Math.max(1, Number(process.argv[2]) || 300);
const debut = performance.now();
const lignes = comparer(n, [...STRATEGIES, { id: 'bonne', nom: 'Bonne stratégie', comptes: (g: number) => bonneStrategie(g).comptes }]);

const eur = (x: number) => `${x < 0 ? '−' : '+'}${String(Math.abs(Math.round(x))).replace(/\B(?=(\d{3})+$)/g, ' ')} €`;
const cols = ['Stratégie', 'Gain moyen', '10e cent.', '90e cent.', 'Au vert', 'Gagne', 'Gagne*'];
const rangs = lignes.map((l) => [
  l.nom, eur(l.moyenne), eur(l.c10), eur(l.c90),
  l.partVert < 0.5 ? `jamais (${Math.round(l.partVert * 100)} %)` : `an ${l.anneeVert.toFixed(1).replace('.', ',')} (${Math.round(l.partVert * 100)} %)`,
  `${Math.round(l.gagne * 100)} %`, l.id === 'bonne' ? '' : `${Math.round(l.gagneSansBonne * 100)} %`,
]);
const larg = cols.map((c, i) => Math.max(c.length, ...rangs.map((r) => r[i]!.length)));
const ligne = (r: string[]) => r.map((x, i) => (i ? x.padStart(larg[i]!) : x.padEnd(larg[i]!))).join('  ');
console.log(`\n${n} parties par stratégie, mêmes graines pour toutes. Compte après 20 ans, installation payée.\n`);
console.log(ligne(cols));
console.log(larg.map((l) => '-'.repeat(l)).join('  '));
for (const r of rangs) console.log(ligne(r));
console.log(`\nGagne : part des parties où elle finit première. Gagne* : pareil, sans compter la bonne stratégie.`);
console.log(`Calcul : ${((performance.now() - debut) / 1000).toFixed(1).replace('.', ',')} s.`);
