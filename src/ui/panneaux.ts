// Les panneaux du bas : du HTML seulement. La logique est dans jeu.ts, le ruban de la journée dans ruban.ts.
import type { Achat, Appareil, Bilan, Choix, Etat, Evenement, FoyerId, ModeBatterie, OffreAchat, Saison, TotauxEnergie } from '../moteur/types';
import { LISTE_FOYERS, NB_TOURS, anneeDuTour, saisonDuTour, type Rentabilite } from '../moteur';
import { FORMES_FLUX } from '../scene';
import { portrait } from './famille';
import { cetteSaison, euros, eurosSignes, gainAffiche, kwh, meteoReelle, moisSaison, nomSaison, phraseMeteo, txt } from './format';
import { pictos, type NomPicto } from './pictos';

const BATTERIE: { id: ModeBatterie; nom: string }[] = [
  { id: 'garder', nom: 'Stocker pour ce soir' },
  { id: 'vendre', nom: 'Vendre le surplus' },
];
const NOMS_ACHATS: Record<Achat, string> = { kit: 'Petit kit', panneau: 'Panneaux', batterie: 'Batterie', pilotage: 'Pilotage' };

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
            <span>${txt(f.resume)}</span><small>${txt(f.defi)}</small></span>
        </button>`).join('')}
    </div>`;
}

export interface ReglagesMatin { appareils: Appareil[]; batterie: boolean; investir: boolean; bulle: string | null; automatique: boolean }

export function panneauMatin(etat: Etat, choix: Choix, r: ReglagesMatin, offre: OffreAchat | null): string {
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
      <button type="button" class="plaque plaque-seconde" data-action="investir">${offre
        ? `<span>${NOMS_ACHATS[offre.achat]}</span><small>${eurosSignes(-offre.cout)}</small>`
        : `<span>Investir</span><small>rien de choisi</small>`}</button>` : ''}
      <button type="button" class="plaque" data-action="lancer">Lancer la journée</button>
    </div>`;
}

/** « Rapporte 101 € par an, remboursé en 3 ans ». C'est la question que tout le monde se pose. */
function retour(r: Rentabilite, etat: Etat): string {
  const reste = Math.ceil((NB_TOURS - etat.tour) / 2);
  if (r.parAn < 1) return '<b class="non">Ne te rapporterait rien</b> pour l\'instant.';
  const an = `Rapporte ${euros(r.parAn)} par an.`;
  if (r.ans === null) return `${an} <b class="non">Jamais remboursé.</b>`;
  const ans = `${r.ans}\u00a0an${r.ans > 1 ? 's' : ''}`;
  return r.ans > reste ? `${an} <b class="non">Remboursé en ${ans}, il t'en reste ${reste}.</b>` : `${an} <b class="oui">Remboursé en ${ans}.</b>`;
}

export function panneauAchats(etat: Etat, liste: OffreAchat[], choisi: Achat | null, rend: (a: Achat) => Rentabilite, intro: string): string {
  const ligne = (valeur: string, picto: NomPicto, titre: string, detail: string, cout: string, apres: string, possible: boolean, coche: boolean): string => `
    <label class="offre">
      <input type="radio" name="achat" value="${valeur}" ${coche ? 'checked' : ''} ${possible ? '' : 'disabled'} />
      <span class="offre-corps">${pictos[picto]}
        <span class="offre-texte"><b>${txt(titre)}</b><small>${detail}</small></span>
        ${cout ? `<span class="offre-prix"><b>${cout}</b><small>${apres}</small></span>` : ''}
      </span>
    </label>`;
  return `
    <header class="enseigne enseigne-simple"><div>
      <h2 tabindex="-1">Tu investis ?</h2><p>${txt(intro)}</p>
    </div></header>
    <div class="offres" role="radiogroup" aria-label="Investir">
      ${ligne('', 'rien', 'Rien cette fois', 'Ton compte reste tel quel.', '', '', true, choisi === null)}
      ${liste.map((o) => ligne(o.achat, o.achat === 'kit' ? 'panneau' : o.achat, o.titre, o.possible ? retour(rend(o.achat), etat) : txt(o.raison ?? o.detail), euros(o.cout),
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
export function panneauAvance(): string {
  return `
    <header class="enseigne enseigne-simple"><div><h2 tabindex="-1">Les années passent</h2><p>Tes réglages tournent tout seuls.</p></div></header>
    <p class="calendrier" aria-hidden="true"><span class="cal-an"></span><span class="cal-saison"></span></p>
    <p class="cal-gain" aria-hidden="true"></p>
    <div class="actions"><button type="button" class="lien" data-action="passer">Toucher l'écran pour passer</button></div>`;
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
