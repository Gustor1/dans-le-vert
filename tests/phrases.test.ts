import { describe, expect, it } from 'vitest';
import { LONGUEUR_MAX, phraseDuBilan } from '../src/moteur/phrases';
import { choixParDefaut, jouer, nouvellePartie, offres } from '../src/moteur/index';
import { compterEuros, factureReference } from '../src/moteur/economie';
import { consommationDuJour, multiplier, simulerJournee, totaliser } from '../src/moteur/energie';
import { accepter, facteurFamille } from '../src/moteur/famille';
import { effetEvenement } from '../src/evenements/index';
import type { Appareil, Bilan, Choix, Creneau, Etat, Evenement, FluxPeriode, Meteo, ModeBatterie, Saison, TypeEvenement } from '../src/moteur/types';

const APPAREILS: Appareil[] = ['machine', 'ballon', 'voiture'];
const CRENEAUX: Creneau[] = ['matin', 'midi', 'soir'];
type Trois = [matin: number, midi: number, soir: number];
interface Options {
  prod?: Trois; appareils?: Partial<Record<Appareil, Creneau>>; reel?: Partial<Record<Appareil, Creneau>>;
  mode?: ModeBatterie; cap?: number; neuve?: number; tour?: number; prevue?: Meteo; meteo?: Meteo;
  achat?: Choix['achat']; depense?: number; compte?: number; pilotage?: boolean; voiture?: boolean;
  evenement?: Evenement; option?: string; historique?: Bilan[]; vert?: boolean; moral?: number;
}

/** Un bilan fabriqué à la main : la production est donnée, les flux viennent du moteur d'énergie. Tour 3 par défaut. */
function cas(o: Options = {}): { b: Omit<Bilan, 'phrase'>; avant: Etat } {
  const tour = o.tour ?? 2;
  const saison: Saison = tour % 2 ? 'hiver' : 'ete';
  const mode = o.mode ?? 'garder';
  const batterie = o.cap ?? 1;
  const voiture = o.voiture ?? false;
  const appareils: Choix['appareils'] = { machine: 'soir', ballon: 'soir', voiture: 'soir', ...o.appareils };
  const meteo = o.meteo ?? 'soleil';
  const meteoPrevue = o.prevue ?? meteo;
  const compte = o.compte ?? -1500;
  const avant: Etat = {
    graine: 1, tour, compte, puissance: 1.5, panneaux: 3, batterie, batterieNeuve: o.neuve ?? batterie, pilotage: o.pilotage ?? false, moral: o.moral ?? 60,
    voiture, prixPlein: 0.2142, prixCreux: 0.1589, prixVente: 0.011, prevision: { meteo: meteoPrevue, confiance: 0.7 },
    evenement: o.evenement ?? null, anneeVert: null, historique: o.historique ?? [], interne: {},
  };
  const effet = effetEvenement(avant, o.option ?? '');
  const capacite = batterie * effet.facteurBatterie + (o.achat === 'batterie' ? 2 : 0);
  const [matin, midi, soir] = o.prod ?? [0.5, 1.5, 0.3];
  const flux = simulerJournee({ matin, midi, soir, nuit: 0 }, consommationDuJour(saison, { ...appareils, ...o.reel }, voiture, effet.facteurConsoSoir * facteurFamille(o.moral ?? 60)), capacite, mode);
  const jour = totaliser(flux);
  const prix = { plein: 0.2142 * (1 + effet.hausseprix), creux: 0.1589 * (1 + effet.hausseprix), vente: 0.011 };
  const argent = compterEuros(flux, factureReference(saison, voiture, prix), prix);
  const depense = o.depense ?? effet.cout;
  return {
    avant,
    b: {
      moralAvant: 60, moralApres: 60, tour, annee: Math.floor(tour / 2) + 1, saison, meteoPrevue, meteo, flux, jour, semestre: multiplier(jour, 182.5), ...argent, depense,
      choix: { appareils, batterie: mode, achat: o.achat ?? null, evenement: o.option ?? null },
      compteAvant: compte, compteApres: compte + argent.gain - depense, passageAuVert: o.vert ?? false,
    },
  };
}
const nette = (p: string) => p.replace(/\u00a0/g, ' ');
const phrase = (o: Options = {}) => { const { b, avant } = cas(o); return nette(phraseDuBilan(b, avant)); };
const evt = (type: TypeEvenement, ...options: [string, number][]): Evenement =>
  ({ type, titre: 't', texte: 't', options: options.map(([id, cout]) => ({ id, titre: id, detail: id, cout })) });
const CANICULE = evt('canicule', ['canicule-clim', 0], ['canicule-ventilateur', 25]);
const GRISAILLE = evt('hiver-gris', ['gris-film', 25], ['gris-rien', 0]);
const HAUSSE = evt('hausse-prix', ['prix-veilles', 20], ['prix-laisser', 0]);
const PANNE = evt('panne', ['panne-reparer', 450], ['panne-attendre', 0]);

function bienFormee(p: string): void {
  expect(p.length, p).toBeLessThanOrEqual(LONGUEUR_MAX);
  expect(p, p).toMatch(/^[A-ZÀ-Ý][^.!?\n]*\.$/);
  expect(p, p).not.toMatch(/[—–]|\p{Extended_Pictographic}|kWc|autoconso|undefined|\bNaN\b|Infinity|(qu'à|que|environ) 0 (kWh|€|%)/iu);
}

const PB: Trois = [0.4, 1.5, 0.2];
const PS: Trois = [0.6, 5.2, 0.4];
const GRIS: Trois = [0.2, 0.8, 0.1];
const GRAND: Trois = [2, 9, 1];
const CAS: [string, Options, RegExp][] = [
  // Les deux premiers tours
  ['tour 1, machine à midi', { tour: 0, appareils: { machine: 'midi' } }, /^À midi, ton seul panneau n'a pas suffi : la nuit coûte \d+ € de moins, mais ta machine aurait réveillé la famille\.$/],
  ['tour 1, machine le matin', { tour: 0, appareils: { machine: 'matin' } }, /^Ta machine a tourné le matin, avant le gros du soleil : .* au prix fort\.$/],
  ['tour 1, machine la nuit', { tour: 0 }, /^Ta machine a tourné la nuit : \d+ € gagnés .* mais la famille a mal dormi\.$/],
  ['tour 2, chauffe-eau à midi', { tour: 1, prod: GRIS, appareils: { ballon: 'midi' } }, /^En hiver, ton panneau est trop petit pour ton chauffe-eau à midi/],
  ['tour 2, chauffe-eau le matin', { tour: 1, prod: GRIS, appareils: { ballon: 'matin' } }, /^Ton chauffe-eau a chauffé le matin, presque sans soleil/],
  ['tour 2, peu de soleil pour la batterie', { tour: 1, prod: GRIS }, /bon choix, car l'hiver ton panneau laisse très peu de soleil en trop/],
  ['tour 2, deux bons choix', { tour: 1, prod: [0.3, 1.6, 0.1] }, /deux bons choix pour l'hiver/],
  ['tour 2, surplus vendu', { tour: 1, prod: [0.3, 1.7, 0.1], mode: 'vendre' }, /^Bonne heure pour le chauffe-eau, mais ton soleil vendu ne rapporte que 1 centime/],
  // Les appareils
  ['machine le soir, surplus vendu à midi', { prod: [0.5, 2.2, 0.3], mode: 'vendre', cap: 0, tour: 6 }, /^Ta machine a tourné la nuit : tu as acheté du courant alors que tu en avais vendu à midi\.$/],
  ['chauffe-eau à midi au soleil', { prod: GRAND, appareils: { ballon: 'midi', machine: 'midi' }, cap: 0 }, /ton chauffe-eau.*(midi|payé)/i],
  ['chauffe-eau à midi sans assez de soleil', { tour: 4, prod: GRIS, meteo: 'gris', appareils: { ballon: 'midi' } }, /chauffe-eau( a chauffé)? .*(midi sans assez de soleil|la nuit)|Pas assez de soleil à midi pour ton chauffe-eau/],
  ['chauffe-eau et voiture à midi un jour gris', { tour: 12, prod: GRIS, voiture: true, meteo: 'gris', appareils: { ballon: 'midi', voiture: 'midi' } }, /^Chauffe-eau et voiture à midi, c'était trop pour ton soleil : tu as acheté \d+(,\d)? kWh par jour au prix fort\.$/],
  ['prévision trop belle', { prod: PB, meteo: 'gris', prevue: 'soleil', appareils: { ballon: 'midi' }, cap: 0 }, /plus timide que prévu/],
  ['prévision trop sombre', { prod: PS, meteo: 'soleil', prevue: 'gris', cap: 0, appareils: { machine: 'midi' } }, /plus beau que prévu/],
  ['appareil le matin au prix fort', { prod: GRAND, appareils: { ballon: 'matin' }, cap: 0 }, /soleil en trop/],
  ['voiture le soir', { prod: [3, 14, 1], voiture: true, cap: 0 }, /voiture/],
  // La batterie
  ['surplus vendu, batterie au repos', { prod: [1, 7, 1], mode: 'vendre', cap: 5, appareils: { machine: 'midi', ballon: 'midi' }, tour: 6 }, /vendu ton soleil 1 centime le kWh et racheté du courant à 21 centimes/],
  ['batterie vide en hiver', { prod: GRIS, tour: 5, cap: 8 }, /peu remplie|presque rien pour ta batterie|en hiver : ta batterie/],
  ['batterie trop grosse', { prod: GRAND, cap: 14, appareils: { ballon: 'midi', machine: 'midi' } }, /trop grande pour l'instant|le reste ne sert pas/],
  // Les achats
  ['batterie neuve en mode vendre', { achat: 'batterie', depense: 1400, mode: 'vendre', prod: GRAND }, /^Ta nouvelle batterie coûte 1.400 €.* pas encore servi/],
  ['batterie neuve en mode vendre, rechute', { achat: 'batterie', depense: 1400, mode: 'vendre', prod: GRAND, compte: 100 }, /^Ta nouvelle batterie te replonge dans le rouge \(1.400 €\).* pas encore servi/],
  ['achat qui replonge', { achat: 'batterie', depense: 1400, compte: 100 }, /^Ta nouvelle batterie te replonge dans le rouge : 1.400 €/],
  ['panneaux dont le surplus est vendu', { achat: 'panneau', depense: 2000, prod: GRAND }, /^Tes nouveaux panneaux coûtent 2.000 € : sur 12 kWh produits par jour/],
  ['achat en étant déjà dans le rouge', { achat: 'panneau', depense: 2000 }, /^Tes nouveaux panneaux coûtent 2.000 €/],
  ['achat en restant dans le vert', { achat: 'pilotage', depense: 500, compte: 3000 }, /tu restes quand même dans le vert/],
  ['passage au vert', { compte: -10, vert: true, prod: GRAND }, /^Te voilà dans le vert/],
  // La famille
  ['famille fatiguée', { tour: 6, moral: 35, appareils: { machine: 'midi' } }, /^Ta famille est fatiguée/],
  ['machine la nuit', { tour: 6, prod: GRIS, meteo: 'gris' }, /machine la nuit/],
  // Le pilotage
  ['pilotage qui corrige', { pilotage: true, prod: GRIS, cap: 0, appareils: { ballon: 'midi' }, reel: { ballon: 'soir' } }, /^Ton pilotage a lancé ton chauffe-eau la nuit plutôt qu'à midi : \d+ € de mieux/],
  ['pilotage et météo', { pilotage: true, cap: 0, prod: GRIS, prevue: 'soleil', meteo: 'gris' }, /La météo s'est trompée, mais ton pilotage/],
  // Les événements
  ['canicule, clim', { evenement: CANICULE, option: 'canicule-clim' }, /^Canicule : la clim t'a pris environ \d+ € de courant de plus qu'un ventilateur à 25 €/],
  ['canicule, ventilateur', { evenement: CANICULE, option: 'canicule-ventilateur' }, /^Canicule : ton ventilateur à 25 € t'a évité environ \d+ € de courant pour la clim/],
  ['hiver gris, film', { tour: 3, prod: GRIS, evenement: GRISAILLE, option: 'gris-film' }, /^Hiver gris : ton film .* évité environ \d+ € de courant le soir/],
  ['hiver gris, rien', { tour: 3, prod: GRIS, evenement: GRISAILLE, option: 'gris-rien' }, /^Hiver gris : /],
  ['hausse, veilles', { tour: 5, evenement: HAUSSE, option: 'prix-veilles' }, /^Le courant augmente : .* environ \d+ €/],
  ['hausse, laisser', { evenement: HAUSSE, option: 'prix-laisser' }, /^Le courant augmente : /],
  ['panne réparée', { evenement: PANNE, option: 'panne-reparer', depense: 450 }, /^Onduleur remplacé pour 450 €/],
  ['panne en attente', { evenement: PANNE, option: 'panne-attendre' }, /attendre t'a fait perdre environ \d+ €|^Panne pas encore réparée : environ \d+ €/],
  ['batterie ménagée', { cap: 2, evenement: evt('batterie-vieillit', ['batterie-menager', 0]), option: 'batterie-menager' }, /garde 1,6 kWh au lieu de 2 kWh/],
];

describe('phraseDuBilan', () => {
  it.each(CAS)('%s', (_nom, o, attendu) => {
    const { b, avant } = cas(o);
    const p = nette(phraseDuBilan(b, avant));
    expect(p).toMatch(attendu);
    bienFormee(p);
    veridique(p, b, avant);
  });

  it('au premier tour, ne parle pas d\'un chauffe-eau que le joueur n\'a pas encore réglé', () => {
    for (let g = 1; g <= 60; g++) for (const machine of CRENEAUX) {
      const e = nouvellePartie(g);
      const c = choixParDefaut(e);
      c.appareils.machine = machine;
      const p = jouer(e, c).bilan.phrase;
      expect(p).toMatch(/machine/);
      expect(p).not.toMatch(/chauffe-eau/);
    }
  });

  it('fait passer un mauvais choix avant la hausse du prix', () => {
    const p = phrase({ tour: 13, voiture: true, prod: GRIS, meteo: 'gris', appareils: { voiture: 'midi', ballon: 'midi' }, evenement: HAUSSE, option: 'prix-laisser' });
    expect(p).toMatch(/^Chauffe-eau et voiture/);
  });

  it('dit que la batterie était pleine seulement si elle l\'était', () => {
    const o: Options = { prod: [0.5, 12, 0], cap: 1, appareils: { ballon: 'midi', machine: 'midi' } };
    expect(suite(o, 14).some((p) => /batterie (était )?pleine à midi/i.test(p))).toBe(true);
    expect(suite({ ...o, mode: 'vendre' }, 14).some((p) => /pleine/i.test(p))).toBe(false);
  });

  it('varie quand le joueur garde les mêmes réglages', () => {
    for (const o of [{}, { prod: GRAND }, { prod: GRIS, tour: 3 }] as Options[]) {
      const p = suite(o, 10);
      p.forEach((x, i) => { if (i) expect(x).not.toBe(p[i - 1]); });
      expect(new Set(p).size).toBeGreaterThanOrEqual(3);
    }
  });

  it('ne parle d\'un achat que s\'il a été payé', () => {
    expect(phrase({ achat: 'batterie', depense: 0 })).not.toMatch(/nouvelle batterie/);
  });

  it('reste vraie, bien formée et variée sur de vraies parties', () => {
    for (let g = 1; g <= 80; g++) {
      const phrases = partie(g, g % 4 !== 0);
      expect(phrases.length).toBe(40);
      expect(phrases.filter((p) => /pilotage a (lancé|choisi de meilleures)/.test(p)).length).toBeLessThanOrEqual(2);
      phrases.forEach((p, i) => { if (i) expect(p, `graine ${g}`).not.toBe(phrases[i - 1]); });
      expect(new Set(phrases.map((p) => p.replace(/[\d\u202f,]+/g, '#'))).size, `graine ${g}`).toBeGreaterThanOrEqual(15);
    }
  });
});

/** Rejoue les mêmes réglages en gardant l'historique des phrases. */
function suite(o: Options, n: number): string[] {
  const historique: Bilan[] = [];
  return Array.from({ length: n }, (_, i) => {
    const { b, avant } = cas({ ...o, tour: (o.tour ?? 2) + 2 * i, historique: [...historique] });
    const p = phraseDuBilan(b, avant);
    historique.push({ ...b, phrase: p });
    return nette(p);
  });
}

/** Une vraie partie du moteur, au hasard ou presque sans rien toucher ; chaque phrase est relue. */
function partie(graine: number, hasard: boolean): string[] {
  let s = graine * 7919;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const un = <T,>(t: readonly T[]): T => t[Math.floor(r() * t.length)]!;
  const phrases: string[] = [];
  let e = nouvellePartie(graine);
  while (e.tour < 40) {
    const c = choixParDefaut(e);
    const possibles = offres(e).filter((x) => x.possible);
    if (possibles.length && r() < 0.2) c.achat = un(possibles).achat;
    if (hasard) {
      c.appareils = { machine: un(CRENEAUX), ballon: un(CRENEAUX), voiture: un(CRENEAUX) };
      c.batterie = un(['garder', 'vendre'] as const);
      c.appareils = accepter(e, c.appareils);
      if (e.evenement) c.evenement = un(e.evenement.options).id;
    }
    const { etat, bilan } = jouer(e, c);
    const p = nette(bilan.phrase);
    bienFormee(p);
    veridique(p, bilan, e);
    phrases.push(p);
    e = etat;
  }
  return phrases;
}

/** Relit la phrase et contrôle ses affirmations avec les flux. */
function veridique(p: string, b: Omit<Bilan, 'phrase'>, avant: Etat): void {
  const [matin, midi, soir, nuit] = b.flux as [FluxPeriode, FluxPeriode, FluxPeriode, FluxPeriode];
  const vrai = (motif: RegExp, ok: boolean) => { if (motif.test(p)) expect(ok, p).toBe(true); };
  const { appareils, batterie, achat } = b.choix;
  const automatique = avant.pilotage || achat === 'pilotage';
  const nom: Record<Appareil, RegExp> = { machine: /machine/i, ballon: /chauffe-eau/i, voiture: /voiture/i };
  const lance = /(a tourné|a chauffé|s'est rechargée) (à midi|le matin|la nuit)/.exec(p);
  for (const a of APPAREILS) {
    if (!nom[a].test(p)) continue;
    if (a === 'voiture') expect(avant.voiture, p).toBe(true);
    if (lance) expect(appareils[a], p).toBe(lance[2] === 'à midi' ? 'midi' : lance[2] === 'le matin' ? 'matin' : 'soir');
  }
  if (lance) expect(automatique, p).toBe(false);
  vrai(/vendu(e|ais)? (du soleil )?à midi|soleil en trop (est parti|vendus)|avais du soleil en trop|midi a été vendu/, midi.panneauxVersReseau + matin.panneauxVersReseau > 0.1);
  vrai(/acheté du courant (alors|la nuit pour)/, nuit.reseauVersMaison > 0.1);
  vrai(/midi sans assez de soleil|Pas assez de soleil à midi pour .*aurais|trop pour ton soleil|n'a pas suffi/, midi.reseauVersMaison > 0.1);
  vrai(/plus timide/, b.meteo !== 'soleil' && b.meteo !== b.meteoPrevue);
  vrai(/plus beau que prévu/, b.meteo !== 'gris' && b.meteo !== b.meteoPrevue);
  vrai(/météo s'est trompée/, b.meteo !== b.meteoPrevue && automatique);
  vrai(/surtout au soleil/, midi.panneauxVersMaison >= midi.consommation / 2 || matin.panneauxVersMaison >= matin.consommation / 2);
  vrai(/le matin.*prix fort/, matin.reseauVersMaison > 0.1);
  vrai(/batterie pouvait t'aider|n'a pas servi|restée vide|pas encore servi/, batterie === 'vendre' && b.jour.stockee === 0 && b.jour.vendue > 0.1);
  vrai(/pleine à midi/i, midi.stock + midi.batterieVersMaison >= avant.batterie * 0.95 - 0.01 && midi.panneauxVersReseau > 0.1);
  vrai(/en hiver|l'hiver/i, b.saison === 'hiver');
  vrai(/Même en été/, b.saison === 'ete');
  vrai(/soleil de midi (a servi le soir|pour le soir :|gardé dans|pour ta soirée)/, soir.batterieVersMaison > 0.1 && midi.panneauxVersBatterie > 0.1 && batterie !== 'vendre');
  vrai(/replonge/, b.compteAvant >= 0 && b.compteApres < 0);
  vrai(/restes quand même dans le vert/, b.compteApres >= 0);
  vrai(/[Tt]on pilotage a /, avant.pilotage);
  vrai(/[Cc]anicule/, avant.evenement?.type === 'canicule');
  vrai(/famille est (fatiguée|à bout)/, avant.moral < 45);
  vrai(/mal dormi|coûte du sommeil|bruit use/, appareils.machine === 'soir');
  vrai(/en batterie a payé/, b.jour.stockee > 0.1);
  // Une phrase qui promet « X € de plus » ne félicite pas en même temps.
  vrai(/aurais eu|aurait rapporté/, !/bon(ne)? (choix|heure)/i.test(p));
}
