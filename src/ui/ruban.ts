// Le ruban de la journée : une vraie horloge de 0 h à 24 h, commune à tous les appareils.
// On y voit les heures creuses et le soleil prévu ; dessous, une rangée par appareil, avec son bloc à faire glisser.
import './ruban.css';
import { foyerDe, SOLEIL, appareilDuFoyer, bruit, direHeure, douchesDuJour, empechement, productionDuJour, recouvrement } from '../moteur';
import type { Appareil, Etat, Heure, Meteo, Plage, Saison } from '../moteur/types';
import { NOMS_APPAREILS, cetteSaison, deA, ensoleillement, euros, finDe, liste, tarif, txt } from './format';
import { pictos, repereEau } from './pictos';

export interface OptionsRuban {
  etat: Etat;
  saison: Saison;
  appareils: Appareil[];
  heures: Record<Appareil, Heure>;
  /** l'appareil dont la ligne d'aide parle au départ : 'pire' pour celui qui perd le plus d'argent, null pour la consigne */
  touche: Appareil | 'pire' | null;
  /** ce que l'appareil ajoute à la facture de la saison, pour chacun des 48 départs, les autres restant où ils sont */
  couts(a: Appareil, heures: Record<Appareil, Heure>): number[];
  /** à chaque demi-heure franchie */
  bouger(a: Appareil, h: Heure): void;
  /** quand le doigt se lève, ou un peu après la dernière touche du clavier ; `raison` si l'heure voulue était impossible */
  poser(a: Appareil, raison: string | null): void;
}

const pct = (h: number): string => `${((h / 24) * 100).toFixed(3)}%`;
const mod24 = (h: number): number => ((h % 24) + 24) % 24;
const enPlace = (gauche: number, droite: number): string => `left:${pct(gauche)};width:${pct(droite - gauche)}`;
/** Une plage qui passe minuit se dessine en deux morceaux. */
function morceaux(debut: Heure, fin: Heure): { debut: number; fin: number }[] {
  const f = fin === 0 ? 24 : fin;
  return debut < f ? [{ debut, fin: f }] : [{ debut: 0, fin: f }, { debut, fin: 24 }];
}
const couper = (l: readonly Plage[]): { debut: number; fin: number }[] => l.flatMap((p) => morceaux(p.debut, p.fin));

/** kWc et ciel gris compris : une petite installation fait une petite bosse. */
const PLEINE_BOSSE_KW = 3.5;
const FORCE_METEO: Record<Meteo, number> = { soleil: 1.25, nuages: 1, gris: 0.65 };

function ciel(etat: Etat, saison: Saison): string {
  const jour = productionDuJour(saison, etat.puissance, FORCE_METEO[etat.prevision.meteo]);
  const kw = SOLEIL[saison].map((p) => p * jour * 2);
  const sommet = Math.max(...kw);
  // puissance 0,4 : la première bosse reste visible, la dernière tient dans le ciel
  const haut = 94 * Math.min(1, (sommet / PLEINE_BOSSE_KW) ** 0.4);
  const points = kw.map((v, i) => [i * 10 + 5, 100 - (haut * v) / sommet] as const).filter(([, y]) => y < 100);
  const x0 = points[0]![0] - 5, x1 = points.at(-1)![0] + 5;
  const trace = `M${x0} 100L${points.map(([x, y]) => `${x} ${y.toFixed(1)}`).join('L')}L${x1} 100`;
  const lever = x0 / 4.8, coucher = x1 / 4.8;
  const milieu = etat.prevision.meteo === 'gris' ? 'var(--ruban-gris)' : 'var(--ciel)';
  const fond = `linear-gradient(90deg, var(--nuit) ${lever - 6}%, var(--rose) ${lever + 1}%, ${milieu} ${lever + 9}% ${coucher - 9}%, var(--rose) ${coucher - 1}%, var(--nuit) ${coucher + 6}%)`;
  return `<div class="ruban-ciel" style="background:${fond}">
    <svg viewBox="0 0 480 100" preserveAspectRatio="none"><path d="${trace}Z" fill="var(--soleil)"/><path d="${trace}" fill="none" stroke="var(--encre)" stroke-width="2.200" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
    <span class="ruban-astre" style="left:${pct(kw.indexOf(sommet) / 2)};bottom:min(${haut.toFixed(0)}% + 1px, 100% - 22px)">${pictos[etat.prevision.meteo]}</span></div>`;
}

/** Une pancarte par plage, posée sur elle. En hiver, la plage coupée par minuit en a deux. */
function pancartes(creuses: { debut: number; fin: number }[]): string {
  return creuses.map((p) => {
    const centre = (p.debut + p.fin) / 2;
    return `<span class="pancarte" style="left:clamp(48px, ${pct(centre)}, calc(100% - 48px))">heures creuses</span>`;
  }).join('');
}

/** Le mot le plus long qui tient dans la zone (environ 7 px par lettre). */
const quiTient = (mots: string[], largeur: number): string => mots.find((m) => m.length * 7 + 10 <= largeur) ?? '';

function absences(etat: Etat, parHeure: number): string {
  return couper(foyerDe(etat.foyer).voitureAbsente).map((p) =>
    `<span class="zone zone-absente" style="${enPlace(p.debut, p.fin)}">${quiTient(['la voiture est partie', 'partie'], (p.fin - p.debut) * parHeure)}</span>`).join('');
}

interface Nuit { debut: number; fin: number; gens: string[] }
/** Les nuits se recouvrent : une seule zone, avec les prénoms de ceux qui y dorment. */
function nuitsDe(etat: Etat): Nuit[] {
  const nuits: Nuit[] = [];
  const bouts = foyerDe(etat.foyer).sommeil.flatMap((d) => morceaux(d.debut, d.fin).map((m) => ({ ...m, gens: [d.qui] }))).sort((x, y) => x.debut - y.debut);
  for (const b of bouts) {
    const n = nuits.at(-1);
    if (n && b.debut < n.fin) { n.fin = Math.max(n.fin, b.fin); n.gens = [...new Set([...n.gens, ...b.gens])]; } else nuits.push(b);
  }
  return nuits;
}
/** « zzz Lili, Paul », écrit dans le plus grand espace que le bloc laisse libre. */
function sommeils(nuits: Nuit[], h: Heure, duree: number, parHeure: number): string {
  const blocs = morceaux(h, mod24(h + duree));
  return nuits.map((n) => {
    let libres = [{ debut: n.debut, fin: n.fin }];
    for (const b of blocs) libres = libres.flatMap((l) => (b.fin <= l.debut || b.debut >= l.fin ? [l] : [{ debut: l.debut, fin: b.debut }, { debut: b.fin, fin: l.fin }]));
    const l = libres.filter((x) => x.fin > x.debut).sort((x, y) => y.fin - y.debut - (x.fin - x.debut))[0];
    const place = l ? (l.fin - l.debut) * parHeure : 0;
    return `<span class="zone zone-dodo" style="${enPlace(n.debut, n.fin)}">${n.fin < 24 && n.fin - n.debut > 2 ? '<i class="fin-de-nuit" style="width:' + ((2 / (n.fin - n.debut)) * 100).toFixed(1) + '%"></i>' : ''}</span>${l && place >= 18
      ? `<span class="zone zone-dit" style="${enPlace(l.debut, l.fin)}">${pictos.dort}${quiTient([liste(n.gens), n.gens.join(', '), n.gens[0]!], place - 19)}</span>` : ''}`;
  }).join('');
}

/** Les douches à leur heure ; deux douches qui se suivent s'écartent un peu, le trait garde l'heure juste. */
function reperes(etat: Etat, saison: Saison, h: Heure, parHeure: number): string {
  const l = douchesDuJour(etat.foyer, saison, h);
  const x = l.map((d) => (d.heure + 0.25) * parHeure);
  for (let i = 1; i < x.length; i++) {
    const manque = 17 - (x[i]! - x[i - 1]!);
    if (manque > 0) { x[i - 1]! -= manque / 2; x[i]! += manque / 2; }
  }
  return l.map((d, i) => `<i class="trait-eau" style="left:${pct(d.heure + 0.25)}"></i><span class="eau eau-${d.eau}" style="left:${(x[i]! / parHeure / 24 * 100).toFixed(2)}%">${repereEau(d.eau, d.bain)}</span>`).join('');
}

const LE: Record<Appareil, string> = { machine: 'la machine', ballon: 'l\'eau', voiture: 'la voiture' };
const PRIX = { creuses: 'heures creuses', pleines: 'heures pleines', cheval: 'à cheval sur les deux prix' } as const;
const LUMIERE = { plein: 'en plein soleil', peu: 'un peu de soleil', sans: 'sans soleil' } as const;
const EAUX = { chaude: 'chaude', tiede: 'tiède', froide: 'froide' } as const;

/** Pas cher, moyen ou cher : la bande sous la rangée, à lire au milieu du bloc. */
type Niveau = 'bas' | 'moyen' | 'haut';
/** En dessous, l'écart ne vaut pas la peine d'en parler. */
const ECART_MINI = 1;
function niveau(c: number, min: number, max: number): Niveau {
  const part = max - min < ECART_MINI ? 0 : (c - min) / (max - min);
  return part <= 0.2 ? 'bas' : part <= 0.7 ? 'moyen' : 'haut';
}
function bande(couts: number[], duree: number): string {
  const min = Math.min(...couts), max = Math.max(...couts);
  const bouts: { debut: number; fin: number; n: Niveau }[] = [];
  for (let i = 0; i < 48; i++) {
    const n = niveau(couts[(i - Math.round(duree) + 48) % 48]!, min, max);
    const b = bouts.at(-1);
    if (b?.n === n) b.fin = (i + 1) / 2; else bouts.push({ debut: i / 2, fin: (i + 1) / 2, n });
  }
  return bouts.map((b) => `<i data-n="${b.n}" style="${enPlace(b.debut, b.fin)}"></i>`).join('');
}

export function creerRuban(hote: HTMLElement, o: OptionsRuban): void {
  const { etat, saison } = o;
  const foyer = foyerDe(etat.foyer);
  const heures = { ...o.heures };
  const parHeure = (hote.clientWidth || 340) / 24;
  const duree = Object.fromEntries(o.appareils.map((a) => [a, appareilDuFoyer(foyer, a, saison).duree])) as Record<Appareil, number>;
  const creuses = couper(foyer.heuresCreuses[saison]);

  hote.className = 'ruban';
  hote.dataset.rangs = String(o.appareils.length);
  hote.innerHTML = `
    <div class="ruban-cadre">
      <p class="hors-ecran">Heures creuses, le courant est moins cher : ${txt(foyer.heuresCreuses[saison].map((p) => deA(p.debut, p.fin)).join(', et '))}.</p>
      <div class="ruban-tete" aria-hidden="true">
        ${ciel(etat, saison)}
        <div class="graduations">${[0, 6, 12, 18, 24].map((h) => `<span style="left:${pct(h)}">${h}&nbsp;h</span>`).join('')}</div>
        <div class="pancartes">${pancartes(creuses)}</div>
      </div>
      <div class="colonnes" aria-hidden="true">${creuses.map((p) => `<i style="${enPlace(p.debut, p.fin)}"></i>`).join('')}</div>
      ${o.appareils.map((a) => `
        <div class="rang" data-app="${a}">
          <p class="rang-tete" aria-hidden="true"><b>${NOMS_APPAREILS[a]}</b><span class="rang-heures"></span></p>
          <div class="rang-piste" aria-hidden="true">${a === 'voiture' ? absences(etat, parHeure) : ''}<div class="reperes"></div>
            <span class="bloc">${pictos[a]}</span><span class="bloc" hidden></span></div>
          <div class="bande" aria-hidden="true"></div>
          <input type="range" min="0" max="23.5" step="0.5" name="heure-${a}" aria-label="${NOMS_APPAREILS[a]}, heure de départ" />
        </div>`).join('')}
    </div>
    <p class="ruban-aide" aria-hidden="true"></p>`;
  const aide = hote.querySelector<HTMLElement>('.ruban-aide')!;

  const sommeil = (h: Heure): string => {
    const b = bruit(etat.foyer, h).map((x) => x.qui);
    return b.length ? `réveille ${liste(b)}${bruit(etat.foyer, h).every((x) => x.fin) ? ' un peu avant l\'heure' : ''}` : `${foyer.porteParole.machine} tranquille`;
  };
  const eaux = (h: Heure): string => {
    const mauvaises = douchesDuJour(etat.foyer, saison, h).filter((d) => d.eau !== 'chaude');
    return mauvaises.length ? mauvaises.map((d) => `eau ${EAUX[d.eau]} pour ${d.qui}`).join(', ') : 'eau chaude pour tout le monde';
  };
  function pourquoi(a: Appareil, h: Heure): string | null {
    const non = empechement(etat, a, saison, h);
    if (non === 'absente') return `La voiture n'est pas là ${foyer.voitureAbsente.map((p) => deA(p.debut, p.fin)).join(', ni ')}.`;
    return non === 'refus' ? 'La famille est à bout : elle refuse cette heure.' : null;
  }
  /** L'heure permise la plus proche ; avec `sens`, on saute par-dessus l'obstacle sans passer minuit. */
  function permise(a: Appareil, h: Heure, sens: number): Heure {
    if (sens) for (let x = h; x >= 0 && x < 24; x += sens / 2) if (!empechement(etat, a, saison, x)) return x;
    for (let k = 0; k <= 24; k++) for (const x of [mod24(h + k / 2), mod24(h - k / 2)]) if (!empechement(etat, a, saison, x)) return x;
    return heures[a];
  }

  const rangs = new Map<Appareil, { dessiner(): void }>();
  function aider(a: Appareil | null, raison: string | null = null): void {
    aide.classList.toggle('non', raison !== null);
    if (!a) aide.innerHTML = 'Fais glisser la machine vers le vert.';
    else if (raison) aide.textContent = raison;
    else {
      const t = tarif(etat.foyer, saison, heures[a], duree[a]);
      const l = ensoleillement(saison, etat.prevision.meteo, heures[a], duree[a]);
      const c = couts.get(a)!, prix = c[heures[a] * 2]!, min = Math.min(...c), plus = Math.round(prix) - Math.round(min);
      const n = niveau(prix, min, Math.max(...c));
      const ou = l === 'plein' && etat.puissance >= 1 && t !== 'creuses' ? LUMIERE.plein : PRIX[t];
      // Deux appareils en même temps se disputent le soleil : c'est souvent là que part l'argent.
      const ensemble = n === 'bas' ? undefined : o.appareils.find((b) => b !== a && recouvrement(heures[a], duree[a], [{ debut: heures[b], fin: finDe(heures[b], duree[b]) }]) > 0);
      const note = ensemble ? `en même temps que ${LE[ensemble]}` : ou;
      aide.innerHTML = `${pictos[a]}<b class="prix" data-n="${n}">${euros(prix)}</b> ${ensemble ? '' : `${cetteSaison(saison)}, `}${plus < ECART_MINI ? 'au meilleur prix' : `${euros(plus)} de trop`} <small>${note}</small>`;
    }
  }

  const couts = new Map<Appareil, number[]>();
  /** Bouger un appareil change aussi ce que coûtent les autres : ils se partagent le soleil. */
  function compter(): void {
    for (const a of o.appareils) {
      const c = o.couts(a, heures);
      couts.set(a, c);
      hote.querySelector(`.rang[data-app="${a}"] .bande`)!.innerHTML = bande(c, duree[a]);
    }
  }
  compter();
  if (o.touche === null) hote.classList.add('guide');

  for (const rang of hote.querySelectorAll<HTMLElement>('.rang')) {
    const a = rang.dataset.app as Appareil;
    const champ = rang.querySelector('input')!;
    const piste = rang.querySelector<HTMLElement>('.rang-piste')!;
    const texte = rang.querySelector<HTMLElement>('.rang-heures')!;
    const fond = rang.querySelector<HTMLElement>('.reperes')!;
    const [un, deux] = [...rang.querySelectorAll<HTMLElement>('.bloc')] as [HTMLElement, HTMLElement];
    const nuits = a === 'machine' ? nuitsDe(etat) : [];
    let fondVu = '';

    const dessiner = (): void => {
      const h = heures[a], fin = h + duree[a];
      const passe = fin > 24;
      const apres = passe ? fin - 24 : 0;
      un.style.cssText = enPlace(h, Math.min(24, fin));
      deux.style.cssText = enPlace(0, apres);
      deux.hidden = !passe;
      un.classList.toggle('coupe-droite', passe);
      deux.classList.toggle('coupe-gauche', passe);
      // l'icône va dans le plus grand des deux morceaux
      const porteur = apres > duree[a] / 2 ? deux : un;
      const icone = rang.querySelector('.bloc .picto')!;
      if (icone.parentElement !== porteur) porteur.append(icone);
      texte.textContent = `${direHeure(h)} → ${direHeure(fin % 24)}`;
      const vu = a === 'ballon' ? reperes(etat, saison, h, parHeure) : a === 'machine' ? sommeils(nuits, h, duree[a], parHeure) : '';
      if (vu !== fondVu) fond.innerHTML = fondVu = vu;
      champ.value = String(h);
      const plus = a === 'machine' ? `, ${sommeil(h)}` : a === 'ballon' ? `, ${eaux(h)}` : '';
      champ.setAttribute('aria-valuetext', `${NOMS_APPAREILS[a]}, ${deA(h, finDe(h, duree[a]))}, ${PRIX[tarif(etat.foyer, saison, h, duree[a])]}${plus}`);
    };
    let raison: string | null = null;
    const aller = (voulu: Heure, sens = 0): void => {
      raison = pourquoi(a, voulu);
      const h = raison ? permise(a, voulu, sens) : voulu;
      if (h !== heures[a]) {
        heures[a] = h;
        dessiner();
        o.bouger(a, h);
      } else champ.value = String(h);
      aider(a, raison);
    };
    rangs.set(a, { dessiner });

    // --- au doigt ou à la souris : on attrape le bloc, ou on touche la rangée et il vient ---
    let prise: number | null = null;
    let avant = heures[a];
    const heureSous = (ev: PointerEvent): number => {
      const r = piste.getBoundingClientRect();
      return Math.min(25, Math.max(-1, ((ev.clientX - r.left) / r.width) * 24));
    };
    const suivre = (ev: PointerEvent): void => {
      const voulu = mod24(Math.round((heureSous(ev) - prise!) * 2) / 2);
      if (voulu !== heures[a] || raison) aller(voulu);
    };
    rang.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || !ev.isPrimary) return;
      rang.setPointerCapture(ev.pointerId);
      avant = heures[a];
      raison = null;
      const ecart = mod24(heureSous(ev) - heures[a] + 12) - 12;
      const dessus = ecart >= -0.75 && ecart <= duree[a] + 0.75;
      prise = dessus ? ecart : duree[a] / 2;
      rang.classList.add('glisse');
      hote.classList.remove('guide');
      champ.focus({ preventScroll: true });
      aider(a);
      suivre(ev);
    });
    rang.addEventListener('pointermove', (ev) => { if (prise !== null && ev.isPrimary) suivre(ev); });
    const lacher = (): void => {
      if (prise === null) return;
      prise = null;
      rang.classList.remove('glisse');
      compter();
      if (heures[a] !== avant || raison) o.poser(a, raison);
    };
    rang.addEventListener('pointerup', lacher);
    rang.addEventListener('pointercancel', lacher);
    rang.addEventListener('lostpointercapture', lacher);

    // --- au clavier ou avec un lecteur d'écran ---
    let attente = 0;
    champ.addEventListener('input', () => {
      const voulu = Number(champ.value);
      aller(voulu, Math.sign(voulu - heures[a]));
      clearTimeout(attente);
      attente = window.setTimeout(() => { if (hote.isConnected) { compter(); o.poser(a, raison); } }, 450);
    });
    champ.addEventListener('focus', () => { if (prise === null) aider(a); });
  }
  for (const r of rangs.values()) r.dessiner();
  const perte = (a: Appareil): number => couts.get(a)![heures[a] * 2]! - Math.min(...couts.get(a)!);
  aider(o.touche === 'pire' ? [...o.appareils].sort((a, b) => perte(b) - perte(a))[0]! : o.touche);
}
