// Les panneaux du bas : du HTML seulement. La logique est dans jeu.ts.
import type { Achat, Appareil, Bilan, Choix, Creneau, Etat, Evenement, ModeBatterie, OffreAchat, TotauxEnergie } from '../moteur/types';
import { anneeDuTour, humeur, saisonDuTour } from '../moteur';
import { FORMES_FLUX } from '../scene';
import { MOTS } from './famille';
import { euros, eurosSignes, gainAffiche, kwh, meteoReelle, nomSaison, phraseMeteo, txt } from './format';
import { pictos, type NomPicto } from './pictos';

const CRENEAUX: { id: Creneau; nom: string; detail: string }[] = [
  { id: 'matin', nom: 'Matin', detail: 'peu de soleil, prix fort' },
  { id: 'midi', nom: 'Midi', detail: 'le plein de soleil' },
  { id: 'soir', nom: 'Nuit', detail: 'courant moins cher' },
];
const NOMS_APPAREILS: Record<Appareil, string> = { machine: 'Machine', ballon: 'Chauffe-eau', voiture: 'Voiture' };
const BATTERIE: { id: ModeBatterie; nom: string }[] = [
  { id: 'garder', nom: 'Stocker pour ce soir' },
  { id: 'vendre', nom: 'Vendre le surplus' },
];
const NOMS_ACHATS: Record<Achat, string> = { panneau: 'Panneaux', batterie: 'Batterie', pilotage: 'Pilotage' };

export function panneauTitre(o: { reprise: boolean }): string {
  return `
    <p class="accroche">Ton panneau solaire a coûté cher. Tu as 20&nbsp;ans pour repasser dans le vert.</p>
    <div class="actions">
      ${o.reprise ? `<button type="button" class="plaque plaque-seconde" data-action="jouer">Nouvelle partie</button>` : ''}
      <button type="button" class="plaque" data-action="${o.reprise ? 'reprendre' : 'jouer'}">${o.reprise ? 'Reprendre' : 'Jouer'}</button>
    </div>
    <button type="button" class="lien" data-action="calcul">Comment c'est calculé</button>`;
}

export interface ReglagesMatin { appareils: Appareil[]; batterie: boolean; investir: boolean; bulle: string | null; automatique: boolean; refuse(a: Appareil, c: Creneau): boolean }

function rangee(a: Appareil, choisi: Creneau, refuse: ReglagesMatin['refuse']): string {
  return `
    <div class="frise-rang" role="radiogroup" aria-label="${NOMS_APPAREILS[a]}">
      <span class="frise-nom" aria-hidden="true">${NOMS_APPAREILS[a]}</span>
      ${CRENEAUX.map((c) => `
        <label class="case ciel-${c.id}">
          <input type="radio" name="app-${a}" value="${c.id}" ${c.id === choisi ? 'checked' : ''} ${refuse(a, c.id) ? 'disabled' : ''} aria-label="${c.nom}, ${refuse(a, c.id) ? 'refusé par la famille' : c.detail}" />
          <span class="jeton">${refuse(a, c.id) ? '<b>non&nbsp;!</b>' : pictos[a]}</span>
        </label>`).join('')}
    </div>`;
}

export function panneauMatin(etat: Etat, choix: Choix, r: ReglagesMatin, offre: OffreAchat | null): string {
  return `
    <header class="enseigne">
      ${pictos[etat.prevision.meteo]}
      <div>
        <h2 tabindex="-1">${nomSaison(saisonDuTour(etat.tour))}, année ${anneeDuTour(etat.tour)}</h2>
        <p>${phraseMeteo(etat.prevision.meteo, etat.prevision.confiance)}</p>
      </div>
    </header>
    ${r.bulle ? `<p class="bulle">${txt(r.bulle)}</p>` : ''}
    ${r.automatique
      ? `<p class="auto">${pictos.pilotage}<span>Le pilotage lance tes appareils au meilleur moment.</span></p>`
      : `<div class="frise" data-rangs="${r.appareils.length}">
      <div class="frise-rang frise-tete" aria-hidden="true">
        <span></span>
        ${CRENEAUX.map((c) => `<div class="ciel ciel-${c.id}">${pictos[c.id]}<b>${c.nom}</b><small>${c.detail}</small></div>`).join('')}
      </div>
      ${r.appareils.map((a) => rangee(a, choix.appareils[a], r.refuse)).join('')}
    </div>`}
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
      <button type="button" class="plaque plaque-seconde" data-action="investir">${offre
        ? `<span>${NOMS_ACHATS[offre.achat]}</span><small>${eurosSignes(-offre.cout)}</small>`
        : `<span>Investir</span><small>rien de choisi</small>`}</button>` : ''}
      <button type="button" class="plaque" data-action="lancer">Lancer la journée</button>
    </div>`;
}

export function panneauAchats(etat: Etat, liste: OffreAchat[], choisi: Achat | null): string {
  const ligne = (valeur: string, picto: NomPicto, titre: string, detail: string, cout: string, apres: string, possible: boolean, coche: boolean): string => `
    <label class="offre">
      <input type="radio" name="achat" value="${valeur}" ${coche ? 'checked' : ''} ${possible ? '' : 'disabled'} />
      <span class="offre-corps">${pictos[picto]}
        <span class="offre-texte"><b>${txt(titre)}</b><small>${txt(detail)}</small></span>
        ${cout ? `<span class="offre-prix"><b>${cout}</b><small>${apres}</small></span>` : ''}
      </span>
    </label>`;
  return `
    <header class="enseigne enseigne-simple"><div>
      <h2 tabindex="-1">Investir</h2><p>Un seul achat par saison.</p>
    </div></header>
    <div class="offres" role="radiogroup" aria-label="Investir">
      ${ligne('', 'rien', 'Rien cette fois', 'Ton compte reste tel quel.', '', '', true, choisi === null)}
      ${liste.map((o) => ligne(o.achat, o.achat, o.titre, o.possible ? o.detail : (o.raison ?? o.detail), euros(o.cout),
        o.possible ? `te remet à ${eurosSignes(etat.compte - o.cout)}` : 'pas possible', o.possible, choisi === o.achat)).join('')}
    </div>
    <div class="actions"><button type="button" class="plaque" data-action="valider-achat">C'est décidé</button></div>`;
}

export function panneauEvenement(etat: Etat, e: Evenement): string {
  return `
    <header class="enseigne">${pictos.alerte}<div>
      <h2 tabindex="-1">${txt(e.titre)}</h2><p>${nomSaison(saisonDuTour(etat.tour))}, année ${anneeDuTour(etat.tour)}</p>
    </div></header>
    <p class="recit">${txt(e.texte)}</p>
    <div class="offres">
      ${e.options.map((o) => `
        <button type="button" class="reponse" data-action="reponse" data-id="${txt(o.id)}">
          <span class="offre-texte"><b>${txt(o.titre)}</b><small>${txt(o.detail)}</small></span>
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
  return `<ul class="energies" aria-label="Ton énergie en 6 mois">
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
      <p>Ton énergie en 6&nbsp;mois</p>
    </div></header>
    <ol class="moments" aria-hidden="true">${moments.map(([id, nom]) => `<li data-moment="${id}">${nom}</li>`).join('')}</ol>
    ${energies({ solaireUtilisee: 0, stockee: 0, vendue: 0, achetee: 0 })}
    <div class="actions"><button type="button" class="lien" data-action="passer">Toucher l'écran pour passer</button></div>`;
}

export function panneauSoir(b: Bilan, o: { fin: string | null }): string {
  const gain = gainAffiche(b);
  const mot = gain === 0 ? 'ni gagné, ni perdu' : gain > 0 ? 'gagnés en 6 mois' : 'perdus en 6 mois';
  return `
    <header class="gain ${gain < 0 ? 'gain-perte' : ''}">
      <h2 tabindex="-1"><span class="gain-somme">${eurosSignes(gain)}</span> <span class="gain-mot">${mot}</span></h2>
      <p>${b.depense > 0 ? `Dépensé cette saison : ${euros(b.depense)}` : `Météo : ${meteoReelle(b.meteoPrevue, b.meteo)}`}</p>
    </header>
    ${origine(b)}
    <p class="phrase">${txt(b.phrase)}</p>
    <details class="detail"><summary>Où est passée l'énergie ?</summary>${energies(b.semestre)}</details>
    <div class="actions">
      ${o.fin ? `<button type="button" class="plaque" data-action="terminer">${txt(o.fin)}</button>` : `
      ${b.tour > 0 ? '<button type="button" class="plaque plaque-seconde" data-action="memes">Mêmes réglages</button>' : ''}
      <button type="button" class="plaque" data-action="suivant">Jour suivant</button>`}
    </div>`;
}

export function panneauFinEssai(etat: Etat): string {
  const gagne = etat.historique.reduce((s, b) => s + gainAffiche(b), 0);
  return `
    <header class="enseigne enseigne-simple"><div><h2 tabindex="-1">Fin de l'essai</h2></div></header>
    <p class="recit">En ${etat.tour / 2} ans : <b>${eurosSignes(gagne)}</b>, et une famille <b>${MOTS[humeur(etat.moral)]}</b>. Ton compte est à <b>${eurosSignes(etat.compte)}</b>, ${etat.compte < 0 ? 'encore dans le rouge' : 'dans le vert'}.</p>
    <p class="recit">La partie complète durera 20&nbsp;ans, avec des achats et des surprises.</p>
    <div class="actions"><button type="button" class="plaque" data-action="jouer">Rejouer</button></div>
    <button type="button" class="lien" data-action="calcul">Comment c'est calculé</button>`;
}
