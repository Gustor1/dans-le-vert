import { describe, expect, it } from 'vitest';
import { LONGUEUR_MAX, TOURS_SANS_REPETER, phraseDuBilan } from '../src/moteur/phrases';
import {
  accepter, achatRefuse, appareilDuFoyer, bruit, choixParDefaut, dansPlages, direHeure, douchesDuJour, empechement, foyerDe, humeur, jouer,
  nouvellePartie, offres, penible, preparer, soucheDe, recouvrement,
} from '../src/moteur/index';
import { compterEuros, factureReference } from '../src/moteur/economie';
import { consommationDuJour, pasCreux, repartirProduction, simulerJournee } from '../src/moteur/energie';
import { facteurFamille } from '../src/moteur/famille';
import { effetEvenement } from '../src/evenements/index';
import type { Appareil, Bilan, Choix, Etat, FoyerId, Heure, ModeBatterie } from '../src/moteur/types';

const IDS: FoyerId[] = ['martin', 'weber', 'diallo'];
const TOUS: Appareil[] = ['machine', 'ballon', 'voiture'];
type Heures = Record<Appareil, Heure>;
const nette = (p: string): string => p.replace(/[\u00a0\u202f]/g, ' ');
const empreinte = (p: string): string => nette(p).replace(/minuit|\d+ h( \d\d)?/g, '#h').replace(/\d[\d ,]*/g, '#');

// ---------------------------------------------------------------- le relecteur : il refait les calculs de son côté

/** Le gain et les achats du même tour, avec d'autres heures ou un autre réglage de batterie. */
function refaire(b: Bilan, avant: Etat, heures: Partial<Heures> = {}, mode: ModeBatterie = b.choix.batterie) {
  const effet = effetEvenement(avant, b.choix.evenement ?? '');
  const e = preparer(avant, b.choix).etat;
  const prix = { plein: e.prixPlein, creux: e.prixCreux, vente: e.prixVente }, capacite = e.batterie;
  const conso = consommationDuJour(b.foyer, b.saison, { ...b.heures, ...heures }, avant.voiture, effet.facteurConsoSoir * facteurFamille(avant.moral));
  const j = simulerJournee(repartirProduction(b.saison, b.jour.produite), conso, pasCreux(b.foyer, b.saison), capacite, mode);
  return { ...compterEuros(j, b.saison, factureReference(b.temoin, b.saison, avant.voiture, prix), prix), vendu: j.vendu, plein: j.achatPlein, prix, capacite };
}

const H = '(minuit|\\d+ h(?: \\d\\d)?)';
const E = '(\\d[\\d ]*) €';
const lireHeure = (s: string): Heure => (s === 'minuit' ? 0 : Number(s.split(' ')[0]) + (s.endsWith('30') ? 0.5 : 0));
const lireEuros = (s: string): number => Number(s.replace(/ /g, ''));
const NOMS: [Appareil, RegExp][] = [['machine', /machine/i], ['ballon', /chauffe-eau|chauffer l'eau|chauffant|ballon|(a eu|pour) l'eau|[Dd]ouche|Bain|n'a plus assez/i], ['voiture', /voiture/i]];

function bienFormee(p: string): void {
  expect(p.length, p).toBeLessThanOrEqual(LONGUEUR_MAX);
  expect(p, p).toMatch(/^[A-ZÀ-Ý][^.!?\n]*\.$/);
  expect(p, p).not.toMatch(/[—–]|\p{Extended_Pictographic}|kWc|autoconso|undefined|null|\bNaN\b|Infinity|six mois|semestre|de [AI][nw]|  /iu);
  expect(p, p).not.toMatch(/(?<![\d,])0 (kWh|€|%)/);
}

/** Les conseils : « à telle heure, tu aurais eu tant de plus ». */
const CONSEILS = [
  new RegExp(`à ${H}, (?:en (?:partie en )?heures creuses, )?tu aurais eu ${E} de plus`, 'i'),
  new RegExp(`à ${H}(?: plutôt qu'à ${H})?, (?:ta|ton) [\\w-]+ t'aurait rapporté ${E} de plus`, 'i'),
  new RegExp(`à ${H}, (?:ta|ton) [\\w-]+ aurait utilisé du soleil que tu as vendu(?: :|, soit) ${E} de plus`, 'i'),
  new RegExp(`à ${H}, (?:elle|il) aurait eu ton soleil en trop : ${E} de plus`, 'i'),
  new RegExp(`à ${H}, personne ne dort, et tu aurais eu ${E} de plus`, 'i'),
  new RegExp(`à ${H}, c'était (?:plus calme, et )?${E} de mieux`, 'i'),
  new RegExp(`(?:partant|chauffant) à ${H}, (?:chacun avait de l'eau chaude, et tu gagnais|tu aurais eu) ${E} de plus`, 'i'),
  new RegExp(`(?:ta|ton) [\\w-]+ à ${H} t'aurait rapporté ${E} de plus`, 'i'),
];
/** Les heures proposées sans chiffre : elles doivent aussi être vivables. */
const HEURES_PROPOSEES = [
  new RegExp(`à ${H}, tu gagnais (?:presque )?autant`, 'i'), new RegExp(`s'en servir à ${H}`, 'i'), new RegExp(`chauffant à ${H}, chacun avait`, 'i'),
];

/** Relit la phrase et contrôle toutes ses affirmations. Rend le nombre d'affirmations contrôlées. */
function veridique(brut: string, b: Bilan, avant: Etat): number {
  const p = nette(brut);
  const f = foyerDe(b.foyer);
  const auto = avant.pilotage || b.choix.achats.includes('pilotage');
  const actuel = refaire(b, avant);
  expect(actuel.gain, 'le relecteur retrouve le gain du bilan').toBeCloseTo(b.gain, 6);
  let n = 0;
  const si = (motif: RegExp, controle: (m: RegExpExecArray) => void): void => { const m = motif.exec(p); if (m) { n++; controle(m); } };
  const vrai = (motif: RegExp, ok: () => boolean): void => si(motif, () => expect(ok(), p).toBe(true));
  const autour = (dit: string, reel: number): void => { expect(Math.abs(lireEuros(dit) - Math.abs(reel)), `${p} (réel : ${reel})`).toBeLessThanOrEqual(0.51); };
  const cite = NOMS.filter(([, r]) => r.test(p)).map(([a]) => a);
  const a = cite[0]!;
  const creuses = (x: Appareil, h: Heure): number => recouvrement(h, appareilDuFoyer(f, x, b.saison).duree, f.heuresCreuses[b.saison]);
  const duree = (x: Appareil): number => appareilDuFoyer(f, x, b.saison).duree;
  const surplusVendu = (x: Appareil, h: Heure): boolean => actuel.vendu - refaire(b, avant, { [x]: h }).vendu > 0.1;

  // 1. Aucun conseil pénible ou impossible, et chaque montant est le bon.
  const proposer = (x: Appareil, h: Heure): void => {
    const dernierRecours = { moral: 0, foyer: b.foyer };
    expect(empechement(dernierRecours, x, b.saison, h), `${p} : heure impossible`).toBeNull();
    expect(penible(b.foyer, x, b.saison, h), `${p} : heure pénible`).toBe(false);
    if (x === 'machine') expect(bruit(b.foyer, h), `${p} : quelqu'un dort`).toEqual([]);
    if (x === 'ballon' && !/aurait eu l'eau|aurait été pour/.test(p)) {
      const pires = douchesDuJour(b.foyer, b.saison, h).filter((d, i) => d.eau !== 'chaude' && b.douches[i]!.eau === 'chaude');
      expect(pires, `${p} : une douche refroidit sans que ce soit dit`).toEqual([]);
    }
  };
  const pasUnConseil = /mais elle aurait réveillé/.test(p);
  if (!pasUnConseil) for (const r of CONSEILS) si(r, (m) => {
    const x = /^Machine et .* en même temps|et (machine|chauffe-eau|voiture) en même temps/.test(p) ? NOMS.find(([, q]) => q.test(p.split(' : ')[1]!))![0] : a;
    const h = lireHeure(m[1]!);
    proposer(x, h);
    autour(m[m.length - 1]!, refaire(b, avant, { [x]: h }).gain - b.gain);
  });
  for (const r of HEURES_PROPOSEES) si(r, (m) => {
    const h = lireHeure(m[1]!);
    proposer(a, h);
    expect(refaire(b, avant, { [a]: h }).gain, p).toBeGreaterThan(b.gain - 3);
  });

  // 2. Les heures citées sont celles de la journée.
  si(new RegExp(`(?:est partie|s'est lancé|s'est mise à charger|a tourné|a chauffé|a chargé) à ${H}`), (m) => expect(b.heures[a], p).toBe(lireHeure(m[1]!)));
  si(new RegExp(`plutôt qu'à ${H}, (?:ta|ton)`), (m) => expect(b.heures[a], p).toBe(lireHeure(m[1]!)));
  si(new RegExp(`^(?:Ta machine|Ton chauffe-eau|Ta voiture) (?:à|de) ${H}`), (m) => { if (!/^Ta (machine|voiture) .*t'aurait/.test(p)) expect(b.heures[a], p).toBe(lireHeure(m[1]!)); });

  // 3. Heures creuses, heures pleines, prix.
  si(new RegExp(`(?:partie|lancé|charger) à ${H}, en heures pleines`), () => expect(creuses(a, b.heures[a]), p).toBe(0));
  si(new RegExp(`à ${H}, en heures creuses, (?:tu aurais|ta machine t'aurait)`, 'i'), (m) => {
    expect(dansPlages(lireHeure(m[1]!), f.heuresCreuses[b.saison]), p).toBe(true);
    expect(creuses(a, lireHeure(m[1]!)), p).toBeGreaterThanOrEqual(duree(a) * 0.7);
  });
  vrai(/entièrement en heures creuses|a profité des heures creuses|^Bonne heure pour/, () => creuses(a, b.heures[a]) === duree(a));
  vrai(/en heures creuses, sans réveiller/, () => creuses('machine', b.heures.machine) >= 1.4 && bruit(b.foyer, b.heures.machine).length === 0);
  si(new RegExp(`encore les heures creuses, puis plus à partir de ${H}`), (m) => {
    const fin = lireHeure(m[1]!);
    expect(dansPlages(b.heures[a], f.heuresCreuses[b.saison]), p).toBe(true);
    expect(f.heuresCreuses[b.saison].some((x) => x.fin === fin), p).toBe(true);
    expect(creuses(a, b.heures[a]), p).toBeLessThan(duree(a));
  });
  si(new RegExp(`avant les heures creuses, qui commencent à ${H} : à ${H}`), (m) => {
    expect(dansPlages(lireHeure(m[2]!), f.heuresCreuses[b.saison]), p).toBe(true);
    expect(f.heuresCreuses[b.saison].some((x) => x.debut === lireHeure(m[1]!)), p).toBe(true);
    expect(dansPlages(b.heures[a], f.heuresCreuses[b.saison]), p).toBe(false);
  });
  si(new RegExp(`heures creuses(?:, cet \\w+,)? vont (de .*?)(?: : | *\\.$)`), (m) => {
    expect(m[1]!.trim(), p).toBe(nette(f.heuresCreuses[b.saison].map((x) => `de ${direHeure(x.debut)} à ${direHeure(x.fin)}`).join(' et ')));
  });
  vrai(/heures creuses (ont changé|changent) de place/, () => soucheDe(b.foyer) === 'martin');
  if (!auto) vrai(/(a payé|a fini|a payé son courant) (le |au )prix fort/, () => creuses(a, b.heures[a]) < duree(a) && actuel.plein > 0.2);
  si(/(\d+) centimes? le kWh au lieu de (\d+)/, (m) => {
    expect(Number(m[1]), p).toBe(Math.round(actuel.prix.creux * 100));
    expect(Number(m[2]), p).toBe(Math.round(actuel.prix.plein * 100));
  });

  // 4. Le soleil vendu.
  vrai(/partait au réseau|soleil que tu as vendu|soleil en trop, c'est mieux|aurait eu ton soleil en trop|est parti au réseau, alors/, () => TOUS.some((x) => (x !== 'voiture' || avant.voiture)
    && Array.from({ length: 24 }, (_, h) => h).some((h) => surplusVendu(x, h))));
  si(new RegExp(`ton soleil de ${H} partait`), (m) => expect(surplusVendu(a, lireHeure(m[1]!)), p).toBe(true));
  vrai(/surtout au soleil|ton soleil a fait le travail|a eu le soleil|Soleil et heures creuses ensemble/, () => b.heures[a] >= 7 && b.heures[a] <= 17);
  vrai(/plus timide|Moins de soleil/, () => b.meteo !== 'soleil' && b.meteo !== b.meteoPrevue);
  vrai(/plus beau que prévu|Plus de soleil/, () => b.meteo !== 'gris' && b.meteo !== b.meteoPrevue);
  vrai(/météo s'est trompée/, () => b.meteo !== b.meteoPrevue && auto);

  // 5. Le sommeil : le bon prénom, et ce que l'heure a rapporté.
  const genes = bruit(b.foyer, b.heures.machine).map((x) => x.qui);
  si(/a (?:réveillé|empêché) ((?:Lili|Paul|Awa|Inès|Josette|Marcel|Tom|Claire|Binta)(?: et [\wè]+)?)/, (m) => m[1]!.split(' et ').forEach((q) => expect(genes, p).toContain(q)));
  si(/(?:la sieste|le sommeil) (?:de |d')([^\s,]+)/, (m) => expect(genes, p).toContain(m[1]));
  vrai(/n'a réveillé personne|laisser dormir/, () => genes.length === 0);
  si(new RegExp(`(?:seulement )?${E} de plus qu'à ${H}(?: sur tout|, mais elle)`), (m) => autour(m[1]!, b.gain - refaire(b, avant, { machine: lireHeure(m[2]!) }).gain));
  si(new RegExp(`^Tu as gagné ${E} en lançant ta machine à ${H} plutôt qu'à ${H}`), (m) => autour(m[1]!, b.gain - refaire(b, avant, { machine: lireHeure(m[3]!) }).gain));
  si(new RegExp(`^À ${H}, en heures creuses, ta machine t'aurait rapporté ${E} de plus, mais elle aurait réveillé (\\S+)`), (m) => {
    const h = lireHeure(m[1]!);
    autour(m[2]!, refaire(b, avant, { machine: h }).gain - b.gain);
    expect(bruit(b.foyer, h).map((x) => x.qui).join(' '), p).toContain(m[3]!.replace('.', ''));
  });

  // 6. Les douches : la bonne personne, la bonne heure, la bonne température.
  si(new RegExp(`(?:Douche|Bain) (tiède|froide?) pour (\\S+) à ${H}`), (m) => expect(b.douches.some((d) => d.qui === m[2] && d.heure === lireHeure(m[3]!) && d.eau === (m[1] === 'tiède' ? 'tiede' : 'froide')), p).toBe(true));
  si(new RegExp(`(\\S+) a eu l'eau (tiède|froide) à ${H}`), (m) => expect(b.douches.some((d) => d.qui === m[1] && d.heure === lireHeure(m[3]!) && d.eau === (m[2] === 'tiède' ? 'tiede' : 'froide')), p).toBe(true));
  si(new RegExp(`à ${H}, (?:ton chauffe-eau|elle|il) .*mais (\\S+) aurait eu l'eau (tiède|froide) à ${H}`, 'i'), (m) => {
    const d = douchesDuJour(b.foyer, b.saison, lireHeure(m[1]!)).find((x) => x.qui === m[2] && x.heure === lireHeure(m[4]!));
    expect(d?.eau, p).toBe(m[3] === 'tiède' ? 'tiede' : 'froide');
  });
  si(new RegExp(`${E} gagnés en chauffant l'eau à ${H} plutôt qu'à ${H}`), (m) => autour(m[1]!, b.gain - refaire(b, avant, { ballon: lireHeure(m[3]!) }).gain));
  si(new RegExp(`${E} de (?:plus|mieux) qu'à ${H}, mais (\\S+) a eu l'eau`), (m) => autour(m[1]!, b.gain - refaire(b, avant, { ballon: lireHeure(m[2]!) }).gain));
  si(new RegExp(`Chauffer l'eau à ${H} plutôt qu'à ${H} (te coûte|économise) ${E}`), (m) => {
    const ecart = b.gain - refaire(b, avant, { ballon: lireHeure(m[2]!) }).gain;
    expect(ecart < 0, p).toBe(m[3] === 'te coûte');
    autour(m[4]!, ecart);
  });
  vrai(/^Eau chaude pour/, () => b.douches.every((d) => d.eau === 'chaude'));

  // 7. Bons choix, pilotage, batterie, bilan.
  if (!/^Ton (pilotage|chauffe-eau à .* a eu l'eau)/.test(p)) si(new RegExp(`${E} de mieux qu'à 18 h`), (m) => autour(m[1]!, b.gain - refaire(b, avant, { [a]: 18 }).gain));
  vrai(/[Tt]on pilotage a|programme de ton pilotage/, () => auto);
  if (cite.includes('voiture')) expect(avant.voiture, p).toBe(true);
  si(new RegExp(`pilotage a lancé (?:ta|ton) \\S+ à ${H} plutôt qu'à ${H} : ${E}`), (m) => {
    expect([b.heures[a], b.choix.appareils[a]], p).toEqual([lireHeure(m[1]!), lireHeure(m[2]!)]);
    autour(m[3]!, b.gain - refaire(b, avant, { [a]: lireHeure(m[2]!) }).gain);
  });
  vrai(/batterie pouvait t'aider|batterie n'a pas servi|restée vide|pas encore servi/, () => b.choix.batterie === 'vendre' && b.jour.stockee === 0 && b.jour.vendue > 0.1);
  si(new RegExp(`pour le soir t'aurait rapporté ${E}`), (m) => autour(m[1]!, refaire(b, avant, {}, 'garder').gain - b.gain));
  si(new RegExp(`en batterie a payé : ${E}`), (m) => autour(m[1]!, b.gain - refaire(b, avant, {}, 'vendre').gain));
  vrai(/[Bb]atterie (était )?pleine/, () => b.choix.batterie === 'garder' && b.jour.vendue > 0.1);
  si(new RegExp(`Sans ton installation, cet \\w+ t'aurait coûté ${E}`), (m) => autour(m[1]!, b.gain));
  si(new RegExp(`Tu as acheté pour ${E}.* pour ${E}`), (m) => { autour(m[1]!, b.factureReseau); autour(m[2]!, b.factureSansPanneaux); });
  si(new RegExp(`Tu as vendu pour ${E}.* coûte ${E}`), (m) => { autour(m[1]!, b.recetteVente); autour(m[2]!, b.fraisVente); expect(b.recetteVente, p).toBeLessThan(b.fraisVente); });
  si(new RegExp(`ton installation t'a rapporté ${E}`), (m) => autour(m[1]!, b.gain));
  si(new RegExp(`pleines : dans tes heures creuses, tu aurais eu ${E}`), () => cite.forEach((x) => expect(creuses(x, b.heures[x]), p).toBe(0)));
  si(/produits? ([\d,]+) kWh par jour/, (m) => expect(Number(m[1]!.replace(',', '.')), p).toBeCloseTo(b.jour.produite, 0));
  // 8. Quantités, parts et événements.
  const N = '([\\d,]+)';
  const kwh = (dit: string, reel: number): void => { expect(Math.abs(Number(dit.replace(',', '.')) - reel), `${p} (réel : ${reel})`).toBeLessThanOrEqual(0.051); };
  const [, midi, soir] = b.flux;
  const part = Math.round((100 * b.jour.solaireUtilisee) / b.jour.consommee);
  si(new RegExp(`peut garder ${N} kWh`), (m) => kwh(m[1]!, actuel.capacite));
  si(new RegExp(`(?:n'a stocké que) ${N} kWh`), (m) => kwh(m[1]!, b.jour.stockee));
  si(new RegExp(`soleil pour le soir : ${N} kWh`), (m) => kwh(m[1]!, soir!.batterieVersMaison));
  si(new RegExp(`elle garde ${N} kWh au lieu de ${N}`), (m) => { kwh(m[1]!, actuel.capacite); kwh(m[2]!, avant.batterie); });
  si(new RegExp(`(?:produit|produit que|sur) ${N} kWh (?:par jour|produits)`), (m) => kwh(m[1]!, b.jour.produite));
  si(new RegExp(`${N} kWh sont vendus|: ${N} kWh vendus par jour`), (m) => kwh((m[1] ?? m[2])!, b.jour.vendue));
  si(new RegExp(`${N} kWh de soleil en trop vendus`), (m) => kwh(m[1]!, midi!.panneauxVersReseau));
  si(new RegExp(`a utilisé ${N} kWh`), (m) => kwh(m[1]!, b.jour.solaireUtilisee));
  si(new RegExp(`en achètes encore ${N} kWh`), (m) => kwh(m[1]!, b.jour.achetee));
  si(/a couvert (\d+) %/, (m) => expect(Number(m[1]), p).toBe(part));
  si(/a fourni (\d+) %/, (m) => expect(Number(m[1]), p).toBe(100 - part));
  si(/(?:n'a servi qu'à) (\d+) %/, (m) => expect(Number(m[1]), p).toBe(Math.round((100 * b.jour.stockee) / actuel.capacite)));
  vrai(/soleil de midi a servi le soir/, () => midi!.panneauxVersBatterie > 0.1 && soir!.batterieVersMaison > 0.1);
  vrai(/s'est peu remplie/, () => b.jour.stockee < actuel.capacite * 0.36);
  si(/courant coûte (\d+) centimes|racheté du courant à (\d+) centimes/, (m) => expect(Number(m[1] ?? m[2]), p).toBe(Math.round(actuel.prix.plein * 100)));
  si(/kWh vendu te rapporte (\d+) centimes?, .* (\d+) centimes/, (m) => expect([Number(m[1]), Number(m[2])], p).toEqual([Math.round(actuel.prix.vente * 100), Math.round(actuel.prix.creux * 100)]));
  si(new RegExp(`Ton soleil n'aurait pas suffi .* à ${H}`), (m) => {
    expect(b.heures[a], p).toBe(lireHeure(m[1]!));
    expect(creuses(a, b.heures[a]), p).toBe(duree(a));
    const auSoleil = [11, 12, 13, 14].filter((h) => !empechement({ moral: 0, foyer: b.foyer }, a, b.saison, h)).map((h) => refaire(b, avant, { [a]: h }).gain);
    expect(b.gain, p).toBeGreaterThan(Math.max(...auSoleil));
  });
  vrai(/loin de la maison quand ton soleil brille/, () => empechement(avant, 'voiture', b.saison, 13) === 'absente');
  vrai(/si près de la fin/, () => (2 * (20 - b.annee) + 1) * b.gain < b.depense);
  /** Ce que l'autre option de l'événement aurait changé, le soir ou sur les toits. */
  const autreOption = (id: string): number => {
    const k = facteurFamille(avant.moral);
    const [ici, la] = [effetEvenement(avant, b.choix.evenement!), effetEvenement(avant, id)];
    const calcul = (soirs: number): number => {
      const conso = consommationDuJour(b.foyer, b.saison, b.heures, avant.voiture, soirs * k);
      const production = repartirProduction(b.saison, (b.jour.produite * la.facteurProduction) / ici.facteurProduction);
      return compterEuros(simulerJournee(production, conso, pasCreux(b.foyer, b.saison), actuel.capacite, b.choix.batterie), b.saison,
        factureReference(b.temoin, b.saison, avant.voiture, actuel.prix), actuel.prix).gain;
    };
    return calcul(la.facteurConsoSoir) - b.gain;
  };
  for (const [motif, id] of [
    [`Canicule : la clim t'a pris environ ${E}`, 'canicule-ventilateur'], [`(?:t'a évité|t'aurait pris) environ ${E} de courant(?: pour la clim|\\.)`, 'canicule-clim'],
    [`film .* t'a évité environ ${E}`, 'gris-rien'], [`isoler les fenêtres .* environ ${E}`, 'gris-film'],
    [`veilles t'a coûté .* environ ${E}|multiprises ont coûté .* environ ${E}`, 'prix-laisser'], [`couper les veilles pour .* environ ${E}`, 'prix-veilles'],
    [`perdre environ ${E}|environ ${E} de soleil perdus`, 'panne-reparer'],
  ] as const) si(new RegExp(motif), (m) => autour((m[1] ?? m[2])!, autreOption(id)));
  vrai(/replonge/, () => b.compteAvant >= 0 && b.compteApres < 0);
  vrai(/restes quand même dans le vert/, () => b.compteApres >= 0);
  vrai(/^Te voilà dans le vert/, () => b.passageAuVert);
  vrai(/cet hiver|[Ee]n hiver|^L'hiver|tout l'hiver/, () => b.saison === 'hiver');
  vrai(/cet été|Même en été|^L'été|tout l'été/, () => b.saison === 'ete');
  vrai(/famille est (fatiguée|à bout)/, () => ['fatigue', 'bout'].includes(humeur(avant.moral)));
  vrai(/famille est en forme/, () => humeur(avant.moral) === 'forme');
  return n;
}

// ---------------------------------------------------------------- des joueurs de toutes sortes

type Joueur = (e: Etat, c: Choix, r: () => number) => void;
const un = <T,>(r: () => number, t: readonly T[]): T => t[Math.floor(r() * t.length)]!;
const auHasard = (r: () => number): Heures => ({ machine: Math.floor(r() * 48) / 2, ballon: Math.floor(r() * 48) / 2, voiture: Math.floor(r() * 48) / 2 });
const acheter = (e: Etat, c: Choix, r: () => number, chance: number, sauf?: string): void => {
  const possibles = offres(e).filter((x) => x.possible && x.achat !== sauf);
  if (possibles.length && r() < chance) c.achats = [un(r, possibles).achat];
};
const JOUEURS: Record<string, Joueur> = {
  'ne touche à rien': () => {},
  'tout à 13 h': (e, c) => { c.appareils = { machine: 13, ballon: 13, voiture: 13 }; if (e.puissance < 4 && offres(e).find((o) => o.achat === 'panneau')!.possible) c.achats = ['panneau']; },
  'tout en rentrant': (_e, c) => { c.appareils = { machine: 19, ballon: 19, voiture: 18 }; },
  'tout la nuit': (e, c, r) => { c.appareils = { machine: 2, ballon: 2, voiture: 2 }; acheter(e, c, r, 0.2, 'pilotage'); },
  'essaie au hasard': (e, c, r) => { c.appareils = auHasard(r); c.batterie = un(r, ['garder', 'garder', 'vendre'] as const); acheter(e, c, r, 0.2, 'pilotage'); },
  'vend tout': (e, c, r) => { c.batterie = 'vendre'; if (r() < 0.3) c.appareils = auHasard(r); acheter(e, c, r, 0.3, 'pilotage'); },
  'achète tout': (e, c, r) => { acheter(e, c, r, 0.5); if (r() < 0.2) c.appareils = auHasard(r); },
};

function partie(foyer: FoyerId, graine: number, joueur: Joueur, relire?: (p: string, b: Bilan, avant: Etat) => void): Bilan[] {
  let s = graine * 7919 + 1;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  let e = nouvellePartie(graine, foyer);
  while (e.tour < 40) {
    const c = choixParDefaut(e);
    joueur(e, c, r);
    c.appareils = accepter(e, c.appareils);
    if (e.evenement && r() < 0.5) c.evenement = un(r, e.evenement.options.filter((o) => !o.refus)).id;
    if (achatRefuse(e, c)) c.achats = []; // la réponse à l'événement a mangé le budget, ou remplacé le matériel
    const { etat, bilan } = jouer(e, c);
    relire?.(bilan.phrase, bilan, e);
    e = etat;
  }
  return e.historique;
}

/** Un tour joué avec une heure précise. */
function tour(foyer: FoyerId, graine: number, reglages: Partial<Heures>[]): { p: string; b: Bilan; avant: Etat } {
  let e = nouvellePartie(graine, foyer), avant = e, b!: Bilan;
  for (const h of reglages) {
    const c = choixParDefaut(e);
    c.appareils = { ...c.appareils, ...h };
    avant = e;
    ({ etat: e, bilan: b } = jouer(avant, c));
  }
  return { p: nette(b.phrase), b, avant };
}
const DEMI_HEURES = Array.from({ length: 48 }, (_, i) => i / 2);

describe('le premier tour : la machine, et rien d\'autre', () => {
  for (const foyer of IDS) it(`${foyer} : une phrase juste aux 48 heures`, () => {
    for (const g of [1, 2, 5, 8]) for (const h of DEMI_HEURES) {
      const { p, b, avant } = tour(foyer, g, [{ machine: h }]);
      bienFormee(p);
      expect(veridique(p, b, avant), `rien à contrôler : ${p}`).toBeGreaterThan(0);
      expect(p).toMatch(/machine/);
      expect(p).not.toMatch(/chauffe-eau|ballon|voiture|batterie|change son heure/);
      if (bruit(foyer, h).some((x) => x.heures >= 1) && !/heures creuses, puis plus/.test(p)) expect(p).toMatch(/réveillé|dormir|sommeil|sieste|se couche/);
    }
  });

  it('dit l\'essentiel à chaque famille', () => {
    expect(tour('martin', 1, [{ machine: 18 }]).p).toMatch(/^Ta machine est partie à 18 h, en heures pleines : à 13 h, en heures creuses, tu aurais eu \d+ € de plus cet été\.$/);
    expect(tour('martin', 1, [{ machine: 13 }]).p).toMatch(/^À 13 h, ta machine a tourné en heures creuses, sans réveiller personne/);
    expect(tour('martin', 1, [{ machine: 2 }]).p).toMatch(/^À 2 h, ta machine a réveillé Lili et Paul/);
    expect(tour('weber', 1, [{ machine: 10 }]).p).toMatch(/^Ta machine à 10 h n'a réveillé personne, mais elle a payé le prix fort : tes heures creuses vont de 23 h à 7 h\.$/);
    expect(tour('weber', 1, [{ machine: 13 }]).p).toMatch(/sieste de Marcel/);
    expect(tour('diallo', 1, [{ machine: 10.5 }]).p).toMatch(/réveillé Awa, qui dort le jour/);
    expect(tour('diallo', 1, [{ machine: 15 }]).p).toMatch(/heures creuses, sans réveiller personne/);
  });
});

describe('le deuxième tour : le chauffe-eau', () => {
  for (const foyer of IDS) it(`${foyer} : une phrase juste aux 48 heures`, () => {
    for (const g of [1, 2, 5]) for (const h of DEMI_HEURES) {
      const { p, b, avant } = tour(foyer, g, [{}, { ballon: h }]);
      bienFormee(p);
      expect(veridique(p, b, avant), `rien à contrôler : ${p}`).toBeGreaterThan(0);
      expect(p).toMatch(/chauffe-eau|ballon|eau (chaude|tiède|froide)|chauffant l'eau/);
      expect(p).not.toMatch(/machine|voiture|batterie|change son heure/);
    }
  });

  it('raconte les heures creuses et les douches', () => {
    expect(tour('martin', 1, [{}, { ballon: 5 }]).p).toMatch(/^À 5 h, c'était encore les heures creuses, puis plus à partir de 6 h/);
    expect(tour('martin', 1, [{}, { ballon: 14 }]).p).toMatch(/^Tes heures creuses ont changé de place : cet hiver/);
    expect(tour('martin', 1, [{}, { ballon: 10 }]).p).toMatch(/^Nora a eu l'eau tiède à 7 h/);
    expect(tour('diallo', 1, [{}, { ballon: 2 }]).p).toMatch(/tiède pour Moussa à 21 h : c'est le prix des \d+ € gagnés/);
    expect(tour('diallo', 1, [{}, { ballon: 6 }]).p).toMatch(/mais Moussa aurait eu l'eau tiède à 21 h/);
  });
});

describe('des parties entières', () => {
  for (const foyer of IDS) for (const [nom, joueur] of Object.entries(JOUEURS)) it(`${foyer}, ${nom}`, () => {
    for (let g = 1; g <= 6; g++) {
      const h = partie(foyer, g, joueur, (p, b, avant) => { bienFormee(nette(p)); veridique(p, b, avant); });
      expect(h.length).toBe(40);
      const e = h.map((b) => empreinte(b.phrase));
      e.forEach((x, i) => expect(e.slice(Math.max(0, i - TOURS_SANS_REPETER), i), `graine ${g}, tour ${i + 1} : ${h[i]!.phrase}`).not.toContain(x));
      expect(new Set(e).size, `graine ${g}`).toBeGreaterThanOrEqual(12);
      const pilotage = h.filter((b) => /pilotage a (lancé|choisi de meilleures)/.test(b.phrase));
      expect(pilotage.length).toBeLessThanOrEqual(2);
    }
  });

  it('les idées clés finissent par être dites', () => {
    const tout = IDS.flatMap((f) => Object.values(JOUEURS).flatMap((j) => [1, 2, 3, 4].flatMap((g) => partie(f, g, j).map((b) => nette(b.phrase))))).join('\n');
    for (const idee of [
      /elle garde le midi pour le soir, pas l'été pour l'hiver/, /mieux vaut utiliser ton soleil|Utiliser ton soleil rapporte plus que le vendre/,
      /partait au réseau/, /puis plus à partir de/, /ont changé de place/, /changent de place/, /tiède/, /réveillé/, /contrat de vente/, /Te voilà dans le vert/,
    ]) expect(tout).toMatch(idee);
  });

  it('reste rapide : une partie de 40 tours en moins de 150 ms en moyenne', () => {
    const debut = performance.now();
    for (const f of IDS) for (const g of [1, 2]) partie(f, g, JOUEURS['essaie au hasard']!);
    expect((performance.now() - debut) / 6).toBeLessThan(150);
  });
});

describe('phraseDuBilan', () => {
  it('ne parle d\'un achat que s\'il a été payé', () => {
    let e = nouvellePartie(1);
    for (let i = 0; i < 2; i++) e = jouer(e, choixParDefaut(e)).etat;
    const { bilan } = jouer(e, { ...choixParDefaut(e), achats: ['batterie'] });
    expect(nette(bilan.phrase)).toMatch(/^Ta nouvelle batterie/);
    expect(phraseDuBilan({ ...bilan, depense: 0 }, e)).not.toMatch(/nouvelle batterie/);
  });

  it('est la même pour la même journée', () => {
    const { p, b, avant } = tour('weber', 3, [{ machine: 15 }, { ballon: 12 }]);
    expect(nette(phraseDuBilan(b, avant))).toBe(p);
  });
});
