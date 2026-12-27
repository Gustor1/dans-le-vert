import { describe, expect, it } from 'vitest';
import { LISTE_FOYERS, TOURS_POINT, choixParDefaut, confort, coutsAppareil, defis, empechement, faireLePoint, preparer, saisonDuTour } from '../src/moteur';
import type { Etat } from '../src/moteur';
import { jouerPartie } from '../src/strategies/partie';
import { STRATEGIES } from '../src/strategies/politiques';

const IDS = LISTE_FOYERS.map((f) => f.id);
const strat = (id: string) => STRATEGIES.find((s) => s.id === id)!;
/** Les états aux trois points d'une partie. */
function etats(id: string, graine: number, foyer: (typeof IDS)[number]): Etat[] {
  const vus: Etat[] = [];
  const p = strat(id).creer(graine);
  jouerPartie(graine, (e) => { const c = p(e); if (TOURS_POINT.includes(e.tour)) vus.push(preparer(e, { achats: [], evenement: c.evenement }).etat); return c; }, foyer);
  return vus;
}

describe('le point', () => {
  it('propose des heures permises, jamais pires pour la famille, et vraiment moins chères', () => {
    let vues = 0;
    for (const foyer of IDS) for (const id of ['rien', 'hasard']) for (const graine of [1, 2]) for (const e of etats(id, graine, foyer)) {
      const choix = choixParDefaut(e), prochain = e.historique.at(-1)!.choix;
      const p = faireLePoint(e, choix, prochain);
      for (const c of p.corrections) {
        vues++;
        const saison = saisonDuTour(c.tour);
        expect(c.saison).toBe(saison);
        expect(empechement(e, c.appareil, saison, c.a)).toBeNull();
        expect(confort(e.foyer, c.appareil, saison, c.a)).toBeGreaterThanOrEqual(Math.min(0, confort(e.foyer, c.appareil, saison, c.de)));
        expect(c.repos || c.euros >= 10).toBe(true);
        const l = coutsAppareil({ ...e, tour: c.tour, evenement: null, prevision: { meteo: 'nuages', confiance: 1 } }, (c.tour === e.tour ? choix : prochain).appareils, c.appareil, 'garder');
        if ((c.tour === e.tour ? choix : prochain).batterie === 'garder') expect(l[c.de * 2]! - l[c.a * 2]!).toBeCloseTo(c.euros, 6);
      }
    }
    expect(vues).toBeGreaterThan(10);
  });
  it('se tait une fois les heures corrigées', () => {
    for (const foyer of IDS) for (const e of etats('rien', 3, foyer)) {
      let choix = choixParDefaut(e), prochain = e.historique.at(-1)!.choix;
      for (let k = 0; k < 8; k++) {
        const c = faireLePoint(e, choix, prochain).corrections[0];
        if (!c) break;
        if (c.tour === e.tour) choix = { ...choix, appareils: { ...choix.appareils, [c.appareil]: c.a } };
        else prochain = { ...prochain, appareils: { ...prochain.appareils, [c.appareil]: c.a } };
      }
      expect(faireLePoint(e, choix, prochain).corrections).toEqual([]);
    }
  });
  it('ne conseille que des achats remboursés avant la fin', () => {
    for (const foyer of IDS) for (const id of ['rien', 'attentif', 'enorme-batterie']) for (const e of etats(id, 4, foyer)) {
      const { achat } = faireLePoint(e, choixParDefaut(e), e.historique.at(-1)!.choix);
      if (e.compte < -5900) expect(faireLePoint(e, choixParDefaut(e), e.historique.at(-1)!.choix)).toMatchObject({ achat: null, tropDeDettes: true });
      if (achat) expect(achat.ans).toBeLessThanOrEqual((40 - e.tour) / 2);
    }
  });
  it('suivre les corrections d\'argent rapporte plus que garder ses réglages', () => {
    for (const foyer of IDS) {
      let avec = 0, sans = 0;
      for (const graine of [1, 2, 3, 4]) {
        sans += jouerPartie(graine, choixParDefaut, foyer).etat.compte;
        // comme le jeu : chaque saison reprend les heures de la même saison un an plus tôt
        let aVenir: Record<number, Partial<Record<string, number>>> = {};
        avec += jouerPartie(graine, (e) => {
          const base = choixParDefaut(e);
          let c = { ...base, appareils: { ...(e.historique.at(-2)?.choix.appareils ?? base.appareils), ...aVenir[e.tour] } };
          if (TOURS_POINT.includes(e.tour)) {
            for (const x of faireLePoint(e, c, e.historique.at(-1)!.choix).corrections) {
              if (x.repos) continue; // une vraie nuit ou une douche chaude peut coûter un peu
              if (x.tour === e.tour) c = { ...c, appareils: { ...c.appareils, [x.appareil]: x.a } };
              else aVenir = { ...aVenir, [x.tour]: { ...aVenir[x.tour], [x.appareil]: x.a } };
            }
          }
          return c;
        }, foyer).etat.compte;
      }
      expect(avec, foyer).toBeGreaterThanOrEqual(sans);
    }
  });
});

describe('les défis', () => {
  it('sont à la portée d\'un joueur attentif, pas d\'une recette toute faite', () => {
    for (const foyer of IDS) {
      const reussis = (id: string): number => [1, 2, 3, 4, 5].filter((g) => defis(jouerPartie(g, strat(id).creer(g), foyer).etat).every((d) => d.etat === 'gagne')).length;
      expect(reussis('attentif'), foyer).toBeGreaterThanOrEqual(4);
      for (const id of ['rien', 'tout', 'enorme-batterie', 'panneaux', 'peu-a-peu', 'hasard']) expect(reussis(id), `${foyer} ${id}`).toBe(0);
    }
  }, 30000);
  it('ne se gagnent qu\'à la fin, et gardent des textes courts', () => {
    for (const foyer of IDS) for (const e of etats('attentif', 1, foyer)) for (const d of defis(e)) {
      expect(d.etat).not.toBe('gagne');
      expect(d.part).toBeGreaterThanOrEqual(0);
      expect(d.part).toBeLessThanOrEqual(1);
      expect(`${d.titre} ${d.avance}`).not.toMatch(/undefined|NaN/);
      expect(d.titre.length).toBeLessThan(75);
    }
  });
});
