import './fin.css';
import type { Etat } from '../moteur/types';
import { FOYERS, LISTE_FOYERS, humeur, type Humeur } from '../moteur';
import { creerCourbe } from './courbe';
import { entier, eurosSignes, NOMS_ACHATS, resumeCourbe, resumer, verdict, type Resume } from './textes';

export interface OptionsFin {
  etat: Etat;
  bonne: number[];
  decisions: { tour: number; titre: string; texte: string; impact: number }[];
  rejouer(): void;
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
  const foyer = FOYERS[o.etat.foyer];
  tete.append(h1, el('p', 'fin-chez', `chez ${foyer.nom}`), compteur(r.final));

  const mot = el('section', 'fin-mot');
  mot.append(el('p', 'fin-verdict', verdict(r, o.etat.graine)), faits(r, o.etat.moral));

  const courbe = el('section', 'fin-courbe');
  courbe.setAttribute('aria-labelledby', 'fin-h-courbe');
  const h2 = el('h2', '', 'Ton compte, du départ à la fin');
  h2.id = 'fin-h-courbe';
  const trace = el('div');
  courbe.append(h2, el('p', 'fin-cache', resumeCourbe(r)), trace);
  if (o.bonne.length) courbe.append(el('p', 'fin-cle', 'Trait plein : toi. En pointillé : une bonne stratégie, avec la même famille et la même météo, sans connaître l\'avenir.'));
  courbe.append(tableau(r, o.bonne));

  racine.append(tete, mot, courbe);

  if (o.decisions.length) {
    const s = el('section', 'fin-decisions');
    s.append(el('h2', '', o.decisions.length > 1 ? 'Les 2 décisions qui ont le plus compté' : 'La décision qui a le plus compté'));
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
      li.append(effet, texte);
      liste.append(li);
    }
    s.append(liste);
    racine.append(s);
  }

  const autres = el('section', 'fin-autres');
  autres.append(el('h2', '', 'Et dans une autre maison ?'));
  for (const f of LISTE_FOYERS) {
    if (f.id === foyer.id) continue;
    const p = el('p');
    p.append(el('b', '', f.nom), el('br'), f.defi);
    autres.append(p);
  }
  const essayer = el('button', 'fin-bouton', 'Essayer une autre famille');
  autres.append(essayer);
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
