// Les panneaux du bas : du HTML seulement. La logique est dans jeu.ts, le ruban de la journée dans ruban.ts.
import type { Appareil, Bilan, Choix, Etat, Evenement, FoyerId, ModeBatterie, Saison, TotauxEnergie } from '../moteur/types';
import { LISTE_FOYERS, anneeDuTour, defis, saisonDuTour } from '../moteur';
import { FORMES_FLUX } from '../scene';
import { compteDefis, listeDefis, soleilDefi } from './defis';
import { portrait } from './famille';
import { cetteSaison, euros, eurosSignes, gainAffiche, kwh, meteoReelle, moisSaison, nomSaison, phraseMeteo, txt } from './format';
import { pictos, type NomPicto } from './pictos';
import { lireRecord } from './records';

const BATTERIE: { id: ModeBatterie; nom: string }[] = [
  { id: 'garder', nom: 'Stocker pour ce soir' },
  { id: 'vendre', nom: 'Vendre le surplus' },
];

export function panneauTitre(o: { reprise: string | null }): string {
  return `
    <p class="accroche">Tu viens d'acheter un panneau solaire. Tu as 20&nbsp;ans pour le rembourser.</p>
    <div class="actions">
      ${o.reprise ? `<button type="button" class="plaque plaque-seconde" data-action="jouer">Nouvelle partie</button>` : ''}
      <button type="button" class="plaque" data-action="${o.reprise ? 'reprendre' : 'jouer'}">${o.reprise ? `<span>Reprendre</span><small>${txt(o.reprise)}</small>` : 'Jouer'}</button>
    </div>
    <div class="actions actions-comprendre">
      <button type="button" class="plaque plaque-seconde" data-action="installation">Comprendre l'installation</button>
      <button type="button" class="plaque plaque-seconde" data-action="atelier">Tester un investissement</button>
    </div>
    <button type="button" class="lien" data-action="calcul">Comment c'est calculé</button>
    <figure class="titre-qr"><img src="/qr.svg" alt="" width="132" height="132" /><figcaption>Scanne pour jouer sur ton téléphone<br><b>dans-le-vert.vercel.app</b></figcaption></figure>`;
}

/** Une carte par famille : on touche, et la partie démarre. */
export function panneauFoyers(): string {
  return `
    <header class="enseigne enseigne-simple"><h2 tabindex="-1">Chez qui tu t'installes ?</h2></header>
    <div class="foyers">
      ${LISTE_FOYERS.map((f, i) => `
        <button type="button" class="foyer" data-action="foyer" data-id="${f.id satisfies FoyerId}">
          <span class="foyer-portrait" aria-hidden="true">${portrait(f.id)}</span>
          <span class="foyer-texte"><b>${txt(f.nom)}</b>${i === 0 ? '<em>pour commencer</em>' : ''}
            <span>${txt(f.resume)}</span>${record(f.id)}<small>${txt(f.defi)}</small></span>
        </button>`).join('')}
    </div>`;
}

/** Ce qu'on a déjà réussi chez eux : trois soleils et le meilleur score. */
function record(id: FoyerId): string {
  const r = lireRecord(id);
  return r ? `<span class="foyer-record"><span role="img" aria-label="${compteDefis(r.defis.length)}">${[0, 1, 2].map((i) => soleilDefi(i < r.defis.length)).join('')}</span> record ${eurosSignes(r.score)}</span>` : '';
}

/** Les bases sont acquises : trois buts pour le reste de la partie. */
export function panneauDefis(etat: Etat): string {
  return `
    <header class="enseigne enseigne-simple"><div><h2 tabindex="-1">Tu connais les bases</h2><p>Voici tes 3 défis pour la fin de la partie.</p></div></header>
    ${listeDefis(defis(etat), false)}
    <div class="actions"><button type="button" class="plaque" data-action="defis-vus">C'est parti</button></div>`;
}

export interface ReglagesMatin { appareils: Appareil[]; batterie: boolean; investir: boolean; bulle: string | null; automatique: boolean }

export function panneauMatin(etat: Etat, choix: Choix, r: ReglagesMatin, depense: number): string {
  return `
    <header class="enseigne">
      ${pictos[etat.prevision.meteo]}
      <div>
        <h2 tabindex="-1">${nomSaison(saisonDuTour(etat.tour))}, année ${anneeDuTour(etat.tour)} <small>${moisSaison(saisonDuTour(etat.tour))}</small></h2>
        <p>${phraseMeteo(etat.prevision.meteo, etat.prevision.confiance)}</p>
      </div>
    </header>
    ${r.bulle ? `<p class="bulle">${txt(r.bulle)}</p>` : ''}
    ${r.automatique
      ? `<p class="auto">${pictos.pilotage}<span>Le pilotage lance tes appareils au meilleur moment.</span></p>`
      : '<div class="ruban-place"></div>'}
    ${r.batterie ? `
    <div class="batterie" role="radiogroup" aria-label="Que faire de la batterie">
      ${BATTERIE.map((b) => `
        <label class="volet">
          <input type="radio" name="batterie" value="${b.id}" ${b.id === choix.batterie ? 'checked' : ''} />
          <span class="volet-corps">${pictos[b.id]}<span>${b.nom}</span></span>
        </label>`).join('')}
    </div>` : ''}
    <div class="actions">
      ${r.investir ? `
      <button type="button" class="plaque plaque-seconde" data-action="investir"><span>Ma maison</span><small>${choix.achats.length ? `${choix.achats.length} achat${choix.achats.length > 1 ? 's' : ''}, ${eurosSignes(-depense)}` : 'rien de choisi'}</small></button>` : ''}
      <button type="button" class="plaque" data-action="lancer">Lancer la journée</button>
    </div>`;
}

export function panneauEvenement(etat: Etat, e: Evenement): string {
  return `
    <header class="enseigne">${e.type === 'vie' ? `<span class="recit-portrait" aria-hidden="true">${portrait(etat.foyer)}</span>` : e.type === 'promo' ? pictos.batterie : e.type === 'ombre' ? pictos.panneau : pictos.alerte}<div>
      <h2 tabindex="-1">${txt(e.titre)}</h2><p>${nomSaison(saisonDuTour(etat.tour))}, année ${anneeDuTour(etat.tour)}</p>
    </div></header>
    <p class="recit">${txt(e.texte)}</p>
    <div class="reponses">
      ${e.options.map((o) => `
        <button type="button" class="reponse" data-action="reponse" data-id="${txt(o.id)}"${o.refus ? ' disabled' : ''}>
          <span class="offre-texte"><b>${txt(o.titre)}</b><small>${txt(o.refus ?? o.detail)}</small></span>
          ${o.cout > 0 ? `<span class="offre-prix"><b>${eurosSignes(-o.cout)}</b></span>` : ''}
        </button>`).join('')}
    </div>`;
}

type Quatre = Pick<TotauxEnergie, 'solaireUtilisee' | 'stockee' | 'vendue' | 'achetee'>;
const ENERGIES: { cle: keyof Quatre; picto: NomPicto; nom: string; flux: keyof typeof FORMES_FLUX }[] = [
  { cle: 'solaireUtilisee', picto: 'utilisee', nom: 'solaire utilisée', flux: 'panneauxVersMaison' },
  { cle: 'stockee', picto: 'stockee', nom: 'stockée', flux: 'panneauxVersBatterie' },
  { cle: 'vendue', picto: 'vendue', nom: 'vendue', flux: 'panneauxVersReseau' },
  { cle: 'achetee', picto: 'achetee', nom: 'achetée', flux: 'reseauVersMaison' },
];
function energies(t: Quatre): string {
  return `<ul class="energies" aria-label="Ton énergie sur la saison">
    ${ENERGIES.map((e) => `<li data-energie="${e.cle}"><span class="energie-dessin">${pictos[e.picto]}<svg class="goutte" viewBox="0 0 16 16" aria-hidden="true">${FORMES_FLUX[e.flux].dessin}</svg></span><b><span data-valeur>${kwh(t[e.cle])}</span> <small>kWh</small></b><span>${e.nom}</span></li>`).join('')}
  </ul>`;
}

/** D'où vient le courant de la maison, en une seule barre. */
function origine(b: Bilan): string {
  const soleil = b.jour.consommee > 0 ? Math.round((100 * b.jour.solaireUtilisee) / b.jour.consommee) : 0;
  return `<div class="origine"><p><b>${soleil}\u00a0%</b> de soleil</p><p><b>${100 - soleil}\u00a0%</b> acheté</p>
    <span aria-hidden="true"><i style="width:${soleil}%"></i></span></div>`;
}

export function panneauJournee(b: Bilan): string {
  const moments = [['matin', 'Matin'], ['midi', 'Midi'], ['soir', 'Soir'], ['nuit', 'Nuit']];
  return `
    <header class="enseigne enseigne-simple"><div>
      <h2>${nomSaison(b.saison)}, année ${b.annee}</h2>
      <p>Ton énergie ${cetteSaison(b.saison)}</p>
    </div></header>
    <ol class="moments" aria-hidden="true">${moments.map(([id, nom]) => `<li data-moment="${id}">${nom}</li>`).join('')}</ol>
    ${energies({ solaireUtilisee: 0, stockee: 0, vendue: 0, achetee: 0 })}
    <div class="actions"><button type="button" class="lien" data-action="passer">Toucher l'écran pour passer</button></div>`;
}

/** La facture en clair, rangée dans le détail. */
function facture(b: Bilan): string {
  return `<div class="facture">
    <p>Courant acheté : <b>${euros(b.factureReseau)}</b></p>
    <p>Abonnement : <b>${euros(b.abonnement)}</b> (le même avec ou sans panneaux)</p>
    <p>Surplus vendu : <b>${eurosSignes(b.recetteVente)}</b> · Frais pour pouvoir vendre : <b>${eurosSignes(-b.fraisVente)}</b></p>
    <p>Sans panneaux, tu aurais payé <b>${euros(b.factureSansPanneaux)}</b> de courant.</p>
  </div>`;
}

/** Les années défilent toutes seules, avec les habitudes du joueur. */
export function panneauAvance(pause: boolean): string {
  return `
    <header class="enseigne enseigne-simple"><div><h2 tabindex="-1">Les années passent</h2><p>Tes réglages tournent tout seuls.</p></div></header>
    <p class="calendrier" aria-hidden="true"><span class="cal-an"></span><span class="cal-saison"></span></p>
    <p class="cal-gain" aria-hidden="true"></p>
    <p class="cal-note"></p>
    <div class="actions">${pause ? '<button type="button" class="plaque plaque-seconde" data-action="pause"><span>Pause</span><small>changer quelque chose</small></button>' : ''}
      <button type="button" class="lien" data-action="passer">Accélérer</button></div>`;
}
export const calendrier = (annee: number, saison: Saison): [string, string] => [`Année ${annee}`, nomSaison(saison)];

export function panneauSoir(b: Bilan, o: { bouton: string }): string {
  const gain = gainAffiche(b);
  const mot = gain === 0 ? 'ni gagné, ni perdu' : `${gain > 0 ? 'gagnés' : 'perdus'} ${cetteSaison(b.saison)}`;
  return `
    <header class="gain ${gain < 0 ? 'gain-perte' : ''}">
      <h2 tabindex="-1"><span class="gain-somme">${eurosSignes(gain)}</span> <span class="gain-mot">${mot}</span></h2>
      <p>${b.depense > 0 ? `Dépensé cette saison : ${euros(b.depense)}` : `Météo : ${meteoReelle(b.meteoPrevue, b.meteo)}`}</p>
    </header>
    ${origine(b)}
    <p class="phrase">${txt(b.phrase)}</p>
    <details class="detail"><summary>Où est passée l'énergie ?</summary>${energies(b.semestre)}${facture(b)}</details>
    <div class="actions">
      <button type="button" class="plaque" data-action="suivant">${txt(o.bouton)}</button>
    </div>`;
}
