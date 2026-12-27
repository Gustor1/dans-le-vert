// Une famille par fichier de test : vitest lance les fichiers en même temps.
import { describe, expect, it, vi } from 'vitest';
import { choixParDefaut, type Choix, type Etat, type FoyerId } from '../src/moteur/index';
import { bonneStrategie } from '../src/strategies/index';
import { comparer } from '../src/strategies/comparaison';
import { peutAcheter } from '../src/strategies/partie';
import { panneauxPuisBatteries, reglageAttentif, STRATEGIES } from '../src/strategies/politiques';

vi.setConfig({ testTimeout: 60000 });
const N = 24;

export const equilibre = (foyer: FoyerId) => describe(`équilibre du jeu : ${foyer}`, () => {
  const annees: number[] = [];
  const bonne = (graine: number, f: FoyerId): number[] => {
    const { comptes } = bonneStrategie(graine, f);
    const vert = comptes.findIndex((c) => c >= 0);
    annees.push(vert < 0 ? Infinity : Math.ceil(vert / 2));
    return comptes;
  };
  const lignes = comparer(N, [...STRATEGIES, { id: 'bonne', nom: 'Bonne', comptes: bonne }], foyer);
  const ligne = (id: string) => lignes.find((l) => l.id === id)!;

  it('aucune stratégie évidente ne gagne à tous les coups, même sans la bonne stratégie', () => {
    for (const s of STRATEGIES.filter((x) => x.evidente)) expect(ligne(s.id).gagneSansBonne, s.nom).toBeLessThan(0.5);
  });

  it('les bons choix battent nettement le hasard, pas seulement en moyenne', () => {
    expect(ligne('bonne').moyenne - ligne('hasard').moyenne).toBeGreaterThan(3000);
    expect(ligne('attentif').moyenne - ligne('hasard').moyenne).toBeGreaterThan(2000);
    expect(ligne('attentif').c10).toBeGreaterThan(ligne('hasard').c90);
  });

  it('la bonne stratégie fait mieux que toutes les autres et passe au vert, en général avant la fin de l\'an 18', () => {
    for (const s of STRATEGIES) expect(ligne('bonne').moyenne, s.nom).toBeGreaterThan(ligne(s.id).moyenne);
    expect(ligne('bonne').partVert).toBeGreaterThan(0.9);
    expect(annees.filter((a) => a <= 18).length / N).toBeGreaterThan(0.6);
  });

  it('ne rien acheter n\'est pas la meilleure stratégie', () => {
    expect(ligne('attentif').moyenne).toBeGreaterThan(ligne('rien').moyenne + 500);
    expect(ligne('rien').gagneSansBonne).toBeLessThan(0.1);
  });

  it('l\'énorme batterie finit sous la même installation sans batterie', () => {
    // Avec 3 achats de panneaux, il ne reste de la place que pour une ou deux batteries : ce n'est plus une énorme batterie.
    for (const panneaux of [0, 1]) {
      const [avec, sans] = comparer(N, [
        { id: 'avec', nom: 'avec', creer: () => panneauxPuisBatteries(panneaux, true) },
        { id: 'sans', nom: 'sans', creer: () => panneauxPuisBatteries(panneaux, false) },
      ], foyer);
      expect(avec!.moyenne, `${panneaux} achats de panneaux`).toBeLessThan(sans!.moyenne - 500);
      expect(avec!.gagne).toBe(0);
    }
  });

  it('le pilotage aide surtout qui garde les heures de départ, et ne paie pas pour qui choisit bien ses heures', () => {
    const jeu = (attentif: boolean, pilotage: boolean) => () => {
      const file: ('panneau' | 'pilotage')[] = pilotage ? ['panneau', 'panneau', 'pilotage'] : ['panneau', 'panneau'];
      return (e: Etat): Choix => ({
        ...(attentif ? reglageAttentif(e) : choixParDefaut(e)), achats: file[0] && peutAcheter(e, file[0]) ? [file.shift()!] : [],
      });
    };
    const [distrait, distraitPilote, attentif, attentifPilote] = comparer(N, [
      { id: 'a', nom: '', creer: jeu(false, false) }, { id: 'b', nom: '', creer: jeu(false, true) },
      { id: 'c', nom: '', creer: jeu(true, false) }, { id: 'd', nom: '', creer: jeu(true, true) },
    ], foyer).map((l) => l.moyenne);
    expect(distraitPilote! - distrait!).toBeGreaterThan(attentifPilote! - attentif! + 200);
    expect(distraitPilote!).toBeGreaterThan(distrait! - 100);
    expect(attentif!).toBeGreaterThan(attentifPilote!);
  });
});
