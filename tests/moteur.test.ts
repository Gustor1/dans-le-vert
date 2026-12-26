import { describe, expect, it, vi } from 'vitest';
import { DONNEES } from '../src/donnees';
import { HYPOTHESES } from '../src/evenements/index';
import { facteurMeteo, meteoDuTour, mulberry32 } from '../src/moteur/alea';
import { appareilsReference, compterEuros, factureReference, fraisVente } from '../src/moteur/economie';
import { appareilDuFoyer, consommationDuJour, echangesDuJour, pasCreux, productionDuJour, repartirProduction, simulerJournee, totaliser } from '../src/moteur/energie';
import { FREQUENCE_EXTREME, JOURS, PROBA_METEO } from '../src/moteur/hypotheses';
import {
  achatRefuse, foyerDe, LIMITE_DETTE, LISTE_FOYERS, NB_TOURS, PUISSANCE_MAX, SOLEIL, accepter, bruit, choixParDefaut, confort, dansPlages, direHeure,
  coutsAppareil, douchesDuJour, empechement, humeur, jouer, nouvellePartie, offres, penible, preparer, recouvrement, rentabilite, voitureLa,
  type Appareil, type Bilan, type Choix, type Etat, type Evenement, type FluxPeriode, type FoyerId, type Heure, type ModeBatterie,
  type Saison, type TotauxEnergie,
} from '../src/moteur/index';

vi.setConfig({ testTimeout: 60000 });

const EPS = 1e-6;
const HEURES: Heure[] = Array.from({ length: 48 }, (_, i) => i / 2);
const SAISONS: Saison[] = ['ete', 'hiver'];
const IDS: FoyerId[] = LISTE_FOYERS.map((f) => f.id);
type Heures = Record<Appareil, Heure>;
const MODES: ModeBatterie[] = ['garder', 'vendre'];
const un = <T>(alea: () => number, l: readonly T[]): T => l[Math.floor(alea() * l.length)]!;
const heuresAuHasard = (alea: () => number): Heures => ({ machine: un(alea, HEURES), ballon: un(alea, HEURES), voiture: un(alea, HEURES) });
const somme = (l: Iterable<number>): number => [...l].reduce((a, b) => a + b, 0);

/** `pilote` : le pilotage cherche des centaines d'heures par tour, on ne l'achète que là où il compte. */
function auHasard(etat: Etat, alea: () => number, pilote = false): Choix {
  const possibles = offres(etat).filter((o) => o.possible && (pilote || o.achat !== 'pilotage')).map((o) => o.achat);
  const c: Choix = {
    appareils: accepter(etat, heuresAuHasard(alea)),
    batterie: un(alea, MODES),
    achats: possibles.length && alea() < 0.3 ? [un(alea, possibles)] : [],
    evenement: etat.evenement ? un(alea, etat.evenement.options.filter((o) => !o.refus)).id : null,
  };
  return achatRefuse(etat, c) ? { ...c, achats: [] } : c;
}

function verifierTotaux(t: TotauxEnergie) {
  expect(Math.abs(t.produite + t.achetee - t.consommee - t.vendue - t.pertes)).toBeLessThan(EPS);
  expect(Math.min(...Object.values(t))).toBeGreaterThanOrEqual(-1e-9);
}

function verifierFlux(flux: FluxPeriode[], capacite: number) {
  expect(flux.map((f) => f.periode)).toEqual(['matin', 'midi', 'soir', 'nuit']);
  let stock = flux[3]!.stock; // journée cyclique
  for (const f of flux) {
    const { periode: _p, ...valeurs } = f;
    expect(Math.min(...Object.values(valeurs))).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.abs(f.production - f.panneauxVersMaison - f.panneauxVersBatterie - f.panneauxVersReseau)).toBeLessThan(EPS);
    expect(Math.abs(f.consommation - f.panneauxVersMaison - f.batterieVersMaison - f.reseauVersMaison)).toBeLessThan(EPS);
    expect(Math.abs(f.stock - stock - f.panneauxVersBatterie + f.pertes + f.batterieVersMaison)).toBeLessThan(EPS);
    expect(f.achatCreux).toBeLessThanOrEqual(f.reseauVersMaison + 1e-9);
    expect(f.stock).toBeLessThanOrEqual(capacite + 1e-9);
    stock = f.stock;
  }
}

function figer<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(figer); }
  return o;
}

/** Sans les phrases, testées ailleurs. */
const tour = (e: Etat, c: Choix) => jouer(e, c, { phrase: false });

function partie(graine: number, choisir: (e: Etat) => Choix, depart = nouvellePartie(graine, IDS[graine % IDS.length])): { etat: Etat; bilans: Bilan[] } {
  let etat = depart;
  while (etat.tour < NB_TOURS) etat = tour(etat, choisir(etat)).etat;
  return { etat, bilans: etat.historique };
}

/** Euros d'une saison de temps moyen, sans hasard. Heures non précisées : celles d'avant le jeu. */
function saisonType(o: { foyer?: FoyerId; saison?: Saison; kwc: number; batterie: number; mode?: ModeBatterie; heures?: Partial<Heures>; voiture?: boolean }) {
  const { foyer = 'martin', saison = 'ete', kwc, batterie, mode = 'garder', voiture = false } = o;
  const production = repartirProduction(saison, productionDuJour(saison, kwc, 1));
  const conso = consommationDuJour(foyer, saison, { ...appareilsReference(foyer), ...o.heures }, voiture);
  const prix = { plein: DONNEES.prixPlein.valeur, creux: DONNEES.prixCreux.valeur, vente: DONNEES.prixVente.valeur };
  return compterEuros(simulerJournee(production, conso, pasCreux(foyer, saison), batterie, mode), saison, 0, prix).gain;
}
/** Le mieux possible sans rien imposer de pénible : ballon et machine cherchés sur toute l'horloge. */
function mieux(o: { foyer: FoyerId; saison: Saison; kwc: number; batterie: number; mode?: ModeBatterie }): number {
  const permis = (a: Appareil) => HEURES.filter((h) => !penible(o.foyer, a, o.saison, h));
  let heures: Partial<Heures> = {};
  let max = -Infinity;
  for (const a of ['ballon', 'machine', 'ballon'] as const) for (const h of permis(a)) {
    const g = saisonType({ ...o, heures: { ...heures, [a]: h } });
    if (g > max) { max = g; heures = { ...heures, [a]: h }; }
  }
  return max;
}

const typeEvenement = (id: string | null) => (id?.startsWith('canicule') ? 'canicule' : id?.startsWith('gris') ? 'hiver-gris' : null);

describe('horloge', () => {
  it('passe minuit sans se perdre', () => {
    const nuit = [{ debut: 22, fin: 6 }];
    expect([21.5, 22, 23.5, 0, 5.5, 6].map((h) => dansPlages(h, nuit))).toEqual([false, true, true, true, true, false]);
    expect(recouvrement(23, 2, nuit)).toBe(2);
    expect(recouvrement(21, 2, nuit)).toBe(1);
    expect(recouvrement(5, 3, nuit)).toBe(1);
    expect(recouvrement(23.5, 2, [{ debut: 1, fin: 6 }])).toBe(0.5);
    expect([0, 13, 13.5].map(direHeure).join()).toBe('minuit,13\u00a0h,13\u00a0h\u00a030');
  });

  it('une machine lancée à 23 h 30 consomme avant et après minuit, pas ailleurs', () => {
    for (const foyer of IDS) for (const saison of SAISONS) {
      const c = (machine: Heure) => consommationDuJour(foyer, saison, { machine, ballon: 12, voiture: 12 }, false);
      const ecart = Array.from(c(23.5), (x, i) => x - c(12)[i]!);
      const plus = ecart.flatMap((x, i) => (x > 1e-9 ? [i] : []));
      expect(plus).toEqual([0, 1, 2, 47]);
      expect(somme(ecart)).toBeCloseTo(0, 9);
    }
  });

  it('chaque famille a 8 heures creuses par jour, et le soleil fait une journée entière', () => {
    for (const foyer of IDS) for (const saison of SAISONS) {
      expect(somme(pasCreux(foyer, saison)) / 2).toBe(8);
      expect(somme(SOLEIL[saison])).toBeCloseTo(1, 9);
      expect(SOLEIL[saison][4]).toBe(0);
    }
  });
});

describe('énergie', () => {
  it('équilibre toutes les familles, saisons, heures, batteries et modes', () => {
    const alea = mulberry32(1);
    let n = 0;
    for (const foyer of IDS) for (const saison of SAISONS) for (const mode of MODES) for (const capacite of [0, 1, 3.7, 7, 15]) {
      for (const h of HEURES) for (const a of ['machine', 'ballon', 'voiture'] as const) {
        const production = repartirProduction(saison, alea() * 45);
        const conso = consommationDuJour(foyer, saison, { ...heuresAuHasard(alea), [a]: h }, alea() < 0.5, 0.8 + alea());
        const creux = pasCreux(foyer, saison);
        const j = simulerJournee(production, conso, creux, capacite, mode);
        const t = totaliser(j.flux);
        verifierFlux(j.flux, capacite);
        verifierTotaux(t);
        expect(t.produite).toBeCloseTo(somme(production), 9);
        expect(t.consommee).toBeCloseTo(somme(conso), 9);
        expect(j.achatCreux + j.achatPlein).toBeCloseTo(t.achetee, 9);
        expect(j.vendu).toBeCloseTo(t.vendue, 9);
        // En heures creuses, on n'achète jamais plus que ce que la maison y consomme.
        expect(j.achatCreux).toBeLessThanOrEqual(somme(conso.map((x, i) => (creux[i] ? x : 0))) + 1e-9);
        // Le calcul rapide donne les mêmes euros.
        const e = echangesDuJour(production, conso, creux, capacite, mode);
        expect(Math.abs(e.vendu - j.vendu) + Math.abs(e.achatPlein - j.achatPlein) + Math.abs(e.achatCreux - j.achatCreux)).toBeLessThan(1e-9);
        n++;
      }
    }
    expect(n).toBe(3 * 2 * 2 * 5 * 48 * 3);
  });

  it('équilibre chaque jour et chaque saison de 60 parties au hasard, et le compte suit', () => {
    for (let g = 0; g < 60; g++) {
      const alea = mulberry32(g + 1000);
      for (const b of partie(g, (e) => auHasard(e, alea, g < 8)).bilans) {
        verifierFlux(b.flux, 15);
        verifierTotaux(b.jour);
        verifierTotaux(b.semestre);
        expect(b.semestre.produite).toBeCloseTo(b.jour.produite * JOURS[b.saison], 6);
        expect(b.fraisVente).toBeCloseTo(fraisVente(b.saison), 9);
        expect(b.gain).toBeCloseTo(b.factureSansPanneaux - b.factureReseau + b.recetteVente - b.fraisVente, 6);
        expect(b.compteApres).toBeCloseTo(b.compteAvant - b.depense + b.gain, 6);
      }
    }
  });

  it('les saisons couvrent l\'année : 365 jours, et toute la production', () => {
    expect(JOURS.ete + JOURS.hiver).toBe(365);
    expect(somme(SAISONS.map((s) => productionDuJour(s, 1, 1) * JOURS[s]))).toBeCloseTo(DONNEES.productionAnnuelle.valeur, 6);
  });

  it('chaque maison consomme comme un vrai foyer sans chauffage électrique, et les Weber moins que les autres', () => {
    const an = (foyer: FoyerId) => somme(SAISONS.map((s) => JOURS[s] * somme(consommationDuJour(foyer, s, appareilsReference(foyer), false))));
    for (const foyer of IDS) {
      expect(an(foyer), foyer).toBeGreaterThan(DONNEES.consommationAnnuelle.valeur * 0.5);
      expect(an(foyer), foyer).toBeLessThan(DONNEES.consommationAnnuelle.valeur * 1.2);
    }
    expect(an('weber')).toBeLessThan(Math.min(an('martin'), an('diallo')));
  });

  it('sans soleil, tout déplacer en heures creuses remplit achatCreux', () => {
    for (const foyer of IDS) for (const saison of SAISONS) {
      const j = (h: Heures) => simulerJournee(repartirProduction(saison, 0), consommationDuJour(foyer, saison, h, true), pasCreux(foyer, saison), 5, 'garder');
      const creuses = j(appareilsReference(foyer)), pleines = j({ machine: 18, ballon: 18, voiture: 18 });
      const gros = somme((['machine', 'ballon', 'voiture'] as const).map((a) => appareilDuFoyer(foyerDe(foyer), a, saison).kwh));
      expect(creuses.achatCreux - pleines.achatCreux).toBeCloseTo(gros, 6);
      expect(pleines.achatPlein - creuses.achatPlein).toBeCloseTo(gros, 6);
    }
  });

  it('« garder » ne sert les heures creuses qu\'avec le reste, « vendre » ne touche pas la batterie', () => {
    for (const foyer of IDS) for (const saison of SAISONS) {
      const creux = pasCreux(foyer, saison);
      const conso = consommationDuJour(foyer, saison, appareilsReference(foyer), true);
      const production = repartirProduction(saison, 12);
      const plein = (capacite: number) => simulerJournee(production, conso, creux, capacite, 'garder');
      let avant = Infinity;
      for (const capacite of [0, 1, 3, 5, 10, 15]) {
        const j = plein(capacite);
        expect(j.achatPlein).toBeLessThanOrEqual(avant + 1e-9);
        avant = j.achatPlein;
        // Tant qu'il reste des heures chères à couvrir le soir ou le matin, la nuit n'a rien.
        if (j.achatCreux < plein(0).achatCreux - 0.05 && capacite > 0) expect(j.achatPlein).toBeLessThan(plein(0).achatPlein);
      }
      expect(totaliser(simulerJournee(production, conso, creux, 5, 'vendre').flux).stockee).toBe(0);
    }
  });
});

describe('météo', () => {
  it('a des probabilités qui font 1, et une prévision aussi juste qu\'annoncée', () => {
    for (const s of ['ete', 'hiver'] as const) expect(Object.values(PROBA_METEO[s]).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    let juste = 0, confiance = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const m = meteoDuTour(Math.floor(i / 40), i % 40, i % 2 ? 'hiver' : 'ete', null);
      juste += m.prevue === m.reelle ? 1 : 0;
      confiance += m.confiance;
    }
    expect(Math.abs(juste / n - confiance / n)).toBeLessThan(0.015);
    expect(juste / n).toBeGreaterThan(0.72);
    expect(juste / n).toBeLessThan(0.78);
  });

  it('événements compris, la production moyenne retombe sur la donnée publiée', () => {
    for (const hasard of [false, true]) {
      const total = { ete: 0, hiver: 0 }, extremes = { ete: 0, hiver: 0 };
      const parties = 400;
      for (let g = 0; g < parties; g++) {
        const alea = mulberry32(g + 7);
        for (const b of partie(g, (e) => (hasard ? auHasard(e, alea) : choixParDefaut(e))).bilans) {
          const type = typeEvenement(b.choix.evenement);
          if (type) extremes[b.saison]++;
          total[b.saison] += facteurMeteo(b.saison, b.meteo, type)
            * (type === 'canicule' ? HYPOTHESES.productionCanicule : type === 'hiver-gris' ? HYPOTHESES.productionGris : 1);
        }
      }
      const n = parties * 20;
      const part = DONNEES.partEte.valeur;
      expect(Math.abs((total.ete * part + total.hiver * (1 - part)) / n - 1)).toBeLessThan(0.01);
      expect(Math.abs(extremes.ete / n - FREQUENCE_EXTREME.ete)).toBeLessThan(0.03);
      expect(Math.abs(extremes.hiver / n - FREQUENCE_EXTREME.hiver)).toBeLessThan(0.03);
    }
  });

  it('ne contredit pas l\'événement : pas de gris en canicule, pas de soleil en hiver gris', () => {
    let vus = 0;
    for (let g = 0; g < 100; g++) for (const b of partie(g, choixParDefaut).bilans) {
      const type = typeEvenement(b.choix.evenement);
      if (type) vus++;
      if (type === 'canicule') expect([b.meteo, b.meteoPrevue]).not.toContain('gris');
      if (type === 'hiver-gris') expect([b.meteo, b.meteoPrevue]).not.toContain('soleil');
    }
    expect(vus).toBeGreaterThan(50);
  });
});

describe('partie', () => {
  it('est déterministe', () => {
    const jouerTout = () => { const a = mulberry32(5); return partie(77, (e) => auHasard(e, a)).etat; };
    expect(jouerTout()).toEqual(jouerTout());
    expect(partie(1, choixParDefaut).etat.compte).not.toBe(partie(2, choixParDefaut).etat.compte);
  });

  it('donne la même météo quels que soient les choix, à événement égal', () => {
    const a = mulberry32(9);
    const autre = partie(3, choixParDefaut).bilans;
    partie(3, (e) => auHasard(e, a)).bilans.forEach((b, i) => {
      if (typeEvenement(b.choix.evenement) === typeEvenement(autre[i]!.choix.evenement)) expect(b.meteo).toBe(autre[i]!.meteo);
    });
  });

  it('ne modifie ni l\'état ni les choix reçus', () => {
    const alea = mulberry32(12);
    let etat = figer(nouvellePartie(12));
    while (etat.tour < NB_TOURS) etat = figer(tour(etat, figer(auHasard(etat, alea))).etat);
    expect(etat.historique).toHaveLength(NB_TOURS);
  });

  it('démarre dans le rouge, sans événement la première année, puis la voiture arrive', () => {
    const e = nouvellePartie(4);
    expect(e.compte).toBeCloseTo(-(DONNEES.coutKit.valeur / 2 + DONNEES.coutBatterie.valeur));
    expect(e.evenement).toBeNull();
    expect(tour(e, choixParDefaut(e)).etat.evenement).toBeNull();
    let x = e;
    while (x.tour < 10) { expect(x.voiture).toBe(false); x = tour(x, choixParDefaut(x)).etat; }
    expect(x.voiture).toBe(true);
  });

  it('ne signale le passage au vert qu\'une fois', () => {
    let verts = 0;
    for (let g = 0; g < 40; g++) {
      const { etat, bilans } = partie(g, choixParDefaut, { ...nouvellePartie(g), compte: -300 });
      const passages = bilans.filter((b) => b.passageAuVert);
      verts += passages.length;
      expect(passages.length).toBeLessThanOrEqual(1);
      expect(etat.anneeVert).toBe(passages[0]?.annee ?? null);
    }
    expect(verts).toBeGreaterThan(0);
  });

  it('un achat ne dépasse jamais la limite de dette ni la taille du toit', () => {
    let refus = 0;
    for (let g = 0; g < 9; g++) {
      let e = nouvellePartie(g, IDS[g % 3]);
      while (e.tour < NB_TOURS) {
        for (const o of offres(e)) {
          expect(o.possible).toBe(o.raison === null);
          if (o.possible) expect(e.compte - o.cout).toBeGreaterThanOrEqual(LIMITE_DETTE);
          else { refus++; expect(() => tour(e, { ...choixParDefaut(e), achats: [o.achat] })).toThrow(/Achat impossible/); }
        }
        e = tour(e, { ...choixParDefaut(e), achats: offres(preparer(e, { achats: [], evenement: choixParDefaut(e).evenement }).etat).filter((o) => o.possible).slice(0, 1).map((o) => o.achat) }).etat;
        expect(e.puissance).toBeLessThanOrEqual(PUISSANCE_MAX);
        expect(e.batterie).toBeLessThanOrEqual(e.batterieNeuve);
        expect(e.panneaux).toBe(e.puissance * 2);
      }
    }
    expect(refus).toBeGreaterThan(0);
  });

  it('refuse les choix invalides en français', () => {
    const e = nouvellePartie(1);
    const c = choixParDefaut(e);
    expect(() => tour(e, { ...c, batterie: 'x' as ModeBatterie })).toThrow(/batterie inconnu/);
    expect(() => tour(e, { ...c, appareils: { ...c.appareils, ballon: 12.25 } })).toThrow(/Heure inconnue/);
    expect(() => tour(e, { ...c, appareils: { ...c.appareils, machine: 24 } })).toThrow(/Heure inconnue/);
    expect(() => tour(e, { ...c, evenement: 'panne-reparer' })).toThrow(/pas d'événement/);
    expect(() => tour({ ...e, tour: NB_TOURS }, c)).toThrow(/finie/);
  });

  it('la voiture absente ne charge pas : refusée à la main, corrigée par accepter', () => {
    for (const foyer of IDS) for (const saison of SAISONS) {
      const e = { ...nouvellePartie(1, foyer), voiture: true, tour: saison === 'ete' ? 12 : 13 };
      for (const h of HEURES) {
        const appareils = { ...choixParDefaut(e).appareils, voiture: h };
        const la = recouvrement(h, 2, foyerDe(foyer).voitureAbsente) === 0;
        expect(voitureLa(foyer, h)).toBe(la);
        if (la) tour(e, { ...choixParDefaut(e), appareils });
        else expect(() => tour(e, { ...choixParDefaut(e), appareils })).toThrow(/voiture n'est pas là/);
        expect(voitureLa(foyer, accepter(e, appareils).voiture)).toBe(true);
      }
      // Avant l'année 6, il n'y a pas de voiture : son heure ne bloque rien.
      const tot = nouvellePartie(1, foyer);
      expect(() => tour(tot, { ...choixParDefaut(tot), appareils: { ...choixParDefaut(tot).appareils, voiture: foyerDe(foyer).voitureAbsente[0]!.debut } })).not.toThrow();
    }
  });

  it('le pilotage fait au moins aussi bien que toute heure supportable, sans jamais gêner', () => {
    for (const foyer of IDS) for (const t of [12, 13]) {
      const e = { ...nouvellePartie(8, foyer), puissance: 3.5, voiture: true, tour: t };
      const saison: Saison = t % 2 ? 'hiver' : 'ete';
      const auto = tour({ ...e, pilotage: true }, choixParDefaut(e)).bilan;
      for (const a of ['machine', 'ballon', 'voiture'] as const) {
        expect(penible(foyer, a, saison, auto.heures[a])).toBe(false);
        expect(empechement({ foyer, moral: 0 }, a, saison, auto.heures[a])).toBeNull();
        if (a === 'machine') expect(confort(foyer, a, saison, auto.heures[a])).toBeGreaterThanOrEqual(0);
        // Changer une seule de ses heures ne fait pas mieux, à 5 % près : il cherche en deux passes.
        for (const h of HEURES) {
          if (penible(foyer, a, saison, h) || empechement({ foyer, moral: 0 }, a, saison, h)) continue;
          if (a === 'machine' && confort(foyer, a, saison, h) < 0) continue;
          expect(auto.gain).toBeGreaterThanOrEqual(tour(e, { ...choixParDefaut(e), appareils: { ...auto.heures, [a]: h } }).bilan.gain - auto.gain * 0.05);
        }
      }
    }
  });
});

describe('événements', () => {
  const option = (id: string, cout = 0) => ({ id, titre: id, detail: '', cout });
  const avec = (type: Evenement['type'], options: Evenement['options'], plus: Partial<Etat> = {}): Etat =>
    ({ ...nouvellePartie(21), evenement: { type, cle: type, change: false, titre: type, texte: '', options }, ...plus });
  const prendre = (e: Etat, id: string) => tour(e, { ...choixParDefaut(e), evenement: id });

  it('consommer plus le soir ne fait jamais gagner d\'argent', () => {
    const e = avec('canicule', [option('canicule-clim'), option('canicule-ventilateur')]);
    const clim = prendre(e, 'canicule-clim').bilan, ventilo = prendre(e, 'canicule-ventilateur').bilan;
    expect(clim.jour.consommee).toBeGreaterThan(ventilo.jour.consommee);
    expect(clim.gain).toBeLessThan(ventilo.gain);
    expect(clim.choix.evenement).toBe('canicule-clim');
  });

  it('la hausse du prix dure, la baisse de production non', () => {
    const e = avec('hausse-prix', [option('prix-laisser')]);
    const apres = prendre(e, 'prix-laisser').etat;
    expect(apres.prixPlein).toBeCloseTo(e.prixPlein * (1 + HYPOTHESES.hausse), 12);
    expect(apres.prixCreux).toBeCloseTo(e.prixCreux * (1 + HYPOTHESES.hausse), 12);
    const p = avec('panne', [option('panne-attendre')]);
    const normal = { ...p, evenement: null };
    const enPanne = prendre(p, 'panne-attendre'), sans = tour(normal, choixParDefaut(normal));
    expect(enPanne.bilan.jour.produite).toBeCloseTo(sans.bilan.jour.produite * HYPOTHESES.productionPanne, 9);
    const suite = (x: Etat) => { const y = { ...x, evenement: null }; return tour(y, choixParDefaut(y)).bilan.jour.produite; };
    expect(suite(enPanne.etat)).toBeCloseTo(suite(sans.etat), 9);
  });

  it('une batterie remplacée repart à neuf, et son coût est débité', () => {
    const e = avec('batterie-vieillit', [option('batterie-remplacer', 700), option('batterie-menager')], { batterie: 0.6, compte: LIMITE_DETTE + 10 });
    const neuve = prendre(e, 'batterie-remplacer');
    expect(neuve.bilan.depense).toBe(700);
    expect(neuve.etat.compte).toBeLessThan(LIMITE_DETTE);
    expect(neuve.etat.batterie).toBeGreaterThan(0.95);
    expect(prendre(e, 'batterie-menager').etat.batterie).toBeLessThan(0.6 * HYPOTHESES.batterieMenagee);
  });
});

describe('la famille change, le matériel vieillit', () => {
  const finies = Array.from({ length: 24 }, (_, g) => {
    const alea = mulberry32(g + 50);
    return partie(g, (e) => auHasard(e, alea), nouvellePartie(g, IDS[g % 3]));
  });
  const foyers = [...new Set(finies.flatMap((p) => p.bilans.flatMap((b) => [b.foyer, b.temoin])))];

  it('dans tous les foyers rencontrés, l\'énergie s\'équilibre et il reste des heures vivables', () => {
    expect(foyers.length).toBeGreaterThan(40);
    for (const foyer of foyers) for (const saison of SAISONS) {
      const j = simulerJournee(repartirProduction(saison, 9), consommationDuJour(foyer, saison, appareilsReference(foyer), true), pasCreux(foyer, saison), 3, 'garder');
      verifierTotaux(totaliser(j.flux));
      verifierFlux(j.flux, 3);
      for (const a of ['machine', 'ballon', 'voiture'] as const) {
        expect(HEURES.some((h) => !penible(foyer, a, saison, h) && !empechement({ foyer, moral: 0 }, a, saison, h)), `${foyer} ${a} ${saison}`).toBe(true);
      }
    }
  });

  it('le compte est toujours le départ, plus les gains, moins les dépenses', () => {
    for (const { etat, bilans } of finies) {
      expect(etat.compte).toBeCloseTo(bilans[0]!.compteAvant + somme(bilans.map((b) => b.gain - b.depense)), 6);
    }
  });

  it('la maison témoin vit les mêmes faits, mais ne fait aucun geste', () => {
    for (const { bilans } of finies) for (const b of bilans) {
      if (b.foyer === b.temoin) expect(b.gainGestes).toBeCloseTo(0, 9);
      expect(b.temoin).not.toMatch(/pommeau|corde|thermo|frigo-sobre/);
    }
  });

  it('plusieurs achats d\'un coup : le prix est la somme, et la banque dit non au même moment', () => {
    const e = { ...nouvellePartie(3), tour: 3 };
    const { bilan, etat } = tour(e, { ...choixParDefaut(e), achats: ['kit', 'panneau', 'batterie'] });
    const o = (a: string) => offres(e).find((x) => x.achat === a)!.cout;
    expect(bilan.depense).toBeCloseTo(o('kit') + o('panneau') + o('batterie'), 6);
    expect(etat.panneaux).toBe(4);
    expect(() => tour(e, { ...choixParDefaut(e), achats: Array.from({ length: 8 }, () => 'panneau' as const) })).toThrow(/Achat impossible/);
  });

  it('l\'onduleur, la batterie et les panneaux remplacés repartent à neuf', () => {
    const e: Etat = { ...nouvellePartie(3), tour: 24, compte: 3000, batterie: 0.6, interne: { ...nouvellePartie(3).interne, santePanneaux: 0.9 } };
    const { etat } = tour(e, { ...choixParDefaut(e), achats: ['onduleur', 'batterie-neuve', 'panneaux-neufs'] });
    expect(etat.onduleurPose).toBe(24);
    expect(etat.batterie).toBeGreaterThan(0.95);
    expect(etat.interne.santePanneaux!).toBeGreaterThan(0.99);
  });
});

describe('leçons du jeu : aucune conclusion réelle inversée', () => {
  it('consommer un kWh solaire vaut mieux que le vendre, même en heures creuses et après la batterie, pendant 20 ans', () => {
    let e = nouvellePartie(6);
    while (e.tour < NB_TOURS) {
      expect(e.prixCreux * DONNEES.rendementBatterie.valeur).toBeGreaterThan(e.prixVente);
      e = tour(e, choixParDefaut(e)).etat;
    }
  });

  it('stocker vaut mieux que vendre, dans chaque famille et chaque saison', () => {
    for (const foyer of IDS) for (const saison of SAISONS) for (const kwc of [0.5, 2.5, 4.5]) for (const batterie of [1, 3, 7]) {
      const o = { foyer, saison, kwc, batterie };
      expect(saisonType(o)).toBeGreaterThanOrEqual(saisonType({ ...o, mode: 'vendre' }));
    }
  });

  it('assez de panneaux : l\'été, l\'eau chaude au soleil bat l\'eau chaude la nuit ; avec un seul panneau, non', () => {
    for (const foyer of IDS) {
      const o = { foyer, batterie: 1, kwc: 3.5 };
      const soleil = (kwc: number) => Math.max(...[11, 12, 13].map((ballon) => saisonType({ ...o, kwc, heures: { ballon } })));
      const nuit = (kwc: number) => saisonType({ ...o, kwc });
      expect(soleil(3.5), foyer).toBeGreaterThan(nuit(3.5));
    }
    // Les Weber n'ont des heures creuses que la nuit : à midi, un seul panneau ne suffit pas.
    expect(saisonType({ foyer: 'weber', kwc: 0.5, batterie: 1, heures: { ballon: 12 } })).toBeLessThan(saisonType({ foyer: 'weber', kwc: 0.5, batterie: 1 }));
  });

  it('à quantité de soleil égale, une heure creuse n\'est jamais plus chère qu\'une heure pleine', () => {
    for (const foyer of IDS) for (const saison of SAISONS) {
      const creux = pasCreux(foyer, saison);
      const machine = (h: Heure) => saisonType({ foyer, saison, kwc: 0, batterie: 0, heures: { machine: h } });
      const cher = HEURES.filter((h) => [0, 1, 2, 3].every((k) => !creux[(h * 2 + k) % 48]));
      const bas = HEURES.filter((h) => [0, 1, 2, 3].every((k) => creux[(h * 2 + k) % 48]));
      expect(Math.min(...bas.map(machine))).toBeGreaterThan(Math.max(...cher.map(machine)));
    }
  });

  it('la batterie sert bien plus l\'été que l\'hiver', () => {
    for (const foyer of IDS) {
      const apport = (saison: Saison) => (mieux({ foyer, saison, kwc: 3.5, batterie: 3 }) - mieux({ foyer, saison, kwc: 3.5, batterie: 0 })) / JOURS[saison];
      expect(apport('ete'), foyer).toBeGreaterThan(1.3 * apport('hiver'));
    }
  });

  it('une énorme batterie ne se rembourse jamais en 20 ans, même parfaitement utilisée', () => {
    for (const foyer of IDS) for (const kwc of [1.5, 3.5, PUISSANCE_MAX]) {
      const an = (batterie: number) => somme(SAISONS.map((saison) => mieux({ foyer, saison, kwc, batterie })));
      // Sans usure ni panne, avec la hausse des prix : tout est à son avantage.
      const prix = somme(Array.from({ length: 20 }, (_, i) => (1 + DONNEES.haussePrix.valeur) ** i));
      expect((an(13) - an(1)) * prix, `${foyer}, ${kwc} kWc`).toBeLessThan(12 * DONNEES.coutBatterie.valeur);
    }
  });

  it('la même maison sans panneaux paie sa facture entière', () => {
    const prix = { plein: 0.2, creux: 0.15, vente: 0.01 };
    for (const foyer of IDS) for (const saison of SAISONS) {
      const j = simulerJournee(repartirProduction(saison, 0), consommationDuJour(foyer, saison, appareilsReference(foyer), true), pasCreux(foyer, saison), 0, 'garder');
      const e = compterEuros(j, saison, factureReference(foyer, saison, true, prix), prix);
      expect(e.gain).toBeCloseTo(-fraisVente(saison), 6);
    }
  });
});

describe('l\'eau chaude', () => {
  const NIVEAU = { froide: 0, tiede: 1, chaude: 2 } as const;
  /** La même journée, relue à partir de la chauffe. */
  const depuis = (foyer: FoyerId, saison: Saison, h: Heure) =>
    [...douchesDuJour(foyer, saison, h)].sort((a, b) => ((a.heure - h + 24) % 24) - ((b.heure - h + 24) % 24));

  it('donne une douche à chacun, matin et soir, à toute heure de chauffe', () => {
    for (const foyer of IDS) for (const saison of SAISONS) for (const h of HEURES) {
      const d = douchesDuJour(foyer, saison, h);
      expect(d.map((x) => x.qui).sort()).toEqual(foyerDe(foyer).eau.map((x) => x.qui).sort());
      expect(d.some((x) => x.heure < 12) && d.some((x) => x.heure >= 17)).toBe(true);
    }
  });

  it('une seule chauffe la nuit donne de l\'eau chaude à tous, le matin et le soir', () => {
    for (const foyer of IDS) expect(douchesDuJour(foyer, 'ete', appareilsReference(foyer).ballon).every((d) => d.eau === 'chaude'), foyer).toBe(true);
  });

  it('s\'épuise dans l\'ordre : après la chauffe, personne n\'a plus chaud que celui d\'avant', () => {
    for (const foyer of IDS) for (const saison of SAISONS) for (const h of HEURES) {
      const { duree } = appareilDuFoyer(foyerDe(foyer), 'ballon', saison);
      const l = depuis(foyer, saison, h);
      if (l.some((d) => (d.heure - h + 24) % 24 <= duree)) continue; // une douche pendant la chauffe : l'eau remonte ensuite
      for (let i = 1; i < l.length; i++) {
        const litres = (qui: string) => foyerDe(foyer).eau.find((x) => x.qui === qui)!.litres;
        if (litres(l[i]!.qui) >= litres(l[i - 1]!.qui)) expect(NIVEAU[l[i]!.eau]).toBeLessThanOrEqual(NIVEAU[l[i - 1]!.eau]);
      }
    }
  });

  it('est plus difficile à réussir l\'hiver, et le ballon y consomme plus', () => {
    let pires = 0;
    for (const foyer of IDS) {
      const manque = (s: Saison) => somme(HEURES.map((h) => somme(douchesDuJour(foyer, s, h).map((d) => 2 - NIVEAU[d.eau]))));
      expect(manque('hiver'), foyer).toBeGreaterThanOrEqual(manque('ete'));
      pires += manque('hiver') - manque('ete');
      expect(appareilDuFoyer(foyerDe(foyer), 'ballon', 'hiver').kwh).toBeGreaterThan(appareilDuFoyer(foyerDe(foyer), 'ballon', 'ete').kwh);
    }
    expect(pires).toBeGreaterThan(0);
  });
});

describe('la famille', () => {
  const avec = (heures: Partial<Heures>) => (e: Etat): Choix =>
    ({ ...choixParDefaut(e), appareils: accepter(e, { ...choixParDefaut(nouvellePartie(1, e.foyer)).appareils, ...heures }) });
  /** Deux heures en plein sommeil de quelqu'un. */
  const dort = (foyer: FoyerId): Heure => HEURES.reduce((a, b) => (confort(foyer, 'machine', 'ete', b) < confort(foyer, 'machine', 'ete', a) ? b : a));

  it('la machine réveille ceux qui dorment, et seulement eux', () => {
    for (const foyer of IDS) for (const h of HEURES) {
      const b = bruit(foyer, h);
      expect(b.map(({ qui, heures }) => ({ qui, heures }))).toEqual(foyerDe(foyer).sommeil.map((d) => ({ qui: d.qui, heures: recouvrement(h, 2, [d]) })).filter((x) => x.heures > 0));
      expect(confort(foyer, 'machine', 'ete', h) < 0).toBe(b.length > 0);
    }
    expect(bruit('diallo', 10).map((b) => b.qui)).toContain('Awa');
    expect(bruit('weber', 13).map((b) => b.qui)).toEqual(['Marcel']);
    expect(bruit('martin', 13)).toEqual([]);
  });

  it('juste avant le réveil, la machine gêne moins qu\'en pleine nuit ; une sieste compte toujours', () => {
    const c = (f: FoyerId, h: Heure): number => confort(f, 'machine', 'ete', h);
    for (const f of ['martin', 'weber'] as const) {
      expect(c(f, 2)).toBeLessThan(c(f, 5));
      expect(c(f, 5)).toBeLessThan(c(f, 6));
      expect(c(f, 6)).toBeLessThan(0);
      expect(penible(f, 'machine', 'ete', 2)).toBe(true);
      expect(penible(f, 'machine', 'ete', 6)).toBe(false);
      expect(bruit(f, 6).every((b) => b.fin)).toBe(true);
    }
    expect(bruit('weber', 13)[0]).toMatchObject({ qui: 'Marcel', gene: 1.5, fin: false });
  });

  it('garde un moral entre 0 et 100, et le bilan suit l\'état', () => {
    for (let g = 0; g < 45; g++) {
      const alea = mulberry32(g + 300);
      let moral = nouvellePartie(g).moral;
      for (const b of partie(g, (e) => auHasard(e, alea)).bilans) {
        expect(b.moralAvant).toBe(moral);
        moral = b.moralApres;
        expect(moral).toBeGreaterThanOrEqual(0);
        expect(moral).toBeLessThanOrEqual(100);
      }
    }
  });

  it('la machine en plein sommeil fatigue vite la famille ; à bout, elle refuse', () => {
    for (const foyer of IDS) {
      const h = dort(foyer);
      expect(penible(foyer, 'machine', 'ete', h)).toBe(true);
      let e = nouvellePartie(5, foyer);
      for (let i = 0; i < 4; i++) e = tour(e, avec({ machine: h })(e)).etat;
      expect(['fatigue', 'bout']).toContain(humeur(e.moral));
      const bout = { ...e, moral: 10 };
      expect(() => tour(bout, { ...choixParDefaut(bout), appareils: { ...choixParDefaut(bout).appareils, machine: h } })).toThrow(/famille refuse/);
      expect(penible(foyer, 'machine', 'ete', accepter(bout, { ...choixParDefaut(bout).appareils, machine: h }).machine)).toBe(false);
    }
  });

  it('une famille fatiguée coûte de l\'argent, une famille en forme en économise un peu', () => {
    for (const foyer of IDS) {
      const e = nouvellePartie(6, foyer);
      const gain = (moral: number) => tour({ ...e, moral }, choixParDefaut(e)).bilan.gain;
      expect(gain(90)).toBeGreaterThan(gain(60));
      expect(gain(60)).toBeGreaterThan(gain(35));
      expect(gain(35)).toBeGreaterThan(gain(10));
    }
  });

  it('réveiller tout le monde pendant 20 ans rapporte moins que ménager la famille', () => {
    for (const foyer of IDS) {
      const fin = (machine: Heure) => somme(Array.from({ length: 15 }, (_, g) => partie(g, avec({ machine }), nouvellePartie(g, foyer)).etat.compte)) / 15;
      const jour = Math.max(...[9, 11, 15, 16].filter((h) => confort(foyer, 'machine', 'ete', h) > 0).map(fin));
      expect(jour, foyer).toBeGreaterThan(fin(dort(foyer)));
    }
  });
});

describe('le prix sous le doigt et le remboursement', () => {
  it('annonce exactement ce que la journée coûtera, quand la météo prévue est la bonne', () => {
    for (const foyer of IDS) {
      const e = nouvellePartie(3, foyer);
      const c = choixParDefaut(e);
      const couts = coutsAppareil(e, c.appareils, 'machine', c.batterie);
      expect(couts).toHaveLength(48);
      const b = jouer(e, c).bilan;
      if (b.meteo !== b.meteoPrevue) continue;
      const autre = jouer(e, { ...c, appareils: { ...c.appareils, machine: 13 } }).bilan;
      expect(couts[c.appareils.machine * 2]! - couts[26]!).toBeCloseTo(autre.gain - b.gain, 6);
    }
  });

  it('le petit kit se rembourse vite, des panneaux posés plus lentement, une batterie sans surplus jamais', () => {
    for (const foyer of IDS) {
      const e = nouvellePartie(3, foyer), c = choixParDefaut(e);
      const [kit, panneau, batterie] = (['kit', 'panneau', 'batterie'] as const).map((a) => rentabilite(e, c, a));
      expect(kit!.ans).toBeLessThanOrEqual(5);
      expect(panneau!.ans).toBeGreaterThan(kit!.ans!);
      expect(batterie!.ans).toBeNull();
    }
  });
});
