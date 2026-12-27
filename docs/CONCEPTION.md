# Dans le vert : conception (référence commune)

Petit jeu web français, iPhone d'abord, statique (Vite + TypeScript, sans framework, sans serveur, 0 €).
20 ans, 40 tours (été, hiver), trois familles au choix. Le joueur part dans le rouge et doit finir le plus haut possible.

## Règles du modèle
- Un tour = une saison qui mélange des jours clairs, moyens et sombres (`CIELS`, `simulerSaison`), le même calcul que l'atelier. Été : avril à octobre, 214 jours. Hiver : novembre à mars, 151 jours. Ce sont les saisons officielles des heures creuses. Ne jamais écrire « six mois ».
- L'horloge compte 48 demi-heures (`src/moteur/horloge.ts`). Un choix = l'heure de départ d'un appareil, de 0 à 23,5. Il n'y a plus de créneau matin, midi ou nuit.
- Le prix dépend de la demi-heure et de la famille. Une machine peut être à cheval sur les deux prix. « La nuit, c'est moins cher » n'est pas toujours vrai, « midi, c'est plein tarif » non plus : il faut regarder les horaires.
- `bilan.flux` résume la journée en 4 périodes (matin 6-11, midi 11-17, soir 17-22, nuit 22-6). C'est pour l'affichage, jamais pour le prix.
- Départ : 1 panneau (0,5 kWc) + 1 kWh de batterie. Compte de départ = − coût de cette installation.
- Gain du tour = facture de la même maison SANS panneaux et sans gestes, avec la même famille à la même époque (`Etat.temoin`, appareils en heures creuses) − facture réelle + vente − frais fixes de vente. Il peut être négatif. L'abonnement est le même des deux côtés, donc absent du gain.
- Achats (`src/moteur/achats.ts`), plusieurs par tour : petit kit (une fois), 2 panneaux posés, batterie + 2 kWh, chauffe-eau thermodynamique, pilotage, visite d'entretien, et le remplacement des panneaux, de la batterie ou de l'onduleur. Toit limité à 6 kWc. Limite de dette : − 6 000 €, sauf réparation ou événement.
- Pilotage : cherche les meilleures heures selon la météo réelle, sans gâcher la vie de la famille.
- Le matériel vieillit : l'onduleur lâche entre 10 et 15 ans, chaque visite le repousse de 2 ans. On ne peut attendre les devis qu'une saison.
- Météo : prévision parfois fausse. En moyenne sur les années, la production doit retomber sur `DONNEES.productionAnnuelle`. La courbe du soleil est calculée pour Strasbourg (`soleil.ts`).
- La voiture électrique arrive l'année 6. Elle ne charge que quand elle est là. Les panneaux et la batterie vieillissent.
- Bilan toujours équilibré : produite + achetée = consommée + vendue + pertes. La journée est cyclique (stock début = stock fin).
- Tous les chiffres réels sont dans `src/donnees.ts`, les choix de jeu dans `hypotheses.ts`, `famille.ts`, `foyers.ts` et `src/evenements/`.

## Les trois familles (`src/moteur/foyers.ts`)
Personnes inventées. Leurs heures creuses copient trois exemples publiés par la CRE. Le joueur en choisit une au début.

| Famille | Heures creuses l'été | L'hiver | Ce qui la rend différente |
|---|---|---|---|
| Nora, Paul et Lili (`martin`) | 1 h à 6 h, 12 h 30 à 15 h 30 | 22 h à 6 h | La maison est vide la journée. Lili se couche tôt. |
| Josette et Marcel (`weber`) | 23 h à 7 h | 23 h à 7 h | Toujours là, sieste de 13 h à 14 h 30, aucune heure creuse au soleil. |
| Awa, Moussa et Inès (`diallo`) | 1 h 30 à 7 h, 14 h à 16 h 30 | pareil | Awa travaille la nuit et dort de 9 h à 15 h. Sa voiture n'est pas là la nuit. |

- La famille change pendant la partie (bébé, ado, télétravail, grand-parent, départ…). Le foyer devient une chaîne, par exemple `martin+bebe+pommeau` ; `soucheDe` rend la famille de départ. Les heures à éviter et la consommation changent pour de bon.
- La machine fait du bruit pendant 2 h : elle réveille ceux qui dorment à ce moment-là, de jour comme de nuit.
- Le moral va de 0 à 100. En forme : 5 % de courant en moins le soir. Fatiguée : 15 % en plus. À bout : 35 % en plus, et la famille refuse les heures pénibles. Tout cela est inventé pour le jeu.

## L'eau chaude (`src/moteur/eau.ts`)
- Une fois chaud, le ballon sert le matin ET le soir. Chauffer la nuit ou l'après-midi marche aussi bien : c'est vrai en vrai, ne pas l'inverser.
- Ce sont les litres qui comptent. Chaque douche ou bain en prend. La dernière personne avant la chauffe suivante risque l'eau tiède ou froide.
- L'hiver, l'eau du réseau est plus froide : la réserve est plus courte et la chauffe plus longue.
- Les ballons de Nora et d'Awa (150 litres) sont un peu justes exprès, sinon l'heure ne compterait pas. À dire dans « Comment c'est calculé ».

## Identité : « l'affiche d'Alsace et le vieux compteur »
- Affiche de tourisme peinte, aplats chauds, grain de papier léger, maison à colombages de l'est de la France, Vosges au loin, cigogne discrète.
- Le score est un vieux compteur électrique français : cadre émaillé, chiffres sur rouleaux, disque qui tourne quand l'énergie circule. Signe − ou + toujours visible et texte « dans le rouge » / « dans le vert ».
- Palette (variables CSS dans src/ui/styles.css) : --creme #FFF4DC, --papier #F7E3B8, --encre #2A2A3C, --soleil #F4B32C, --tuile #D2502B (rouge), --sapin #1E6F4C (vert), --ciel #9CCFD0, --nuit #26355C, --rose #F0A58A.
- Énergie : le soleil est jaune, la batterie verte, le réseau bleu nuit, la vente rose. Toujours doublée d'une forme ou d'un mot.
- Polices auto-hébergées (@fontsource) : Grandstander (titres, chiffres), Atkinson Hyperlegible (texte).
- Interdits : cartes blanches arrondies empilées, dégradés violets, tableaux de bord, émojis comme icônes, tirets longs dans les textes.

## Déroulé
Choix de la famille → 9 arrêts joués (`ARRETS` : tours 0, 1, 2, 3, 6, 10, 14, 22, 30) → les années défilent jusqu'à la fin → écran de fin.
Entre deux arrêts, le moteur joue chaque saison avec les réglages du joueur. Un événement jamais vu arrête le temps ; s'il revient, la même réponse est reprise.
Le bouton Pause arrête les années qui défilent pour changer un réglage ou acheter. Un événement qui change la famille arrête aussi le temps au matin.
Les achats se font sur la page « Ma maison » (`src/ui/maison.ts`), à partir du tour 3. Elle s'ouvre seule aux tours 3 et 6. Chaque achat affiche ce qu'il rapporte par an et en combien d'années il se rembourse (`src/moteur/rentabilite.ts`).
Un tour : événement s'il y en a un → matin (météo prévue, heures des appareils, batterie, achat) → journée d'environ 4 s, à passer d'un toucher → soir (compteur, énergies, phrase).
Une nouveauté à la fois : machine au tour 1, chauffe-eau au tour 2, batterie au tour 3, achats au tour 4, voiture quand elle arrive. La batterie n'a que deux réglages : stocker ou vendre.
Le matin, un ruban de 0 h à 24 h montre les heures creuses, le soleil et les contraintes ; on y fait glisser chaque appareil. Sous chaque rangée, une bande va du pas cher au cher ; le prix de la saison s'affiche sous le doigt.
Le bruit gêne deux fois moins dans l'avant-dernière heure de la nuit, quatre fois moins dans la dernière. Une sieste compte toujours en entier.
« Le point » (`src/moteur/conseil.ts`, `src/ui/point.ts`) s'ouvre aux tours 14, 22 et 30 : le résultat à ce rythme, les heures à corriger d'un geste, l'achat qui rapporterait le plus. Une correction n'est jamais pire pour la famille ; si elle coûte de l'argent (douche chaude, vraie nuit), c'est écrit. Il ne regarde pas l'avenir.
Trois défis par famille (`src/moteur/defis.ts`), donnés au tour 6, une fois les bases acquises : l'argent, la part de soleil, la vie à la maison. Un joueur attentif les réussit dans au moins 9 parties sur 10, aucune stratégie toute faite n'y arrive (`tests/conseil.test.ts`). Records et défis réussis restent sur le téléphone (`src/ui/records.ts`).
Remonter le temps : à la fin, chaque décision clé a un bouton « Revenir en année N ». La partie reprend à ce tour avec les mêmes choix avant, la même famille et la même météo ; l'écran de fin compare les deux résultats. Connaissant la suite, le joueur ne bat pas de record.
La banque refuse aussi les réponses trop chères aux événements (`refus` sur l'option), sauf réparations urgentes et dépenses de 200 € ou moins. Le chauffe-eau thermodynamique lâche après 15 ans (`thermo-use`). La bonne stratégie de l'écran de fin se calcule dès le début de la partie, dans un Worker (`src/ui/reperes.ts`).
L'ordre des histoires change à chaque graine (`calendrier` dans `src/evenements/index.ts`), et une seule des trois histoires communes (frigo, clim, vélos) arrive par partie. La batterie en promo dépend du toit : elle perd avec un petit, gagne avec un grand. L'arbre qui fait de l'ombre dépend du temps : élaguer paie avant l'année 9 environ, rarement après.
Environ 14 événements par partie (12 à 17), chacun avec un choix court et une phrase qui raconte la suite.
Fin : d'où vient le résultat (soleil, gestes, achats), chronologie des 20 ans, comparaison avec d'autres façons de jouer, même famille et même météo (`src/strategies/scenarios.ts`), puis trois idées à retenir.
Cible : 390 × 844, tenu d'une main, boutons en bas, zones ≥ 44 px, safe-area, prefers-reduced-motion.

## Hors partie : comprendre et essayer

- `?ecran=installation` : la maison en coupe, sept pièces à toucher, trois moments, puis les étapes d'un vrai projet.
- `?ecran=atelier` : on compose une installation (vraies tailles, vrais prix, 30 ans, sans surprise). Calcul : `src/moteur/atelier.ts` ; phrases : `src/ui/constats.ts`.
- L'atelier est plus sévère que le jeu : jours clairs et gris mélangés, batterie moins parfaite, vraies tailles de chantier. L'écart est dit dans la notice.
- À partir de 900 px de large : la maison à gauche, la planche à droite, et un QR code sur l'accueil (`public/qr.svg`).

## « Comment c'est calculé » (`src/ui/calcul.ts`)
- Répond d'abord aux trois questions du joueur : les prix sont-ils vrais, et l'abonnement, et à 6 h ? Le reste est dans des sections repliées.
- Prix et énergies viennent de `DONNEES`, horaires de `FOYERS`. Les règles des heures creuses et du bruit sont écrites dans la page, avec leur source (`REGLES`).
- Chaque source dit comment elle a été lue : sur la page, dans un extrait, ou choix du jeu.
- « Ce n'est pas un conseil financier » reste visible en haut et en bas.
- Une règle du modèle change : relire cette page et `docs/SOURCES.md`.

## Où est quoi
| Dossier | Rôle |
|---|---|
| `src/donnees.ts` | chiffres réels, sources, dates |
| `src/moteur/` | calcul, sans affichage ; surface publique dans `index.ts` |
| `src/evenements/` | météo, prix, pannes, vendeur, appareils qui lâchent, vie de chaque famille |
| `src/strategies/`, `outils/` | parties simulées, équilibre, décisions clés de l'écran de fin |
| `src/scene/`, `src/ui/`, `src/fin/` | affichage |
| `src/son/`, `src/partage/` | sons, image et texte à partager |
