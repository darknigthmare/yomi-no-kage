# Raccords du décor et prise en main des armes

[Comparer cinq scènes avant et après correction](audit-raccords.jpg)

Les captures de gauche proviennent de la révision `39cab422`. Celles de droite reprennent les mêmes cadrages. Les tailles ci-dessous sont exprimées en pixels du jeu, sur une scène de 640 × 360. Le contrôle des silhouettes utilise aussi la résolution interne de 1 280 × 720.

## Décors et déplacements

| Point vérifié | Observation et correction | Contrôle |
|---|---|---|
| Échelle | Une largeur par défaut de 112 px s’appliquait aussi bien au tonneau qu’à une maison. Sur l’avenue du château, leur largeur passe respectivement à 36 et 175 px. Dans les quatre rizières, la hauteur des gerbes passe de 140 à 62 px. | 552 placements, 104 sprites, 28 zones |
| Raccord au sol | Le moteur arrondit la hauteur avant de soustraire celle-ci à la ligne du sol. Le validateur conserve les deux montants des portiques de transit. | Vérification du point d’ancrage, des proportions et de la présence de pixels opaques dans les trois dernières lignes du rendu interne |
| Façades | Les fins de séquence rétrécissaient, parfois jusqu’à 40 px de haut pour un shōji de 146 px. Le recouvrement est réparti entre les modules. Dans la ruelle, les panneaux passent derrière les chaînes de pluie. | 187 panneaux, 178 raccords sur neuf façades. Les deux autres shōji sont des supports indépendants. |
| Plateformes | 104 surfaces présentaient un vide d’au moins 5 px sous les pieds. Les rebords suivent les collisions, les pilotis s’arrêtent sur le premier support et les longues traverses conservent leurs extrémités. | 264/264 largeurs continues. Sauts hors combat à 33 et 16,67 ms, quatorze détours à fragments et cinq accès de sauvetage |
| Interactions | Dans le métro, le poteau masquait le générateur. Les premiers plans s’estompent près des acteurs. Le jeu trace les objets à ramasser après leur support et les projectiles après le décor. | 25 cibles contrôlées contre les autres décors, 19 éléments de premier plan |
| Accès | Les vides de porte suivent les ouvertures. Les barrières touchent les montants et les marqueurs évitent les rebords. | 62 accès de campagne, cinq annexes et cinq sauvetages, dont 29 barres et 54 chevrons contrôlés |

Les [sept nouveaux parcours](parcours-hauts.jpg) totalisent 32 sauts. Le contrôle spatial couvre les 125 positions de départ et de retour d’Akio et les 152 ennemis. Appliqué aux niveaux de `5206ccc0`, il relève 32 conflits. Huit apparitions d’Akio empiétaient sur des portes, trois sur des plateformes et 21 patrouilles traversaient un foyer. Les niveaux corrigés passent le même contrôle sans conflit.

Dans la forêt, les rizières, Tokyo et Neo-Edo, le moteur atténue les franges violettes ou vertes près des pixels transparents. Sur 48 images de décor corrigées, le test relève 51 596 pixels au moins à demi opaques dont la dominante colorée a diminué de 16 niveaux ou plus. La transparence reste identique pour chaque pixel de ces images. Le test du contact au sol utilise la surface effectivement dessinée.

## Armes et perspective FPS

[Comparer les six arènes des Serments de minuit et les silhouettes sous six angles](serments-de-minuit.jpg)

Les contrôles à 33 et 16,67 ms vérifient que le premier tir de Murasaki touche Akio immobile après la protection d’entrée et qu’un pas de côté permet de l’éviter. Les trois tireurs peuvent riposter après une demi-seconde de pression continue au contact. Les captures montrent les poses au repos.

### Prises d’armes des boss

Les corrections portent sur **216 poses et 432 points de prise**. Les 96 premières couvrent le Maître Nō quand il est touché et le Brigadier pendant l’attaque, avec six images sous huit angles pour chacun. Les 120 suivantes couvrent les dix boss des alliances vus de face, au repos et en marche. La reconstruction vérifie que les deux points de chaque pose se trouvent sur des pixels du personnage. Les points cachés derrière le corps sont estimés à partir du poignet ou de la sortie de manche. Le contrôle dans Chromium à 128 px a vérifié les pivots et le dégagement au sol. Le moteur applique la correction de taille du profil au point d’attache et conserve la taille projetée de l’arme.

- **Akio.** Sur 53 armes et 192 poses hors mort, le test mesure 15 264 contacts, 1 728 montages de chaînes, 4 694 superpositions des mains en FPS et 180 cas de tir. L’écart maximal entre la main et le manche atteint 0,71 pixel à la résolution interne. Sur les quatre poses à main vide, l’arme disparaît dans les 318 cas testés. [Parade et riposte](akio-actions.jpg) · [Combo, rupture de garde et interaction](combo-akio.jpg).
- **Dégagement au sol.** Pour le combo, la rupture et l’interaction, les 38 armes rigides ont été projetées vers la gauche et vers la droite sur 24 poses latérales. Sur ces 1 824 projections, la distance minimale au sol est de 3 pixels avec l’Ōtsuchi. En FPS, les manches d’Akio rejoignent le bas du cadre sur les 24 poses correspondantes.
- **[Permutation d’armes](permutation-akio.jpg).** La dernière pose de rangement et la première de dégainage partagent le même point de prise. La main passe à la ceinture en 2D et au point (249, 343) dans le cadre FPS de 640 × 360. Sur la cinquième pose du dégainage, onze angles ont été comparés sur dix katanas et un wakizashi. Le réglage retenu garde les pointes des dix katanas entre 9 et 23 pixels du haut de l’écran.
- **[Attaques des boss](boss-2d.jpg).** La zone colorée au sol annonce la portée et la direction du coup. L’étiquette s’éclaire pendant les 180 dernières millisecondes avant l’impact. Les captures comparent la préparation et la fenêtre de parade sur une charge, un balayage, une onde, une frappe et une ruade.
- **Raccourcis.** Les [sept paires de captures](raccourcis-fps.jpg) montrent chaque passage depuis le même point de vue avant et après la collecte du coffre. Le contrôle de navigation vérifie le passage, le trajet jusqu’à l’autel et la réouverture après chargement.
- **Ennemis.** La prise touche un pixel opaque sur 44 armes à main sur 44, contre 30 au départ. Le joug de l’Aka-Ushi possède son propre point d’attache. Le test parcourt 22 680 poses actives et 5 670 poses de mort pour 105 ennemis.
- **[Profils et diagonales en FPS](transitions-fps.jpg).** Une marge de 3° stabilise la direction quand le joueur oscille sur la limite entre deux vues. Sur huit limites parcourues avec des oscillations de 1,5°, le test passe de 96 bascules parasites à zéro et conserve les huit changements francs. L’ombre dépend de la taille projetée de l’ennemi. À distance égale, celle du Revenant au biwa garde ses 87 × 14 pixels au passage de profil, où elle se réduisait auparavant à 40 × 6 pixels.
- **Prises FPS de la miko et du Fossoyeur de Haka.** Sur 384 poses au repos, en marche, en attaque et sous les coups, 367 prises ont été recalées et 17 repères conservés. Le test vérifie l’orientation et la prise sur un pixel opaque pour 768 projections, à deux distances. Une inspection visuelle complète la mesure pour distinguer la main d’une manche ou de la ceinture.
- **Alliances et géants.** Les piliers du Jardin des poisons ont été écartés pour que Kumo et Midori soient visibles dès l’entrée. Le contrôle compare les pixels modifiés pendant le dessin de chaque boss à sa silhouette sans obstacle. Les dix boss atteignent le seuil de 90 % de pixels visibles à l’entrée. Le contrôle mesure aussi le raccord au sol des géants dans les 21 phases des chasses. [Voir les captures en jeu](alliances-et-geants.jpg).
- **Profondeur.** Les acteurs, autels, lanternes et coffres sont triés selon leur profondeur dans l’axe de la caméra. Chaque colonne de mur découpe les silhouettes. Sur les 1 008 poses de repos étudiées pour les 21 rôles de boss, les dépassements calculés du plafond passent de 596 à zéro. Les tests du rendu dans Chromium couvrent les 17 missions FPS et les 45 adversaires des 21 arènes.

Le détecteur de silhouettes confondait la main levée de Nuno-Kyojin avec une seconde tête sur la dernière pose de blessure, vue de dos à gauche. Il mesure désormais les deux dimensions de chaque forme et recherche aussi les corps disjoints sur les poses ambiguës. Deux tests couvrent cette main et une silhouette à deux têtes décalées.

Le contrôle du détourage lit la couleur déclarée par chaque import. Trois personnages de Neo-Edo utilisent un fond vert. Sur les planches de Shōgun Zéro, les 14 pixels roses signalés par le contrôle précédent se trouvaient à l’intérieur de l’armure. Les deux profils historiques conservent le contrôle du fond magenta.

## Combat et lisibilité en mouvement

[Comparer les commandes tactiles en portrait et en paysage](commandes-tactiles.jpg) · [Voir la première image du pas et de la frappe](chargement-poses.jpg)

Les captures montrent la même sortie du camp abandonné. En paysage, les touches occupent les côtés du cadre. Sur un écran de 640 × 360, la scène de jeu passe à 424 × 238 pour que les commandes ne couvrent plus les personnages. En portrait, les jauges et l’ordre de mission sont au-dessus de la scène, l’arme et les commandes en dessous. Le bouton du haut indique « Saut » en 2D et « Avant » en FPS.

La [riposte à deux doigts](riposte-tactile.jpg) fonctionne en maintenant la garde puis en touchant « Riposte » en 2D et en FPS. À 568 × 320, la mention « Riposte » reste lisible sur le bandeau. À 480 × 320, la largeur disponible pour l’objectif passe de 44 à 451 pixels.

Sur les [petits écrans](petits-ecrans.jpg), le bouton « Arme » indique l’emplacement actif, y compris pendant le combo. À 320 × 320, la scène qui disparaissait entre les bandeaux mesure désormais 249 pixels de large. À 320 × 240, elle passe de 104 à 120 pixels de large et la plus petite touche passe de 37 à 44 pixels. Sur 18 formats, deux réglages et 53 armes, les noms affichés en entier passent de 1 538 à 1 908 sur 1 908. Ces résultats proviennent d’une simulation dans Chromium.

| Situation | Correction | Vérification |
|---|---|---|
| Parade et riposte | L’éclair de parade part de la prise d’arme. La parade et l’esquive restent visibles pendant l’invulnérabilité. | Six poses par geste en 2D et en FPS. La pause fige le délai de riposte, l’esquive l’annule et le maintien de la garde ne renouvelle pas la parade. |
| Combo et garde | Les trois coups ont des trajectoires distinctes. La jauge de posture devient rayée à 75 % et sa saturation déclenche la rupture. | Le test observe les six images de chaque coup et de la rupture dans les deux vues. La saisie du coup suivant est acceptée pendant les 130 dernières millisecondes de récupération. |
| Combat au contact | La portée tient compte du flanc des géants. À Kurokawa, le dernier garde patrouille entre la marche et la grille. | Coups à droite et à gauche, puis parcours des 28 zones au clavier avec les ennemis actifs. |
| Changement d’arme | L’arme d’origine reste visible pendant le coup engagé et reçoit la maîtrise. Une seconde pression rapide inverse le geste. | Pause, interruption par la garde, changement en course, frappe immédiate et substitution du projectile en plein vol. |
| Tir | En 2D, le projectile parcourt le segment depuis l’arme et atteint la première cible rencontrée. Les portes fermées arrêtent les tirs. | Cibles rapprochées, ordre inversé, obstacles et angles de murs en FPS. |
| Chargement | Akio et les ennemis conservent une pose disponible avec les prises correspondantes. Un demi-tour en FPS conserve la direction chargée jusqu’à l’arrivée de la nouvelle planche. | Contrôle des images envoyées au canvas à la première demande, puis après décodage. |
| Pluie et pas | Les gouttes déviées par le vent s’arrêtent au bord des toits. Les pas suivent la matière de l’appui et le cycle de marche. | Trajectoires près des rebords et alternance marche/course. |

Sur le comparatif de chargement, les recadrages sont identiques à gauche et à droite. Les captures montrent la première image après une commande, avant le décodage de la nouvelle animation. En FPS, le shinobi se retourne au moment où Akio frappe. Tous deux gardent leur apparence et leur équipement jusqu’au changement de pose.

Deux mesures ciblées comparent la révision `6062668f` et les corrections. Pour 60 actualisations à état constant, le compteur de mutations du HUD passe de 780 à 0. Au camp abandonné, le jeu passe de 1 528 lectures de la sauvegarde à une seule en 60 pas de simulation de 33 ms. Ces compteurs ne mesurent pas la fréquence d’affichage sur un téléphone.

## Reproduire les contrôles

Depuis la racine du dépôt, servir le jeu avec `python3 -m http.server 8765 --bind 127.0.0.1`. Dans un deuxième terminal avec Playwright et Chromium disponibles, lancer les contrôles ciblés.

```bash
set -e
python3 tools/validate-2d-spatial.py
node campaign-objective-runtime-smoke-test.js
node tools/test-side-walkthrough.cjs --damage
node tools/test-side-walkthrough.cjs --damage --60hz
for test in props platforms doors parallax akio-actions akio-grips enemy-grips fps-depth bitmap-loading input controls; do
  node "tools/test-$test-browser.cjs" http://127.0.0.1:8765/
done
```

Le [bilan de complétion](COMPLETION.md) décrit les autres contrôles et les dessins restants. La mesure d’une prise et la présence de pixels opaques vérifient la géométrie. La lisibilité de toutes les transitions en combat et le confort sur téléphone physique restent à évaluer en partie réelle.
