import { describe, expect, it } from 'vitest';
import { DONNEES } from '../src/donnees';
import { EFFET_NEUTRE, effetEvenement, tirerEvenement } from '../src/evenements';
import { JOURS } from '../src/moteur/hypotheses';
import type { Achat, Bilan, Etat, Evenement } from '../src/moteur/types';

function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function etatFactice(p: Partial<Etat> = {}): Etat {
  return {
    graine: 1, foyer: 'martin', tour: 0, compte: -1500, puissance: 0.5, panneaux: 1, batterie: 1, batterieNeuve: 1, pilotage: false,
    voiture: false, moral: 60, prixPlein: 0.2142, prixCreux: 0.1589, prixVente: 0.011, prevision: { meteo: 'soleil', confiance: 0.7 },
    evenement: null, anneeVert: null, historique: [], interne: {}, ...p,
  };
}
const bilan = (tour: number, evenement: string | null, achat: Achat | null = null) =>
  ({ tour, choix: { appareils: { machine: 13, ballon: 13, voiture: 2 }, batterie: 'garder', achat, evenement } }) as unknown as Bilan;

type Politique = (e: Evenement, alea: () => number) => string;
const auHasard: Politique = (e, alea) => e.options[Math.floor(alea() * e.options.length)]!.id;
interface Tire { tour: number; e: Evenement; choisi: string }

function partie(graine: number, politique: Politique = auHasard): Tire[] {
  const alea = hasard(graine);
  const joueur = hasard(graine + 1e6);
  const etat = etatFactice({ graine });
  const tires: Tire[] = [];
  for (let t = 0; t < 40; t++) {
    etat.tour = t;
    etat.evenement = tirerEvenement(etat, alea);
    const choisi = etat.evenement ? politique(etat.evenement, joueur) : null;
    if (etat.evenement) tires.push({ tour: t, e: etat.evenement, choisi: choisi! });
    const tirage = joueur();
    const achat: Achat | null = tirage < 0.05 ? 'batterie' : tirage < 0.15 ? 'panneau' : null;
    if (achat === 'batterie') { etat.batterieNeuve += 2; etat.batterie += 2; }
    if (achat === 'panneau') { etat.puissance += 1; etat.panneaux += 2; }
    etat.historique.push(bilan(t, choisi, achat));
  }
  return tires;
}
const parties = Array.from({ length: 1000 }, (_, g) => partie(g + 1));
const reparer: Politique = (e, alea) => (e.type === 'panne' ? 'panne-reparer' : auHasard(e, alea));

describe('tirage sur 1 000 parties', () => {
  it('donne au moins 5 événements, environ un tour sur 5, jamais dans les 3 premiers tours', () => {
    const p = Array.from({ length: 1000 }, (_, g) => partie(g + 1, reparer));
    for (const tires of [...p, ...parties]) {
      expect(tires.length).toBeGreaterThanOrEqual(5);
      expect(tires[0]!.tour).toBeGreaterThanOrEqual(3);
    }
    const frequence = p.reduce((s, x) => s + x.length, 0) / (1000 * 40);
    expect(frequence).toBeGreaterThan(0.16);
    expect(frequence).toBeLessThan(0.24);
  });

  it("n'en met jamais deux de suite, sauf la même panne non réparée", () => {
    for (const tires of parties) for (let i = 1; i < tires.length; i++) {
      const [a, b] = [tires[i - 1]!, tires[i]!];
      if (a.choisi === 'panne-attendre' && a.tour < 39) {
        expect(b.tour).toBe(a.tour + 1);
        expect(b.e.type).toBe('panne');
      } else expect(b.tour - a.tour).toBeGreaterThan(1);
    }
  });

  it('respecte les saisons, et une seule panne entre les années 11 et 13', () => {
    for (const tires of parties) {
      for (const { tour, e } of tires) {
        if (e.type === 'canicule') expect(tour % 2).toBe(0);
        if (e.type === 'hiver-gris') expect(tour % 2).toBe(1);
      }
      const pannes = tires.filter((x) => x.e.type === 'panne');
      expect(pannes[0]!.tour).toBeGreaterThanOrEqual(20);
      expect(pannes[0]!.tour).toBeLessThanOrEqual(25);
      const reparations = pannes.filter((x) => x.choisi === 'panne-reparer');
      expect(reparations.length).toBeLessThanOrEqual(1);
      if (reparations[0]) expect(pannes.at(-1)).toBe(reparations[0]);
    }
  });

  it('montre les cinq types et limite les hausses et la batterie', () => {
    expect(new Set(parties.flat().map((x) => x.e.type)).size).toBe(5);
    for (const tires of parties) {
      expect(tires.filter((x) => x.e.type === 'hausse-prix').length).toBeLessThanOrEqual(2);
      const b = tires.filter((x) => x.e.type === 'batterie-vieillit');
      expect(b.length).toBeLessThanOrEqual(2);
      if (b[0]) expect(b[0].tour).toBeGreaterThanOrEqual(24);
      if (b[1]) expect(b[0]!.choisi).toBe('batterie-garder');
    }
  });

  it('est reproductible avec la même graine', () => expect(partie(7)).toEqual(partie(7)));

  it('garde des textes courts, tutoyés, sans tiret long ni émoji', () => {
    for (const { e } of parties.flat()) {
      expect(e.titre.length).toBeLessThanOrEqual(28);
      expect(e.texte.length, e.texte).toBeLessThanOrEqual(110);
      expect(e.options.length).toBeGreaterThanOrEqual(2);
      expect(e.options.length).toBeLessThanOrEqual(3);
      for (const o of e.options) {
        expect(o.titre.length, o.titre).toBeLessThanOrEqual(24);
        expect(o.detail.length, o.detail).toBeLessThanOrEqual(60);
        expect(Number.isFinite(o.cout) && o.cout >= 0).toBe(true);
      }
      const tout = [e.titre, e.texte, ...e.options.flatMap((o) => [o.titre, o.detail])].join(' ');
      expect(tout).not.toMatch(/[—–]|\p{Extended_Pictographic}|\bvo(us|tre|s)\b/iu);
    }
  });
});

describe('effets', () => {
  it('sont neutres pour une option inconnue, et le coût est celui affiché', () => {
    expect(effetEvenement(etatFactice(), 'rien')).toEqual(EFFET_NEUTRE);
    for (const { e } of parties.flat()) for (const o of e.options) {
      expect(effetEvenement(etatFactice({ evenement: e, puissance: 9 }), o.id).cout).toBe(o.cout);
    }
  });

  it("calcule l'onduleur et la batterie avec DONNEES", () => {
    const etat = etatFactice({ puissance: 3, batterieNeuve: 5 });
    expect(effetEvenement(etat, 'panne-reparer').cout).toBe(DONNEES.coutOnduleur.valeur * 3);
    const b = effetEvenement(etat, 'batterie-remplacer');
    expect(b.cout).toBe(DONNEES.coutBatterie.valeur * 5);
    expect(b.batterieRemplacee).toBe(true);
    const apres = etatFactice({ puissance: 3, tour: 21, historique: [bilan(20, 'panne-attendre')] });
    expect(effetEvenement(apres, 'panne-reparer').cout).toBeLessThan(DONNEES.coutOnduleur.valeur * 3);
  });
});

// Petit calcul à la main, avec des ordres de grandeur du jeu : le bon choix dépend de la situation.
describe('dilemmes', () => {
  /** Coût d'une option en € : dépense + courant du soir acheté sur la saison. */
  const coutSoir = (id: string, soirKwh: number, solaireSoirKwh: number, prix: number) => {
    const jours = JOURS[id.startsWith('gris') ? 'hiver' : 'ete'];
    const e = effetEvenement(etatFactice(), id);
    return e.cout + Math.max(0, soirKwh * e.facteurConsoSoir - solaireSoirKwh) * jours * prix;
  };
  it('canicule : la clim gagne avec une grosse batterie, le ventilateur sans', () => {
    expect(coutSoir('canicule-clim', 2.2, 5, 0.23)).toBeLessThan(coutSoir('canicule-ventilateur', 2.2, 5, 0.23));
    expect(coutSoir('canicule-clim', 2.2, 0.5, 0.23)).toBeGreaterThan(coutSoir('canicule-ventilateur', 2.2, 0.5, 0.23));
  });
  it('film et veilles : rentables quand le courant est cher, pas toujours au début', () => {
    expect(coutSoir('gris-rien', 3.6, 0, 0.22)).toBeLessThan(coutSoir('gris-film', 3.6, 0, 0.22));
    expect(coutSoir('gris-rien', 3.6, 0, 0.33)).toBeGreaterThan(coutSoir('gris-film', 3.6, 0, 0.33));
    expect(coutSoir('prix-laisser', 3.6, 4, 0.24)).toBeLessThan(coutSoir('prix-veilles', 3.6, 4, 0.24));
    expect(coutSoir('prix-laisser', 3.6, 0.3, 0.3)).toBeGreaterThan(coutSoir('prix-veilles', 3.6, 0.3, 0.3));
  });
  it('panne : attendre un été peut payer avec un très grand toit, pas avec un petit', () => {
    const perte = (kwc: number) => {
      const prod = 737 * kwc; // kWh d'un été
      const utile = (p: number) => Math.min(p * 0.8, 2600);
      return (utile(prod) - utile(prod * 0.3)) * 0.27;
    };
    const remise = (kwc: number) => {
      const avant = effetEvenement(etatFactice({ puissance: kwc }), 'panne-reparer').cout;
      return avant - effetEvenement(etatFactice({ puissance: kwc, historique: [bilan(21, 'panne-attendre')] }), 'panne-reparer').cout;
    };
    expect(perte(1.5)).toBeGreaterThan(remise(1.5));
    expect(perte(9)).toBeLessThan(remise(9));
  });
  it('batterie : ménager gagne tôt, continuer à fond gagne tard', () => {
    // capacité cumulée jusqu'au tour 40, elle lâche environ 6 tours plus tard
    const menager = (tour: number) => effetEvenement(etatFactice(), 'batterie-menager').facteurBatterie * (40 - tour);
    const lachee = effetEvenement(etatFactice({ historique: [bilan(24, 'batterie-garder')] }), 'batterie-finir').facteurBatterie;
    const garder = (tour: number) => Math.min(6, 40 - tour) + lachee * Math.max(0, 34 - tour);
    expect(menager(24)).toBeGreaterThan(garder(24));
    expect(menager(33)).toBeLessThan(garder(33));
  });
});
