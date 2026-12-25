# Dans le vert : conception (référence commune)

Petit jeu web français, iPhone d'abord, statique (Vite + TypeScript, sans framework, sans serveur, 0 €).
20 ans, 40 tours (été, hiver). Le joueur part dans le rouge et doit finir le plus haut possible.

## Règles du modèle
- Un tour = une journée type × ~182,5 jours. Périodes : matin, midi, soir (heures pleines), nuit (heures creuses, moins chère).
- Le choix « soir » d'un appareil le lance tard, en heures creuses : il est compté dans la période nuit.
- Départ : 1 panneau (0,5 kWc) + 1 kWh de batterie. Compte de départ = − coût de cette installation.
- Gain du tour = facture de la même maison SANS panneaux (appareils la nuit) − facture réelle + vente. Il peut être négatif.
- Achats : panneau = +2 panneaux (1 kWc) ; batterie = +2 kWh ; pilotage = place les appareils au mieux selon la météo réelle. Un achat par tour. Limite de dette.
- Météo : prévision parfois fausse. En moyenne sur les années, la production doit retomber sur la donnée PVGIS.
- La voiture électrique arrive vers l'année 5-6. Les panneaux et la batterie vieillissent.
- Bilan toujours équilibré : produite + achetée = consommée + vendue + pertes. La journée est cyclique (stock début = stock fin).

## Identité : « l'affiche d'Alsace et le vieux compteur »
- Affiche de tourisme peinte, aplats chauds, grain de papier léger, maison à colombages de l'est de la France, Vosges au loin, cigogne discrète.
- Le score est un vieux compteur électrique français : cadre émaillé, chiffres sur rouleaux, disque qui tourne quand l'énergie circule. Signe − ou + toujours visible et texte « dans le rouge » / « dans le vert ».
- Palette (variables CSS dans src/ui/styles.css) : --creme #FFF4DC, --papier #F7E3B8, --encre #2A2A3C, --soleil #F4B32C, --tuile #D2502B (rouge), --sapin #1E6F4C (vert), --ciel #9CCFD0, --nuit #26355C, --rose #F0A58A.
- Énergie : le soleil est jaune, la batterie verte, le réseau bleu nuit, la vente rose. Toujours doublée d'une forme ou d'un mot.
- Polices auto-hébergées (@fontsource) : Grandstander (titres, chiffres), Atkinson Hyperlegible (texte).
- Interdits : cartes blanches arrondies empilées, dégradés violets, tableaux de bord, émojis comme icônes, tirets longs dans les textes.

## Étape 2 (en cours) : un tour jouable
Matin (météo, appareils, batterie) → journée d'environ 4 s, à passer d'un toucher → soir (compteur, énergies, phrase) → jour suivant.
L'essai s'arrête après l'été et l'hiver de l'année 1. Achats, événements et écran de fin : étape 3, après le test de l'utilisateur.
Le premier tour apprend à jouer : la machine seule, puis le ballon et la batterie au tour suivant.
Cible : 390 × 844, tenu d'une main, boutons en bas, zones ≥ 44 px, safe-area, prefers-reduced-motion.

## Propriété des fichiers (essaim) : n'écris QUE dans ta zone
| Agent | Zone | Exporte |
|---|---|---|
| moteur | src/moteur/ (sauf types.ts, phrases.ts), tests/moteur.test.ts | API de src/moteur/index.ts |
| phrases | src/moteur/phrases.ts, tests/phrases.test.ts | `phraseDuBilan(b: Omit<Bilan,'phrase'>, avant: Etat): string` |
| evenements | src/evenements/, tests/evenements.test.ts | `tirerEvenement(etat: Etat, alea: () => number): Evenement \| null` et `effetEvenement(etat: Etat, optionId: string): EffetEvenement` |
| strategies | src/strategies/, outils/, tests/strategies.test.ts | `bonneStrategie(graine: number): { comptes: number[]; choix: Choix[] }`, `decisionsCles(historique: Bilan[], graine: number): { tour: number; titre: string; texte: string; impact: number }[]` (2 éléments) |
| scene | src/scene/ (sauf types.ts) | `creerScene(hote)` |
| interface | index.html, src/main.ts, src/ui/ (sauf compteur.ts, calcul.ts) | application |
| compteur | src/ui/compteur.ts, src/ui/compteur.css | `creerCompteur(hote: HTMLElement): { regler(euros: number): void; animer(vers: number, dureeMs?: number): Promise<void>; vitesse(v: number): void; celebrer(): Promise<void> }` |
| calcul | src/ui/calcul.ts, src/ui/calcul.css | `creerPageCalcul(hote: HTMLElement, fermer: () => void): void` |
| fin | src/fin/ | `creerEcranFin(hote: HTMLElement, o: { etat: Etat; bonne: number[]; decisions: {tour:number;titre:string;texte:string;impact:number}[]; rejouer(): void; partager(): void }): void` |
| sons | src/son/, src/partage/ | `sons: { actif: boolean; basculer(): boolean; jouer(nom: 'clic'\|'matin'\|'journee'\|'gain'\|'perte'\|'achat'\|'vert'): void }` ; `partagerResultat(etat: Etat): Promise<'partage'\|'copie'\|'annule'>` |
| donnees | src/donnees.ts (valeurs et sources, noms des clés figés), docs/SOURCES.md | `DONNEES` |

`EffetEvenement = { facteurProduction: number; facteurConsoSoir: number; hausseprix: number; facteurBatterie: number; batterieRemplacee: boolean; cout: number }` (valeurs neutres : 1, 1, 0, 1, false, 0), défini dans src/evenements/types.ts par l'agent evenements.
Pas de commit, pas de npm install, pas de push : la session principale s'en charge.
Une définition manquante chez un voisin : code contre le contrat, avec une donnée factice locale dans tes tests ou une page de démo hors du dépôt.

## La famille (ajout après le premier test)

Lili, Paul et Nora vivent dans la maison. Chacun est lié à un appareil : la machine réveille Lili, le chauffe-eau fait la douche de Paul, Nora part travailler en voiture. Leur moral (0 à 100, `src/moteur/famille.ts`) change en direct avec les choix du matin.

- En forme : 5 % de courant en moins le soir. Fatiguée : 15 % en plus. À bout : 35 % en plus, et la famille refuse les heures pénibles.
- Un chauffe-eau lancé la nuit donne une douche chaude au réveil : c'est vrai en vrai, ne pas l'inverser.
- Le créneau `soir` du code s'affiche « Nuit ». La batterie n'a que deux réglages : stocker ou vendre.
- Un appareil nouveau à la fois : machine, puis chauffe-eau, puis batterie.
