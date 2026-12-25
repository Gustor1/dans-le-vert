import { describe, expect, it } from 'vitest';
import { DONNEES } from '../src/donnees';
import { BATTERIES, TOITS, prixMoyen, simulerProjet, type Projet } from '../src/moteur';
import { avis, bilanBatterie, constats } from '../src/ui/constats';

const FOYERS = ['martin', 'weber', 'diallo'] as const;
const base: Projet = { foyer: 'martin', toit: TOITS[3]!, batterie: 0, habitudes: 'soleil', voiture: false, hausse: 0.02 };
const tous: Projet[] = FOYERS.flatMap((foyer) => [false, true].flatMap((voiture) => TOITS.flatMap((toit) => BATTERIES.flatMap((batterie) =>
  (['avant', 'soleil'] as const).map((habitudes) => ({ ...base, foyer, voiture, toit, batterie, habitudes }))))));
const toit = (id: string) => TOITS.find((t) => t.id === id)!;

describe('atelier', () => {
  it('équilibre l\'énergie de chaque projet, saison par saison', () => {
    for (const p of tous) {
      const { energie } = simulerProjet(p);
      for (const e of [energie, energie.ete, energie.hiver]) {
        expect(e.produite + e.achetee).toBeCloseTo(e.consommee + e.vendue + e.pertes, 6);
      }
      expect(energie.produite).toBeCloseTo(p.toit.kwc * DONNEES.productionAnnuelle.valeur, 6);
    }
  });
  it('ne rien changer ne rapporte et ne coûte rien', () => {
    for (const foyer of FOYERS) for (const c of simulerProjet({ ...base, foyer, toit: toit('aucun'), habitudes: 'avant' }).comptes) expect(c).toBeCloseTo(0, 6);
  });
  it('les bons horaires ne font jamais moins bien que les anciens', () => {
    for (const p of tous.filter((x) => x.habitudes === 'avant')) {
      expect(simulerProjet({ ...p, habitudes: 'soleil' }).parAn).toBeGreaterThanOrEqual(simulerProjet(p).parAn - 0.01);
    }
  });
  it('garde les conclusions réelles', () => {
    for (const foyer of FOYERS) {
      const an = (id: string, batterie = 0) => simulerProjet({ ...base, foyer, toit: toit(id), batterie }).rembourse ?? 99;
      expect(an('kit')).toBeLessThan(8);
      expect(an('moyen')).toBeGreaterThan(15); // 1,1 centime le kWh vendu : 3 kWc sont longs à rembourser
      expect(an('kit', 10)).toBe(99);
      // une énorme batterie coûte plus qu'elle ne rapporte, même au prix bas de 400 €/kWh
      const b = bilanBatterie({ ...base, foyer, batterie: 10 });
      expect(b.apport).toBeLessThan(10 * 400);
    }
  });
  it('utilise une part plausible du soleil avec 3 kWc', () => {
    for (const foyer of FOYERS) {
      const { solaireUtilisee, produite } = simulerProjet({ ...base, foyer }).energie;
      expect(solaireUtilisee / produite).toBeGreaterThan(0.35);
      expect(solaireUtilisee / produite).toBeLessThan(0.65);
    }
  });
  it('la batterie sert beaucoup moins l\'hiver', () => {
    const { ete, hiver } = simulerProjet({ ...base, batterie: 5 }).energie;
    expect(hiver.stockee).toBeLessThan(ete.stockee / 2);
  });
  it('payer moins cher rembourse plus vite', () => {
    const cher = simulerProjet(base), brade = simulerProjet({ ...base, prixPaye: prixMoyen(base) - 2000 });
    expect(brade.rembourse!).toBeLessThan(cher.rembourse!);
    expect(brade.comptes[20]! - cher.comptes[20]!).toBeCloseTo(2000, 6);
  });
  it('dit toujours quelque chose, sans trou ni contradiction', () => {
    for (const p of tous) {
      const r = simulerProjet(p), c = constats(p, r);
      expect(c.length).toBeGreaterThan(0);
      for (const phrase of c) { expect(phrase).not.toMatch(/NaN|undefined|null|Infinity/); expect(phrase.length).toBeLessThan(150); }
      if (!p.toit.panneaux) expect(avis(p, r)).toBe(p.batterie ? 'jamais' : 'rien');
    }
  });
});
