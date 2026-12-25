import { describe, expect, it } from 'vitest';
import { jouer, nouvellePartie, NB_TOURS } from '../src/moteur/index';
import { bonneStrategie, decisionsCles } from '../src/strategies/index';
import { probabilitesMeteo } from '../src/strategies/bonne';
import { comparer } from '../src/strategies/comparaison';
import { jouerPartie } from '../src/strategies/partie';
import { panneauxPuisBatteries, STRATEGIES } from '../src/strategies/politiques';

const N = 60;
const lignes = comparer(N, [...STRATEGIES, { id: 'bonne', nom: 'Bonne', comptes: (g: number) => bonneStrategie(g).comptes }]);
const ligne = (id: string) => lignes.find((l) => l.id === id)!;

describe('équilibre du jeu', () => {
  it("aucune stratégie évidente ne gagne à tous les coups, même sans la bonne stratégie", () => {
    for (const s of STRATEGIES.filter((x) => x.evidente)) expect(ligne(s.id).gagneSansBonne, s.nom).toBeLessThan(0.5);
  });

  it('la bonne stratégie et le joueur attentif battent nettement le hasard', () => {
    expect(ligne('bonne').moyenne - ligne('hasard').moyenne).toBeGreaterThan(2000);
    expect(ligne('attentif').moyenne - ligne('hasard').moyenne).toBeGreaterThan(1500);
    // Pas seulement en moyenne : une mauvaise partie attentive vaut mieux qu'une bonne partie au hasard.
    expect(ligne('attentif').c10).toBeGreaterThan(ligne('hasard').c90);
  });

  it("ne rien acheter n'est pas la meilleure stratégie", () => {
    expect(ligne('attentif').moyenne).toBeGreaterThan(ligne('rien').moyenne + 500);
    expect(ligne('rien').gagneSansBonne).toBeLessThan(0.1);
  });

  it("l'énorme batterie finit sous la même installation sans batterie", () => {
    for (const panneaux of [0, 1, 3]) {
      const [avec, sans] = comparer(N, [
        { id: 'avec', nom: 'avec', creer: () => panneauxPuisBatteries(panneaux, true) },
        { id: 'sans', nom: 'sans', creer: () => panneauxPuisBatteries(panneaux, false) },
      ]);
      expect(avec!.moyenne, `${panneaux} achats de panneaux`).toBeLessThan(sans!.moyenne - 500);
      expect(avec!.gagne).toBe(0);
    }
  });
});

describe('bonneStrategie', () => {
  it('rend 41 comptes et 40 choix jouables, qui redonnent les mêmes comptes', () => {
    const { comptes, choix } = bonneStrategie(7);
    expect(comptes).toHaveLength(NB_TOURS + 1);
    expect(choix).toHaveLength(NB_TOURS);
    let etat = nouvellePartie(7);
    expect(comptes[0]).toBe(etat.compte);
    choix.forEach((c, i) => {
      etat = jouer(etat, c).etat;
      expect(etat.compte).toBeCloseTo(comptes[i + 1]!, 6);
    });
  });

  it('rend toujours la même chose, quel que soit ce qui a été calculé avant', () => {
    const avant = bonneStrategie(11);
    bonneStrategie(12);
    expect(bonneStrategie(11)).toEqual(avant);
  });

  it('ne lit que la prévision : les probabilités somment à 1 et suivent la confiance', () => {
    const etat = nouvellePartie(3);
    const p = probabilitesMeteo(etat);
    expect(p.soleil + p.nuages + p.gris).toBeCloseTo(1, 9);
    expect(p[etat.prevision.meteo]).toBeCloseTo(etat.prevision.confiance, 9);
    // Même état affiché, autre météo cachée : le premier choix ne change pas.
    const memes = Array.from({ length: 400 }, (_, g) => g + 1)
      .filter((g) => nouvellePartie(g).prevision.meteo === 'soleil' && nouvellePartie(g).prevision.confiance > 0.8);
    const cles = new Map<string, Set<string>>();
    for (const g of memes.slice(0, 25)) {
      const c = bonneStrategie(g).choix[0]!;
      const reelle = jouer(nouvellePartie(g), c).bilan.meteo;
      cles.set(reelle, (cles.get(reelle) ?? new Set()).add(JSON.stringify(c)));
    }
    expect(new Set([...cles.values()].flatMap((s) => [...s])).size).toBe(1);
  });
});

describe('decisionsCles', () => {
  it('rend 2 décisions lisibles pour chaque façon de jouer', () => {
    for (const s of STRATEGIES) for (const graine of [1, 2, 3, 4]) {
      const { historique } = jouerPartie(graine, s.creer(graine));
      const d = decisionsCles(historique, graine);
      expect(d, `${s.nom}, graine ${graine}`).toHaveLength(2);
      for (const x of d) {
        expect(x.tour).toBeGreaterThanOrEqual(0);
        expect(x.tour).toBeLessThan(NB_TOURS);
        expect(Number.isFinite(x.impact)).toBe(true);
        expect(x.texte).toMatch(/\d.*€/);
        expect(x.texte).not.toMatch(/NaN|undefined|[—–]/);
        expect(x.texte.length).toBeLessThan(150);
      }
      expect(Math.abs(d[0]!.impact)).toBeGreaterThanOrEqual(Math.abs(d[1]!.impact));
    }
  });

  it("accuse l'achat raté, avec le même effet que la partie rejouée sans lui", () => {
    // Un seul achat : une batterie très tardive, qui n'a pas le temps de se rembourser.
    const sans = jouerPartie(5, () => ({ appareils: { machine: 'soir', ballon: 'soir', voiture: 'soir' }, batterie: 'garder', achat: null, evenement: null }));
    const avec = jouerPartie(5, (e) => ({ appareils: { machine: 'soir', ballon: 'soir', voiture: 'soir' }, batterie: 'garder', achat: e.tour === 36 ? 'batterie' : null, evenement: null }));
    const d = decisionsCles(avec.historique, 5).find((x) => x.tour === 36)!;
    expect(d.impact).toBeLessThan(-1000);
    expect(d.impact).toBeCloseTo(avec.etat.compte - sans.etat.compte, -1);
    expect(d.texte).toContain("s'est pas remboursée");
  });
});
