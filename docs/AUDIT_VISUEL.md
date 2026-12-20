# Raccords du décor et prise en main des armes

[Comparer cinq scènes avant et après correction](audit-raccords.jpg)

Les captures de gauche proviennent de la révision `39cab422`. Celles de droite reprennent les mêmes cadrages. Les tailles ci-dessous sont exprimées en pixels du jeu, sur une scène de 640 × 360. Le contrôle des silhouettes utilise aussi la résolution interne de 1 280 × 720.

## Décors et déplacements

| Point vérifié | Observation et correction | Contrôle |
|---|---|---|
| Échelle | Une largeur par défaut de 112 px s’appliquait aussi bien au tonneau qu’à une maison. Sur l’avenue du château, leur largeur passe respectivement à 36 et 175 px. Dans les quatre rizières, la hauteur des gerbes passe de 140 à 62 px. | 552 placements, 104 sprites, 28 zones |
| Raccord au sol | Le moteur arrondit la hauteur avant de soustraire celle-ci à la ligne du sol. Le validateur conserve les deux montants des portiques de transit. | Vérification du point d’ancrage, des proportions et de la présence de pixels opaques dans les trois dernières lignes du rendu interne |
| Façades | Les fins de séquence rétrécissaient, parfois jusqu’à 40 px de haut pour un shōji de 146 px. Le recouvrement est réparti entre les modules. Dans la ruelle, les panneaux passent derrière les chaînes de pluie. | 187 panneaux, 178 raccords sur neuf façades. Les deux autres shōji sont des supports indépendants. |
| Plateformes | 104 surfaces présentaient un vide d’au moins 5 px sous les pieds. Les rebords suivent les collisions, les pilotis s’arrêtent sur le premier support et les longues traverses conservent leurs extrémités. | 246/246 largeurs continues. Sauts hors combat à 33 et 16,67 ms, sept détours à fragments et cinq accès de sauvetage |
| Interactions | Dans le métro, le poteau masquait le générateur. Les premiers plans s’estompent près des acteurs. Le jeu trace les objets à ramasser après leur support et les projectiles après le décor. | 25 cibles contrôlées contre les autres décors, 19 éléments de premier plan |
| Accès | Les vides de porte suivent les ouvertures. Les barrières touchent les montants et les marqueurs évitent les rebords. | 62 accès de campagne, cinq annexes et cinq sauvetages, dont 29 barres et 54 chevrons contrôlés |

## Armes et perspective FPS

- **Akio.** Les points de prise suivent chaque pose et le miroir gauche/droite. En vue subjective, les doigts passent devant le manche et les manches rejoignent le bas du cadre. Sur 53 armes, le test mesure 3 816 contacts, 432 montages de chaînes et 180 cas de tir.
- **Ennemis.** La prise touche un pixel opaque sur 44 armes à main sur 44, contre 30 au départ. Le joug de l’Aka-Ushi possède son propre point d’attache. Le test parcourt 22 680 poses actives et 5 670 poses de mort pour 105 ennemis.
- **Profondeur.** Les acteurs, autels, lanternes et coffres sont triés selon leur profondeur dans l’axe de la caméra. Chaque colonne de mur découpe les silhouettes. Sur les 1 008 poses de repos étudiées pour les 21 rôles de boss, les dépassements calculés du plafond passent de 596 à zéro. Le contrôle en jeu inclut les 17 missions FPS et les 19 adversaires des arènes.

## Reproduire les contrôles

Depuis la racine du dépôt, servir le jeu avec `python3 -m http.server 8765 --bind 127.0.0.1`. Dans un deuxième terminal avec Playwright et Chromium disponibles, lancer les contrôles ciblés.

```bash
set -e
python3 tools/validate-2d-spatial.py
for test in props platforms doors akio-grips enemy-grips fps-depth; do
  node "tools/test-$test-browser.cjs" http://127.0.0.1:8765/
done
```

Le [bilan de complétion](COMPLETION.md) décrit les autres contrôles et les dessins restants. La mesure d’une prise et la présence de pixels opaques vérifient la géométrie. La lisibilité de toutes les transitions en combat et le confort sur téléphone physique restent à évaluer en partie réelle.
