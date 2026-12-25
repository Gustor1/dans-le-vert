// « Comprendre l'installation » : une maison coupée en deux, sept pièces à toucher, puis les étapes d'un vrai projet.
import './atelier.css';
import { DONNEES } from '../donnees';
import { euros, txt } from './format';

const centimes = (v: number): string => `${(v * 100).toFixed(1).replace('.', ',').replace(',0', '')} centime${v * 100 >= 2 ? 's' : ''}`;
const D = DONNEES;

interface Piece { id: string; nom: string; x: number; y: number; role: string; prix: string; vie: string; savoir: string }
const PIECES: Piece[] = [
  { id: 'panneaux', nom: 'Les panneaux', x: 116, y: 84, role: 'Ils changent la lumière en courant. Même sans grand soleil, mais beaucoup moins.',
    prix: `${euros(D.coutKit.valeur / 2)} le petit, ${euros(D.coutPose3.valeur)} les 6 posés`, vie: `environ ${D.viePanneaux.valeur} ans`,
    savoir: `1 kWc de panneaux donne environ ${euros(D.productionAnnuelle.valeur).replace('€', 'kWh')} par an à Strasbourg, dont les trois quarts d'avril à octobre.` },
  { id: 'onduleur', nom: 'L\'onduleur', x: 196, y: 118, role: 'Les panneaux ne font pas le même courant que tes prises. L\'onduleur le convertit.',
    prix: `environ ${euros(3 * D.coutOnduleur.valeur)} pour 3 kW`, vie: `${D.vieOnduleurMoyenne.valeur} ans en moyenne`,
    savoir: 'C\'est la dépense qu\'on oublie : il s\'use avant les panneaux, donc il faut le changer une fois.' },
  { id: 'tableau', nom: 'Le tableau électrique', x: 196, y: 186, role: 'Il partage le courant dans la maison. Le soleil sert d\'abord chez toi, le reste continue plus loin.',
    prix: 'déjà chez toi', vie: 'il reste en place', savoir: 'Les panneaux se branchent ici. Tu n\'as rien à choisir : le soleil est utilisé en premier, tout seul.' },
  { id: 'appareils', nom: 'Les appareils', x: 104, y: 232, role: 'La machine, le chauffe-eau et la voiture peuvent attendre le soleil. La lumière du soir, non.',
    prix: '0 €, juste une habitude', vie: 'chaque jour', savoir: `Un kWh de soleil utilisé chez toi t'évite d'en acheter un à ${centimes(D.prixPlein.valeur)}.` },
  { id: 'batterie', nom: 'La batterie', x: 262, y: 232, role: 'Elle garde le soleil de midi pour le soir. Elle est facultative.',
    prix: `environ ${euros(D.coutBatterie.valeur)} par kWh`, vie: `environ ${D.vieBatterie.valeur} ans`,
    savoir: 'L\'hiver, elle reste presque vide. Et elle ne garde jamais l\'été pour l\'hiver.' },
  { id: 'compteur', nom: 'Le compteur', x: 318, y: 186, role: 'Il compte ce que tu achètes et ce que tu envoies au réseau.',
    prix: 'déjà chez toi', vie: 'il reste en place', savoir: 'Pas besoin d\'un deuxième compteur pour vendre ton surplus.' },
  { id: 'reseau', nom: 'Le réseau', x: 366, y: 116, role: 'Il complète quand le soleil ne suffit pas, et il prend ce qui déborde.',
    prix: `tu achètes à ${centimes(D.prixPlein.valeur)}`, vie: `tu vends à ${centimes(D.prixVente.valeur)}`,
    savoir: `Vendre rapporte ${Math.round(D.prixPlein.valeur / D.prixVente.valeur)} fois moins que ce que coûte un kWh acheté. Mieux vaut utiliser son soleil.` },
];
const FILS: Record<string, string> = {
  toit: 'M116 98L196 118', descente: 'M196 118V186', appareils: 'M196 186H150V232H104', batterie: 'M196 186H234V232H262', sortie: 'M196 186H318', ligne: 'M318 186C336 160 346 130 366 116',
};
type Teinte = 'soleil' | 'stock' | 'reseau';
const COULEUR: Record<Teinte, string> = { soleil: '#F4B32C', stock: '#57B877', reseau: '#9CCFD0' };
interface Moment { id: string; nom: string; detail: string; ciel: string; dit: string; flux: [fil: string, sens: 1 | -1, teinte: Teinte][] }
const MOMENTS: Moment[] = [
  { id: 'midi', nom: 'Midi', detail: 'en été', ciel: '#9CCFD0', dit: 'Le soleil nourrit la maison, puis remplit la batterie. Ce qui déborde part au réseau.',
    flux: [['toit', 1, 'soleil'], ['descente', 1, 'soleil'], ['appareils', 1, 'soleil'], ['batterie', 1, 'soleil'], ['sortie', 1, 'soleil'], ['ligne', 1, 'soleil']] },
  { id: 'soir', nom: 'Le soir', detail: 'en été', ciel: '#26355C', dit: 'Plus de soleil. La batterie rend ce qu\'elle a gardé. Quand elle est vide, tu achètes le reste.',
    flux: [['batterie', -1, 'stock'], ['appareils', 1, 'stock'], ['sortie', -1, 'reseau'], ['ligne', -1, 'reseau']] },
  { id: 'hiver', nom: 'Midi', detail: 'en hiver', ciel: '#BFCBD0', dit: 'Peu de soleil : la maison l\'utilise tout de suite et achète presque tout le reste. La batterie attend, vide.',
    flux: [['toit', 1, 'soleil'], ['descente', 1, 'soleil'], ['appareils', 1, 'reseau'], ['sortie', -1, 'reseau'], ['ligne', -1, 'reseau']] },
];

const SP = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F31487';
const AUTO = 'https://www.photovoltaique.info/fr/preparer-un-projet/quelles-demarches-realiser/choisir-son-installateur/auto-installation/';
const ETAPES: [titre: string, texte: string][] = [
  ['Regarde ta consommation', 'Surtout en journée : c\'est elle qui utilise le soleil. Un conseiller France Rénov\' t\'aide gratuitement au 0 808 800 700, pour le prix d\'un appel.'],
  ['Compare plusieurs devis', 'Prends un professionnel qualifié, si possible reconnu RGE. Compare les prix pour la même puissance, en kWc.'],
  ['Préviens la mairie', 'Des panneaux sur le toit demandent une déclaration préalable de travaux. La mairie peut imposer un aspect ou une couleur.'],
  ['Fais poser', `Compte ${euros(6000)} à ${euros(8000)} pour 3 kWc, pose et démarches comprises, sans batterie. Avec une batterie dans le devis, la TVA est de 20 % sur tout.`],
  ['Raccorde au réseau', 'La demande se fait en ligne chez Enedis, par toi ou par l\'installateur. Même sans rien vendre, il faut signer une convention.'],
  ['Assure l\'installation', 'La responsabilité civile est obligatoire. Pour un particulier, le surcoût va de 0 à 50 € par an.'],
  ['Vends le surplus, si tu veux', 'Le contrat dure 20 ans, à un tarif fixé par l\'État. Il est réservé aux poses faites par un professionnel, pas aux kits.'],
  ['Surveille', 'Regarde ta production une fois par mois. Une baisse soudaine annonce souvent une panne.'],
];

function maison(m: Moment): string {
  const nuit = m.id === 'soir', hiver = m.id === 'hiver', E = '#2A2A3C';
  const mur = nuit ? '#E9D9B0' : '#FFF4DC';
  return `<svg viewBox="0 0 400 300" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <rect width="400" height="300" fill="${m.ciel}"/>
    ${nuit ? `<path d="M52 24a17 17 0 1 0 17 25 15 15 0 0 1-17-25z" fill="#FFF4DC"/><path d="M110 22v.1M250 30v.1M300 60v.1M20 90v.1M340 26v.1" stroke="#FFF4DC" stroke-width="3.5"/>`
      : `<circle cx="${hiver ? 44 : 46}" cy="${hiver ? 62 : 40}" r="${hiver ? 15 : 22}" fill="${hiver ? '#F6D58A' : '#F4B32C'}" stroke="${E}" stroke-width="2.5"/>`}
    ${hiver ? '<path d="M22 80a13 13 0 0 1 2-26 18 18 0 0 1 34-3 14 14 0 0 1 4 29z" fill="#EEF1EE" stroke="#2A2A3C" stroke-width="2.5"/>' : ''}
    <path d="M0 262H400V300H0Z" fill="${hiver ? '#F2F4F0' : nuit ? '#1E5A44' : '#7FB069'}" stroke="${E}" stroke-width="3"/>
    <path d="M58 140H300V264H58Z" fill="${mur}" stroke="${E}" stroke-width="3"/>
    <path d="M58 140L179 52L300 140Z" fill="${nuit ? '#D9C08E' : '#F7E3B8'}"/>
    <path d="M58 200H300M232 200V264" stroke="${E}" stroke-width="2.5"/>
    <path d="M40 153L179 52L318 153" fill="none" stroke="${E}" stroke-width="15"/><path d="M40 153L179 52L318 153" fill="none" stroke="#D2502B" stroke-width="9.5"/>
    <g transform="rotate(-36 116 90)"><rect x="70" y="76" width="92" height="13" rx="2" fill="#26355C" stroke="${E}" stroke-width="2.5"/><path d="M93 77v11M116 77v11M139 77v11" stroke="#9CCFD0" stroke-width="2"/></g>
    <rect x="175" y="99" width="42" height="36" rx="4" fill="#FFFBEF" stroke="${E}" stroke-width="2.5"/><path d="M181 129h30" stroke="${E}" stroke-width="2"/>
    <rect x="177" y="164" width="38" height="44" rx="3" fill="#FFFBEF" stroke="${E}" stroke-width="2.5"/>
    <rect x="70" y="213" width="38" height="48" rx="4" fill="#FFFBEF" stroke="${E}" stroke-width="2.5"/><circle cx="89" cy="241" r="12" fill="#9CCFD0" stroke="${E}" stroke-width="2.5"/>
    <rect x="124" y="206" width="26" height="54" rx="12" fill="#F0A58A" stroke="${E}" stroke-width="2.5"/>
    <path d="M252 210h20v-5h-20z" fill="#FFFBEF" stroke="${E}" stroke-width="2.5"/><rect x="243" y="210" width="38" height="50" rx="4" fill="#FFFBEF" stroke="${E}" stroke-width="2.5"/>
    ${hiver ? '' : `<rect x="248" y="${nuit ? 236 : 219}" width="28" height="${nuit ? 19 : 36}" fill="#1E6F4C"/>`}
    <rect x="304" y="166" width="28" height="40" rx="3" fill="#8FC04C" stroke="${E}" stroke-width="2.5"/>
    <path d="M356 264L366 96L376 264M352 118H380M350 134H382M361 180L373 215M371 180L359 215" fill="none" stroke="${E}" stroke-width="3"/>
    ${Object.values(FILS).map((d) => `<path class="ins-fil" d="${d}"/>`).join('')}
    ${m.flux.map(([f, sens, t]) => `<path class="ins-flux ins-flux-bord" data-sens="${sens}" d="${FILS[f]}"/><path class="ins-flux" data-sens="${sens}" stroke="${COULEUR[t]}" d="${FILS[f]}"/>`).join('')}
  </svg>`;
}

export function creerInstallation(hote: HTMLElement, fermer: () => void, versAtelier: () => void): void {
  let moment = MOMENTS[0]!, piece = 0;
  const page = document.createElement('div');
  page.className = 'atelier installation';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-labelledby', 'ins-titre');
  page.innerHTML = `
  <header class="at-tete"><h1 id="ins-titre" tabindex="-1">Comprendre l'installation</h1><p>Touche un numéro pour voir à quoi sert la pièce.</p></header>
  <div class="at-grille">
    <div class="at-colonne">
      <div class="ins-schema"><div class="ins-cadre"></div>${PIECES.map((q, i) => `<button type="button" class="ins-piece" data-piece="${i}" aria-label="${txt(q.nom)}" style="left:${q.x / 4}%;top:${q.y / 3}%"><span>${i + 1}</span></button>`).join('')}</div>
      <div class="ins-moments"><div class="at-options" role="radiogroup" aria-label="Le moment de la journée">${MOMENTS.map((m, i) => `<label class="at-option"><input type="radio" name="moment" value="${m.id}" ${i ? '' : 'checked'}/><span><b>${m.nom}</b><small>${m.detail}</small></span></label>`).join('')}</div></div>
      <p class="ins-dit" aria-live="polite"></p>
      <section class="at-bloc ins-carte" aria-live="polite"></section>
    </div>
    <div class="at-colonne">
      <section class="at-bloc ins-etapes"><h2>Un vrai projet, étape par étape</h2><ol>${ETAPES.map(([t, d]) => `<li><h3>${txt(t)}</h3><p>${txt(d)}</p></li>`).join('')}</ol>
        <p class="ins-source">D'après <a href="${SP}" target="_blank" rel="noopener">Service-Public</a>, page vérifiée le 1er décembre 2026, et photovoltaique.info pour <a href="${D.coutPose3.url}" target="_blank" rel="noopener">les prix</a>, <a href="${D.provisionOnduleur.url}" target="_blank" rel="noopener">l'assurance</a> et <a href="${AUTO}" target="_blank" rel="noopener">les kits</a>. Ce n'est pas un conseil financier.</p></section>
    </div>
  </div>
  <div class="at-barre"><button type="button" class="plaque plaque-seconde" data-fermer>Fermer</button><button type="button" class="plaque" data-vers>Tester un investissement</button></div>`;
  const $ = <T extends Element = HTMLElement>(s: string): T => page.querySelector<T>(s)!;
  hote.append(page);

  function schema(): void {
    $('.ins-cadre').innerHTML = maison(moment);
    $('.ins-dit').textContent = moment.dit;
  }
  function carte(): void {
    const q = PIECES[piece]!;
    page.querySelectorAll('.ins-piece').forEach((b, i) => b.setAttribute('aria-pressed', String(i === piece)));
    const reseau = q.id === 'reseau';
    $('.ins-carte').innerHTML = `<h2><i aria-hidden="true">${piece + 1}</i>${txt(q.nom)}</h2><p>${txt(q.role)}</p>
      <dl><div><dt>${reseau ? 'Acheter 1 kWh' : 'Ce que ça coûte'}</dt><dd>${txt(q.prix)}</dd></div><div><dt>${reseau ? 'Vendre 1 kWh' : 'Combien de temps'}</dt><dd>${txt(q.vie)}</dd></div></dl>
      <p>${txt(q.savoir)}</p>
      <p class="ins-suite"><button type="button" class="lien" data-aller="-1">Pièce précédente</button><button type="button" class="lien" data-aller="1">Pièce suivante</button></p>`;
  }
  page.addEventListener('input', (e) => {
    const v = (e.target as HTMLInputElement).value;
    moment = MOMENTS.find((m) => m.id === v) ?? moment;
    schema();
  });
  page.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.piece) { piece = Number(b.dataset.piece); carte(); }
    else if (b.dataset.aller) {
      piece = (piece + Number(b.dataset.aller) + PIECES.length) % PIECES.length;
      carte();
      $<HTMLElement>(`[data-aller="${b.dataset.aller}"]`).focus({ preventScroll: true });
    } else if ('vers' in b.dataset) { quitter(); versAtelier(); }
    else if ('fermer' in b.dataset) quitter();
  });
  const touche = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); quitter(); } };
  document.addEventListener('keydown', touche);
  function quitter(): void {
    document.removeEventListener('keydown', touche);
    page.remove();
    fermer();
  }
  schema();
  carte();
  $('#ins-titre').focus({ preventScroll: true });
}
