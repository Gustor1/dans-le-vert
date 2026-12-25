// UNE phrase par bilan, tirée des choix du joueur et vérifiée sur les flux.
// Chaque « cause » n'est proposée que si les kWh la prouvent ; la plus lourde en euros l'emporte.
import type { Achat, Appareil, Bilan, Creneau, Etat, FluxPeriode, Meteo, Periode } from './types';
import { DONNEES } from '../donnees';

type BilanSansPhrase = Omit<Bilan, 'phrase'>;
interface Cause { poids: number; variantes: string[] }

export const LONGUEUR_MAX = 130;
/** En dessous, un flux (kWh par jour) est trop petit pour qu'on en parle. */
const SEUIL = 0.2;
const RANG: Record<Meteo, number> = { gris: 0, nuages: 1, soleil: 2 };
const PERIODE: Record<Creneau, Periode> = { matin: 'matin', midi: 'midi', soir: 'nuit' };
const APPAREILS: Appareil[] = ['machine', 'ballon', 'voiture'];
const NOM: Record<Appareil, { sujet: string; objet: string; fait: string }> = {
  machine: { sujet: 'Ta machine', objet: 'ta machine', fait: 'a tourné' },
  ballon: { sujet: 'Ton chauffe-eau', objet: 'ton chauffe-eau', fait: 'a chauffé' },
  voiture: { sujet: 'Ta voiture', objet: 'ta voiture', fait: "s'est rechargée" },
};
const ACHAT: Record<Achat, { sujet: string; coute: string; replonge: string }> = {
  panneau: { sujet: 'Tes nouveaux panneaux', coute: 'coûtent', replonge: 'te replongent' },
  batterie: { sujet: 'Ta nouvelle batterie', coute: 'coûte', replonge: 'te replonge' },
  pilotage: { sujet: 'Ton pilotage automatique', coute: 'coûte', replonge: 'te replonge' },
};

const kwhParJour = (a: Appareil): number => DONNEES[a].valeur / 365;
const euros = (x: number): string => `${Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+$)/g, '\u202f')} €`;
const kwh = (x: number): string => `${(Math.round(x * 10) / 10).toString().replace('.', ',')} kWh`;
const centimes = (prix: number): string => {
  const c = Math.round(prix * 100);
  return c < 1 ? "moins d'un centime" : c === 1 ? '1 centime' : `${c} centimes`;
};

export function phraseDuBilan(b: BilanSansPhrase, avant: Etat): string {
  const recentes = avant.historique.slice(-4).map((h) => empreinte(h.phrase));
  const groupes = [causesMajeures(b, avant), causesDuJour(b, avant)];
  for (const causes of groupes) {
    const choisie = choisir(causes, b.annee, recentes);
    if (choisie) return choisie;
  }
  return finir(`Ta maison a acheté ${kwh(b.jour.achetee)} par jour au réseau`);
}

/** La cause la plus lourde, sauf si elle vient d'être répétée et qu'une autre compte presque autant. */
function choisir(causes: Cause[], annee: number, recentes: string[]): string | null {
  const triees = causes
    .map((c) => ({ poids: c.poids, variantes: c.variantes.map(finir).filter((v) => v.length <= LONGUEUR_MAX) }))
    .filter((c) => c.poids > 0 && c.variantes.length > 0)
    .sort((x, y) => y.poids - x.poids);
  const premiere = triees[0];
  if (!premiere) return null;
  for (const c of triees) {
    if (c.poids < premiere.poids * 0.4) break;
    for (let i = 0; i < c.variantes.length; i++) {
      const v = c.variantes[(annee - 1 + i) % c.variantes.length]!;
      if (!recentes.includes(empreinte(v))) return v;
    }
  }
  return premiere.variantes[(annee - 1) % premiere.variantes.length]!;
}

const empreinte = (s: string): string => (s ?? '').replace(/[\d\u202f,]+/g, '#');
/** Point final et espaces insécables, pour qu'un « : » ou un « € » ne passe jamais seul à la ligne. */
const finir = (s: string): string => `${s}.`.replace(/ ([:€»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/ kWh/g, '\u00a0kWh');

/** Passage au vert, achat, événement : ils passent avant la journée elle-même. */
function causesMajeures(b: BilanSansPhrase, avant: Etat): Cause[] {
  if (b.passageAuVert && b.compteApres >= 0) {
    const chezToi = b.gain - b.recetteVente;
    const v = ['Te voilà dans le vert : ton installation a remboursé tout ce qu\'elle t\'a coûté'];
    if (chezToi > b.recetteVente && b.recetteVente >= 1) {
      v.unshift(`Te voilà dans le vert, surtout grâce au soleil utilisé chez toi : ${euros(chezToi)}, contre ${euros(b.recetteVente)} de vente`);
    }
    return [{ poids: 1, variantes: v }];
  }

  const causes: Cause[] = [];
  const option = avant.evenement?.options.find((o) => o.id === b.choix.evenement);
  const coutEvenement = Math.min(b.depense, Math.max(0, option?.cout ?? 0));
  const coutAchat = b.choix.achat ? b.depense - coutEvenement : 0;

  if (b.choix.achat && coutAchat >= 1) {
    const { sujet, coute, replonge } = ACHAT[b.choix.achat];
    const prix = euros(coutAchat);
    const v: string[] = [];
    if (b.compteApres >= 0) {
      v.push(`${sujet} ${coute} ${prix}, et tu restes quand même dans le vert`);
    } else if (b.compteAvant >= 0) {
      v.push(`${sujet} ${replonge} dans le rouge : ${prix} à rembourser avec les économies des prochaines années`);
    } else {
      if (b.gain >= 1 && b.gain < coutAchat) {
        v.push(`${sujet} ${coute} ${prix}, et ces six mois t'ont rapporté ${euros(b.gain)} : le remboursement prendra du temps`);
      }
      v.push(`${sujet} ${coute} ${prix} : ton compte descend maintenant, et c'est leur travail des prochaines années qui compte`
        .replace('leur travail', b.choix.achat === 'panneau' ? 'leur travail' : 'son travail'));
    }
    causes.push({ poids: coutAchat, variantes: v });
  }

  if (avant.evenement) causes.push({ poids: Math.max(coutEvenement, 1), variantes: phrasesEvenement(b, avant, coutEvenement) });
  return causes;
}

function phrasesEvenement(b: BilanSansPhrase, avant: Etat, cout: number): string[] {
  const j = b.jour;
  const part = j.consommee > 0 ? Math.round((100 * j.solaireUtilisee) / j.consommee) : 0;
  const soir = flux(b, 'soir');
  const paye = cout >= 1;
  switch (avant.evenement!.type) {
    case 'canicule':
      if (paye) return [`Canicule : ta décision t'a coûté ${euros(cout)}, et ta maison a consommé ${kwh(j.consommee)} par jour`];
      if (flux(b, 'midi').panneauxVersReseau >= SEUIL && soir.reseauVersMaison >= SEUIL) {
        return [`Canicule : tu avais du soleil en trop à midi, mais il a fallu acheter ${kwh(soir.reseauVersMaison)} chaque soir`];
      }
      return [`Canicule : ta maison a consommé ${kwh(j.consommee)} par jour, dont ${part} % venus de ton soleil`];
    case 'hiver-gris':
      if (paye) return [`Hiver gris : ta décision t'a coûté ${euros(cout)}, et ton soleil a couvert ${part} % de tes besoins`];
      return [`Hiver gris : ton soleil a couvert ${part} % de tes besoins, et le réseau a fourni le reste`];
    case 'hausse-prix':
      if (paye) return [`Le prix du courant augmente : ta décision t'a coûté ${euros(cout)} ce semestre`];
      if (j.solaireUtilisee >= SEUIL) return ['Avec la hausse du prix, chaque kWh de soleil utilisé chez toi t\'évite un achat plus cher'];
      return [`Avec la hausse du prix, les ${kwh(j.achetee)} que tu achètes chaque jour pèsent plus lourd`];
    case 'panne':
      if (paye) {
        return [b.gain >= 1 && cout > b.gain
          ? `La panne t'a coûté ${euros(cout)}, plus que les ${euros(b.gain)} rapportés par ces six mois`
          : `La panne t'a coûté ${euros(cout)}, et tes panneaux ont produit ${kwh(j.produite)} par jour`];
      }
      if (j.produite < SEUIL) return ['Avec la panne, tes panneaux n\'ont presque rien produit : le réseau a pris le relais'];
      return [`Malgré la panne, tes panneaux ont produit ${kwh(j.produite)} par jour, et tu as acheté ${kwh(j.achetee)}`];
    case 'batterie-vieillit':
      if (paye) return [`Ta batterie vieillissait : ta décision t'a coûté ${euros(cout)}`];
      if (avant.batterie < avant.batterieNeuve * 0.98) {
        return [`Ta batterie vieillit : elle peut garder ${kwh(avant.batterie)}, contre ${kwh(avant.batterieNeuve)} quand elle était neuve`];
      }
      return [j.stockee < 0.05
        ? 'Ta batterie vieillit, et elle n\'a presque rien stocké ces six mois'
        : `Ta batterie vieillit : elle a stocké ${kwh(j.stockee)} de soleil par jour`];
  }
}

function causesDuJour(b: BilanSansPhrase, avant: Etat): Cause[] {
  const j = b.jour;
  const jours = j.consommee > 0 ? b.semestre.consommee / j.consommee : 182.5;
  const matin = flux(b, 'matin'), midi = flux(b, 'midi'), soir = flux(b, 'soir'), nuit = flux(b, 'nuit');
  const { prixPlein: plein, prixCreux: creux, prixVente: vente } = avant;
  const venduMidi = midi.panneauxVersReseau;
  const causes: Cause[] = [];
  const ajouter = (parJour: number, ...variantes: string[]) => { causes.push({ poids: parJour * jours, variantes }); };
  const ecartMeteo = RANG[b.meteo] - RANG[b.meteoPrevue];

  // Les appareils
  if (avant.pilotage || b.choix.achat === 'pilotage') {
    // L'heure demandée n'est plus l'heure réelle : on ne parle d'un déplacement que s'il est prouvé.
    if (avant.pilotage) {
      const deplace = APPAREILS.filter((a) => present(a, avant)
        && flux(b, PERIODE[b.choix.appareils[a]]).consommation < kwhParJour(a) * 0.9).pop();
      const force = kwhParJour('ballon') * (plein - creux);
      if (deplace) {
        const quand = b.choix.appareils[deplace] === 'midi' ? 'à midi' : `le ${b.choix.appareils[deplace]}`;
        ajouter(force * 2, `Tu avais prévu ${NOM[deplace].objet} ${quand} : ton pilotage l'a déplacé${deplace === 'ballon' ? '' : 'e'} à un moment moins cher`);
      }
      if (ecartMeteo !== 0) ajouter(force * 1.5, 'La météo s\'est trompée, mais ton pilotage a choisi l\'heure de tes appareils selon le vrai soleil');
      ajouter(force, 'Ton pilotage a placé tes appareils selon le vrai soleil, sans que tu aies à deviner la météo');
    }
  } else {
    for (const a of APPAREILS) if (present(a, avant)) causeAppareil(a);
  }

  function causeAppareil(a: Appareil): void {
    const k = kwhParJour(a);
    const { sujet, objet, fait } = NOM[a];
    const f = flux(b, PERIODE[b.choix.appareils[a]]);
    if (f.consommation < k * 0.5) return; // les flux ne confirment pas ce créneau
    const achete = Math.min(k, f.reseauVersMaison);
    const partSolaire = 1 - f.reseauVersMaison / f.consommation;

    if (b.choix.appareils[a] === 'soir') {
      const rate = Math.min(achete, venduMidi);
      if (rate >= SEUIL) {
        const perte = rate * (creux - vente);
        if (ecartMeteo > 0) {
          ajouter(perte * 1.01, `Il a fait plus beau que prévu : à midi, tu as vendu du soleil que ${objet} aurait pu utiliser`);
        }
        ajouter(perte,
          `${sujet} ${fait} le soir : tu as acheté du courant alors que tu en avais vendu à midi`,
          `Tu as vendu du soleil à midi, puis acheté du courant le soir pour ${objet}`);
      } else if (achete >= SEUIL && venduMidi < SEUIL) {
        ajouter(achete * (plein - creux),
          `${sujet} ${fait} tard le soir : sans soleil en trop à midi, c'était l'heure la moins chère`,
          `Pas de soleil en trop à midi : lancer ${objet} tard le soir, au tarif réduit, était un bon choix`);
      }
      return;
    }

    if (b.choix.appareils[a] === 'matin') {
      if (achete >= SEUIL && venduMidi >= SEUIL) {
        ajouter(Math.min(achete, venduMidi) * (plein - vente),
          `${sujet} ${fait} le matin au prix fort, alors que tu avais du soleil en trop à midi`,
          `À midi, ton soleil en trop est parti au réseau : ${objet} aurait pu en profiter plutôt que le matin`);
      } else if (achete >= SEUIL) {
        ajouter(achete * (plein - creux),
          `${sujet} ${fait} le matin, au prix fort : tard le soir, le courant du réseau coûte moins cher`);
      } else if (partSolaire >= 0.9 && matin.panneauxVersMaison >= k * 0.5) {
        ajouter(k * (creux - vente), `Le soleil du matin a presque suffi pour ${objet} : tu n'as quasiment rien acheté à ce moment-là`);
      }
      return;
    }

    // midi
    const solaire = k - achete;
    const bilan = solaire * (creux - vente) - achete * (plein - creux);
    if (achete >= SEUIL && bilan < 0) {
      if (ecartMeteo < 0) {
        ajouter(-bilan * 1.01, `Le soleil a été plus timide que prévu : à midi, ${objet} a eu besoin du réseau, au prix fort`);
      }
      ajouter(-bilan,
        `${sujet} ${fait} à midi sans assez de soleil : tu as acheté ${kwh(midi.reseauVersMaison)} au prix fort`,
        `Pas assez de soleil à midi pour ${objet} : le réseau a complété au prix fort, plus cher que tard le soir`);
    } else if (partSolaire >= 0.6 && midi.panneauxVersMaison >= midi.consommation * 0.5) {
      ajouter(bilan,
        `${sujet} ${fait} à midi, surtout au soleil : c'est du courant que tu n'as pas eu à acheter`,
        `Lancer ${objet} à midi a payé : ton soleil a servi chez toi au lieu d'être vendu ${centimes(vente)} le kWh`);
    }
  }

  // La batterie
  const cap = avant.batterie;
  const rendement = DONNEES.rendementBatterie.valeur;
  const achatCher = soir.reseauVersMaison + matin.reseauVersMaison;
  if (cap >= SEUIL && b.choix.batterie === 'vendre') {
    const possible = Math.min(cap, j.vendue, achatCher / rendement);
    if (possible >= SEUIL && j.stockee < 0.05 && soir.reseauVersMaison >= SEUIL) {
      ajouter(possible * (rendement * plein - vente),
        `Tu as vendu ton soleil ${centimes(vente)} le kWh et racheté du courant à ${centimes(plein)} le soir : ta batterie pouvait t'aider`,
        'Ta batterie s\'est reposée : le soleil vendu presque rien aurait pu servir le soir');
    }
  } else if (cap >= SEUIL) {
    const usage = j.stockee / cap;
    const stocke = j.stockee < 0.05 ? "n'a presque rien stocké" : `n'a stocké que ${kwh(j.stockee)}`;
    if (b.saison === 'hiver' && usage < 0.3 && j.vendue < SEUIL) {
      ajouter(cap * (0.5 - usage) * plein,
        'En hiver, ta maison utilise presque tout le soleil aussitôt : il ne reste presque rien pour ta batterie',
        `Peu de soleil à mettre de côté en hiver : ta batterie ${stocke} par jour`,
        'Ta batterie est restée presque vide : elle garde le midi pour le soir, pas l\'été pour l\'hiver');
    }
    if (b.saison === 'ete' && cap >= 3 && usage < 0.6) {
      ajouter(cap * (0.8 - usage) * plein,
        usage < 0.05
          ? 'Même en été, ta batterie n\'a presque rien stocké : il ne restait pas assez de soleil, ou pas assez de besoins le soir'
          : `Même en été, ta batterie n'a servi qu'à ${Math.round(usage * 100)} % de sa taille : elle est trop grande pour l'instant`,
        `Ta batterie peut garder ${kwh(cap)}, mais elle ${stocke} par jour : le reste ne sert pas`);
    }
    if (midi.stock >= cap * 0.95 && venduMidi >= SEUIL && j.stockee >= SEUIL) {
      ajouter(Math.min(venduMidi, j.achetee) * (rendement * creux - vente) * 0.6,
        `Ta batterie était pleine à midi : le reste du soleil est parti au réseau pour ${centimes(vente)} le kWh`,
        `Batterie pleine à midi : ${kwh(venduMidi)} de soleil en trop vendus chaque jour, pour presque rien`);
    }
    const vide = Math.min(nuit.batterieVersMaison, matin.reseauVersMaison);
    if (b.choix.batterie === 'utiliser' && vide >= SEUIL) {
      ajouter(vide * (plein - creux),
        'Ta batterie a servi la nuit, quand le courant est moins cher, et tu as acheté au prix fort le matin');
    }
    if (soir.batterieVersMaison >= SEUIL && midi.panneauxVersBatterie >= SEUIL) {
      ajouter(soir.batterieVersMaison * (plein - vente),
        `Ta batterie a gardé du soleil de midi pour le soir : ${kwh(soir.batterieVersMaison)} de moins à acheter au prix fort`,
        `Le soleil de midi a servi le soir grâce à ta batterie, à l'heure où le courant coûte ${centimes(plein)} le kWh`);
    }
  }

  // Les prix et le soleil, en toile de fond
  if (j.vendue >= SEUIL && j.achetee >= SEUIL && vente < creux) {
    ajouter(Math.min(j.vendue, j.achetee) * (creux - vente) * 0.4,
      `Un kWh vendu te rapporte ${centimes(vente)}, un kWh acheté te coûte au moins ${centimes(creux)} : mieux vaut utiliser ton soleil`,
      `Tu as vendu ${kwh(j.vendue)} par jour : ces six mois de vente ne t'ont rapporté que ${euros(b.recetteVente)}`);
  }
  if (j.solaireUtilisee >= SEUIL) {
    const part = Math.round((100 * j.solaireUtilisee) / j.consommee);
    ajouter(j.solaireUtilisee * creux * 0.25,
      `Ta maison a utilisé ${kwh(j.solaireUtilisee)} de ton soleil par jour : autant de courant que tu n'as pas acheté`,
      b.saison === 'hiver' && part < 50
        ? `Le soleil d'hiver a couvert ${part} % de tes besoins, et tu as acheté le reste`
        : `Ton soleil a couvert ${part} % des besoins de ta maison`);
  } else if (j.produite < SEUIL) {
    ajouter(0.001, `Tes panneaux n'ont presque rien produit : tu as acheté ${kwh(j.achetee)} par jour`);
  }
  return causes;
}

const present = (a: Appareil, avant: Etat): boolean => a !== 'voiture' || avant.voiture;

function flux(b: BilanSansPhrase, periode: Periode): FluxPeriode {
  return b.flux.find((f) => f.periode === periode) ?? {
    periode, production: 0, consommation: 0, panneauxVersMaison: 0, panneauxVersBatterie: 0,
    panneauxVersReseau: 0, batterieVersMaison: 0, reseauVersMaison: 0, pertes: 0, stock: 0,
  };
}
