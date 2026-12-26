// « Le point » : tous les quatre ans, où l'on va et où part l'argent. On corrige d'un geste. Aucun calcul d'énergie ici.
import './point.css';
import { NB_TOURS, anneeDuTour, defis, direHeure, faireLePoint, type Correction, type Point } from '../moteur';
import type { Appareil, Choix, Etat } from '../moteur/types';
import { listeDefis } from './defis';
import { euros, eurosSignes, txt } from './format';
import { PICTO } from './maison';
import { pictos, type NomPicto } from './pictos';

const NOMS: Record<Appareil, { nom: string; picto: NomPicto }> = {
  machine: { nom: 'Ta machine', picto: 'machine' }, ballon: { nom: 'Ton chauffe-eau', picto: 'ballon' }, voiture: { nom: 'Ta voiture', picto: 'voiture' },
};
export interface OptionsPoint {
  etat: Etat;
  /** ce que les dernières années ont donné */
  intro: string | null;
  /** les réglages d'aujourd'hui et ceux de la saison d'après : ils changent quand on corrige */
  reglages(): { choix: Choix; prochain: Choix };
  corriger(c: Correction[]): void;
  investir(): void;
  fermer(): void;
}

function cap(p: Point): string {
  if (p.vert === 0) return p.fin >= 0 ? `Tu es <b class="oui">dans le vert</b>. À ce rythme, tu finis à ${eurosSignes(p.fin)}.` : `Tu es dans le vert, mais à ce rythme tu finis <b class="non">dans le rouge</b>, à ${eurosSignes(p.fin)}.`;
  if (p.vert !== null) return `À ce rythme, tu passes <b class="oui">dans le vert en année ${p.vert}</b>.`;
  return `À ce rythme, tu finis <b class="non">dans le rouge</b>, à ${eurosSignes(p.fin)}.`;
}
/** Vingt ans en une ligne : où l'on est, et où l'on passe dans le vert. */
function frise(etat: Etat, p: Point): string {
  const ici = (100 * etat.tour) / NB_TOURS;
  const vert = p.vert === null ? null : p.vert === 0 ? 0 : Math.max(ici + 1, (100 * (p.vert - 0.5)) / 20);
  return `<div class="po-frise" aria-hidden="true"><span class="po-rail">${vert === null ? '' : `<i style="left:${vert}%"></i>`}<u style="left:${ici}%"></u></span>
    <p><span>départ</span><span class="po-ici" style="left:${ici}%">aujourd'hui</span><span>20 ans</span></p></div>`;
}
/** Les corrections d'un même appareil, été et hiver, tiennent sur une ligne. */
function parAppareil(l: Correction[]): Correction[][] {
  const groupes = new Map<Appareil, Correction[]>();
  for (const c of l) groupes.set(c.appareil, [...(groupes.get(c.appareil) ?? []), c]);
  return [...groupes.values()];
}
function ligne(g: Correction[]): string {
  const { nom, picto } = NOMS[g[0]!.appareil];
  const total = g.reduce((s, c) => s + c.euros, 0);
  const saison = (c: Correction): string => (c.saison === 'ete' ? 'L\'été' : 'L\'hiver');
  const quoi = g.map((c) => `${saison(c)}, ${direHeure(c.a)} au lieu de ${direHeure(c.de)}.`).join(' ');
  const mieux = !g.some((c) => c.repos) ? '' : g[0]!.appareil === 'ballon' ? ' Fini les douches froides.' : ' La famille dort mieux.';
  // une douche chaude ou une vraie nuit peut coûter un peu plus : on le dit
  const effet = `${total >= 1 ? `<b class="oui">Environ ${euros(total)} de plus par an.</b>` : total <= -1 ? `<b class="non">Coûte environ ${euros(-total)} par an.</b>` : ''}${mieux}`;
  return `<li>${pictos[picto]}<div><b>${nom}</b><small>${txt(quoi)} ${effet}</small></div>
    <button type="button" data-corriger="${g[0]!.appareil}" aria-label="Corriger : ${nom.toLowerCase()}">Corriger</button></li>`;
}

export function creerPoint(hote: HTMLElement, o: OptionsPoint): void {
  const page = document.createElement('main');
  page.className = 'maison point';
  hote.replaceChildren(page);
  let p!: Point;
  let faites = 0;
  /** € par an regagnés depuis l'ouverture : la promesse change sous les yeux du joueur */
  let deplus = 0;

  function dessiner(): void {
    const { choix, prochain } = o.reglages();
    p = faireLePoint(o.etat, choix, prochain, deplus);
    const groupes = parAppareil(p.corrections).slice(0, 3);
    page.innerHTML = `
      <header class="ma-tete"><h1 tabindex="-1">Année ${anneeDuTour(o.etat.tour)} : le point</h1>${o.intro ? `<p>${txt(o.intro)}</p>` : ''}</header>
      <div class="po-cap"><p role="status">${cap(p)}</p>${frise(o.etat, p)}</div>
      <section><h2>Tes heures</h2>${groupes.length ? `<ul class="po-lignes">${groupes.map(ligne).join('')}</ul>`
        : `<p class="po-bien">${faites ? 'C\'est corrigé.' : o.etat.pilotage ? 'Le pilotage s\'en occupe.' : 'Rien à corriger.'} Tes appareils tournent au bon moment.</p>`}</section>
      <section><h2>Ta maison</h2><ul class="po-lignes">
        <li>${pictos[p.achat ? PICTO[p.achat.achat] : 'visite']}<div>${p.achat
          ? `<b>${txt(p.achat.titre)}</b><small>Pour ${euros(p.achat.cout)}, environ ${euros(p.achat.parAn)} de plus par an. <b class="oui">Remboursé en ${p.achat.ans}\u00a0an${p.achat.ans > 1 ? 's' : ''}.</b></small>`
          : p.tropDeDettes ? '<b>Pas d\'achat pour l\'instant</b><small>Tu as déjà beaucoup de dettes : rembourse d\'abord.</small>'
          : '<b>Aucun achat ne presse</b><small>Rien ne se rembourserait avant la fin.</small>'}${p.onduleurFragile ? '<small><b class="non">Ton onduleur est fragile.</b> Une visite d\'entretien le prolonge de 2\u00a0ans.</small>' : ''}</div>
          <button type="button" data-investir>Voir</button></li></ul></section>
      <section><h2>Tes défis</h2><div class="po-defis">${listeDefis(defis(o.etat), true)}</div></section>
      <footer class="ma-pied"><button type="button" class="plaque" data-fermer>Continuer</button></footer>`;
  }
  page.addEventListener('click', (ev) => {
    const b = (ev.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if ('fermer' in b.dataset) return o.fermer();
    if ('investir' in b.dataset) return o.investir();
    const a = b.dataset.corriger;
    if (!a) return;
    const l = p.corrections.filter((c) => c.appareil === a);
    o.corriger(l);
    deplus += l.reduce((s, c) => s + c.euros, 0);
    faites++;
    const haut = hote.scrollTop;
    dessiner();
    hote.scrollTop = haut;
    page.querySelector<HTMLElement>('[data-corriger], [data-fermer]')?.focus({ preventScroll: true });
  });
  dessiner();
  page.querySelector<HTMLElement>('h1')!.focus({ preventScroll: true });
}
