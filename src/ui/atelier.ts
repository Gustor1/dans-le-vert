// L'atelier : on compose une installation, et on voit tout de suite ce qu'elle coûte et ce qu'elle rapporte.
import './atelier.css';
import { ANS_ATELIER, BATTERIES, HAUSSES, LISTE_FOYERS, TOITS, prixMoyen, simulerProjet, type Projet, type ResultatAtelier } from '../moteur';
import type { FoyerId } from '../moteur/types';
import { DONNEES } from '../donnees';
import { creerScene } from '../scene';
import { sons } from '../son';
import { avis, constats, type Avis } from './constats';
import { portrait } from './famille';
import { euros, eurosSignes, kwh, txt } from './format';

const NOMS_TOITS: Record<string, [nom: string, detail: string]> = {
  aucun: ['Aucun', '0 €'],
  kit: ['1 panneau', 'kit à brancher'],
  kit2: ['2 panneaux', 'kit à brancher'],
  moyen: ['6 panneaux', '3 kWc posés'],
  grand: ['12 panneaux', '6 kWc posés'],
};
const AVIS: Record<Avis, string> = { rapide: 'Ça se rembourse', lent: 'Ça se rembourse lentement', jamais: 'Ça ne se rembourse pas', rien: 'Rien à rembourser' };
const NOM_BATTERIE = (b: number): string => (b ? `${b} kWh` : 'Aucune');
const choix = (nom: string, valeur: string, coche: boolean, corps: string): string =>
  `<label class="at-option"><input type="radio" name="${nom}" value="${valeur}" ${coche ? 'checked' : ''}/><span>${corps}</span></label>`;

const nomProjet = (p: Projet): string =>
  `${NOMS_TOITS[p.toit.id]![0]}${p.batterie ? `, batterie ${p.batterie} kWh` : ''}${p.habitudes === 'avant' ? ', la nuit' : ''}`;
const dureeEnMots = (r: ResultatAtelier): string => (r.rembourse === null ? 'jamais' : `${r.rembourse} an${r.rembourse > 1 ? 's' : ''}`);

export function creerAtelier(hote: HTMLElement, fermer: () => void, versInstallation: () => void, foyer: FoyerId = 'martin'): void {
  let p: Projet = { foyer, toit: TOITS[3]!, batterie: 0, habitudes: 'soleil', voiture: false, hausse: DONNEES.haussePrix.valeur };
  let r = simulerProjet(p);
  let garde: { nom: string; r: ResultatAtelier } | null = null;

  const page = document.createElement('div');
  page.className = 'atelier';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-labelledby', 'at-titre');
  page.innerHTML = `
  <header class="at-tete"><h1 id="at-titre" tabindex="-1">Teste un investissement</h1><p>Change un réglage : tout se recalcule.</p></header>
  <div class="at-grille">
    <div class="at-colonne">
      <section class="at-vitrine" aria-label="Le résultat">
        <div class="at-scene" aria-hidden="true"></div>
        <div class="at-tableau" aria-live="polite"></div>
      </section>
      <section class="at-constats" aria-label="Pourquoi"></section>
      <section class="at-bloc at-courbe"><h2>Ton compte sur ${ANS_ATELIER} ans</h2><p class="at-lecture"></p><div class="at-trace" tabindex="0" role="slider" aria-label="Lire le compte à une année" aria-valuemin="0" aria-valuemax="${ANS_ATELIER}"></div>
        <p class="at-garde"></p><details class="at-table"><summary>Lire les chiffres en tableau</summary><div></div></details></section>
    </div>
    <div class="at-colonne">
      <form class="at-choix" aria-label="Tes réglages">
        <fieldset><legend>Les panneaux</legend><div class="at-options at-toits">${TOITS.map((t) => choix('toit', t.id, t === p.toit, `<b>${NOMS_TOITS[t.id]![0]}</b><small>${txt(NOMS_TOITS[t.id]![1])}</small>`)).join('')}</div></fieldset>
        <fieldset><legend>La batterie</legend><div class="at-options">${BATTERIES.map((b) => choix('batterie', String(b), b === p.batterie, `<b>${NOM_BATTERIE(b)}</b><small>${euros(b * DONNEES.coutBatterie.valeur)}</small>`)).join('')}</div></fieldset>
        <fieldset><legend>Machine et chauffe-eau tournent</legend><div class="at-options">${choix('habitudes', 'avant', false, '<b>La nuit</b><small>comme avant</small>')}${choix('habitudes', 'soleil', true, '<b>Au bon moment</b><small>surtout au soleil</small>')}</div></fieldset>
        <fieldset class="at-devis"><legend>Le prix payé</legend><input type="range" name="prix" aria-label="Le prix payé" /><p><b></b><span></span></p></fieldset>
        <details class="at-plus"><summary>Changer la famille, la voiture ou le prix du courant</summary>
          <fieldset><legend>La famille</legend><div class="at-options at-gens">${LISTE_FOYERS.map((f) => choix('foyer', f.id, f.id === p.foyer, `${portrait(f.id)}<small>${txt(f.nom)}</small>`)).join('')}</div></fieldset>
          <fieldset><legend>Une voiture électrique</legend><div class="at-options">${choix('voiture', 'non', true, '<b>Non</b>')}${choix('voiture', 'oui', false, '<b>Oui</b>')}</div></fieldset>
          <fieldset><legend>Le prix du courant augmente de</legend><div class="at-options">${HAUSSES.map((h) => choix('hausse', String(h), h === p.hausse, `<b>${txt(`${String(+(h * 100).toFixed(1)).replace('.', ',')} %`)}</b><small>${h === 0 ? 'il reste stable' : h === p.hausse ? 'par an, comme le jeu' : 'par an, comme depuis 2016'}</small>`)).join('')}</div></fieldset>
        </details>
      </form>
      <section class="at-bloc at-matrice"><h2>Tout comparer d'un coup d'œil</h2><p>Années pour se rembourser, au prix moyen. Touche une case pour la voir.</p><div></div></section>
      <section class="at-bloc at-soleil"><h2>Où va ton soleil, la première année</h2><div></div></section>
      <section class="at-bloc at-limites"><h2>Ce que ce calcul oublie</h2>
        <p>L'assurance (0 à 50 € par an), les aides, les intérêts d'un crédit, l'ombre et l'orientation de ton toit. Le soleil est celui de Strasbourg. L'onduleur est changé une fois, à ${DONNEES.vieOnduleurMoyenne.valeur} ans. La batterie s'arrête à ${DONNEES.vieBatterie.valeur} ans et n'est pas remplacée.</p>
        <p><strong>Ce n'est pas un conseil financier.</strong> Avant d'acheter, demande plusieurs devis.</p>
        <button type="button" class="lien" data-vers>Comprendre l'installation, pièce par pièce</button></section>
    </div>
  </div>
  <div class="at-barre"><button type="button" class="plaque plaque-seconde" data-garder>Garder pour comparer</button><button type="button" class="plaque" data-fermer>Fermer</button></div>`;
  const $ = <T extends Element = HTMLElement>(s: string): T => page.querySelector<T>(s)!;
  hote.append(page);
  const scene = creerScene($('.at-scene'));
  scene.reglerMatin('ete', 'soleil');
  const devis = $<HTMLInputElement>('[name=prix]');
  const trace = $('.at-trace');
  let annee: number | null = null;
  let X = (n: number): number => n, Y = (v: number): number => v;

  function calculer(anime = true): void {
    r = simulerProjet(p);
    scene.reglerMaison({ panneaux: p.toit.panneaux, batterie: p.batterie, pilotage: false, voiture: p.voiture }, anime);
    const a = avis(p, r);
    const gain = Math.round(r.parAn);
    $('.at-tableau').innerHTML = `
      <p class="at-avis" data-avis="${a}">${AVIS[a]}</p>
      <dl><div><dt>Tu paies</dt><dd>${euros(r.investi)}</dd></div>
      <div><dt>Tu gagnes par an</dt><dd>${gain === 0 ? euros(0) : eurosSignes(gain)}</dd></div>
      <div><dt>Remboursé</dt><dd>${a === 'rien' ? '-' : a === 'jamais' ? `pas en ${ANS_ATELIER} ans` : `en ${dureeEnMots(r)}`}</dd></div></dl>`;
    $('.at-constats').innerHTML = constats(p, r).map((c) => `<p>${txt(c)}</p>`).join('');
    // le prix
    const moyen = prixMoyen(p);
    const cadre = $<HTMLFieldSetElement>('.at-devis');
    cadre.disabled = moyen === 0;
    devis.min = String(Math.round(moyen * 0.5)); devis.max = String(Math.round(moyen * 1.5)); devis.step = moyen > 1000 ? '50' : '10';
    devis.value = String(p.prixPaye ?? moyen);
    devis.setAttribute('aria-valuetext', euros(r.investi));
    $('.at-devis b').textContent = euros(r.investi);
    $('.at-devis span').textContent = moyen === 0 ? 'rien à payer' : r.investi === moyen ? 'le prix moyen' : `prix moyen : ${euros(moyen)}`;
    dessiner();
    // le soleil
    const e = r.energie, direct = e.solaireUtilisee + e.pertes - e.stockee;
    const parts: [string, string, number][] = [['direct', 'utilisé tout de suite', direct], ['batterie', 'gardé dans la batterie', e.stockee], ['reseau', p.toit.kit ? 'donné au réseau' : `vendu à ${(DONNEES.prixVente.valeur * 100).toLocaleString('fr-FR')} centime le kWh`, e.vendue]];
    $('.at-soleil div').innerHTML = e.produite < 1 ? '<p>Pas de panneau, pas de soleil à partager.</p>' : `
      <div class="at-barres" aria-hidden="true">${parts.filter((x) => x[2] > 0.5).map(([c, , v]) => `<i data-part="${c}" style="flex:${v / e.produite}"></i>`).join('')}</div>
      <ul>${parts.filter((x) => x[2] > 0.5).map(([c, nom, v]) => `<li><i data-part="${c}"></i><b>${Math.round((100 * v) / e.produite)}&nbsp;%</b> ${nom}</li>`).join('')}</ul>
      <p>${kwh(e.produite)}&nbsp;kWh produits dans l'année, dont ${kwh(e.ete.produite)} d'avril à octobre. La maison en consomme ${kwh(e.consommee)}.</p>`;
    matrice();
  }

  function matrice(): void {
    const lignes = TOITS.slice(1).map((toit) => `<tr><th scope="row">${NOMS_TOITS[toit.id]![0]}</th>${BATTERIES.map((batterie) => {
      const q: Projet = { ...p, toit, batterie, prixPaye: undefined };
      const s = simulerProjet(q);
      const ici = toit === p.toit && batterie === p.batterie;
      return `<td><button type="button" data-toit="${toit.id}" data-batterie="${batterie}" data-avis="${avis(q, s)}" ${ici ? 'aria-current="true"' : ''}><b>${dureeEnMots(s)}</b><small>${euros(s.investi)}</small></button></td>`;
    }).join('')}</tr>`).join('');
    $('.at-matrice div').innerHTML = `<table><thead><tr><td></td>${BATTERIES.map((b) => `<th scope="col">${b ? `Batterie ${b}&nbsp;kWh` : 'Sans batterie'}</th>`).join('')}</tr></thead><tbody>${lignes}</tbody></table>`;
  }

  function lire(an: number | null): void {
    annee = an;
    const i = an ?? 20;
    const texte = `${i === 0 ? 'Le jour de l\'achat' : `Après ${i} an${i > 1 ? 's' : ''}`} : ${eurosSignes(r.comptes[i]!)}${garde ? `, contre ${eurosSignes(garde.r.comptes[i]!)}` : ''}`;
    $('.at-lecture').textContent = texte;
    trace.setAttribute('aria-valuenow', String(i));
    trace.setAttribute('aria-valuetext', texte);
    const c = trace.querySelector('.at-curseur');
    if (c) c.innerHTML = `<path d="M${X(i)} 8V208"/>${garde ? `<circle cx="${X(i)}" cy="${Y(garde.r.comptes[i]!)}" r="4.5" class="at-pt-garde"/>` : ''}<circle cx="${X(i)}" cy="${Y(r.comptes[i]!)}" r="6"/>`;
  }
  function dessiner(): void {
    const L = Math.max(280, trace.clientWidth || 360), G = 62, D = L - 10, H = 8, B = 208;
    const toutes = [...r.comptes, ...(garde?.r.comptes ?? []), 0];
    const bas = Math.min(...toutes), haut = Math.max(...toutes), marge = Math.max(150, (haut - bas) * 0.08);
    const y0 = bas - marge, y1 = haut + marge;
    X = (n) => G + (n / ANS_ATELIER) * (D - G);
    Y = (v) => B - ((v - y0) / (y1 - y0)) * (B - H);
    const zero = Y(0);
    const pas = [100, 200, 500, 1000, 2000, 5000, 10000].find((s) => (y1 - y0) / s <= 5) ?? 20000;
    let grille = '';
    for (let v = Math.ceil(y0 / pas) * pas; v <= y1; v += pas) if (v !== 0) grille += `<path class="at-grille-ligne" d="M${G} ${Y(v)}H${D}"/>${Math.abs(Y(v) - zero) > 13 ? `<text x="${G - 6}" y="${Y(v) + 4}" text-anchor="end">${eurosSignes(v).slice(0, -2)}</text>` : ''}`;
    const chemin = (v: number[]): string => v.map((c, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(c).toFixed(1)}`).join('');
    const fin = r.comptes[ANS_ATELIER]!, finG = garde?.r.comptes[ANS_ATELIER];
    // les noms au bout des lignes, écartés s'ils se touchent
    let yt = Y(fin) - 10, yg = finG === undefined ? 0 : Y(finG) - 10;
    if (finG !== undefined && Math.abs(yt - yg) < 17) { if (yt <= yg) yg = yt + 34; else yt = yg + 34; }
    const borne = (y: number): number => Math.min(B - 4, Math.max(H + 12, y));
    trace.innerHTML = `<svg width="${L}" height="232" viewBox="0 0 ${L} 232" aria-hidden="true">
      <defs><pattern id="at-hachures" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#F8D3B8"/><path d="M0 0V8" stroke="#D2502B" stroke-width="2.4" opacity=".42"/></pattern>
      <clipPath id="at-haut"><rect width="${L}" height="${zero}"/></clipPath><clipPath id="at-bas"><rect y="${zero}" width="${L}" height="232"/></clipPath></defs>
      <rect x="${G}" y="${H}" width="${D - G}" height="${zero - H}" fill="#CFE2C0"/><rect x="${G}" y="${zero}" width="${D - G}" height="${B - zero}" fill="url(#at-hachures)"/>
      ${grille}<path class="at-zero" d="M${G - 4} ${zero}H${D}"/><text x="${G - 8}" y="${zero + 5}" text-anchor="end" class="at-fort">0&nbsp;€</text>
      ${[0, 10, 20, 30].map((n) => `<text x="${X(n)}" y="226" text-anchor="${n === 30 ? 'end' : 'middle'}">${n ? `${n} ans` : 'achat'}</text>`).join('')}
      ${garde ? `<path class="at-fond" d="${chemin(garde.r.comptes)}"/><path class="at-ligne-garde" d="${chemin(garde.r.comptes)}"/>` : ''}
      <path class="at-fond at-fond-toi" d="${chemin(r.comptes)}"/><path class="at-ligne at-vert" clip-path="url(#at-haut)" d="${chemin(r.comptes)}"/><path class="at-ligne at-rouge" clip-path="url(#at-bas)" d="${chemin(r.comptes)}"/>
      ${garde ? `<text x="${D - 4}" y="${borne(yt)}" text-anchor="end" class="at-nom">ce projet</text><text x="${D - 4}" y="${borne(yg)}" text-anchor="end" class="at-nom at-nom-garde">gardé</text>` : ''}
      <g class="at-curseur"></g></svg>`;
    $('.at-garde').innerHTML = garde ? `<svg viewBox="0 0 26 8" aria-hidden="true"><path class="at-ligne-garde" d="M1 4h24"/></svg> Gardé : ${txt(garde.nom)} <button type="button" class="lien" data-oublier>Retirer</button>` : '';
    $('.at-table div').innerHTML = `<table><thead><tr><th scope="col">Année</th><th scope="col">Ce projet</th>${garde ? '<th scope="col">Gardé</th>' : ''}</tr></thead><tbody>${[0, 1, 5, 10, 15, 20, 25, 30].map((n) => `<tr><th scope="row">${n || 'achat'}</th><td>${eurosSignes(r.comptes[n]!)}</td>${garde ? `<td>${eurosSignes(garde.r.comptes[n]!)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
    lire(annee);
  }

  const coche = (nom: string, v: string): void => { $<HTMLInputElement>(`[name=${nom}][value="${v}"]`).checked = true; };
  page.addEventListener('submit', (e) => e.preventDefault());
  page.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    const v = i.value;
    if (i.name === 'toit') p = { ...p, toit: TOITS.find((t) => t.id === v)!, prixPaye: undefined };
    else if (i.name === 'batterie') p = { ...p, batterie: Number(v), prixPaye: undefined };
    else if (i.name === 'habitudes') p = { ...p, habitudes: v as Projet['habitudes'] };
    else if (i.name === 'foyer') p = { ...p, foyer: v as FoyerId };
    else if (i.name === 'voiture') p = { ...p, voiture: v === 'oui' };
    else if (i.name === 'hausse') p = { ...p, hausse: Number(v) };
    else if (i.name === 'prix') p = { ...p, prixPaye: Math.abs(Number(v) - prixMoyen(p)) < Number(i.step) ? undefined : Number(v) };
    else return;
    if (i.name !== 'prix') sons.jouer('clic');
    calculer();
  });
  page.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.toit) {
      p = { ...p, toit: TOITS.find((t) => t.id === b.dataset.toit)!, batterie: Number(b.dataset.batterie), prixPaye: undefined };
      coche('toit', p.toit.id); coche('batterie', String(p.batterie));
      calculer();
      $<HTMLElement>(`[data-toit="${p.toit.id}"][data-batterie="${p.batterie}"]`).focus({ preventScroll: true });
    } else if ('garder' in b.dataset) {
      garde = { nom: nomProjet(p), r };
      dessiner();
      b.textContent = 'Gardé !';
      setTimeout(() => { b.textContent = 'Garder pour comparer'; }, 1400);
    } else if ('oublier' in b.dataset) { garde = null; dessiner(); trace.focus({ preventScroll: true }); }
    else if ('vers' in b.dataset) { quitter(); versInstallation(); }
    else if ('fermer' in b.dataset) quitter();
  });
  const pointer = (e: PointerEvent): void => {
    const x = e.clientX - trace.getBoundingClientRect().left;
    lire(Math.min(ANS_ATELIER, Math.max(0, Math.round(((x - X(0)) / (X(ANS_ATELIER) - X(0))) * ANS_ATELIER))));
  };
  trace.addEventListener('pointerdown', pointer);
  trace.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pointer(e); });
  trace.addEventListener('keydown', (e) => {
    const d = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 } as Record<string, number>)[e.key];
    if (!d) return;
    e.preventDefault();
    lire(Math.min(ANS_ATELIER, Math.max(0, (annee ?? 20) + d)));
  });
  const touche = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); quitter(); } };
  document.addEventListener('keydown', touche);
  let largeur = 0;
  const suivi = new ResizeObserver(() => {
    if (trace.clientWidth === largeur) return;
    largeur = trace.clientWidth;
    requestAnimationFrame(() => { if (page.isConnected) dessiner(); });
  });
  function quitter(): void {
    suivi.disconnect();
    document.removeEventListener('keydown', touche);
    scene.detruire();
    page.remove();
    fermer();
  }
  calculer(false);
  suivi.observe($('.at-courbe'));
  $('#at-titre').focus({ preventScroll: true });
}
