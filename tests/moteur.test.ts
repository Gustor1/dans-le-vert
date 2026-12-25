import { describe, expect, it } from 'vitest';
import { DONNEES } from '../src/donnees';
import { HYPOTHESES } from '../src/evenements/index';
import { facteurMeteo, meteoDuTour, mulberry32 } from '../src/moteur/alea';
import { compterEuros } from '../src/moteur/economie';
import { consommationDuJour, repartirProduction, simulerJournee, totaliser } from '../src/moteur/energie';
import { FREQUENCE_EXTREME, JOURS_PAR_TOUR, PROBA_METEO } from '../src/moteur/hypotheses';
import {
  LIMITE_DETTE, NB_TOURS, accepter, humeur, penible, PUISSANCE_MAX, choixParDefaut, jouer, nouvellePartie, offres,
  type Bilan, type Choix, type Creneau, type Etat, type Evenement, type FluxPeriode, type ModeBatterie, type TotauxEnergie,
} from '../src/moteur/index';

const EPS = 1e-6;
const CRENEAUX: Creneau[] = ['matin', 'midi', 'soir'];
const MODES: ModeBatterie[] = ['garder', 'vendre'];
const un = <T>(alea: () => number, l: readonly T[]): T => l[Math.floor(alea() * l.length)]!;

function auHasard(etat: Etat, alea: () => number): Choix {
  const possibles = offres(etat).filter((o) => o.possible).map((o) => o.achat);
  return {
    appareils: accepter(etat, { machine: un(alea, CRENEAUX), ballon: un(alea, CRENEAUX), voiture: un(alea, CRENEAUX) }),
    batterie: un(alea, MODES),
    achat: possibles.length && alea() < 0.3 ? un(alea, possibles) : null,
    evenement: etat.evenement ? un(alea, etat.evenement.options).id : null,
  };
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
    expect(f.stock).toBeLessThanOrEqual(capacite + 1e-9);
    stock = f.stock;
  }
}

function figer<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(figer); }
  return o;
}

function partie(graine: number, choisir: (e: Etat) => Choix, depart = nouvellePartie(graine)): { etat: Etat; bilans: Bilan[] } {
  let etat = depart;
  while (etat.tour < NB_TOURS) etat = jouer(etat, choisir(etat)).etat;
  return { etat, bilans: etat.historique };
}

/** Euros d'un semestre moyen, sans hasard. */
function semestre(o: { saison?: 'ete' | 'hiver'; kwc: number; batterie: number; mode?: ModeBatterie; ballon: Creneau }) {
  const s = o.saison ?? 'ete';
  const part = s === 'ete' ? DONNEES.partEte.valeur : 1 - DONNEES.partEte.valeur;
  const production = repartirProduction(s, (o.kwc * DONNEES.productionAnnuelle.valeur * part) / JOURS_PAR_TOUR);
  const conso = consommationDuJour(s, { machine: 'soir', ballon: o.ballon, voiture: 'soir' }, false);
  const prix = { plein: DONNEES.prixPlein.valeur, creux: DONNEES.prixCreux.valeur, vente: DONNEES.prixVente.valeur };
  return compterEuros(simulerJournee(production, conso, o.batterie, o.mode ?? 'garder'), 0, prix).gain;
}

const typeEvenement = (id: string | null) => (id?.startsWith('canicule') ? 'canicule' : id?.startsWith('gris') ? 'hiver-gris' : null);

describe('énergie', () => {
  it('équilibre des milliers de journées tirées au hasard', () => {
    const alea = mulberry32(1);
    for (let i = 0; i < 4000; i++) {
      const saison = alea() < 0.5 ? 'ete' : 'hiver';
      const capacite = alea() < 0.1 ? 0 : alea() * 15;
      const flux = simulerJournee(
        repartirProduction(saison, alea() * 60),
        consommationDuJour(saison, { machine: un(alea, CRENEAUX), ballon: un(alea, CRENEAUX), voiture: un(alea, CRENEAUX) }, alea() < 0.5, 0.8 + alea()),
        capacite, un(alea, MODES));
      verifierFlux(flux, capacite);
      verifierTotaux(totaliser(flux));
    }
  });

  it('équilibre chaque jour et chaque semestre de 100 parties au hasard', () => {
    for (let g = 0; g < 100; g++) {
      const alea = mulberry32(g + 1000);
      for (const b of partie(g, (e) => auHasard(e, alea)).bilans) {
        verifierFlux(b.flux, 15);
        verifierTotaux(b.jour);
        verifierTotaux(b.semestre);
        expect(b.semestre.produite).toBeCloseTo(b.jour.produite * JOURS_PAR_TOUR, 6);
        expect(b.compteApres).toBeCloseTo(b.compteAvant - b.depense + b.gain, 6);
      }
    }
  });

  it('la maison consomme environ la moyenne nationale, hors voiture', () => {
    const app = { machine: 'soir', ballon: 'soir', voiture: 'soir' } as const;
    const an = (['ete', 'hiver'] as const).reduce((s, x) => s + JOURS_PAR_TOUR * Object.values(consommationDuJour(x, app, false)).reduce((a, b) => a + b, 0), 0);
    expect(Math.abs(an / DONNEES.consommationAnnuelle.valeur - 1)).toBeLessThan(0.05);
  });

  it('« garder » ne donne à la nuit que ce que le matin n\'utilisera pas, « vendre » ne touche pas la batterie', () => {
    const conso = consommationDuJour('ete', { machine: 'midi', ballon: 'soir', voiture: 'soir' }, true);
    for (const cap of [1, 3, 5, 10, 15]) {
      const [matin, , , nuit] = simulerJournee(repartirProduction('ete', 12), conso, cap, 'garder');
      if (nuit!.batterieVersMaison > 1e-9) expect(matin!.reseauVersMaison).toBeLessThan(1e-6);
    }
    expect(totaliser(simulerJournee(repartirProduction('ete', 12), conso, 5, 'vendre')).stockee).toBe(0);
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
      const somme = { ete: 0, hiver: 0 }, extremes = { ete: 0, hiver: 0 };
      const parties = 400;
      for (let g = 0; g < parties; g++) {
        const alea = mulberry32(g + 7);
        for (const b of partie(g, (e) => (hasard ? auHasard(e, alea) : choixParDefaut(e))).bilans) {
          const type = typeEvenement(b.choix.evenement);
          if (type) extremes[b.saison]++;
          somme[b.saison] += facteurMeteo(b.saison, b.meteo, type)
            * (type === 'canicule' ? HYPOTHESES.productionCanicule : type === 'hiver-gris' ? HYPOTHESES.productionGris : 1);
        }
      }
      const n = parties * 20;
      const part = DONNEES.partEte.valeur;
      expect(Math.abs((somme.ete * part + somme.hiver * (1 - part)) / n - 1)).toBeLessThan(0.01);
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
    while (etat.tour < NB_TOURS) etat = figer(jouer(etat, figer(auHasard(etat, alea))).etat);
    expect(etat.historique).toHaveLength(NB_TOURS);
  });

  it('démarre dans le rouge, sans événement la première année, puis la voiture arrive', () => {
    const e = nouvellePartie(4);
    expect(e.compte).toBeCloseTo(-(DONNEES.coutPanneaux.valeur / 2 + DONNEES.coutBatterie.valeur));
    expect(e.evenement).toBeNull();
    expect(jouer(e, choixParDefaut(e)).etat.evenement).toBeNull();
    let x = e;
    while (x.tour < 10) { expect(x.voiture).toBe(false); x = jouer(x, choixParDefaut(x)).etat; }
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
    for (let g = 0; g < 60; g++) {
      let e = nouvellePartie(g);
      while (e.tour < NB_TOURS) {
        for (const o of offres(e)) {
          expect(o.possible).toBe(o.raison === null);
          if (o.possible) expect(e.compte - o.cout).toBeGreaterThanOrEqual(LIMITE_DETTE);
          else { refus++; expect(() => jouer(e, { ...choixParDefaut(e), achat: o.achat })).toThrow(/Achat impossible/); }
        }
        e = jouer(e, { ...choixParDefaut(e), achat: offres(e).find((o) => o.possible)?.achat ?? null }).etat;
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
    expect(() => jouer(e, { ...c, batterie: 'x' as ModeBatterie })).toThrow(/batterie inconnu/);
    expect(() => jouer(e, { ...c, appareils: { ...c.appareils, ballon: 'nuit' as Creneau } })).toThrow(/Créneau inconnu/);
    expect(() => jouer(e, { ...c, evenement: 'panne-reparer' })).toThrow(/pas d'événement/);
    expect(() => jouer({ ...e, tour: NB_TOURS }, c)).toThrow(/finie/);
  });

  it('le pilotage fait au moins aussi bien que tout placement que la famille supporte', () => {
    const e = { ...nouvellePartie(8), puissance: 3.5 };
    const c = choixParDefaut(e);
    const auto = jouer({ ...e, pilotage: true }, c).bilan.gain;
    for (const machine of CRENEAUX) for (const ballon of CRENEAUX) {
      if (penible('machine', 'ete', machine) || penible('ballon', 'ete', ballon)) continue;
      expect(auto).toBeGreaterThanOrEqual(jouer(e, { ...c, appareils: { machine, ballon, voiture: 'soir' } }).bilan.gain - 1e-9);
    }
  });
});

describe('événements', () => {
  const option = (id: string, cout = 0) => ({ id, titre: id, detail: '', cout });
  const avec = (type: Evenement['type'], options: Evenement['options'], plus: Partial<Etat> = {}): Etat =>
    ({ ...nouvellePartie(21), evenement: { type, titre: type, texte: '', options }, ...plus });
  const prendre = (e: Etat, id: string) => jouer(e, { ...choixParDefaut(e), evenement: id });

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
    const enPanne = prendre(p, 'panne-attendre'), sans = jouer(normal, choixParDefaut(normal));
    expect(enPanne.bilan.jour.produite).toBeCloseTo(sans.bilan.jour.produite * HYPOTHESES.productionPanne, 9);
    const suite = (x: Etat) => { const y = { ...x, evenement: null }; return jouer(y, choixParDefaut(y)).bilan.jour.produite; };
    expect(suite(enPanne.etat)).toBeCloseTo(suite(sans.etat), 9);
  });

  it('une batterie remplacée repart à neuf, et son coût passe la limite de dette', () => {
    const e = avec('batterie-vieillit', [option('batterie-remplacer', 700), option('batterie-menager')], { batterie: 0.6, compte: LIMITE_DETTE + 10 });
    const neuve = prendre(e, 'batterie-remplacer');
    expect(neuve.bilan.depense).toBe(700);
    expect(neuve.etat.compte).toBeLessThan(LIMITE_DETTE);
    expect(neuve.etat.batterie).toBeGreaterThan(0.95);
    expect(prendre(e, 'batterie-menager').etat.batterie).toBeLessThan(0.6 * HYPOTHESES.batterieMenagee);
  });
});

describe('leçons du jeu', () => {
  it('l\'été, le ballon à midi perd avec 1 panneau et gagne avec 3 kWc', () => {
    expect(semestre({ kwc: 0.5, batterie: 1, ballon: 'midi' })).toBeLessThan(semestre({ kwc: 0.5, batterie: 1, ballon: 'soir' }));
    expect(semestre({ kwc: 3, batterie: 1, ballon: 'midi' })).toBeGreaterThan(semestre({ kwc: 3, batterie: 1, ballon: 'soir' }));
  });

  it('consommer un kWh solaire rapporte plus que le vendre, même en heures creuses', () => {
    let e = nouvellePartie(6);
    while (e.tour < NB_TOURS) {
      expect(e.prixCreux * DONNEES.rendementBatterie.valeur).toBeGreaterThan(e.prixVente);
      e = jouer(e, choixParDefaut(e)).etat;
    }
    expect(semestre({ kwc: 3, batterie: 3, ballon: 'midi' })).toBeGreaterThan(semestre({ kwc: 3, batterie: 3, ballon: 'midi', mode: 'vendre' }));
  });

  it('la batterie sert bien plus l\'été que l\'hiver', () => {
    // Au mieux, avec et sans batterie.
    const mieux = (saison: 'ete' | 'hiver', batterie: number) =>
      Math.max(...MODES.flatMap((mode) => CRENEAUX.map((ballon) => semestre({ saison, kwc: 3, batterie, mode, ballon }))));
    const apport = (saison: 'ete' | 'hiver') => mieux(saison, 5) - mieux(saison, 0);
    expect(apport('ete')).toBeGreaterThan(1.5 * apport('hiver'));
  });

  it('une batterie de 10 kWh ne se rembourse pas en 20 ans avec 3 kWc', () => {
    // Le meilleur placement et le meilleur mode chaque semestre, avec et sans la batterie, sans événement.
    const meilleur = (e: Etat) => MODES.map((batterie) => jouer(e, { ...choixParDefaut(e), batterie })).reduce((a, b) => (b.bilan.gain > a.bilan.gain ? b : a));
    for (let g = 0; g < 10; g++) {
      const total = (kwh: number) => {
        let e: Etat = { ...nouvellePartie(g), puissance: 3, panneaux: 6, batterie: kwh, batterieNeuve: kwh, pilotage: true };
        let somme = 0;
        while (e.tour < NB_TOURS) { const r = meilleur(e); somme += r.bilan.gain; e = { ...r.etat, evenement: null }; }
        return somme;
      };
      const apport = total(10) - total(0);
      expect(apport).toBeLessThan(10 * DONNEES.coutBatterie.valeur);
    }
  });
});

describe('la famille', () => {
  const avec = (machine: Creneau, ballon: Creneau) => (e: Etat): Choix =>
    ({ ...choixParDefaut(e), appareils: accepter(e, { machine, ballon, voiture: 'soir' }) });

  it('garde un moral entre 0 et 100, et le bilan suit l\'état', () => {
    for (let g = 0; g < 50; g++) {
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

  it('le chauffe-eau la nuit donne une douche chaude au réveil : jamais pire que le matin ou midi', () => {
    for (const tour of [0, 1]) {
      const e = { ...nouvellePartie(3), tour };
      const moral = (ballon: Creneau) => jouer(e, avec('midi', ballon)(e)).bilan.moralApres;
      expect(moral('soir')).toBeGreaterThan(moral('midi'));
      expect(moral('midi')).toBeGreaterThan(moral('matin'));
    }
  });

  it('la machine chaque nuit fatigue la famille en 3 tours, puis elle la refuse', () => {
    let e = nouvellePartie(5);
    for (let i = 0; i < 3; i++) e = jouer(e, avec('soir', 'soir')(e)).etat;
    expect(humeur(e.moral)).toBe('fatigue');
    const bout = { ...e, moral: 20 };
    expect(() => jouer(bout, { ...choixParDefaut(bout), appareils: { machine: 'soir', ballon: 'soir', voiture: 'soir' } })).toThrow(/famille refuse/);
    expect(choixParDefaut(bout).appareils.machine).toBe('midi');
  });

  it('une famille fatiguée coûte de l\'argent, une famille en forme en économise un peu', () => {
    const e = nouvellePartie(6);
    const gain = (moral: number) => jouer({ ...e, moral }, choixParDefaut(e)).bilan.gain;
    expect(gain(90)).toBeGreaterThan(gain(60));
    expect(gain(60)).toBeGreaterThan(gain(35));
    expect(gain(35)).toBeGreaterThan(gain(10));
  });

  it('tout lancer la nuit pendant 20 ans rapporte moins que ménager la famille', () => {
    let nuit = 0, jour = 0;
    for (let g = 0; g < 20; g++) {
      nuit += partie(g, avec('soir', 'soir')).etat.compte;
      jour += partie(g, avec('midi', 'soir')).etat.compte;
    }
    expect(jour / 20).toBeGreaterThan(nuit / 20 + 300);
  });
});
