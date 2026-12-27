import './fin.css';
import type { Etat } from '../moteur/types';
import { FOYERS, LISTE_FOYERS, soucheDe, humeur, type Defi, type Humeur } from '../moteur';
import { compteDefis, listeDefis } from '../ui/defis';
import { DONNEES } from '../donnees';
import { creerCourbe } from './courbe';
import { composition, entier, eurosSignes, momentsVecus, NOMS_ACHATS, resumeCourbe, resumer, verdict, type Resume } from './textes';

interface Decision { tour: number; genre: string; titre: string; texte: string; impact: number }
export interface OptionsFin {
  etat: Etat;
  bonne: number[];
  decisions: Decision[];
  defis: Defi[];
  /** meilleur score d'avant avec cette famille ; null : première partie */
  record: number | null;
  /** la même partie, jouée autrement */
  scenarios: { nom: string; final: number }[];
  /** cette partie en reprend une autre à partir de `tour` ; `score` : comment l'autre a fini */
  reprise: { tour: number; score: number } | null;
  /** remonter le temps jusqu'à cette décision */
  revenir(d: Decision): void;
  rejouer(): void;
  /** l'atelier : essayer une vraie installation */
  atelier(): void;
  /** Si la promesse rend 'copie', l'écran le dit au joueur. */
  partager(): void | Promise<'partage' | 'copie' | 'annule'>;
}

const MORAL: Record<Humeur, string> = { forme: 'en forme', bien: 'plutôt bien', fatigue: 'fatiguée', bout: 'à bout' };

function el<K extends keyof HTMLElementTagNameMap>(nom: K, classe = '', texte = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

/** Décor d'affiche : Vosges, soleil haut si la partie finit dans le vert, bas sur les crêtes sinon. */
function affiche(vert: boolean, panneaux: number): string {
  const n = Math.min(12, Math.max(0, panneaux));
  let toit = '';
  for (let i = 0; i < n; i++) {
    const c = i % 6;
    const l = Math.floor(i / 6);
    toit += `<path d="M${297.5 + c * 9 - l * 3.4} ${92 + l * 10}h7.6l-2.6 8.4h-7.6z"/>`;
  }
  return `<svg class="fin-decor" viewBox="0 0 390 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<rect width="390" height="190" fill="${vert ? 'var(--fin-ciel)' : 'var(--fin-rose)'}"/>
<circle cx="${vert ? 236 : 214}" cy="${vert ? 52 : 100}" r="30" fill="var(--fin-soleil)"/>
<path d="M0 142C50 128 88 122 130 118S214 76 262 92s86 6 128-10V190H0z" fill="${vert ? '#6FA79B' : '#A8697A'}"/>
<path d="M0 142c60-26 110-14 168-4c44 8 66-22 112-22 44 0 70 10 110 14v62H0z" fill="${vert ? '#3E8A66' : '#6B4A6B'}"/>
<path d="M0 168c90-22 210-22 390-10v32H0z" fill="${vert ? 'var(--fin-sapin)' : 'var(--fin-nuit)'}"/>
<g transform="translate(-16 -30)"><path d="M294 112h60v50h-60z" fill="var(--fin-creme)"/>
<path d="M294 113.500h60M294 137h60M296 112v50M324 112v50M352 112v50M296 137l28-24M352 137l-28-24" stroke="#6B3F2A" stroke-width="3.500" fill="none"/>
<path d="M305 144h11v18h-11z" fill="#6B3F2A"/><path d="M332 143h12v11h-12z" fill="var(--fin-soleil)"/>
<path d="M299 87h50l13 27h-76z" fill="var(--fin-tuile)"/><path d="M338 74h8v14h-8z" fill="#6B3F2A"/>
<g fill="var(--fin-nuit)" stroke="var(--fin-ciel)" stroke-width=".8">${toit}</g></g></svg>`;
}

/** Le vieux compteur : un rouleau par chiffre. */
function compteur(final: number): HTMLElement {
  const vert = final >= 0;
  const chiffres = String(Math.abs(entier(final)));
  const boite = el('div', `fin-compteur ${vert ? 'fin-est-vert' : 'fin-est-rouge'}`);
  const rang = el('div', `fin-rouleaux${chiffres.length > 5 ? ' fin-serre' : ''}`);
  rang.setAttribute('aria-hidden', 'true');
  rang.append(el('span', 'fin-signe', vert ? '+' : '\u2212'));
  [...chiffres].forEach((c, i) => {
    const reste = chiffres.length - i;
    const r = el('span', `fin-rouleau${reste % 3 === 0 && i > 0 ? ' fin-millier' : ''}`);
    const bande = el('span', 'fin-bande', '0123456789');
    bande.style.setProperty('--chiffre', c);
    bande.style.setProperty('--retard', `${i * 90}ms`);
    bande.replaceChildren(...[...'0123456789'].map((k) => el('span', '', k)));
    r.append(bande);
    rang.append(r);
  });
  rang.append(el('span', 'fin-euro', '€'));
  const plaque = el('p', 'fin-plaque', vert ? 'dans le vert' : 'dans le rouge');
  plaque.setAttribute('aria-hidden', 'true');
  boite.append(rang, plaque);
  return boite;
}

/** L'année du passage au vert (un bonus, pas le but) et le moral de la famille. */
function faits(r: Resume, moral: number): HTMLElement {
  const liste = el('dl', 'fin-faits');
  const fait = (nom: string, valeur: string, suite = '') => {
    const d = el('div');
    d.append(el('dt', '', nom), el('dd', 'fin-fait', valeur));
    if (suite) d.append(el('dd', 'fin-suite', suite));
    liste.append(d);
  };
  if (r.premiereAnnee === null) fait('Passage au vert', 'pas cette fois');
  else {
    fait('Bonus, passage au vert', `année ${r.premiereAnnee}`,
      r.anneeDefinitive === null ? 'puis retour dans le rouge' : r.anneeDefinitive > r.premiereAnnee ? `pour de bon en année ${r.anneeDefinitive}` : '');
  }
  fait('La famille finit', MORAL[humeur(moral)]);
  return liste;
}

function tableau(r: Resume, bonne: number[]): HTMLElement {
  const decalage = bonne.length > 40 ? 0 : 1;
  const d = el('details', 'fin-chiffres');
  d.append(el('summary', '', 'Lire les chiffres année par année'));
  const t = el('table');
  const tete = el('tr');
  ['Année', 'Toi', 'Bonne stratégie', 'Achats'].forEach((x) => { const th = el('th', '', x); th.scope = 'col'; tete.append(th); });
  const thead = el('thead');
  thead.append(tete);
  const corps = el('tbody');
  for (let p = 2; p < r.comptes.length; p += 2) {
    const tr = el('tr');
    const th = el('th', '', String(p / 2));
    th.scope = 'row';
    const b = bonne[p - decalage];
    const achats = r.achats.filter((a) => a.point === p || a.point === p - 1).map((a) => NOMS_ACHATS[a.achat][0]);
    tr.append(th, el('td', '', eurosSignes(r.comptes[p])), el('td', '', b === undefined ? '' : eurosSignes(b)), el('td', '', achats.join(', ')));
    corps.append(tr);
  }
  t.append(thead, corps);
  d.append(t);
  return d;
}

/** Une barre par façon de jouer, de part et d'autre du zéro, la meilleure en haut. */
function scenarios(o: OptionsFin, final: number): HTMLElement {
  const lignes = [...o.scenarios.map((s) => ({ ...s, toi: false })), ...(o.reprise ? [{ nom: 'Toi, la première fois', final: o.reprise.score, toi: false }] : []), { nom: 'Toi', final, toi: true }].sort((a, b) => b.final - a.final);
  const bas = Math.min(0, ...lignes.map((l) => l.final)), haut = Math.max(0, ...lignes.map((l) => l.final));
  const pct = (x: number): number => (100 * (x - bas)) / (haut - bas || 1);
  const s = el('section', 'fin-scenarios');
  s.append(el('h2', '', 'Et si tu avais fait autrement ?'), el('p', 'fin-sous', 'Même famille, même météo, après 20 ans.'));
  const ul = el('ul');
  for (const l of lignes) {
    const li = el('li', `${l.final < 0 ? 'fin-perte' : 'fin-gain'}${l.toi ? ' fin-toi' : ''}`);
    const barre = el('span', 'fin-barre');
    barre.setAttribute('aria-hidden', 'true');
    const trait = el('i'), zero = el('u');
    trait.style.cssText = `left:${pct(Math.min(0, l.final)).toFixed(1)}%;width:${Math.max(1, pct(Math.max(0, l.final)) - pct(Math.min(0, l.final))).toFixed(1)}%`;
    zero.style.left = `${pct(0).toFixed(1)}%`;
    barre.append(trait, zero);
    li.append(el('span', 'fin-nom', l.nom), el('b', '', eurosSignes(l.final)), barre);
    ul.append(li);
  }
  s.append(ul);
  return s;
}

/** Ce qui a pesé, avec de quoi essayer l'inverse. */
function decisions(o: OptionsFin): HTMLElement {
  const s = el('section', 'fin-decisions');
  s.append(el('h2', '', o.decisions.length > 1 ? 'Les 2 décisions qui ont le plus compté' : 'La décision qui a le plus compté'));
  s.append(el('p', 'fin-sous', 'Remonte le temps et décide autrement : même famille, même météo.'));
  const liste = el('ol');
  for (const d of o.decisions.slice(0, 2)) {
    const li = el('li', d.impact < 0 ? 'fin-perte' : 'fin-gain');
    const effet = el('p', 'fin-effet');
    effet.append(el('b', '', eurosSignes(d.impact)), el('span', '', Math.round(d.impact) === 0 ? 'presque aucun effet' : d.impact < 0 ? 'perdus' : 'gagnés'));
    const texte = el('div');
    texte.append(el('h3', '', d.titre));
    // Le titre donne souvent déjà la date, ou parle de tous les étés à la fois.
    if (!/année|été|hiver/i.test(d.titre)) texte.append(el('p', 'fin-quand', `Année ${Math.floor(d.tour / 2) + 1}, ${d.tour % 2 === 0 ? 'été' : 'hiver'}`));
    texte.append(el('p', '', d.texte));
    const b = el('button', 'fin-bouton', `Revenir en année ${Math.floor(d.tour / 2) + 1}`);
    b.type = 'button';
    b.addEventListener('click', () => o.revenir(d));
    texte.append(b);
    li.append(effet, texte);
    liste.append(li);
  }
  s.append(liste);
  return s;
}

/** Quatre lignes qui s'additionnent : le score n'a rien de magique. */
function argent(o: OptionsFin, final: number): HTMLElement {
  const c = composition(o.etat);
  const s = el('section', 'fin-argent');
  s.append(el('h2', '', 'D\'où vient ton résultat ?'));
  const dl = el('dl');
  const ligne = (nom: string, aide: string, v: number, total = false): void => {
    const d = el('div', total ? 'fin-total' : '');
    const dt = el('dt', '', nom);
    if (aide) dt.append(el('small', '', aide));
    d.append(dt, el('dd', '', eurosSignes(v)));
    dl.append(d);
  };
  ligne('Ton installation de départ', 'un panneau, une petite batterie', c.depart);
  ligne('Le soleil et tes horaires', 'le courant que tu n\'as pas acheté, et la vente', c.soleil);
  if (Math.abs(c.gestes) >= 1) ligne('Les choix de la famille', 'consommer moins ou plus, sans rapport avec les panneaux', c.gestes);
  ligne('Achats, entretien et réparations', '', c.depenses);
  ligne('Après 20 ans', '', final, true);
  s.append(dl);
  if (Math.abs(c.gestes) >= 100) {
    s.append(el('p', 'fin-seule', `Sans les choix de la famille, ton installation finirait vers ${eurosSignes(Math.round((final - c.gestes) / 100) * 100)}.`));
  }
  return s;
}

/** Les deux fins côte à côte : ce que ça change d'avoir décidé autrement. */
function deuxFins(final: number, { tour, score }: { tour: number; score: number }): HTMLElement {
  const ecart = entier(final) - entier(score);
  const p = el('p', `fin-deux ${ecart < 0 ? 'fin-perte' : 'fin-gain'}`);
  p.append(
    el('b', '', ecart === 0 ? 'Même résultat' : `${eurosSignes(Math.abs(ecart)).slice(1).trim()} de ${ecart > 0 ? 'mieux' : 'moins'}`),
    el('span', '', ` que la première fois (${eurosSignes(score)}), en changeant la suite depuis l'année ${Math.floor(tour / 2) + 1}.`),
  );
  return p;
}

/** Les trois défis, et le record battu ou non. */
function buts(o: OptionsFin, final: number): HTMLElement {
  const s = el('section', 'fin-defis');
  const mot = compteDefis(o.defis.filter((d) => d.etat === 'gagne').length);
  s.append(el('h2', '', mot[0]!.toUpperCase() + mot.slice(1)));
  if (o.reprise) s.append(el('p', 'fin-sous', 'Partie reprise en connaissant la suite : elle ne compte pas dans tes records.'));
  if (o.record !== null) {
    s.append(el('p', 'fin-sous', final > o.record + 0.5 ? `Nouveau record ! L'ancien : ${eurosSignes(o.record)}.` : `Ton record chez eux : ${eurosSignes(o.record)}.`));
  }
  const l = el('div');
  l.innerHTML = listeDefis(o.defis, true);
  s.append(l);
  return s;
}

/** La partie racontée : les premiers moments, puis le reste à la demande. */
function vie(etat: Etat): HTMLElement | null {
  const moments = momentsVecus(etat);
  if (!moments.length) return null;
  const s = el('section', 'fin-vie');
  s.append(el('h2', '', 'Tes 20 ans'));
  const liste = (l: typeof moments): HTMLElement => {
    const ol = el('ol');
    for (const m of l) {
      const li = el('li');
      const corps = el('div');
      corps.append(el('b', '', m.titre), el('span', '', m.texte));
      li.append(el('span', 'fin-an', `an ${m.annee}`), corps);
      ol.append(li);
    }
    return ol;
  };
  s.append(liste(moments.slice(0, 5)));
  if (moments.length > 5) {
    const d = el('details', 'fin-suite-vie');
    d.append(el('summary', '', `Voir les ${moments.length - 5} autres moments`), liste(moments.slice(5)));
    s.append(d);
  }
  return s;
}

const centimes = (x: number): string => `${String(Math.round(x * 100))}\u00a0c`;
function aRetenir(): HTMLElement {
  const s = el('section', 'fin-retenir');
  s.append(el('h2', '', 'À retenir'));
  const ul = el('ol');
  for (const [titre, texte] of [
    ['Le soleil vaut plus chez toi.', `Un kWh utilisé à la maison évite d'en acheter un à ${centimes(DONNEES.prixPlein.valeur)}. Vendu, il rapporte ${centimes(DONNEES.prixVente.valeur)}.`],
    ['Petit et bien utilisé, ça se rembourse vite.', 'Un kit posé soi-même coûte peu, et la maison utilise presque tout ce qu\'il produit.'],
    ['Trop gros, ça ne se rembourse pas.', 'Une batterie garde le midi pour le soir, pas l\'été pour l\'hiver. Plus elle est grosse, plus elle reste vide.'],
  ] as const) {
    const li = el('li');
    li.append(el('b', '', titre), el('span', '', texte));
    ul.append(li);
  }
  s.append(ul);
  return s;
}

/**
 * À afficher avant de calculer la bonne stratégie (jusqu'à 1,5 s). La promesse est tenue une fois l'écran peint :
 * `await ecranAttente(hote)`, puis le calcul, puis `creerEcranFin(hote, …)`, qui le remplace.
 */
export function ecranAttente(hote: HTMLElement): Promise<void> {
  const racine = el('main', 'fin fin-attente');
  const mot = el('p', '', 'On compte les kWh…');
  mot.setAttribute('role', 'status');
  const compteur = el('div', 'fin-disque');
  compteur.setAttribute('aria-hidden', 'true');
  compteur.append(el('span'));
  racine.append(compteur, mot);
  hote.replaceChildren(racine);
  return new Promise((ok) => {
    requestAnimationFrame(() => requestAnimationFrame(() => ok()));
    setTimeout(ok, 150); // onglet caché : pas d'image à attendre
  });
}

export function creerEcranFin(hote: HTMLElement, o: OptionsFin): void {
  const r = resumer(o.etat, o.bonne);
  const vert = r.final >= 0;
  const racine = el('main', 'fin');

  const tete = el('header', 'fin-tete');
  tete.innerHTML = affiche(vert, o.etat.panneaux);
  const h1 = el('h1', 'fin-titre');
  h1.tabIndex = -1;
  h1.append(el('span', '', '20 ans plus tard'), el('span', 'fin-cache', ` : ${eurosSignes(r.final)}, ${vert ? 'dans le vert' : 'dans le rouge'}`));
  const foyer = FOYERS[soucheDe(o.etat.foyer)];
  tete.append(h1, el('p', 'fin-chez', `chez ${foyer.nom}`), compteur(r.final));

  const mot = el('section', 'fin-mot');
  if (o.reprise) mot.append(deuxFins(r.final, o.reprise));
  mot.append(el('p', 'fin-verdict', verdict(r, o.etat.graine)), faits(r, o.etat.moral));

  const courbe = el('section', 'fin-courbe');
  courbe.setAttribute('aria-labelledby', 'fin-h-courbe');
  const h2 = el('h2', '', 'Ton compte, du départ à la fin');
  h2.id = 'fin-h-courbe';
  const trace = el('div');
  courbe.append(h2, el('p', 'fin-cache', resumeCourbe(r)), trace);
  if (o.bonne.length) courbe.append(el('p', 'fin-cle', 'Trait plein : toi. En pointillé : une bonne stratégie, avec la même famille et la même météo, sans connaître l\'avenir.'));
  courbe.append(tableau(r, o.bonne));

  const recit = vie(o.etat);
  racine.append(tete, mot, buts(o, r.final));
  if (o.decisions.length) racine.append(decisions(o));
  racine.append(argent(o, r.final), ...(o.scenarios.length ? [scenarios(o, r.final)] : []), courbe, ...(recit ? [recit] : []));

  racine.append(aRetenir());

  const autres = el('section', 'fin-autres');
  autres.append(el('h2', '', 'Et dans une autre maison ?'));
  for (const f of LISTE_FOYERS) {
    if (f.id === foyer.id) continue;
    const p = el('p');
    p.append(el('b', '', f.nom), el('br'), f.defi);
    autres.append(p);
  }
  const essayer = el('button', 'fin-bouton', 'Essayer une autre famille');
  autres.append(essayer, el('h2', 'fin-pour-de-vrai', 'Et pour de vrai ?'), el('p', '', 'Compose une vraie installation, avec les prix d\'aujourd\'hui, et vois en combien d\'années elle se rembourse.'));
  const tester = el('button', 'fin-bouton', 'Tester un investissement');
  tester.type = 'button';
  tester.addEventListener('click', () => o.atelier());
  autres.append(tester);
  racine.append(autres, el('p', 'fin-note', 'Un jeu simplifié, pas un conseil financier.'));

  const actions = el('div', 'fin-actions');
  const partager = el('button', 'fin-bouton fin-partager', 'Partager');
  const rejouer = el('button', 'fin-bouton fin-rejouer', 'Rejouer');
  partager.type = rejouer.type = essayer.type = 'button';
  const info = el('p', 'fin-info');
  info.setAttribute('role', 'status');
  partager.addEventListener('click', () => {
    info.textContent = '';
    void Promise.resolve(o.partager()).then((issue) => {
      if (issue === 'copie') info.textContent = 'Ton résultat est copié. Colle-le où tu veux.';
    });
  });
  rejouer.addEventListener('click', () => o.rejouer());
  essayer.addEventListener('click', () => o.rejouer());
  actions.append(info, partager, rejouer);
  racine.append(actions);

  hote.replaceChildren(racine);
  creerCourbe(trace, r, o.bonne);
  h1.focus({ preventScroll: true });
}
