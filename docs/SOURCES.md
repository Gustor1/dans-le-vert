# Sources des chiffres

À jour au 26 décembre 2026. Les valeurs vivent dans `src/donnees.ts` ; ce tableau les recopie. En cas d'écart, `donnees.ts` a raison.

- **Page ouverte** : la page ou le PDF a été lu. Le chiffre y est, ou la fourchette dans laquelle il a été choisi.
- **Extrait** : vu seulement dans le résumé d'un moteur de recherche. Moins sûr.
- **Choix du jeu** : décidé pour le jeu, parfois à partir de vrais chiffres.
- **(repère)** : affiché pour situer, jamais lu par le calcul.

| Clé | Retenu | Source | Date | Lecture | À savoir |
|---|---|---|---|---|---|
| prixPlein | 0,2142 €/kWh TTC | [CRE, historique officiel des tarifs réglementés, heures pleines / heures creuses, 6 kVA](https://www.cre.fr/fileadmin/Documents/Open_data/Marches_de_detail/Option_HPHC.csv) | 2026-08-01 | page ouverte |  |
| prixCreux | 0,1589 €/kWh TTC | [CRE, historique officiel des tarifs réglementés, heures pleines / heures creuses, 6 kVA](https://www.cre.fr/fileadmin/Documents/Open_data/Marches_de_detail/Option_HPHC.csv) | 2026-08-01 | page ouverte |  |
| prixVente | 0,011 €/kWh HT | [photovoltaique.info, arrêté du 1er juin 2026 (surplus, ≤ 100 kWc)](https://www.photovoltaique.info/fr/tarifs-dachat-et-autoconsommation/tarifs-dachat/arrete-tarifaire-en-vigueur/tarifs-de-vente-et-primes-autoconsommation-100kwc/) | 2026-06-01 | page ouverte | Demandes de raccordement complètes depuis le 5 juin 2026. Contrat de 20 ans. Prime à l’autoconsommation supprimée. |
| fraisVente | 11,81 € TTC/an | [CRE, TURPE 7 : 9,84 € HT par an de gestion en plus dès que du surplus part au réseau, TVA 20 % ajoutée](https://www.cre.fr/fileadmin/Documents/Deliberations/2026/260521_2026-105_Evolution_TURPE_7_HTA-BT.pdf) | 2026-05-21 | page ouverte | Facturés avec l’abonnement, même si on donne le surplus. À 1,1 centime, il faut vendre environ 1 070 kWh par an pour les couvrir. |
| indexationVente | 0,02 par an | [photovoltaique.info, arrêté du 1er juin 2026](https://www.photovoltaique.info/fr/tarifs-dachat-et-autoconsommation/tarifs-dachat/arrete-tarifaire-en-vigueur/tarifs-de-vente-et-primes-autoconsommation-100kwc/) | 2026-06-01 | page ouverte |  |
| haussePrix | 0,02 par an | [Hypothèse prudente ; le kWh Base 6 kVA est passé de 0,1503 € (août 2016) à 0,2001 € (août 2026), soit 2,9 % par an](https://baremes.ipp.eu/parameters/tarifs-reglementes-energie/tarifs_energie.tarifs_reglementes_edf.prix_unitaire_base_edf_ttc/table/) | 2026 | choix du jeu | Personne ne connaît les prix des 20 prochaines années. Le passé a été irrégulier : pic à 0,2516 € en février 2024, puis baisse. |
| coutKit | 580 € TTC/kWc, à poser soi-même | [Selectra, relevé de janvier 2026 : 290 € en moyenne pour un kit de 500 Wc à brancher](https://selectra.info/energie/solaire/kit-panneaux) | 2026-01 | extrait | Comparateur commercial, sans batterie. Les prix vont du simple au double, et les fixations peuvent s’ajouter. |
| coutPose3 | 7 000 € | [photovoltaique.info : 6 000 à 8 000 € TTC, pose et démarches comprises, hors batterie](https://www.photovoltaique.info/fr/preparer-un-projet/quel-modele-economique/connaitre-les-couts-et-evaluer-la-rentabilite/couts-dinvestissement/) | 2026-12-25 | page ouverte | Milieu de la fourchette 2026. Sert à l’atelier, pas au jeu. |
| coutPose6 | 11 250 € | [photovoltaique.info : 10 000 à 12 500 € TTC, pose et démarches comprises, hors batterie](https://www.photovoltaique.info/fr/preparer-un-projet/quel-modele-economique/connaitre-les-couts-et-evaluer-la-rentabilite/couts-dinvestissement/) | 2026-12-25 | page ouverte | Milieu de la fourchette 2026. Sert à l’atelier, pas au jeu. |
| provisionOnduleur | 300 €/kWc | [photovoltaique.info : provisionner 0,3 €/Wc pour une installation résidentielle](https://www.photovoltaique.info/fr/preparer-un-projet/quel-modele-economique/connaitre-les-couts-et-evaluer-la-rentabilite/couts-de-fonctionnement/) | 2026-12-25 | page ouverte | Sert à l’atelier pour 6 kWc. Pour 3 kWc, l’atelier prend les 1 500 € du même site. |
| vieOnduleurMoyenne | 15 ans | [Service-Public : durée de vie moyenne de 15 ans](https://www.service-public.gouv.fr/particuliers/vosdroits/F31487) | 2026-12-01 | page ouverte | Sert à l’atelier. Le jeu fait tomber l’onduleur plus tôt, pour la surprise. |
| coutPanneaux | 2000 € TTC/kWc posé | [photovoltaique.info : 1,4 à 2,3 € TTC/Wc entre 3 et 9 kWc ; 6 000 à 8 000 € pour 3 kWc posés](https://www.photovoltaique.info/fr/preparer-un-projet/quel-modele-economique/connaitre-les-couts-et-evaluer-la-rentabilite/couts-dinvestissement/) | 2026-12-18 | page ouverte | Bas de la fourchette des 3 kWc. Dans le jeu on achète 1 kWc à la fois ; en vrai, une si petite pose coûterait sans doute plus cher au kWc. |
| coutBatterie | 600 € TTC/kWh installé | [ADEME, citée par photovoltaique.info : 500 à 700 € TTC par kWh installé](https://www.photovoltaique.info/fr/actualites/detail/publication-rapport-de-lademe-concernant-le-secteur-des-batteries-residentielles/) | 2026-12-04 | page ouverte | Milieu de la fourchette. Une petite batterie coûte souvent plus cher au kWh. |
| coutPilotage | 500 € posé | [Routeur solaire : 250 à 700 € posé](https://www.potentielsolaire.com/routeur-solaire-chauffe-eau) | 2026 | extrait |  |
| coutOnduleur | 500 €/kWc | [photovoltaique.info : environ 1 500 € TTC posé pour 3 kW](https://www.photovoltaique.info/fr/preparer-un-projet/quel-modele-economique/connaitre-les-couts-et-evaluer-la-rentabilite/couts-de-fonctionnement/) | 2026 | page ouverte | La même page conseille aussi de mettre de côté 0,3 €/Wc, un chiffre plus bas. |
| vieOnduleur (repère) | 12 ans | [photovoltaique.info : 10 ans par prudence ; près de 2 sur 3 encore sans panne à 15 ans](https://www.photovoltaique.info/fr/realiser-une-installation/choix-du-materiel/les-onduleurs-photovoltaique/duree-de-vie-des-onduleurs/) | 2026 | page ouverte | Choix dans la fourchette. |
| productionAnnuelle | 1100 kWh/kWc/an | [Strasbourg, estimations PVGIS citées : 1 082 à 1 141](https://re.jrc.ec.europa.eu/pvg_tools/fr/) | 2026 | extrait |  |
| partEte | 0,74 part avril à octobre | [Strasbourg, 12 mois d’une estimation PVGIS citée par des installateurs](https://re.jrc.ec.europa.eu/pvg_tools/fr/) | 2026 | extrait | PVGIS, l’outil officiel européen, était en panne le jour de la vérification. |
| usurePanneaux | 0,005 par an | [photovoltaique.info : perte médiane de 0,36 à 0,67 % par an](https://www.photovoltaique.info/fr/realiser-une-installation/choix-du-materiel/caracteristiques-des-panneaux-photovoltaiques/performance-des-modules-photovoltaiques/) | 2026 | page ouverte |  |
| viePanneaux (repère) | 30 ans | [photovoltaique.info, analyse du cycle de vie](https://www.photovoltaique.info/fr/info-ou-intox/les-enjeux-environnementaux/analyse-du-cycle-de-vie/) | 2026 | page ouverte |  |
| vieBatterie (repère) | 15 ans | [Guides 2026 : 10 à 20 ans ; garantie Enphase 5P : 15 ans ou 6 000 cycles, au moins 60 % de capacité](https://www.batterie-stockage.fr/batterie-solaire-prix-2026.html) | 2026 | extrait | Choix dans la fourchette. Beaucoup de garanties s’arrêtent à 10 ans. |
| usureBatterie | 0,025 capacité perdue par an | [RWTH Aachen, Nature Energy 2024 : 2 à 3 points de capacité par an, 21 batteries suivies jusqu’à 8 ans](https://ideas.repec.org/a/nat/natene/v9y2024i11d10.1038_s41560-024-01620-9.html) | 2024 | extrait | Milieu de la fourchette. Systèmes allemands installés à partir de 2015, donc plus anciens que ceux vendus en 2026. |
| rendementBatterie | 0,9 aller-retour | [Enphase IQ Battery 5P (LFP) : 90 % en courant alternatif, selon Hello Watt et EnergySage](https://www.hellowatt.fr/la-boutique/solaire/batterie-solaire/enphase/iq-5p) | 2026 | extrait | Donnée commerciale d’un seul modèle, pas une mesure indépendante chez des particuliers. |
| ballon (repère) | 1300 kWh/an, foyer moyen | [ADEME, chauffe-eau électrique classique](https://agirpourlatransition.ademe.fr/particuliers/economiser/energie/consommation-appareils-menagers) | 2026 | extrait | Simple repère : le jeu calcule l’eau chaude à partir des douches de chaque famille, soit 1 200 à 2 400 kWh/an. |
| machine | 413 kWh/an | [ADEME, moyennes par appareil : lave-linge 91 + lave-vaisselle 141 + sèche-linge 181](https://agirpourlatransition.ademe.fr/particuliers/economiser/energie/consommation-appareils-menagers) | 2026 | extrait | Somme faite pour le jeu : tous les foyers n’ont pas les trois appareils. |
| voiture | 2000 kWh/an | [SDES : 11 600 km par an en moyenne (toutes voitures) ; ADEME : 12 à 24 kWh/100 km](https://www.statistiques.developpement-durable.gouv.fr/40-millions-de-voitures-en-circulation-en-france-au-1er-janvier-2026) | 2026 | choix du jeu | Calcul du jeu : 11 600 km à environ 17 kWh/100 km. Le 17 est un choix dans la fourchette ADEME, pertes de recharge non comptées à part. |
| abonnement | 190,81 € TTC/an | [CRE, historique officiel des tarifs réglementés, heures pleines / heures creuses, 6 kVA](https://www.cre.fr/fileadmin/Documents/Open_data/Marches_de_detail/Option_HPHC.csv) | 2026-08-01 | page ouverte | Le même avec ou sans panneaux : il ne change pas le résultat du jeu. |
| puissanceBallon | 2 kW | [Résistance courante d’un chauffe-eau de 150 à 200 L](https://eau.selectra.info/consommation/chauffe-eau) | 2026 | extrait |  |
| consommationAnnuelle (repère) | 4500 kWh/an | [CRE : client résidentiel moyen au tarif réglementé](https://www.cre.fr/fileadmin/Documents/Communiques_de_presse/2026/260716_CP_TRVE_Aout_2026.pdf) | 2026-07-16 | extrait |  |
| coutThermo | 3000 € posé | [Chauffe-eau thermodynamique : 2 000 à 5 000 € pose comprise selon JeChange, 1 290 à 4 530 € selon Selectra](https://www.jechange.fr/energie/chauffage/chauffe-eau-thermodynamique) | 2026-12 | extrait | Choix dans la fourchette, sans compter les aides. |
| coutBallon | 1000 € posé | [Chauffe-eau électrique classique : 500 à 1 500 €](https://climate.selectra.com/fr/renovation-energetique/chauffe-eau/electrique) | 2026-12 | extrait | Milieu de la fourchette. Dans le jeu, on ne compte que la différence avec le thermodynamique quand le vieux ballon lâche. |
| copThermo | 3 fois moins de courant | [ADEME citée par Selectra : environ 810 kWh par an au lieu de 2 420 pour trois personnes](https://selectra.info/energie/renovation-energetique/chauffe-eau/thermodynamique/consommation) | 2026-12 | extrait |  |
| coutVisite | 200 € par visite | [photovoltaique.info : quelques centaines d’euros ; un passage tous les cinq ans améliore la longévité, un entretien annuel n’est pas nécessaire](https://www.photovoltaique.info/fr/preparer-un-projet/quel-modele-economique/connaitre-les-couts-et-evaluer-la-rentabilite/couts-de-fonctionnement/) | 2026-12-25 | page ouverte | Bas de la fourchette. Le même site conseille ailleurs de ne pas dépasser 10 % de ce que l’installation rapporte en un an. |
| franchise | 250 € | [Franchise d’une assurance habitation avec panneaux : 100 à 500 €](https://www.france-epargne.fr/academy/assurance-habitation/assurance-panneaux-solaires-le-guide-complet-2025) | 2025 | extrait | Choix dans la fourchette. Tous les contrats ne couvrent pas la grêle de la même façon. |
| pommeau | 30 € | [TCS, tests de pommeaux économes : 30 à 60 francs suisses](https://www.tcs.ch/fr/tests-conseils/tests/home/pommeaux-douche-economiques.php) | 2026-12 | extrait | Un pommeau courant donne 12 à 20 litres par minute, un modèle économe 6 à 8. Le jeu compte 40 % d’eau en moins. |
| doucheLongue | 100 litres | [ADEME : une douche de 15 minutes peut demander jusqu’à 100 litres](https://agirpourlatransition.ademe.fr/particuliers/conso/astuces-economiser-leau-a-maison-alleger-factures) | 2026-12 | extrait |  |
| frigo | 346 kWh/an | [ADEME citée par plusieurs guides : réfrigérateur combiné moyen](https://selectra.info/energie/guides/conso/refrigerateur) | 2026-12 | extrait |  |
| frigoNeuf | 230 kWh/an | [Selectra : réfrigérateur combiné neuf de classe C ou D](https://selectra.info/energie/guides/conso/refrigerateur) | 2026-12 | extrait |  |
| frigoSobre | 110 kWh/an | [Kelwatt : réfrigérateur combiné neuf de classe A, 108 à 110 kWh par an](https://www.kelwatt.fr/guide/conso/classe-energetique/frigo) | 2026-12 | extrait | L’écart de prix avec un modèle courant (150 €) est une hypothèse du jeu : nous n’avons pas trouvé de source. |
| piscine | 437 kWh/an | [Ekwateur : bassin de 20 m³](https://ekwateur.fr/blog/ma-consommation-d-energie/consommation-pisicne/) | 2026-12 | extrait | Pompe seulement, sans chauffage de l’eau. Les estimations varient beaucoup selon la pompe. |

## Règles et habitudes (hors `donnees.ts`)

Citées dans `src/ui/calcul.ts` (constante `REGLES`) et utilisées dans `src/moteur/foyers.ts`. Toutes lues sur la page.

| Fait | Source | Date |
|---|---|---|
| 8 heures creuses par jour, au moins 5 d'affilée la nuit, 3 au plus l'après-midi | [CRE, annexe « Focus sur l'évolution du placement des heures creuses »](https://www.cre.fr/fileadmin/Documents/Communiques_de_presse/2025/250206_Annexe_CP_TURPE_7_HPHC.pdf) | 06/02/2025 |
| 14,5 millions de foyers ont l'option ; 11 millions doivent voir leurs heures bouger | même annexe | 06/02/2025 |
| Été : 1er avril au 31 octobre. Hiver : 1er novembre au 31 mars | même annexe | 06/02/2025 |
| Placées par le gestionnaire du réseau ; à lire sur la facture ou l'espace client ; un ballon qui démarre deux fois ne change rien au confort | [CRE, questions et réponses](https://www.cre.fr/fileadmin/Documents/Communiques_de_presse/2025/250206_FAQ_HP-HC.pdf) | 06/02/2025 |
| Plages permises. Hiver : 21 h à 7 h et 11 h à 17 h. Été : 23 h à 7 h et 10 h à 18 h | [photovoltaique.info](https://www.photovoltaique.info/fr/actualites/detail/heures-creuses-evolution-au-1er-decembre-2026/), même découpage que le schéma de la CRE | 01/12/2026 |
| Changement étalé de novembre 2025 à 2027 (« fin 2027 » pour la CRE, « octobre 2027 » pour photovoltaique.info) | les deux | 2025 et 2026 |
| Tapage nocturne de 22 h à 7 h, amende de 450 € au plus ; pas d'interdiction générale de faire tourner une machine | [Service-Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F612) | 24/10/2025 |
| Heures où une maison consomme : profil RES1 d'Enedis | [CRE, construction des tarifs](https://www.cre.fr/documents/open-data/construction-des-tarifs-reglementes-de-vente-delectricite.html) | 2025 |
| Batterie « rarement rentable » pour l'autoconsommation en France | [photovoltaique.info](https://www.photovoltaique.info/fr/realiser-une-installation/choix-du-materiel/batteries-stockage-virtuel-et-autres-accesoires/les-batteries/) | 19/11/2026 |

Le texte de la CRE cite « 7 h à 11 h ou 17 h à 23 h » comme heures à déplacer. Son schéma est plus fin : 7 h à 11 h et 17 h à 21 h l'hiver, 7 h à 10 h et 18 h à 23 h l'été.

### Horaires des trois familles

| Famille | Été | Hiver | Exemple de la CRE copié |
|---|---|---|---|
| Nora, Paul et Lili | 1 h à 6 h, 12 h 30 à 15 h 30 | 22 h à 6 h | « Maria », nouveau placement |
| Josette et Marcel | 23 h à 7 h | 23 h à 7 h | « Laurie », sans changement |
| Awa, Moussa et Inès | 1 h 30 à 7 h, 14 h à 16 h 30 | pareil | « Karim », nouveau placement |

## Estimations faites pour le jeu, sans source directe

- Consommation de base de chaque famille (± 25 %), litres des douches, température de l'eau froide, rythmes de vie.
- Courbes « dehors » et « nuit » : tirées du profil RES1, pas mesurées. « Présents » vient des week-ends du même profil.
- Courbe du soleil : calcul de géométrie solaire pour Strasbourg, plein sud, 35°, sans ombre.
- 80 % du soleil utilisable sert sur le moment ; effet du temps sur la saison ; moral ; force et date des événements. Voir `src/moteur/hypotheses.ts`, `famille.ts` et `src/evenements/index.ts`.
- Vie de la famille (bébé, ado, télétravail, piscine, frigo…) : ordres de grandeur plausibles, sans mesure. Écart de prix entre deux frigos : 150 €. Panneaux sales : 8 % de moins. Vendeur à la porte : 2 fois le vrai prix.
- Ballon de 150 litres chez Nora et chez Awa : un peu juste exprès. Avec 200 litres, aucune douche n'est tiède dans le jeu, quelle que soit l'heure (vérifié sur les 48 départs, été et hiver).

## Ce que la hausse des prix change

60 parties par famille, compte moyen après 20 ans (moteur du 26 décembre 2026).

| Hausse par an | Nora, attentif | Josette, attentif | Awa, attentif | Petit kit seul (Nora, Josette, Awa) |
|---|---|---|---|---|
| 0 %, sans hausse surprise | + 3 397 € | + 1 330 € | + 1 758 € | + 3 531 €, + 1 743 €, + 2 098 € |
| 2 % (retenu, surprises comprises) | + 5 182 € | + 2 624 € | + 3 200 € | + 4 808 €, + 2 610 €, + 3 071 € |
| 3 % | + 6 300 € | + 3 452 € | + 4 118 € | + 5 618 €, + 3 170 €, + 3 685 € |

La page dit « 1 300 à 1 800 € plus bas ». À refaire si l'équilibre du jeu change.
« Attentif » = petit kit puis deux panneaux posés. Dans ces montants, les gestes de la famille comptent pour environ 2 700, 400 et 1 000 €.

Deux panneaux posés à 2 000 €, au bout de 20 ans : + 10 à + 370 € dans le jeu, après le petit kit et pannes comprises ; + 230 à + 500 € avec le calcul de l'atelier, remboursés en 18 ou 19 ans, onduleur compris.

## Reste à vérifier

1. **Tout ce qui est en « extrait »**, d'abord la production et la part d'été dans PVGIS, puis les consommations ADEME et la durée de vie des batteries.
2. **Sites refusés par le réseau de la session** : ademe.fr, edf.fr, enedis.fr, insee.fr, statistiques.developpement-durable.gouv.fr, selectra.info. PVGIS (re.jrc.ec.europa.eu) affichait une page de panne.
3. **Rapport ADEME sur les batteries** : lu à travers photovoltaique.info, pas en direct.
4. **Prix d'un chantier de 1 kWc** : aucun prix français publié trouvé. Le jeu garde 2 000 €/kWc, donc il est trop généreux pour les petits achats.
5. **Pilotage** : 500 € vient d'une fourchette pour un routeur de chauffe-eau. Le jeu pilote aussi la machine et la voiture.
6. **Prix du courant** : la grille retenue date du 1er août 2026. À relire dès qu'une nouvelle est publiée.
7. **Petit kit à poser soi-même** : 290 € vient d'un comparateur commercial, lu en extrait. D'autres sites vont de 199 € à 800 € pour 500 à 900 Wc. Chercher un prix chez une source indépendante.
8. **Atelier** : le mélange de jours clairs et gris et la moitié des décalages rattrapée par la batterie (`src/moteur/atelier.ts`) sont des hypothèses. Une mesure réelle par jour, à Strasbourg, les remplacerait.
9. **Prix des batteries** : 500 à 700 €/kWh selon l'ADEME, 300 à 500 €/kWh selon la page des coûts de photovoltaique.info. Le jeu garde 600.
