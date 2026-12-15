# Complétion de Yomi no Kage

[Les sept actes en 2D et en FPS](parcours-2d-fps.jpg) · [Chronique à 100 %](chronique-100.jpg) · [Bestiaire de campagne](bestiaire-campagne.jpg) · [Bestiaire des annexes](bestiaire-annexes.jpg) · [Les cinq sauvetages](sauvetages.jpg) · [Leurs personnages](bestiaire-sauvetages.jpg)

**La campagne alpha atteint sa fin en trois traversées assistées.** Il reste à vérifier la durée et l’équilibrage en partie naturelle. La référence visuelle est celle du dépôt, avec les profils historiques et les contraintes de la [vague 02](FPS_AUTHORED_VAGUE_02.md). La [feuille de route](../GAME_DESIGN_ROADMAP.md) fixe les critères de la version 1.0.

## Où suivre les chiffres

- **En partie**, ouvrir le refuge avec `C`. Le premier compteur suit la chronique sur 100. Le second indique la part de la route principale parcourue. Les pourcentages sont arrondis à l’entier inférieur.
- **Dans [l’artbook](../assets.html)**, ouvrir « Vues FPS dessinées », puis un acte, une annexe ou un sauvetage. Choisir un personnage et « Comparer les 8 vues ». Le choix de l’animation et de la pose s’applique aux huit angles. Sélectionner une vignette pour l’agrandir. Les légendes distinguent les dessins, les profils historiques et les projections.
- **Depuis la racine du dépôt**, `node tools/audit-completion.mjs` produit le tableau suivant. L’option `--json` donne aussi les identifiants qui manquent à chaque mission et les totaux des décors, plateformes et portails.

## Comment atteindre 100 % en jeu

| Étapes | Points |
|---|---:|
| Zones sécurisées, objectif inclus | 28 |
| Sceaux de campagne | 7 |
| Foyers activés | 28 |
| Fragments du Yomi | 21 |
| Caches FPS | 7 |
| Sceaux anciens | 2 |
| Intérieurs secrets purifiés | 3 |
| Contrats remis | 4 |
| **Chronique complète** | **100** |

La route principale correspond aux deux premières lignes, soit 35 étapes. Les pourcentages par acte incluent l’exploration locale. Sélectionner un acte débloqué pour retrouver les éléments manquants dans le journal. Une coche confirme la route principale de l’acte, une étoile son exploration à 100 %. Les quatre contrats sont communs aux actes. Les déblocages du dōjō, dont certains sont automatiques, ont leur propre compteur.

Après la victoire, choisir « Poursuivre l’exploration » ou « Exploration libre » au titre. Le bilan de la chronique, les indices du journal et le Chemin des foyers permettent de retrouver les étapes manquantes. L’ancienne fin de Kurokawa, antérieure aux sept actes, ne déverrouille pas cette reprise.

Deux des trois traversées assistées ont atteint 100/100. Dans l’une, la chronique était complète dès la victoire. L’autre a repris à 63/100 après la victoire et terminé les collectes, les cinq annexes et les contrats. Ce résultat vérifie la progression du joueur. Il ne mesure pas l’état de production de la version 1.0.

Le bouton « Arsenal · Dōjō » signale les récompenses en attente et ouvre la collection. Sur la sauvegarde de l’épilogue, le retrait des 45 récompenses a porté l’arsenal de 8 à 53 entrées sur 53. Au retour dans le refuge, la victoire et les 100 points étaient toujours acquis.

## Campagne par acte

| Acte | Zones | Objectifs | Foyers | Boss ciblés | Fragments | Ennemis 2D | Missions FPS | Ennemis FPS | Vues dessinées |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3 | 3 | 3 | 1 | 3 | 17 | 1 | 7 | 30/30 (100 %) |
| 2 | 3 | 3 | 3 | 1 | 3 | 17 | 1 | 8 | 24/24 (100 %) |
| 3 | 4 | 4 | 4 | 1 | 3 | 22 | 1 | 8 | 30/30 (100 %) |
| 4 | 4 | 4 | 4 | 1 | 3 | 21 | 1 | 8 | 30/30 (100 %) |
| 5 | 5 | 5 | 5 | 2 | 3 | 26 | 1 | 7 | 30/30 (100 %) |
| 6 | 4 | 4 | 4 | 1 | 3 | 22 | 1 | 9 | 24/24 (100 %) |
| 7 | 5 | 5 | 5 | 2 | 3 | 27 | 1 | 10 | 24/24 (100 %) |
| Total | 28 | 28 | 28 | 9 | 21 | 152 | 7 | 57 | 180/180 (100 %) |

Les colonnes d’ennemis comptent les apparitions sur la route principale. Les vues FPS comptent les personnages distincts des missions obligatoires. Un même personnage peut servir dans plusieurs actes. Le total dédupliqué couvre 30 personnages. Les cinq missions historiques et les cinq sauvetages sont comptés séparément.

## Exploration par acte

Les parcours en hauteur utilisent 20 appuis supplémentaires. Chacun rejoint
la rue après la collecte d’un fragment. Les 37 sauts ont été enchaînés sans
sprint ni ennemis. Dans les intérieurs, la colonne « Détour » mesure le
supplément de cases du plus court trajet de l’entrée à l’autel en passant
par le coffre. Elle ignore les combats.

| Acte | Départ du parcours en hauteur | Cases FPS praticables | Détour |
|---|---|---:|---:|
| I | Forêt noyée de Kai | 155 | +12 |
| II | Bambouseraie de Shigure | 238 | +20 |
| III | Rizières de Tsuru | 262 | +28 |
| IV | Ruelle des puits | 240 | +38 |
| V | Résidence du daimyō | 282 | +18 |
| VI | Tokyo contemporain — quarantaine Yomi | 304 | +12 |
| VII | Neo-Edo — secteur du Shōgun Zéro | 367 | +20 |

Le **Chemin des foyers**, dans le refuge avec `C`, relie les zones sécurisées
dont le foyer a été activé et le sceau éventuel purifié. Le journal donne un
indice par coffre. Chaque cache rapporte 250 points, une cendre du Yomi et
jusqu’à 12 PV. Les collectes sont sauvegardées. Les traces sur le plan FPS
durent le temps de la session. À proximité de l’autel, `E` marque les positions
des ennemis à cet instant. Les marques disparaissent à leur mort.

## Les cinq sauvetages

Chaque acte donne désormais accès à au moins un intérieur facultatif. Les actes IV et V conservent leurs cinq intérieurs historiques. Dans les cinq autres actes, le Chemin des foyers signale les destinations où un sauvetage reste à faire.

| Acte | Zone de départ | Sauvetage | Cases praticables | Gardes | Points de score |
|---|---|---|---:|---:|---:|
| I | Camp abandonné des bûcherons | Le feu de garde | 148 | 6 | 1 200 |
| II | Chemin des tiges creuses | La cour des carillons | 172 | 6 | 1 400 |
| III | Route du moulin | Les vannes du moulin | 176 | 6 | 1 600 |
| VI | Station de métro condamnée | Le quai fantôme | 169 | 6 | 1 800 |
| VII | Ruines du maglev | Le relais des disparus | 185 | 7 | 2 000 |
| **Total** | | **5 missions** | **850** | **31** | **8 000** |

Trois sauts mènent à chaque portique. Les plateformes sont accessibles depuis la rue, où le passage reste libre. Les piliers et les câbles soutiennent les passerelles. Les points lumineux devant et derrière les lanternes se déplacent à deux vitesses avec la caméra. Le mode de réduction des mouvements les masque.

Entrer avec `E`, puis suivre les deux repères roses sur le plan FPS. Les lanternes se ramassent au contact. À l’autel doré, `E` libère les esprits et dissipe les gardes survivants. Ces derniers ne rapportent aucune élimination. Les ressources et les points sont attribués une seule fois. La lumière du portique passe au vert et le journal révèle le dénouement.

Pour se replier, utiliser `V` ou interagir au point de départ. Le refuge et l’écran de fin affichent les sauvetages sur cinq et les lanternes sur dix. Ces bonus laissent la chronique sur 100 et la route principale sur 35. L’épilogue a atteint **5/5 et 10/10** en conservant ses **100/100**, y compris après un repli, une défaite et une reprise. La simulation a suivi des chemins évitant les cases des gardes immobiles. Les combats en temps réel restent à équilibrer.

## Mesures de la version locale

| Domaine | Résultat | Portée de la vérification |
|---|---|---|
| Progression | 7/7 actes, 28/28 zones, 28/28 objectifs, 28/28 foyers, 7/7 sceaux | Trois parcours avec la logique du jeu, les transitions et la fin. La première traversée se déplace en 2D au clavier. Le test peut positionner le joueur et rapproche les ennemis à un point de vie. |
| Missions FPS | 7 principales, 5 historiques et 5 sauvetages | Les sept plans de campagne contiennent 1 848 cases praticables sur 3 208. Accès aux 57 ennemis et aux sept autels au clavier avec IA figée et ennemis à 1 PV. Les 56 captures montrent 17 entrées, 17 rencontres, 17 autels et 5 lanternes. |
| Rencontres | 152 placements 2D, 57 FPS obligatoires, 43 historiques, 31 en sauvetage | 209 éliminations sur les deux parcours principaux, 252 avec les missions historiques. Neuf boss liés à un objectif et 25 cibles d’interaction. |
| Sauvegarde | Reprises sur plusieurs actes, morts et retours en arrière | La sauvegarde conserve les éliminations et empêche les doubles récompenses. Tests de quota, de migration et de conservation des réglages. Le secours en mémoire reste temporaire. |
| Exploration 2D | 246/246 plateformes, 7/7 parcours de fragments et 5/5 accès aux sauvetages | Simulation à 33 et 16,67 ms, sans ennemis. Contrôle spatial de 552 placements et vérification des 27 liaisons dans les deux sens. La campagne a 62 portails. |
| Décors | 28 ambiances, 218 éléments modulaires, 4 panoramas supplémentaires | 84 captures. Vérification des cadrages, des proportions, des demi-tours et de la réduction du mouvement. Les extérieurs utilisent quatre plans. Huit zones exploitent les nouveaux panoramas. |
| Journal et refuge | 21/21 fragments, 7/7 caches, 4/4 contrats, 3/3 intérieurs secrets | Collecte, rechargement et remise unique vérifiés. Les 28 foyers deviennent accessibles. Le test de voyage couvre la pause et une reprise entre les actes I et VII. |
| Dōjō | 53/53 entrées accessibles avant la dernière arène | Trois au départ. En ouvrant le dōjō avec `I`, les paliers de campagne donnent 9, 15, 22, 30, 39, 45 puis 53 entrées disponibles. Tests avec progression simulée. |
| Animation 2D | 106 personnages, 530 planches, 3 180 poses | Cinq animations de base par personnage. Akio dispose aussi de cinq planches FPS de base. Les mouvements spécialisés restent à dessiner. |
| Bestiaire FPS | 105/105 ennemis, 840 banques, 4 200 planches, 25 200 poses | Le moteur peut charger huit angles pour chaque ennemi. Cette mesure inclut les projections. |
| Pack modulaire | 34 254 PNG et 401 fichiers JSON | Validation sans erreur après reconstruction du registre et vérification du cache de poses local. |
| Vues FPS indépendantes | **180/180 en campagne**, **144/144 dans les annexes**, **150/150 en sauvetage**, **360/630 au total (57,14 %)** | Six orientations par personnage, hors profils. Les 60 personnages des 17 missions passent le contrôle strict. Il vérifie 480 banques, 2 400 planches et 14 400 poses, profils inclus. |
| Son | 7 motifs, 7 ambiances, 9 variations de boss, 10 effets liés aux objectifs | Déclenchements dans les 28 zones et rendu numérique contrôlés. Le mixage complet demande encore une écoute humaine. |
| Commandes | 21 commandes clavier et 16 boutons de manette réaffectables | Axes fixes. Manette simulée, déconnexion, veille, menus et huit configurations tactiles dans Chromium. |
| Chargement | 35,96 Mo puis 6,57 Mo au titre, hors HTML | Mesures locales à froid dans Chromium. Trois PNG au lieu de 47, aucune planche directionnelle. Le registre compressé pèse environ 867 ko. Les tests couvrent la reprise après erreur HTTP 503 et le repli sur le JSON. |
| Distribution | 5 067/5 067 URL locales accessibles | Les ressources du tag distant `authored-fps-v1` restent inchangées. Aucun déploiement de cette passe. |

Le chronomètre suit le temps actif de chaque acte en 2D et FPS. La pause, le journal et le dōjō suspendent le décompte. Pour une ancienne sauvegarde, le total antérieur reste acquis et le détail par acte commence à la première reprise avec cette version. Les tests automatiques accélèrent la simulation et ne fournissent aucune mesure de durée humaine.

## Dessins et fidélité visuelle

Les 30 personnages de la campagne et les 24 des annexes ont 12 personnages en commun. Les sauvetages ajoutent 18 personnages aux 42 précédents et réemploient sept personnages des actes VI et VII. Sur les **131 apparitions** observées dans les 17 intérieurs, on compte donc **60 personnages distincts et 360/360 vues dessinées**. Le test Chromium compare chaque apparition avec la distribution prévue pour la mission.

Chaque atlas contient cinq animations de six poses. Depuis le bilan à 252 vues, 18 personnages ont reçu **108 atlas ImageGen supplémentaires**, soit 3 240 poses. Les profils historiques sont conservés. Le moteur adapte leur échelle pose par pose en gardant les pieds au sol. L’audit vérifie la provenance des PNG, repère les fichiers identiques et exclut les projections.

| Famille du bestiaire | Personnages couverts | Vues dessinées | Couverture | Vues restantes |
|---|---:|---:|---:|---:|
| Historiques | 6/6 | 36/36 | 100 % | 0 |
| Ordinaires | 22/22 | 132/132 | 100 % | 0 |
| Spéciaux | 24/24 | 144/144 | 100 % | 0 |
| Sous-boss | 8/21 | 48/126 | 38,10 % | 78 |
| Boss | 0/22 | 0/132 | 0 % | 132 |
| Géants | 0/10 | 0/60 | 0 % | 60 |
| **Bestiaire entier** | **60/105** | **360/630** | **57,14 %** | **270** |

Ces familles viennent du registre graphique. Un personnage peut jouer le rôle de boss sans appartenir à la famille « Boss ». Le daimyō du donjon est ainsi classé parmi les historiques. Les 45 personnages qui utilisent encore des projections ne figurent dans aucune des 17 missions FPS. Ils représentent 270 vues à réaliser, soit 8 100 poses. Le contrôle strict global signale aussi 67 comparaisons de silhouettes en miroir. Ces diagnostics peuvent concerner les mêmes vues.

Les contrôles automatisés mesurent la couverture et la cohérence technique. Ils ne certifient pas la ressemblance au pixel près. L’alternance des appuis reste parfois peu lisible sur les diagonales du Hatamoto et du Gardien. L’ourlet du Navetteur varie selon la foulée. À fort zoom, des pixels violets sombres restent visibles sur certains contours du rōnin. Les deux profils de la miko, historiquement nommés à l’envers, sont affichés dans le bon sens en jeu et dans l’artbook. Les raccords entre angles, les gestes et les points d’attache restent à revoir en mouvement.

## Contrôles reproductibles

Les contrôles suivants utilisent Node.js, Python et Pillow depuis la racine du dépôt sous Bash.

```bash
set -e
python3 tools/materialize-frame-cache.py
for test in *smoke-test.js tools/*smoke-test.mjs; do node "$test"; done
node tools/audit-completion.mjs --json
node tools/audit-completion.mjs --validate-mission-art
node tools/validate-modular-pack.mjs
node tools/verify-modular-registry.mjs
node tools/build-directional-authoring-prompts.mjs --check
python3 tools/validate-2d-spatial.py
python3 tools/validate-fps-player.py
python3 tools/validate-fps-enemies.py
python3 tools/sprite_pipeline.py validate --root assets/modular
```

L’option `--validate-mission-art` contrôle les 17 missions. L’option `--validate-campaign-art` limite ce contrôle aux sept missions obligatoires. Utiliser `--json` pour obtenir le détail par famille.

Pour vérifier le jeu servi par `python3 -m http.server 8765`, les tests suivants utilisent Chromium et Playwright. Les captures FPS produisent aussi un fichier `coverage.json` qui recense les apparitions observées. Le dernier programme requiert la version Python de Playwright et produit la galerie dans `tmp/`.

```bash
node tools/verify-http-assets.mjs http://127.0.0.1:8765/
for test in tools/test-*browser.cjs; do node "$test" http://127.0.0.1:8765/; done
node tools/capture-fps-levels.cjs http://127.0.0.1:8765/
python3 tools/capture-2d-spatial.py
```

Pour contrôler l’objectif artistique complet, lancer séparément `python3 tools/validate-fps-authored-directions.py --max-examples 1`. Cette commande renvoie actuellement un code d’échec. Les 20 tests JavaScript de la racine, le test d’audit des sources et les cinq scénarios Chromium passent.

## Conditions encore ouvertes pour la 1.0

- Compléter et inspecter les vues du bestiaire, les animations spéciales d’Akio et les attaches des accessoires en mouvement.
- Éprouver les neuf combats de boss sans assistance, la variété des comportements, les choix d’équipement et l’économie du refuge en partie réelle.
- Chronométrer au moins cinq personnes qui découvrent la campagne. L’objectif de huit à dix heures reste à démontrer.
- Contrôler le son, la lisibilité et la fluidité sur téléphone et manette physiques, y compris pendant les foules et les grands combats.
- Vérifier la parité entre la version testée et les ressources publiées lors de la prochaine livraison.
