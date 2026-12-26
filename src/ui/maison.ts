// « Ma maison » : l'état du matériel, et tout ce qu'on peut acheter, remplacer ou entretenir. Aucun calcul d'énergie ici.
import './maison.css';
import { ACHATS, NB_TOURS, accepter, aVecu, offres, preparer, rendementToit, rentabilite, type Rentabilite } from '../moteur';
import type { Achat, Choix, Etat, OffreAchat } from '../moteur/types';
import { euros, eurosSignes, txt } from './format';
import { pictos, type NomPicto } from './pictos';

export const PICTO: Record<Achat, NomPicto> = {
  kit: 'panneau', panneau: 'panneau', batterie: 'batterie', thermo: 'ballon', pilotage: 'pilotage', visite: 'visite', onduleur: 'onduleur',
  'batterie-neuve': 'stockee', 'panneaux-neufs': 'panneau',
};
const RAYONS: { titre: string; achats: Achat[] }[] = [
  { titre: 'Produire', achats: ['kit', 'panneau'] },
  { titre: 'Stocker', achats: ['batterie'] },
  { titre: 'Consommer mieux', achats: ['thermo', 'pilotage'] },
  { titre: 'Entretenir et remplacer', achats: ['visite', 'onduleur', 'batterie-neuve', 'panneaux-neufs'] },
];
/** Ceux qu'on peut prendre plusieurs fois d'un coup. */
const PLUSIEURS: readonly Achat[] = ['panneau', 'batterie'];
/** Ceux qui ne rapportent rien par eux-mêmes : on dit à quoi ils servent. */
const SANS_RETOUR: readonly Achat[] = ['visite', 'onduleur'];

const ans = (n: number): string => `${n}\u00a0an${n > 1 ? 's' : ''}`;
/** « Rapporte 101 € par an, remboursé en 3 ans ». C'est la question que tout le monde se pose. */
function retour(r: Rentabilite, etat: Etat): string {
  const reste = Math.ceil((NB_TOURS - etat.tour) / 2);
  if (r.parAn < 1) return '<b class="non">Ne te rapporterait rien</b> pour l\'instant.';
  const an = `Rapporte ${euros(r.parAn)} par an.`;
  if (r.ans === null) return `${an} <b class="non">Jamais remboursé.</b>`;
  return r.ans > reste ? `${an} <b class="non">Remboursé en ${ans(r.ans)}, il t'en reste ${reste}.</b>` : `${an} <b class="oui">Remboursé en ${ans(r.ans)}.</b>`;
}

/** Quatre jauges : ce que tu as, et dans quel état. */
function inventaire(e: Etat): string {
  const age = Math.floor((e.tour - e.onduleurPose) / 2);
  const sante = Math.round(rendementToit(e) * 100);
  const batterie = e.batterieNeuve > 0 ? Math.round((100 * e.batterie) / e.batterieNeuve) : 0;
  const case_ = (nom: string, valeur: string, suite: string, jauge: number): string => `
    <div><dt>${nom}</dt><dd><b>${valeur}</b><small>${suite}</small></dd>
      <dd class="ma-jauge" aria-hidden="true"><i class="${jauge < 0.35 ? 'ma-bas' : ''}" style="width:${Math.round(100 * Math.max(0.04, Math.min(1, jauge)))}%"></i></dd></div>`;
  return `<dl class="ma-etat">
    ${case_('Panneaux', String(e.panneaux), e.panneaux ? `à ${sante}\u00a0%${e.interne.ombre ? ', ombre' : ''}` : 'aucun', e.panneaux ? sante / 100 : 0)}
    ${case_('Batterie', `${String(e.batterieNeuve).replace('.', ',')}\u00a0kWh`, `à ${batterie}\u00a0%`, batterie / 100)}
    ${case_('Onduleur', age < 1 ? 'neuf' : ans(age), age >= 10 ? 'fragile' : 'en forme', 1 - age / 14)}
    ${case_('Eau chaude', aVecu(e.foyer, 'thermo') ? 'sobre' : 'classique', aVecu(e.foyer, 'thermo') ? '3 fois moins' : 'gourmand', aVecu(e.foyer, 'thermo') ? 1 : 0.4)}
  </dl>`;
}

export interface OptionsMaison {
  etat: Etat;
  choix: Choix;
  intro: string;
  /** à chaque ajout ou retrait */
  changer(achats: Achat[]): void;
  fermer(): void;
}

export function creerMaison(hote: HTMLElement, o: OptionsMaison): void {
  let achats = [...o.choix.achats];
  const page = document.createElement('main');
  page.className = 'maison';
  hote.replaceChildren(page);
  const memoire = new Map<string, Rentabilite>();

  function ligne(offre: OffreAchat, vu: Etat): string {
    const { achat } = offre;
    const n = achats.filter((a) => a === achat).length;
    const cout = n && !PLUSIEURS.includes(achat) ? prix(achat) : offre.cout;
    const cle = `${achat}|${achats.join()}`;
    const rend = (): Rentabilite => { let r = memoire.get(cle); if (!r) memoire.set(cle, r = rentabilite(vu, o.choix, achat)); return r; };
    /** Le même achat avec l'eau chauffée au soleil : c'est souvent l'heure, pas le panneau, qui fait la différence. */
    const auSoleil = (): string => {
      if (achat !== 'kit' && achat !== 'panneau' || vu.pilotage) return '';
      const essai = { ...o.choix, appareils: accepter(vu, { ...o.choix.appareils, ballon: 13 }) };
      const a = rend(), b = rentabilite(vu, essai, achat);
      return b.parAn > a.parAn * 1.25 && b.parAn > a.parAn + 15 ? ` Avec l'eau chauffée à 13\u00a0h : ${euros(b.parAn)}.` : '';
    };
    const aide = n && !PLUSIEURS.includes(achat) ? 'Dans tes achats de la saison.'
      : !offre.possible ? txt(offre.raison ?? '')
      : SANS_RETOUR.includes(achat) ? txt(offre.detail)
      : `${achat === 'batterie-neuve' || achat === 'panneaux-neufs' ? `${txt(offre.detail)} ` : ''}${achat === 'pilotage' && rend().parAn < 1 ? 'Rien à gagner si tu règles bien tes heures. Utile quand la famille change et que tu n\'y touches plus.' : retour(rend(), vu) + auSoleil()}`;
    const bouton = (sens: 1 | -1, mot: string, nom: string, actif: boolean): string =>
      `<button type="button" data-achat="${achat}" data-sens="${sens}" aria-label="${txt(nom)}" ${actif ? '' : 'disabled'}>${mot}</button>`;
    const commande = PLUSIEURS.includes(achat)
      ? `<span class="ma-pas">${bouton(-1, '−', `Enlever : ${offre.titre}`, n > 0)}<b>${n}</b>${bouton(1, '+', `Ajouter : ${offre.titre}`, offre.possible)}</span>`
      : `<span class="ma-pas">${n ? bouton(-1, 'Enlever', `Enlever : ${offre.titre}`, true) : bouton(1, 'Ajouter', `Ajouter : ${offre.titre}`, offre.possible)}</span>`;
    return `<li class="${n ? 'ma-pris' : ''}${!n && !offre.possible ? ' ma-non' : ''}">${pictos[PICTO[achat]]}
      <div><b>${txt(offre.titre)}</b><small>${aide}</small></div>
      <div class="ma-prix"><b>${euros(cout)}</b>${commande}</div></li>`;
  }
  /** Prix payé pour un achat déjà dans la liste. */
  function prix(achat: Achat): number {
    const i = achats.indexOf(achat);
    const avant = preparer(o.etat, { ...o.choix, achats: achats.slice(0, i) }).etat;
    return offres(avant).find((x) => x.achat === achat)!.cout;
  }

  function dessiner(): void {
    const rien = preparer(o.etat, { ...o.choix, achats: [] }).etat;
    const vu = preparer(o.etat, { ...o.choix, achats }).etat;
    const liste = offres(vu);
    const total = rien.compte - vu.compte;
    page.innerHTML = `
      <header class="ma-tete"><h1 tabindex="-1">Ma maison</h1><p>${txt(o.intro)}</p></header>
      ${inventaire(vu)}
      ${RAYONS.map((r) => `<section><h2>${r.titre}</h2><ul>${r.achats.map((a) => ligne(liste.find((x) => x.achat === a)!, vu)).join('')}</ul></section>`).join('')}
      <footer class="ma-pied"><p role="status">${achats.length
        ? `<b>${eurosSignes(-total)}</b> <span>Ton compte passe à ${eurosSignes(vu.compte)}</span>`
        : `<span>Ton compte : ${eurosSignes(vu.compte)}. La banque prête jusqu'à ${eurosSignes(-6000)}.</span>`}</p>
        <button type="button" class="plaque" data-fermer>${achats.length ? 'C\'est décidé' : 'Rien cette fois'}</button></footer>`;
  }

  page.addEventListener('click', (ev) => {
    const b = (ev.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if ('fermer' in b.dataset) return o.fermer();
    const achat = b.dataset.achat as Achat;
    if (!ACHATS.includes(achat)) return;
    if (b.dataset.sens === '1') achats.push(achat);
    else achats = achats.filter((_, i) => i !== achats.lastIndexOf(achat));
    o.changer([...achats]);
    const haut = hote.scrollTop;
    dessiner();
    hote.scrollTop = haut;
    const memes = [...page.querySelectorAll<HTMLButtonElement>(`[data-achat="${achat}"]`)].filter((x) => !x.disabled);
    (memes.find((x) => x.dataset.sens === b.dataset.sens) ?? memes[0])?.focus({ preventScroll: true });
  });
  dessiner();
  page.querySelector<HTMLElement>('h1')!.focus({ preventScroll: true });
}
