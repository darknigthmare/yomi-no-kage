# Yomi no Kage — ce qu’il reste pour atteindre le jeu complet

Le [bilan par acte et par système](docs/COMPLETION.md) consigne les résultats
de la passe actuelle et les écarts ouverts. Les listes ci-dessous servent de
critères de sortie, y compris pour les travaux déjà engagés.

## Position honnête du projet

`Yomi no Kage` n’est plus un prototype à une rue. Le runtime contient une
route complète de la forêt de Kai au Shogun Zero :

| Mesure vérifiée | État actuel |
|---|---:|
| Actes | 7 |
| Zones 2D | 28 |
| Liens entre zones | 27 |
| Portails de campagne | 62 |
| Objectifs | 28 |
| Checkpoints | 28 |
| Décors 2D | 830 placements, 120 modèles |
| Décors réactifs | 183 en 2D, 244 en FPS, 233 sources d’étourdissement direct |
| [Intérieurs explorables](docs/interieurs-2d.jpg) | 28 salles à étage, trois familles d’énigmes et 28 souvenirs |
| [Galeries](docs/souterrains.jpg) | 28 souterrains, sept architectures et sept familles de mécanismes |
| [Combats en duo](docs/combats-coordonnes.jpg) | Trois attaques combinées, parade et rupture physique des plaques |
| [Activités de rue](docs/vie-quotidienne.jpg) | 56 services, deux horaires dans chacune des 28 zones |
| [Ailes ouest](docs/etages.jpg) | 28 plans, 28 passages par loquet et 111 appuis vers les caches |
| [Contres](docs/contre-attaques.jpg) | 12 chefs, cinq ripostes, projection des combattants ordinaires |
| [Abris](docs/rues-vivantes.jpg) | 28 transformations persistantes et 89 attaches à remettre en état |
| [Éclairage](docs/lumiere.jpg) | Cycle de 12 minutes, ombres de contact et lumière portée dans les 17 intérieurs FPS |
| [Manœuvres](docs/manoeuvres.jpg) | Six manœuvres et une protection commune aux deux vues |
| [Terrain](docs/terrain.jpg) | 13 sources, cinq fuites et des traces dans les deux vues |
| [Mise en scène](docs/chroniques.jpg) | 12 gardiens, six changements d’acte et 38 dialogues |
| Réserves facultatives | 28 zones sur 28, 14 soins et 14 recharges |
| Accessoires FPS | 525 placements, 23 modèles, 38 lieux, 217 sources lumineuses et 25 bassins |
| Plateformes | 264 fixes et 14 passerelles activées aux foyers |
| Cloisons destructibles | 17, une par intérieur FPS |
| Rencontres de route | 38 contacts, 7 livraisons et 7 marchands |
| Parcours en hauteur | 14 pour les fragments et 5 pour les sauvetages |
| Caches FPS | 7 |
| Passages ouverts par les caches | 7 |
| Fragments narratifs | 21 |
| Placements ennemis | 152 |
| Missions FPS obligatoires | 7 |
| Missions FPS historiques | 5 |
| Sauvetages FPS | 5 missions et 10 lanternes |
| [Galeries FPS](docs/hauteurs-fps.jpg) | 17 étages, 51 balcons et 17 souvenirs |
| [Convois](docs/convois.jpg) | 28 haltes, 7 incidents et 6 types d’attelages |
| [Passages piégés](docs/passages-pieges.jpg) | Deux voies par galerie, 68 pièges et 17 reliques |
| [Impacts localisés](docs/impacts-localises.jpg) | Épaule et cuisse, trois matériaux de protection, projection contre les parois |
| [Commerce](docs/commerce.jpg) | 28 livraisons, 7 foires persistantes et 7 spécialités |
| [Lumière et végétation](docs/fronts-et-lumiere.jpg) | 13 zones d’averses, 53 lianes et 17 intérieurs éclairés |
| Défi des treize | 4 arènes et 13 duels FPS chronométrés |
| La procession des six | 6 nouvelles salles et 6 boss en série |
| Serments de minuit | 6 arènes avec objectifs de combat et records séparés |
| Les cinq alliances | 5 duos avec deux jauges et deux repères sur la carte |
| Chasse aux géants | 10 combats et 21 phases dans 10 arènes réutilisées |
| [Parallaxe et météo](docs/hauteurs.jpg) | 9 à 10 plans par zone, 12 ambiances 2D, alternance pluie et éclaircies dans 13 zones |
| Rencontres facultatives | 7 escortes, 7 embuscades et 7 héritages |
| Arènes avec renfort du scribe | 10 en 2D et 2 en FPS |
| [Formes des boss](docs/phases-boss.jpg) | 36 formes, 12 attaques de rupture du sol |
| [Relais de village](docs/villages.jpg) | 28 relais et 5 retours de rescapés |
| Largeur 2D cumulée | 86 400 px |

Le jeu possède également un refuge, quatre services, quatre contrats, une
économie, des améliorations d’armes, de la maîtrise, de la contamination et
une sauvegarde persistante.

Cette structure forme une **campagne alpha jouable**, pas encore un jeu
commercial terminé. Les chiffres de durée contenus dans les données sont des
objectifs de design, pas des mesures. À 112 px/s, les 86 400 px représentent
environ 12 min 51 s de déplacement horizontal théorique ; à 178 px/s, environ
8 min 05 s de sprint. Les combats et le FPS rallongent la partie, mais aucune
durée de 8 à 10 heures ne peut être annoncée sans playtests complets.

## Définition de « jeu complet »

Le projet pourra être appelé `1.0` lorsque les conditions suivantes seront
toutes vraies :

1. la campagne est terminable naturellement du prologue au Shogun Zero sans
   debug, raccourci historique ni impasse ;
2. une sauvegarde peut être reprise à chaque acte sans perte, duplication de
   récompense ou réapparition d’une zone nettoyée ;
3. les 105 ennemis FPS possèdent huit directions utilisables, une silhouette
   unique par frame et des armes correctement attachées ;
4. les armes 2D et FPS restent devant ou derrière le corps selon leur socket
   authored, jamais selon un correctif global approximatif ;
5. les 28 zones ont été inspectées visuellement et ne contiennent plus de prop
   flottant, collider invisible incohérent ou obstacle bloquant une porte ;
6. chaque acte possède une identité de gameplay, un arc narratif, un setpiece,
   un boss réellement différent, un bilan et une progression utile ;
7. la durée cible est démontrée par des playtests, pas estimée depuis le nombre
   de zones ;
8. le jeu est jouable au clavier-souris, à la manette et sur mobile réel ;
9. les performances, le son, l’accessibilité et la sauvegarde ont passé une
   matrice de tests de sortie ;
10. la version GitHub et la version publiée correspondent au même build validé.

## P0 — fermer les blocages techniques et visuels

Ces tâches passent avant l’ajout de nouveau contenu.

### P0.1 — terminer le pipeline FPS huit directions

État actuel :

- 105 ennemis sont déclarés et résolus dans le registre ;
- 8 directions, 5 animations et 6 frames sont disponibles ;
- 4 200 planches logiques et 25 200 cellules sont exportées ;
- 630 des 630 vues non latérales ont une source indépendante vérifiée.
  Les 60 personnages des 17 intérieurs, les 13 adversaires du
  [Défi des treize](docs/defi-des-treize.jpg) et les douze boss de
  [la procession](docs/meteo-et-procession.jpg) et des
  [Serments de minuit](docs/serments-de-minuit.jpg) ont chacun six vues dessinées.
  Les [alliances et les chasses](docs/alliances-et-geants.jpg) complètent le
  bestiaire avec dix autres boss et dix géants.
- l’anti-fusion, le phase-lock, les axiales et diagonales passent les
  validateurs exhaustifs ;
- les profils latéraux de référence sont conservés.

Travail restant :

- contrôler au ralenti les transitions entre les deux profils et les nouvelles diagonales,
  en priorité les changements de prise du cavalier et des géants ;
- inspecter visuellement 100 % des boss et sous-boss après remplacement ;
- mesurer le chargement à la demande et l’éviction du cache sur téléphone réel.

Critères de sortie :

- `105 × 8 × 5 = 4 200` chemins de planches résolus ;
- aucune frame manquante ;
- aucune double silhouette dans les planches de contrôle ;
- passage vert du validateur directionnel et du validateur modulaire ;
- inspection visuelle de 100 % des boss et sous-boss utilisés dans la
  campagne, plus un échantillon de chaque famille ordinaire et spéciale.

### P0.2 — verrouiller les sockets d’armes

L’[audit des prises](docs/AUDIT_VISUEL.md) couvre 15 264 contacts sur les 53
armes d’Akio. Pour les ennemis, le [comparatif des angles FPS](docs/transitions-fps.jpg)
montre les corrections de la miko et du Fossoyeur de Haka. Un point de prise
sur un pixel opaque peut encore correspondre à une manche ou à la ceinture.
Une inspection en mouvement reste nécessaire pour chaque famille.

Le [contrôle des 22 ennemis ordinaires](docs/armes-ordinaires.png) couvre
5 280 poses équipées, dans les deux sens en 2D et sous huit angles en FPS.
Les 44 profils au repos ont une référence de paume indépendante du test
d’opacité. Les vues de trois quarts et les mains cachées restent à examiner
en mouvement. Les [charges d’Aka-Ushi](docs/arene-aka-ushi.jpg) sont testées
avec destruction du décor, esquive et contre-attaque.

Le [contrôle des 72 élites et boss](docs/armes-elites.png) couvre les 17 280
poses armées de ces adversaires. Les [prises à deux mains d’Akio](docs/akio-prises.jpg)
ont été recalées pour 30 armes. Chez les [44 ennemis à deux mains](docs/appuis-ennemis.png),
le manche rejoint la main d’appui sur les 2 304 poses concernées, contre
176 avant correction. Vérifier en partie libre la lisibilité des
changements de prise quand une main passe derrière la manche.

Travail restant :

- générer une matrice de rendu corps + arme pour chaque animation utilisée ;
- corriger manuellement les sockets qui ne touchent pas la main ;
- examiner au ralenti les passages d’une à deux mains lors des rotations ;
- vérifier rotation, pivot, échelle, profondeur et masquage dans les huit
  directions FPS ;
- vérifier les armes longues, chaînes et pièces détachables segment par
  segment ;
- tester le joug d’Aka-Ushi, la porte du Colosse du métro, le shakujo
  holographique et le nodachi de phase.

Critères de sortie :

- zéro arme derrière le personnage lorsqu’elle doit être au premier plan ;
- zéro poignée flottante ou traversant le torse ;
- zéro changement d’échelle lors d’un impact ;
- persistance correcte des pièces détachées après sauvegarde et recharge ;
- validation visuelle frame par frame des neuf boss de campagne.

### P0.3 — playthrough technique de bout en bout

Les [tactiques de groupe](docs/tactiques.jpg) passent les essais d’alerte,
de relève et de tir à 33 et 16,67 ms. Une [réaction en chaîne](docs/chaines.jpg)
est déclenchée par une frappe dans chacune des 28 zones et des 17 missions.
Ces scénarios utilisent des départs indépendants.

Le [parcours continu](docs/economie.jpg) va du premier pas à la fin de
l’acte VII dans les trois difficultés, avec deux tactiques et deux cadences.
Les 12 parties conservent les PV, les consommables et l’économie entre les
zones. Le pilote lit les positions et les attaques pour se diriger et parer.

Travail restant :

- jouer les 28 zones dans l’ordre sans commande debug ;
- comparer le parcours automatisé à une partie humaine sans assistance ;
- tester chaque porte avant et après l’objectif qui la verrouille ;
- recharger au moins une sauvegarde par acte ;
- mourir avant et après un checkpoint ;
- revenir dans une zone nettoyée ;
- vérifier les sept sceaux puis la fin après le Shogun Zero ;
- tester aussi une nouvelle chronique avec une ancienne sauvegarde locale.

Critères de sortie :

- trois runs techniques consécutifs terminés sans impasse ;
- `28/28` objectifs persistants ;
- `7/7` sceaux persistants ;
- aucune récompense reçue deux fois ;
- aucun ennemi vaincu réapparu après `Continuer` ;
- aucun ancien portail capable de contourner la route canonique.

### P0.4 — cohérence spatiale des 28 zones

Les captures couvrent les 28 zones au début, au milieu et à la fin.
Les 264 plateformes sont accessibles hors combat à deux pas de simulation.
En FPS, les captures montrent l’entrée, une rencontre et l’autel de chacun
des 17 intérieurs, ainsi qu’une lanterne pour chacun des cinq sauvetages.
Les tests vérifient les sept coffres et les dix lanternes, la reprise après
un repli ou une défaite et le retour à l’exploration après les sauvetages.

Après les [24 ajouts près des seuils](docs/seuils-2d.jpg), la [passe suivante](docs/raccords-seuils.jpg)
ajoute 13 accessoires. Avec les entrées visibles, l’intervalle le plus long
mesure 114 px. Les [13 portillons secondaires](docs/portillons-2d.jpg) préservent
les accès des anciennes parties. Vérifier en partie libre la lisibilité des
[réactions du décor](docs/decors-reactifs.jpg) et le rythme des soins sur la route entière.

Les [passants et la faune](docs/monde-vivant.jpg) occupent 92 emplacements
ou parcours dans les rues. Les [essais de destruction](docs/incendies.jpg)
suivent les éclats de 281 objets et la durée du feu en 2D et FPS.

Travail restant :

- renouveler les 84 captures avec `python3 tools/capture-2d-spatial.py` après
  tout changement des décors ou des collisions ;
- contrôler baseline, sol, profondeur, parallaxe et perspective des props ;
- vérifier que murs, maisons et bâtiments forment des compositions continues ;
- supprimer les props de premier plan sans fonction visuelle ou ludique ;
- aligner les colliders sur les objets visibles ;
- tester chaque arche, porte, puits, brasero, tour, toit, charrette et
  plateforme ;
- séparer clairement fond lointain, architecture intermédiaire, plan jouable
  et occultation de premier plan.

Critères de sortie :

- `84` captures de contrôle minimum, trois par zone ;
- zéro prop flottant ;
- zéro collider invisible bloquant la route ;
- zéro porte masquée par une couche de premier plan ;
- toutes les surfaces escaladables ont une silhouette et une sortie lisibles.

### P0.5 — poids, chargement et stabilité navigateur

Le pack directionnel représente plusieurs milliers de PNG. Le chargement
différé évite de tout demander à l’écran titre, mais il doit être mesuré.

Travail restant :

- mesurer le transfert initial, le temps jusqu’au premier contrôle et le pic
  mémoire ;
- confirmer que seuls le biome, les personnages et les directions visibles
  sont chargés ;
- profiler le Canvas pendant une foule, un boss massif et une mission FPS ;
- migrer les fichiers servis par GitHub Raw vers un CDN ou un stockage d’objets avec
  budgets, cache immuable et contrôle de disponibilité ;
- décider si les planches doivent être converties en WebP lossless ou
  regroupées autrement ;
- vérifier les erreurs réseau et les limites du fournisseur d’hébergement.

Critères de sortie :

- aucune requête vers les 4 200 planches au démarrage ;
- aucune erreur 404 ;
- 60 FPS cible sur ordinateur de référence, 30 FPS minimum stable sur mobile
  de référence ;
- aucune pause visible lors d’un changement de direction ennemi ;
- budgets de transfert, mémoire et temps de chargement consignés dans l’audit.

## P1 — transformer la campagne alpha en campagne complète

### P1.1 — prouver et construire la durée

L’ambition reste une histoire principale de 8 à 10 heures, mais ce chiffre
n’est pas acquis.

Travail restant :

- chronométrer cinq joueurs qui ne connaissent pas le projet ;
- exclure les pauses et noter séparément combat, exploration, FPS, refuge et
  cinématiques ;
- identifier les actes terminés en moins de 45 minutes ;
- ajouter des situations, des choix et des routes, pas seulement de la largeur ;
- retester après chaque passe de contenu.

Critères de sortie :

- au moins cinq playtests aveugles complets ;
- médiane de 8 heures minimum pour la route principale si la cible 8–10 h est
  conservée ;
- médiane de 10 heures minimum pour la complétion ;
- aucun acte sous 45 minutes lors d’une première partie ;
- moins de 20 % du temps consacré à des allers-retours sans nouvelle décision.

Si ces mesures ne sont pas atteintes, la communication doit annoncer la durée
observée et non la durée souhaitée.

### P1.2 — donner de la profondeur à chaque acte

Les sept actes proposent chacun deux chemins en hauteur, trois fragments,
un détour vers un coffre FPS et un raccourci persistant entre les foyers
sécurisés. Les [sept passages ouverts par les coffres](docs/raccourcis-fps.jpg)
raccourcissent de 4 à 10 cases le retour à l’autel. Les interactions
modifient des éléments du décor au retour.
Les [14 passerelles et 17 cloisons](docs/passages.jpg) ont leur propre
compteur au refuge. Une grue de papier se réveille dans chaque zone et
cherche le fragment ou la réserve encore disponible.
Il reste à mesurer la découverte spontanée de ces chemins et à vérifier
que les choix proposés se distinguent suffisamment d’un acte à l’autre.

Contenu cible par acte :

- une route principale claire ;
- au moins une branche optionnelle qui rejoint la route ;
- un intérieur FPS obligatoire ;
- un secret ou intérieur FPS optionnel ;
- trois secrets lisibles ;
- un raccourci persistant ;
- une rencontre signature ;
- un retour dans un lieu transformé ;
- un boss et une séquence de sortie ;
- une conséquence visible au refuge ou dans une époque future.

Les niveaux verticaux restent réservés aux lieux qui les justifient : donjon,
résidence à étages, métro, data center. En ville, la profondeur doit être
simulée par des portes, cours, rues parallèles, arrière-boutiques et toits.

Critères de sortie :

- sept actes contrôlés avec une grille identique ;
- aucun acte composé uniquement d’un couloir ;
- chaque branche contient une récompense ou une décision unique ;
- chaque retour transformé change au moins l’ennemi, la route ou le service
  disponible.

### P1.3 — enrichir les objectifs

Dans chacun des 17 intérieurs, le palier donne accès à l’énigme et à
deux chemins piégés vers une relique. Dans les 28 rues, le dépannage
débloque un échange avec le prochain convoi. Ces objectifs restent
facultatifs. Vérifier en partie libre si les joueurs repèrent le sceau
violet, comprennent le retour au fanion et retrouvent l’acheteur après
une interruption. Comparer les visites des foires avant et après le
dernier trajet vers Kai.

Le runtime contient déjà 28 objectifs :

- 9 éliminations de boss ;
- 14 objectifs à cibles manuelles ;
- 4 objectifs atteints par checkpoint ;
- 1 défense par nettoyage de zone ;
- 25 cibles d’interaction.

Travail restant :

- ajouter une mise en scène, un état intermédiaire et un échec lisible aux
  objectifs de défense, sauvetage et purification ;
- rendre les PNJ sauvés visibles au refuge ;
- faire modifier le monde par les vannes, cloches, sceaux et générateurs ;
- éviter que trois interactions identiques soient seulement trois barres à
  remplir ;
- ajouter un bilan d’acte avec récompense et conséquence.

Critères de sortie :

- chaque objectif change visuellement ou mécaniquement la zone ;
- aucun objectif ne peut se compléter avant que son action soit réalisée ;
- chaque cible déjà activée reste activée après recharge ;
- au moins un objectif spécifique à la vue FPS et un à la vue 2D par acte.

### P1.4 — compléter les animations d’Akio

Akio dispose de 18 animations en 2D et de 16 en FPS, soit 204 poses.
Les [trois coups légers, la rupture de garde et le geste d’interaction](docs/combo-akio.jpg)
complètent les [gestes de défense et de déplacement](docs/akio-actions.jpg).
Le [rangement et le dégainage](docs/permutation-akio.jpg) se rejoignent à la
ceinture en 2D et en bas de l’écran en FPS. La course et le saut conservent
leurs appuis pendant la permutation.
Les [gestes spécialisés](docs/gestes-akio.jpg) couvrent huit enchaînements
pour 44 armes, le contact de 18 types d’interactions et les réactions au choc.
Aux [gestes avancés](docs/mouvements-avances.jpg) s’ajoutent des
[poses articulées](docs/poses-akio.jpg). Akio pose ses deux mains sur le
rebord puis reprend appui avec le pied. La charge et la finition varient
selon les huit familles de mêlée. Les 44 armes partagent ces mouvements.
Les [gestes de combat](docs/gestes-combat.jpg) couvrent aussi les trois
coups légers, le coup lourd bref, la garde, la parade, la riposte, le
changement d’arme et les dix armes de tir. Les 204 poses en planches et les
positions calculées des articulations sont comptées séparément.

Les [appuis et transferts de poids](docs/mouvement-combat.jpg) suivent
la distance parcourue. Le test couvre la marche en ligne droite, les
frappes à l’arrêt et en mouvement et la liaison entre parade et riposte.

Prochaines animations à travailler

1. Vérifier la lisibilité de la garde de profil quand une manche masque la prise.
2. Vérifier la lisibilité du freinage et de la charge sur écran tactile.
3. Vérifier les interruptions entre tir, esquive et reprise de garde.
4. Affiner les réceptions en pente et le contact avec les rebords courts.

Critères de sortie :

- aucun changement d’état instantané sans transition visible ;
- pieds stables sur le sol pendant la marche ;
- mêmes proportions, palette et visage sur toutes les planches ;
- armes interchangeables sans redessiner le corps ;
- cadence d’animation reliée à la vitesse réelle du personnage.

### P1.5 — différencier ennemis et boss par le gameplay

Le catalogue est plus large que les comportements disponibles. Ajouter encore
des sprites n’est pas prioritaire tant que les rôles ne sont pas distincts.

Les dix rencontres de boss en 2D [annoncent la direction et la portée du
coup](docs/boss-2d.jpg) et signalent la fenêtre de parade. Les géants alternent
leurs gestes selon la phase. En seconde phase, Aka-Ushi alterne une charge
courte et une ruade que le joueur peut franchir en sautant.
Les cinq autres chefs de la route et deux chefs en FPS alternent leur
frappe habituelle et une technique annoncée. Les [protections détachables](docs/armures-combat.jpg)
de 21 modèles permettent de viser le bras ou la jambe. Il reste à observer
la lisibilité des plaques sous une cape et dans les groupes serrés.

Dans les [douze arènes de campagne](docs/arenes-vivantes.jpg), le scribe
enchaîne après une attaque de boss et adapte sa réponse aux coups d’Akio.
La hampe et les accessoires fragiles peuvent céder sous une frappe du boss.
Chacun de ces combats dispose aussi de [trois formes](docs/phases-boss.jpg)
et d’une rupture distincte. Un impact répété sur un sol fissuré augmente le
rayon de destruction et peut étourdir le boss. Les tests isolés suivent
24 transitions de forme et la reprise de 65 impacts à deux cadences.

Travail restant :

- créer des rôles de mêlée, garde, tireur, soutien, alarme, chasseur et contrôle
  de zone ;
- faire utiliser aux groupes l’encerclement, le retrait et les renforts ;
- régler les patrouilles par plateforme et les lignes de vue ;
- compléter les enchaînements exclusifs, les faiblesses et les arènes propres aux boss ;
- vérifier que le joueur identifie la possibilité d’attirer le boss sur une fissure ;
- équilibrer la transition 2D/FPS des boss multi-vues.

Critères de sortie :

- au moins six rôles IA reconnaissables sans regarder le nom de l’ennemi ;
- chaque boss de campagne possède au moins deux patterns exclusifs ;
- aucune attaque obligatoire sans télégraphe ;
- aucune phase de boss uniquement basée sur plus de points de vie ;
- comparer les trois difficultés sur téléphone et au clavier en campagne continue.

### P1.6 — équilibrer économie, refuge et équipement

Sur les douze essais sans répétition de zone, les quatre installations et
le katana atteignent le niveau 5. Les vingt recharges facultatives du profil
qui tire en 2D coûtent 2 295 mon. Les 14 provisions sont consommées dans
chaque essai. Il reste à comparer ce budget à celui de joueurs qui changent
souvent d’arme ou manquent des contrats.

Présent :

- 53 armes jouables ;
- quatre monnaies principales ;
- quatre services de refuge ;
- améliorations jusqu’au rang `+5` ;
- quatre contrats ;
- récompenses d’objectif garanties.

Travail restant :

- vérifier en partie le rythme de déblocage au dōjō, de 3 à 53 entrées ;
- empêcher une arme ou un projectile de dominer toutes les situations ;
- équilibrer coût, Ki, posture, portée et cadence ;
- limiter les ressources garanties pour préserver les choix ;
- créer des recettes, armures, omamori et techniques réellement jouables ;
- faire tester la lisibilité des coûts et des effets affichés au refuge ;
- tester une partie sans farm et une partie de complétion.

Critères de sortie :

- aucune amélioration obligatoire ne nécessite de rejouer une zone vidée ;
- chaque grande famille d’arme possède un avantage et un coût identifiables ;
- au moins trois configurations viables par acte final ;
- dépenses et gains suivis sur cinq parties complètes ;
- aucun verrou narratif dépend d’une monnaie épuisable.

## P2 — finition, accessibilité et sortie

### P2.1 — narration et cohérence du monde

Les [38 contacts](docs/rencontres.jpg) des sept actes gardent en mémoire
les premières rencontres, les remises et les achats. Chaque expéditeur
réagit au retour du joueur après livraison. Il reste à confronter le revenu
facultatif de 560 mon aux habitudes d’achat de joueurs découvrant la route.
Les [sept escortes](docs/escortes.jpg) débloquent trois provisions et quatre
tamahaganes. Six héritages relient deux époques. Le dernier relie les rails
du maglev au cœur de Neo-Edo. Les essais économiques de la route principale
laissent ces récompenses facultatives de côté.
Les [28 relais](docs/villages.jpg) changent d’état avec les foyers,
les zones sécurisées et les sauvetages. Dix habitants reviennent après
les cinq sauvetages. Deux fanions matérialisent chaque héritage.

- mesurer le temps de découverte du pupitre, du loquet et des deux puits de sortie
- observer les parades et les dégâts des trois attaques en duo auprès de joueurs de chaque difficulté
- suivre les achats après les 56 services et les 28 réparations, puis comparer les dépenses avec et sans les 720 mon du circuit commercial complet effectué dans l’ordre
- mesurer la fluidité en soirée avec pluie, reflets, feux et ombres sur téléphone physique
- relire les répliques des gardiens et vérifier la durée des sous-titres avec des joueurs ;
- ajouter dialogues de refuge, survivants et antagonistes ;
- donner aux héritiers des répliques qui évoquent le retour des rescapés ;
- intégrer journaux, indices et codex sans interrompre le rythme ;
- relire le vocabulaire, les noms et la chronologie avec la bible de lore ;
- produire une fin complète et ses variantes si les choix deviennent
  déterminants.

Critère de sortie : chaque acte répond à « où suis-je, pourquoi je combats,
qu’est-ce qui a changé et quelle est la conséquence ? » sans dépendre du
README.

### P2.2 — UI, manette et accessibilité

- remapping clavier et manette ;
- navigation complète sans souris ;
- glyphes de commandes dynamiques ;
- réglage des zones tactiles sur plusieurs tailles de téléphone ;
- taille de texte, contraste, daltonisme et tremblement d’écran ;
- sous-titres et indicateurs directionnels des sons importants ;
- lisibilité du HUD pendant les boss ;
- reprise après mise en veille mobile.

Critères de sortie :

- campagne terminable au clavier-souris, à la manette et sur tactile ;
- aucun écran bloqué au clavier ;
- texte lisible à 200 % ;
- test sur au moins deux téléphones physiques de tailles différentes.

### P2.3 — musique, SFX et mix

Le [passage sous abri](docs/brume-et-pluie.jpg) filtre la pluie. Les
réflexions des pas et des impacts suivent la distance aux deux parois.
Les 244 rendus stéréo automatisés incluent neuf nouveaux signaux pour les
passages, le commerce, les impacts et les lianes. Vérifier à l’écoute le
passage de la rue à une salle, puis la distinction entre clochettes du
convoi, avertissements des pièges et alertes de combat.

- remplacer ou compléter les boucles Web Audio par une direction musicale
  authored ;
- créer un thème et des transitions pour chaque acte et boss majeur ;
- mixer chair, armure, esprit, armes, pas et ambiances ;
- contrôler les réglages séparés de musique, de bruitages et d’ambiance sur matériel réel.
- tester casque, haut-parleurs d’ordinateur et téléphone.

Critères de sortie :

- aucun son agressif ou inaudible sur les trois supports ;
- télégraphes de boss audibles ;
- voix et informations essentielles sous-titrées ;
- absence de saturation pendant une foule.

### P2.4 — QA, compatibilité et publication

- Chrome, Edge, Firefox et Safari ;
- desktop 16:9, écrans étroits et mobile paysage ;
- réseau lent, cache froid et cache chaud ;
- migration de sauvegarde ;
- veille/reprise et perte de focus ;
- audit des erreurs console ;
- vérification des URL d’assets ;
- build GitHub et déploiement issus du même commit.

Critères de sortie :

- zéro bug P0 ouvert ;
- zéro erreur console sur les parcours de sortie ;
- sauvegarde migrée sans perte depuis le schéma précédent ;
- checklist de régression passée sur le commit publié ;
- URL de production testée après déploiement.

### P2.5 — longévité après la campagne

Ces modes enrichissent le jeu, mais ne doivent pas retarder la campagne 1.0 :

- NG+ ;
- boss rush ;
- mode arcade ;
- contrats avancés ;
- rangs par acte ;
- défis sans soin, parade parfaite et maîtrise des dix katanas ;
- fins alternatives.

## Ordre de production recommandé

### Jalonnage A — candidat technique

- P0.1 à P0.5 terminés ;
- trois runs techniques complets ;
- registre directionnel `105/105` ;
- aucune impasse ou incohérence de sauvegarde ;
- budgets de chargement documentés.

### Jalonnage B — content lock

- les sept actes passent la grille P1 ;
- animations d’Akio complétées ;
- boss et IA différenciés ;
- économie jouable sans debug ;
- dialogues et conséquences intégrés.

### Jalonnage C — bêta

- cinq playtests aveugles ;
- durée réelle publiée ;
- équilibrage des trois difficultés ;
- manette, mobile, audio et accessibilité validés ;
- plus aucun ajout de système majeur.

### Jalonnage D — version 1.0

- zéro bug bloquant ;
- correctifs de bêta intégrés ;
- tests de régression verts ;
- commit GitHub identifié ;
- déploiement de production vérifié ;
- documentation alignée avec le build réellement livré.

## Priorité immédiate

La prochaine livraison doit fermer le P0 : huit directions FPS validées,
sockets d’armes fiables, parcours complet sans impasse, audit visuel des
28 zones et budget de chargement mesuré. Ajouter de nouveaux ennemis ou de
nouvelles zones avant cette fermeture augmenterait surtout la dette de
validation.
