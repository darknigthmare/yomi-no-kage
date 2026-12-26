# Complétion de Yomi no Kage

[Les sept actes en 2D et en FPS](parcours-2d-fps.jpg) · [Chronique à 100 %](chronique-100.jpg) · [Bestiaire de campagne](bestiaire-campagne.jpg) · [Bestiaire des annexes](bestiaire-annexes.jpg) · [Les cinq sauvetages](sauvetages.jpg) · [Leurs personnages](bestiaire-sauvetages.jpg) · [Le défi des treize](defi-des-treize.jpg) · [La météo et la procession](meteo-et-procession.jpg)

**La campagne alpha atteint sa fin dans 12 parcours continus automatisés avec dégâts et économie actifs.** Il reste à vérifier la durée et l’équilibrage en partie naturelle. La référence visuelle est celle du dépôt, avec les profils historiques et les contraintes de la [vague 02](FPS_AUTHORED_VAGUE_02.md). La [feuille de route](../GAME_DESIGN_ROADMAP.md) fixe les critères de la version 1.0.

## Où suivre les chiffres

- **Dans « Galeries FPS »**, retrouve les 17 reliques des passages piégés. **Dans « Vie des rues »**, suis les 28 lots, les sept foires et la destination du chargement en cours. Ces objectifs restent en dehors des 100 points de la chronique.
- **En partie**, ouvrir le refuge avec `C`. Le premier compteur suit la chronique sur 100. Le second indique la part de la route principale parcourue. Les pourcentages sont arrondis à l’entier inférieur.
- **Dans le journal de terrain**, « Passages cachés » calcule la part ouverte des 14 passerelles et 17 cloisons et liste les lieux restants. « Courrier des voyageurs » suit les sept livraisons et les sept stocks. Ces activités facultatives préservent les scores des anciennes chroniques.
- **Dans [l’artbook](../assets.html)**, ouvrir « Vues FPS dessinées », puis un acte, une annexe, un sauvetage, une arène, une salle de la procession, un serment, une alliance ou une chasse. Choisir un personnage et « Comparer les 8 vues ». Le choix de l’animation et de la pose s’applique aux huit angles. Sélectionner une vignette pour l’agrandir. Les légendes distinguent les six angles dessinés des deux profils historiques.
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

### Réserves facultatives

Chacune des 28 zones contient un [sceau rouge et or](reserves.jpg). Une frappe légère ou lourde ou un tir libère la réserve. Les 14 soins rendent jusqu’à 16 PV et les 14 recharges rendent jusqu’à trois projectiles de l’arme équipée. Si la jauge est pleine, le contenu reste disponible, même après une reprise. La chronique indique le nombre de sceaux de ravitaillement ouverts au total et par acte. Ce compteur est indépendant des 100 étapes.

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

Chacun des sept actes propose deux chemins en hauteur. Les [sept parcours
ajoutés à la seconde passe](parcours-hauts.jpg) apportent 18 plateformes et
32 sauts. Les 14 chemins comptent 69 sauts en tout, réalisables sans sprint
ni ennemis. Ils mènent à 14 des 21 fragments. Les cinq accès aux sauvetages
ajoutent 15 sauts.

En FPS, chaque coffre de campagne [ouvre un raccourci vers l’autel](raccourcis-fps.jpg).
Les cases praticables sont comptées avant ouverture. Le détour indique les
cases supplémentaires par rapport à la route directe, en prenant le coffre
puis le passage ouvert. Les deux dernières colonnes isolent le trajet du
coffre à l’autel sur le même plan, hors combat.

| Acte | Deux parcours de fragments | Cases FPS | Détour | Passage fermé | Passage ouvert |
|---|---|---:|---:|---:|---:|
| I | Forêt noyée de Kai et Sanctuaire des racines | 155 | +14 | 26 | 20 |
| II | Bambouseraie de Shigure et Clairière de la lune fendue | 238 | +10 | 19 | 9 |
| III | Rizières de Tsuru et Rizières noyées | 261 | +30 | 35 | 29 |
| IV | Ruelle des puits et Marché oriental | 240 | +32 | 22 | 16 |
| V | Résidence du daimyō et Cour basse du château | 282 | +22 | 24 | 20 |
| VI | Tokyo contemporain et Hôpital de quarantaine | 304 | +4 | 24 | 16 |
| VII | Secteur du Shōgun Zéro et Marché aux néons | 362 | +14 | 23 | 13 |
| **Total** | **14 parcours** | **1 842** | **+126** | **173** | **123** |

L’ouverture économise 50 cases sur le retour cumulé, soit **28,9 %**.
Les coffres des actes I, V et VII ont changé de position. En comptant aussi
l’aller depuis chaque entrée, les sept itinéraires avec coffre passent de
307 cases dans `ec962c69` à 285 cases, soit **7,2 %** de moins. Le chemin
le plus court de chaque entrée à l’autel reste identique en longueur
lorsqu’on ouvre le raccourci.

Ce calcul laisse les [cloisons fissurées](passages.jpg) intactes. Chaque intérieur
possède aussi une brèche entre deux couloirs. Le gain de 4 à 28 cases se
mesure entre les deux faces de cette cloison. Il dépend du trajet suivi.
Dans la tour de guet de Kurokawa, le chemin le plus court entre l’entrée et
l’autel passe ainsi de 17 à 11 cases. Les six autres missions principales
gardent la même distance directe. Les sept brèches et les sept caches
portent le total de 1 842 à 1 856 cases praticables en campagne principale.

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

## Le défi des treize

Dans une zone 2D, ouvrir le refuge avec `C`, puis **Défi des treize** au Pin Noir. Les portraits donnent accès aux treize duels FPS. Chacun démarre avec l’équipement du joueur, 100 PV et les munitions au maximum. Le chronomètre démarre après la transition, s’arrête en pause et retient le temps au dernier coup. Les commandes `E` et `V` permettent de rentrer sans finir le duel.

| Arène | Emblème | Adversaires | Vues dessinées |
|---|---|---|---:|
| Cour des pins | Pin | Rōnin de Kurogane, Sōhei aux Cent Prières, Archer d’Os, Kunoichi de la Veuve | 24/24 |
| Galerie des paravents | Fleur | Miko de Tsukikage, Arquebusier de Jigoku, Komusō de la Grue Noire | 18/18 |
| Halle des braises | Flamme | Yamabushi Akaoni, Forgeron Hibana, Pirate Shioyake | 18/18 |
| Parvis du tonnerre | Éclair | Hatamoto Inazuma, Yoriki Gashadokuro, Faucon de l’Orage | 18/18 |

Le refuge calcule le pourcentage du défi sur **13 victoires distinctes**. Un nouvel essai peut améliorer un record, sans augmenter ce total. Le joueur retrouve sa position, ses ressources, son état de santé et ses compteurs de campagne après le combat. Les temps sont conservés à la reprise et effacés en démarrant une nouvelle chronique.

Les tests vérifient que chaque adversaire rejoint ou atteint le joueur immobile en moins de 30 secondes. Pour vérifier les victoires et les records, ils rapprochent ensuite les adversaires et réduisent leurs PV. Ces résultats ne mesurent pas la difficulté d’un combat complet.

## La procession des six

Depuis une zone 2D, ouvrir `C` puis **Le Pin Noir → La procession des six → Entrer en lice**. Chaque essai commence avec 100 PV et les munitions au maximum. Entre les salles, Akio récupère 12 PV sans dépasser 100. Les munitions restantes passent à la salle suivante. La pause et les transitions ne comptent pas dans le temps de combat.

| Salle | Adversaire | PV | Vues dessinées |
|---|---|---:|---:|
| Les cachots de Sekimon | Geôlière de Sekimon | 16 | 6/6 |
| Le temple de la cascade noire | Abbé de Kurotaki | 18 | 6/6 |
| Le donjon des suies | Châtelain Ibushi | 21 | 6/6 |
| Les greniers d’argent | Prince Marchand Kane | 20 | 6/6 |
| La cour des érables rouges | Matriarche Beni-Tsuru | 22 | 6/6 |
| Le pont des feux de mer | Amiral Shiranui | 26 | 6/6 |

Un repli ou une défaite conserve le meilleur nombre de salles terminées d’affilée. À six victoires consécutives, le refuge garde aussi le meilleur temps. La campagne et les treize duels conservent leurs ressources et leurs propres compteurs. Le test vérifie l’engagement naturel de chacun des six boss, puis utilise des victoires assistées pour contrôler les transferts et les records. Les 581 cases praticables sont reliées à leur point de départ.

## Serments de minuit

[Comparer les six combats en vue subjective](serments-de-minuit.jpg)

Depuis une zone 2D, ouvrir le refuge avec `C`, puis **Le Pin Noir → Serments de minuit**. Chaque duel commence avec 100 PV et les munitions pleines. Le boss doit tomber avec la condition remplie. Une victoire sans serment laisse le record précédent intact. Le retour au refuge restaure la campagne, y compris les ressources et le temps de jeu. Le compteur des serments est distinct des 100 étapes de la chronique.

| Adversaire | Arène | PV | Condition du record |
|---|---|---:|---|
| Bourreau de la Lune Rouge | La cour de la lune rouge | 20 | Réussir une parade parfaite |
| Médecin Shirohebi | La pharmacie du serpent blanc | 18 | Garder tous ses PV, y compris les dégâts subis en garde |
| Maître Nō Utsuro | La scène des masques | 21 | Porter le coup fatal à distance |
| Seigneur du Riz Noir | Le silo des grains noirs | 26 | Briser sa posture par des coups ou des parades |
| Brigadier Engeki | La place des étendards | 23 | Ne tirer aucun projectile, même à côté |
| Générale Murasaki | Le bastion des glycines | 28 | Porter le coup fatal avec une attaque lourde |

## Les cinq alliances et la chasse aux géants

[Voir les cinq duos et les changements de phase des géants](alliances-et-geants.jpg)

Dans **Le Pin Noir**, le compteur des épreuves additionne 13 duels, les 6 salles de la procession, 6 serments, 5 alliances et 10 chasses. Les **40 points** sont distincts des 100 étapes de la chronique. Le bouton « Prochain défi » amène au premier combat inachevé et laisse le choix de le lancer. Un nouveau record ne donne aucun point supplémentaire.

| Arène | Repère rouge | Repère bleu | Conseil |
|---|---|---|---|
| Le cloître des cendres | Prieur du Lotus Noir | Prêtresse des Cendres Suzaku | Coupe la ligne de vue de Suzaku derrière les piliers. |
| Le jardin des poisons | Maître Shinobi Kumo | Apothicaire Midori | Sors de l’allée centrale pour esquiver les tirs de Midori. |
| La lice des bannières | Cavalier Kurogoma | Émissaire Kagemori | Évite la lance par un pas de côté avant de riposter. |
| Le puits du Yomi | Yokozuna Ganryū | Vaisseau du Yomi | Contourne les deux piliers pour séparer les assaillants. |
| Le dernier quai de Neo-Edo | Colosse de la ligne Yomi | Shōgun Zéro | Attire le Shōgun dans une allée latérale avant l’arrivée du Colosse. |

Les deux adversaires se battent simultanément. Le premier vaincu disparaît de la carte. La partie continue avec les PV et les munitions restants. Une défaite ou une sortie après une seule élimination laisse le record intact. Les deux ordres de victoire sont testés. Un combattant au contact peut contourner son partenaire. Le contrôle d’approche garde Akio immobile et invulnérable pour vérifier que les deux boss de chaque alliance engagent le combat en moins de 18 secondes.

La chasse réutilise dix cours du refuge. Neuf géants ont deux phases et le Kanrei en a trois. Le contrôle de chaque seuil vérifie les changements d’équipement et les appuis au sol. Un test supplémentaire vérifie que le Kanrei porte son nodachi si un seul coup franchit les deux seuils. Les piliers de la place des étendards, de la cour des érables rouges et du temple de la cascade noire laissent trois cases libres au centre. Les dix géants peuvent désormais atteindre et blesser Akio immobile à l’entrée en moins de 16 secondes, contre sept avant correction.

La simulation des combats utilise les commandes clavier et la visée tactile, avec l’équipement de départ. Le test lit les coordonnées et l’état d’attaque des adversaires. Il conserve les dégâts, les positions de départ et les comportements du jeu. Il vérifie les 13 duels, les six serments, les cinq alliances, les dix chasses et une traversée des six salles à deux cadences, 33 ms et 16,67 ms par pas. Le test séparé de la chronique force aussi les cas d’échec et de reprise.

## [Campagne continue et économie du refuge](economie.jpg)

Les douze parcours partent d’une sauvegarde neuve et enchaînent les 28 zones et les sept missions principales jusqu’au générique. À chaque passage, le pilote élimine les 209 ennemis, active les 28 foyers, obtient les sept sceaux et réclame les quatre contrats. Il garde ses blessures, son équipement et ses ressources entre les lieux. Il n’utilise ni téléportation ni réduction des PV ennemis.

Le pilote se déplace au clavier et vise en lisant les positions et la grille. Il laisse passer un premier coup dans chaque zone et, si possible, un autre après le foyer. Il lit ensuite l’état des attaques et le signal de danger du scribe pour parer. Les deux stratégies utilisent le katana et les kunais en FPS. La seconde tire également en 2D et achète des munitions au refuge. Les livraisons, escortes, héritages et achats aux voyageurs restent facultatifs. Le pilote de campagne les laisse de côté.

| Minimum de PV sur 100 | Récit | Équilibré | Vétéran |
|---|---:|---:|---:|
| Katana en 2D, sans achat, aux deux cadences | 65,50 | 50,72 | 38,40 |
| Katana et kunais en 2D, 20 recharges, pas de 33 ms | 60,97 | 44,24 | 15,30 |
| Katana et kunais en 2D, 20 recharges, pas de 16,67 ms | 65,50 | 50,72 | 15,30 |

Les 5 530 mon garantis et les 780 mon des contrats couvrent les 1 650 mon des installations. Les deux stratégies atteignent le niveau 5 dans les quatre bâtiments et le rang +5 au katana sans rejouer une zone. Avec 56 tirs et aucun achat de munitions, il reste 4 660 mon. Avec 297 à 301 tirs, les vingt recharges coûtent 2 295 mon et laissent 2 365 mon. Dans les douze essais avec les nouvelles phases de boss, Akio consomme les 14 provisions disponibles sur ce parcours. Les provisions facultatives des héritages et des marchands restent à évaluer en partie réelle.

Ce contrôle porte sur la route principale. Les trois traversées assistées décrites dans le tableau suivant restent utiles pour isoler les transitions et la persistance. Les missions annexes, la durée de découverte et les erreurs de visée humaines peuvent changer ces résultats.

## Mesures de la version locale

Les nouveaux compteurs du journal **Relais ouverts** sont facultatifs. Les
28 coffres rapportent 336 mon en tout. Les huit repas, sept achats de yomogi,
sept réserves de 8 mon et six ateliers de tamahagane sont indépendants des
coffres. Le pilote des douze campagnes ci-dessus n’entre pas dans les relais.
Il n’évalue donc ni ces gains ni le temps de résolution des énigmes. Les
28 gravures souterraines rapportent jusqu’à **28 cendres du Yomi**. Les
56 services de rue ajoutent jusqu’à **672 mon**. Les 28 ailes ouest contiennent
huit yomogi, sept lots de 16 mon, sept tamahaganes et six cendres. La protection
des ateliers rapporte jusqu’à 28 provisions. Ces récompenses facultatives
restent en dehors du calcul de la chronique et du parcours économique testé.
Il en va de même des **560 mon** des 28 convois et des **17 tamahaganes**
des galeries FPS, ainsi que des **17 cendres du Yomi** des reliques.

Le test de commerce isolé livre chaque lot dans l’ordre de la campagne,
puis revient à Kai. Il paie 290 mon et reçoit 1 010 mon, dont sept primes
de 30 mon. Le bénéfice de **720 mon** précède l’achat des spécialités.
En changeant l’ordre des livraisons, on peut manquer une remise de 3 mon
chez un conducteur qui n’a pas encore reçu son chargement.

| Domaine | Résultat | Portée de la vérification |
|---|---|---|
| [Passages piégés](passages-pieges.jpg) | 17/17 passages, 34 voies, 68 pièges | 2 502 déplacements au clavier et 102 traversées de pièges. Reprise des 17 ponts et des 17 reliques. |
| [Impacts localisés](impacts-localises.jpg) | 27 216 raccords sur 21/21 combattants en armure | 9 072 points d’attache dans trois états. 144 frappes de contrôle et 24 projections, dont 12 avec collision, à 33 ms et à 60 Hz. |
| [Commerce](commerce.jpg) | 28/28 achats et livraisons, 7/7 foires | 28 rencontres entre attelages, 27 remises et sept achats de spécialités. Clavier, manette et tactile simulés. |
| [Averses et lumière](fronts-et-lumiere.jpg) | 28/28 zones, 13 avec averses, 17/17 intérieurs | Reprise de l’humidité et des prévisions, 106 coupes de 53 lianes dans 20 zones. Ombre des passerelles et occultation par les parois. |
| [Galeries FPS](hauteurs-fps.jpg) | 17/17 étages, 51 balcons et 17 souvenirs | 799 cases parcourues au clavier. Quatre séquences de signes, cinq pesées, cinq jeux de lentilles et trois signaux. Grilles persistantes, coffre à réessayer si la réserve est pleine. |
| [Mouvements de combat](mouvement-combat.jpg) | 4 600 appuis simulés et 880 images rendues | 3 174 contrôles de prise à deux mains, 176 transitions de parade à riposte, 176 relâchements, 176 reculs et 220 réactions testées à deux cadences. |
| [Convois](convois.jpg) | 28/28 haltes, sept incidents, six types d’attelages | 1 372 prises de rênes et 3 112 appuis contrôlés. 28 interruptions et reprises, récompense unique, bourse presque pleine, manette et tactile simulés. |
| [Brume, pluie et incendies](brume-et-pluie.jpg) | 28/28 zones, 196 points de ruissellement et 17/17 intérieurs | Contrôle du mouvement réduit, des abris, des panaches de fumée et du délai des réflexions stéréo. |
| [Passages secrets](etages.jpg) | 28/28 plans, loquets et caches, 111 appuis | Accès séparé du coffre et du reliquaire. Reprise d’une ancienne partie, inventaire plein, gain unique et deux formats tactiles. |
| [Contres et projections](contre-attaques.jpg) | 12/12 chefs, cinq ripostes | À chacune des deux cadences, 60 situations de deuxième phase, 12 formes finales et quatre projections. Les essais règlent les PV pour isoler les seuils. |
| [Vie des rues](rues-vivantes.jpg) | 28/28 ateliers consolidés, 89 attaches, 12 phénomènes | 28 reprises en cours d’alerte, 28 échanges avec les habitants et 28 primes uniques. Deux formats tactiles et une réserve pleine. |
| [Profondeur et éclairage mobile](hauteurs.jpg) | 84 cadrages, 28/28 zones en mouvement réduit et 85/85 cartes de lumière | Deux plans supplémentaires par zone. Sur les 17 intérieurs FPS, comparaison de 1 224 000 pixels avec le calcul direct. |
| [Souterrains](souterrains.jpg) | 28/28 grilles et reliquaires, 56/56 sorties | 232 sauts, sept familles de mécanismes. Les grilles ouvertes et les gravures sont conservées au chargement. |
| [Attaques combinées](combats-coordonnes.jpg) | 10 scénarios de duo, 8 pièces d’armure détachées et 18 contacts au sol à chaque cadence | Essais à 33 et 16,67 ms par pas. Parade, saut, déplacement latéral, interruption et chute des pièces détachées. |
| [Métiers de rue](vie-quotidienne.jpg) | 56/56 services payés, 14 gestes, 38 contacts | 56 interruptions, deux reprises de sauvegarde et vérification de la remise après changement de service. |
| [Éclairage](lumiere.jpg) | 28/28 zones à quatre heures de la journée, 475 appuis au sol, 17/17 salles FPS | 15 zones avec eau visible au repos et sept sols réfléchissants en FPS. Les appuis correspondent aux accessoires au sol, une partie des 830 placements. |
| Progression | 7/7 actes, 28/28 zones, 28/28 objectifs, 28/28 foyers, 7/7 sceaux | Trois parcours avec la logique du jeu, les transitions et la fin. La première traversée se déplace en 2D au clavier. Le test peut positionner le joueur et rapproche les ennemis à un point de vie. |
| Missions FPS | 7 principales, 5 historiques et 5 sauvetages | Les sept plans de campagne contiennent initialement 1 842 cases praticables sur 3 208. Accès aux 57 ennemis et aux sept autels au clavier avec IA figée et ennemis à 1 PV. Les 56 captures montrent 17 entrées, 17 rencontres, 17 autels et 5 lanternes. |
| Rencontres | 152 placements 2D, 57 FPS obligatoires, 43 historiques, 31 en sauvetage | 209 éliminations sur les deux parcours principaux, 252 avec les missions historiques. Neuf boss liés à un objectif et 25 cibles d’interaction. |
| Combat 2D au clavier | 168/168 essais, 28 zones et 152 adversaires par série | Trois difficultés à 33 et 16,67 ms. Départ indépendant à l’ouest de chaque zone, équipement initial, IA et dégâts actifs. Le pilote peut renouveler sa garde à l’approche de son expiration. |
| Combat FPS | 84/84 essais, 7 missions et 57 adversaires par série | Trois difficultés, deux cadences et deux tactiques. Chaque mission part de son seuil avec les PV et l’équipement de départ. Le test vérifie les éliminations, le sceau et le retour. |
| [Relais de village](villages.jpg) | 28/28 relais, 28 rondes, 5 retours de rescapés et 14 fanions | Les 84 états, les alertes, les obstacles, la reprise, la réduction des mouvements et le journal en 360 × 740 sont contrôlés. Les veilleurs préviennent du danger sans attaquer. |
| [Formes et ruptures](phases-boss.jpg) | 36 formes, 12 attaques de rupture distinctes | 24 transitions et 65 impacts restaurés à chaque cadence. Le test isole les 10 combats latéraux et les 2 intérieurs. Les épreuves du refuge sont indépendantes. |
| [Armes en mouvement](gestes-combat.jpg) | 44 armes de mêlée et 10 de tir, 8 712 configurations de mêlée et 180 de tir | Trois coups légers, lourd, charge, finition, riposte, garde, parade et permutation. Les 13 992 prises vérifiées coïncident avec l’arme. Les 54 départs de feu vérifiés sont à moins de 0,01 pixel de la bouche du canon. |
| [Herbes et éclats](sillage.jpg) | 124 touffes sur 10 zones, 17 intérieurs FPS | Contrôle du placement dans la rue, de la coupe et de la repousse. En FPS, vérification des rebonds, de la perspective, des murs et de la baisse de lumière à la collecte des 10 lanternes. |
| [Escortes](escortes.jpg) | 7/7 à l’abri, 7/7 soins, 7/7 héritages | Les sept trajets au clavier avec les patrouilles de la rue couvrent 12 assaillants et 9 gardes à chaque cadence. Contrôles distincts de la sauvegarde, des stocks pleins et du passage en FPS. |
| [Arènes et renforts](arenes-vivantes.jpg) | 10/10 arènes 2D et 2/2 FPS | 72 cas pour les trois réponses du scribe à deux cadences. Vérification des lignes de tir, des destructions et de la parade parfaite. |
| [Escalade, charge et finition](poses-akio.jpg) | 44/44 armes de mêlée, huit familles | 1 584 configurations en 2D et FPS, 2 664 points de prise, aucun écart mesuré. Les 70 positions d’escalade portent sur un toit de la forêt. |
| [Gestes avancés](mouvements-avances.jpg) | 520 approches de rebord sur les 28 zones | 12 rétablissements complets sur un même toit, 12 charges, 4 freinages et 2 finitions. Contrôles au clavier, à la manette et en tactile simulés, à deux cadences. |
| [Voyageurs](rencontres.jpg) | 38 contacts dans 28/28 zones, 7/7 livraisons et 7/7 marchands | Face-à-face et transactions hors combat. Contrôles de reprise, du stock épuisé, des plafonds et des doubles validations. Les sept remises rapportent au total 560 mon. |
| [Intérieurs des relais](interieurs-2d.jpg) | 28/28 comptoirs, 28/28 passages, 28/28 souvenirs, 56/56 sorties | 19 énigmes féodales, 4 circuits et 5 suites de symboles. Saut, chute, seconde visite, achat sans fonds, journal et reprise au foyer. |
| [Tactiques et alliés](manoeuvres.jpg) | 6/6 manœuvres, 5/5 sauvetages | À 33 et 16,67 ms, contrôle des attaques de flanc, du saut, du repli, des obstacles et de la protection commune aux deux vues. |
| [Eau, boue et feu](terrain.jpg) | 28/28 zones et 17/17 salles FPS, 13 sources, 5 fuites | Tests des pas, des trois salles avec ruissellement, de la propagation des braises, de la coupe au sabre, de l’extinction et des obstacles. |
| [Chroniques en scène](chroniques.jpg) | 12/12 introductions, 12/12 victoires, 6/6 traversées, 38/38 dialogues | Déclenchements en situation contrôlée, interruption, pause, mouvement réduit et trois formats d’écran. Les deux boss FPS utilisent un plan de profil. |
| [Protections et blessures](armures-combat.jpg) | 21 modèles équipés, 38 porteurs en 2D et 36 en FPS | 9 072 contacts de plaques sur les silhouettes. Tests de détachement, des effets par membre et de sept attaques alternées de boss. |
| [Passages cachés](passages.jpg) | 28/28 grues, 14/14 passerelles et 17/17 brèches | Deux sens sur chaque passerelle et passage au sol, à deux cadences. En FPS, les trajets locaux gagnent 4 à 28 cases. Les 7 raccourcis des caches restent indépendants. Le compteur passe de 0 à 31 et reste complet après reprise. |
| Parade à un seul appui | 36/36 impacts | Frappes à 5 ms de part et d’autre de la limite, en 2D et FPS, à trois cadences. Les fenêtres sont de 250, 180 et 130 ms. Les épreuves du refuge gardent 180 ms. |
| Sauvegarde | Reprises sur plusieurs actes, morts et retours en arrière | Le chrono persiste à la pause et après défaite sans écraser les PV du foyer. Contrôle de la migration, de la récupération de la copie de secours, du quota et des doubles récompenses. Le secours en mémoire reste temporaire. |
| Exploration 2D | 264/264 plateformes, 14/14 parcours de fragments et 5/5 accès aux sauvetages | Simulation à 33 et 16,67 ms, sans ennemis. Contrôle spatial de 830 placements et vérification des 27 liaisons dans les deux sens. La campagne a 62 portails. |
| Décors | 28 ambiances, 234 éléments modulaires, 4 panoramas supplémentaires | 84 captures. Vérification des cadrages, des proportions, des demi-tours et de la réduction du mouvement. Vingt zones utilisent dix plans, les huit zones panoramiques en ont neuf. |
| [Peuplement 2D](decors-2d.jpg) | 830 placements et 120 modèles sur les 28 zones | 278 ajouts, dont 214 utilisent les [16 nouveaux dessins](objets-du-quotidien.jpg). Hors fonds et portes, la couverture de la route passe de 51,44 % à 67,14 %. Les intervalles libres de 128 px ou plus passent de 151 à 57. |
| [Abords des portes](raccords-seuils.jpg) | 13 ajouts après les [24 précédents](seuils-2d.jpg) | Avec les entrées visibles, les intervalles de 128 px ou plus passent de 12 à 4 puis à 0. En compatibilité, [13 portillons](portillons-2d.jpg) évitent les chevauchements. |
| [Décors réactifs](decors-reactifs.jpg) | 183/183 objets dans 28 zones, 244/244 dans 17 intérieurs | 233 effets de zone directs. Contrôle de la portée, des obstacles et de la reprise des 427 destructions. Les réserves, les appuis et les arènes du refuge sont exclus. |
| [Éclats et incendies](incendies.jpg) | 281/281 objets de 20 modèles, 108 sources directes de feu | Projection, contact avec le sol et arrêt des éclats. Interruption unique par garde et par foyer, pluie, refroidissement, obstacle et reprise de sauvegarde. Certains équipements peuvent à la fois brûler et se fragmenter. |
| [Habitants et faune](monde-vivant.jpg) | 92 groupes dans les 28 zones, 214 essaims dans les 17 intérieurs | Vérification des limites des parcours, des réactions et du retour au calme. Quatre parcours en hauteur. Les 21 arènes restent dégagées. |
| [Gestes spécialisés](gestes-akio.jpg) | 44 armes, huit séries de frappes et 18 types d’interactions | 1 584 poses de combo, 1 056 de permutation, 528 en sprint, 108 de contact et huit contrôles du recul. Les commandes activent les 25 cibles manuelles, les sept caches et les dix lanternes. |
| [Ravitaillement](economie.jpg) | 80 objets ordinaires, 28 réserves et dix armes de tir | Stock plein, changement de capacité, fonds insuffisants, sauvegarde après achat et navigation à la manette simulée sur trois formats. |
| [Réactions en chaîne](chaines.jpg) | 90/90 essais, 45 lieux à deux cadences | 104 objets atteints à chaque passage, dont 59 par propagation. Contrôle de la pause, du mouvement réduit, du retour de sauvegarde et de la fermeture des portes pendant le trajet. |
| [Tactiques de groupe](tactiques.jpg) | 2D et FPS à 33 et 16,67 ms | Alerte de proximité, relève au contact, tir bloqué par un allié en mouvement, recul et contournement. Les groupes sont placés pour isoler chaque comportement. |
| [Réserves](reserves.jpg) | 28/28 zones | Frappe dans les deux sens, tir traversant, porte fermée, stock plein, retour dans la zone, reprise et collecte unique. |
| [Mobilier FPS](decors-fps.jpg) | 38/38 lieux, 525 placements et 23 modèles | Les objets projettent une ombre au sol. [217 décors lumineux et 25 bassins animés](lumieres-fps.jpg) ont été contrôlés à deux profondeurs. Les accessoires s’atténuent devant les cibles et conservent leur place à l’ouverture des sept raccourcis. |
| [Éclairages et reflets](immersion.jpg) | 17/17 intérieurs FPS avec ombres orientées, 7 sols réfléchissants | Demi-tour et extinction de la source dans les 17 intérieurs. Comparaison des pixels du sol et du plafond avec et sans reflets dans les sept lieux concernés. |
| Météo 2D | 12 ambiances dans 28 zones, 7 averses et 6 éclaircies | Trois orages avec tonnerre retardé, rafales, pluie, reflets, neige, fuites et particules. Contrôle des rebonds sur les appuis, des effets aux réceptions et collectes et de la végétation sous le vent dans dix zones. |
| Lumière FPS | 7 variantes dans 17 intérieurs et 21 arènes | Projection, occultation, arrêt des particules en pause et option de réduction des mouvements dans les 38 salles. |
| Journal et refuge | 21/21 fragments, 7/7 caches et raccourcis, 4/4 contrats, 3/3 intérieurs secrets | Collecte, rechargement et remise unique vérifiés. Les 28 foyers deviennent accessibles. Le test de voyage couvre la pause et une reprise entre les actes I et VII. |
| Dōjō | 53/53 entrées accessibles avant la dernière arène | Trois au départ. En ouvrant le dōjō avec `I`, les paliers de campagne donnent 9, 15, 22, 30, 39, 45 puis 53 entrées disponibles. Tests avec progression simulée. |
| Animation 2D | 106 personnages, 543 planches, 3 258 poses | Cinq animations de base par personnage et treize animations supplémentaires pour Akio. |
| [Prises doubles d’Akio](akio-prises.jpg) | 5 070/5 070 projections, 30 armes à deux mains | 72 dépassements des seuils avant correction, aucun après. Vérification du recouvrement des doigts sur 1 020 prises et des 15 264 prises principales des 53 armes. |
| [Gestes d’Akio](akio-actions.jpg) | 108 poses en 2D et 96 en FPS | Les [trois frappes, la rupture de garde et l’interaction](combo-akio.jpg) ainsi que le [rangement et le dégainage](permutation-akio.jpg) ont chacun six poses par mode. Le test observe les 144 poses spécialisées et les 12 poses de la première frappe. Lecture normale et ralentie dans l’artbook. |
| [Boss 2D](boss-2d.jpg) | 10/10 rencontres à 33 et 16,67 ms | Mesure de l’avertissement et de l’impact dans chaque rencontre. Tests ciblés sur la direction de charge, les coups bas, l’interruption au changement de phase et les parades successives. |
| [Armes des ennemis ordinaires](armes-ordinaires.png) | 5 280/5 280 poses conformes aux tests de projection, contre 3 986 auparavant | Les 44 profils au repos ont une prise à trois pixels près de la paume. Le contrôle visuel des mains cachées reste partiel. |
| [Armes des élites et boss](armes-elites.png) | 17 280/17 280 poses conformes, contre 13 639 auparavant | 72 personnages, 34 modèles d’arme. Vérification du sens, de la silhouette, de la perspective et du sol, avec 144 profils et 11 gestes de référence. |
| [Prises doubles des ennemis](appuis-ennemis.png) | 2 304/2 304 prises, dont 696 en 2D et 1 608 en FPS | 772 prises chez les ordinaires et 1 532 chez les élites et boss. Ces prises sont comprises dans les 22 560 poses armées des deux lignes précédentes. |
| [Arène du marché](arene-aka-ushi.jpg) | Deux décors cassables, deux fenêtres de contre-attaque | Destruction persistante de la charrette et de la paille. Sangles exposées après une charge manquée contre la palissade. Pattes arrière vulnérables après la ruade. |
| [Harnais d’Aka-Ushi](harnais-aka-ushi.jpg) | 240 poses équipées, 240 après rupture et 60 à la mort | Ancrage au garrot, projection des lames, ordre des plans et appui des sabots dans les deux sens en 2D et les huit angles FPS. |
| [Autres équipements massifs](equipements-geants.png) | 2 400 poses sur neuf géants et le Colosse du métro | 2 533 contacts vérifiés. Contrôle du sens de la pointe du bélier et de la garde au sol. |
| Bestiaire FPS | 105/105 ennemis, 840 banques, 4 200 planches, 25 200 poses | Le moteur peut charger huit angles pour chaque ennemi. Deux profils de référence et six autres angles indépendants par personnage. |
| Pack modulaire | 34 590 PNG et 509 fichiers JSON | Validation sans erreur après reconstruction du registre et vérification du cache de poses local. |
| Épreuves FPS | 13/13 duellistes, 6/6 boss de la procession, 6/6 serments, 5/5 alliances, 10/10 chasses et 21/21 arènes | Vérification de la victoire, de la défaite, du repli, de la sauvegarde et des records. Chromium contrôle les deux silhouettes simultanées par alliance et les 21 phases des chasses. |
| Vues FPS indépendantes | **180/180 en campagne**, **144/144 dans les annexes**, **150/150 en sauvetage**, **78/78 en duel**, **36/36 dans la procession**, **36/36 dans les serments**, **60/60 dans les alliances**, **60/60 dans les chasses**, **630/630 au total (100 %)** | Six orientations par personnage, hors profils. Les 105 personnages utilisés en FPS passent le contrôle strict. Il vérifie 840 banques, 4 200 planches et 25 200 poses, profils inclus. |
| Son | 7 motifs et 7 ambiances de campagne, 8 effets météo et d’environnement, 9 variations de boss, 9 surfaces, 64 signaux d’interaction et 3 d’escorte | 244 rendus stéréo sans écrêtage. Cinq sons suivent le trajet des réactions. Les 44 armes de mêlée sont testées sur les trois frappes, le rangement et le dégainage. Les 88 sons tiennent chacun dans leur phase de 0,24 s. Une écoute sur appareil reste nécessaire. |
| [Rendu tactile](AUDIT_VISUEL.md#mesures-de-rendu-tactile) | 25/25 comparaisons de scènes et 51/51 de couloirs identiques au pixel près | Comparaison avec et sans optimisation sous Chromium. Sur les 51 vues, 39 % de lignes de sol et de plafond en moins à transférer. Vérification des raccourcis, orages et extinctions de quatre sources. La mesure facultative en jeu couvre les 120 derniers intervalles par vue. |
| Commandes | 21 commandes clavier et 16 boutons de manette réaffectables | Manette simulée, déconnexion, veille, menus et AZERTY. [Écran tactile](petits-ecrans.jpg) sur 16 formats en 2D et FPS, commandes classiques ou inversées agrandies, soit 64 configurations Chromium. Les 992 zones tactiles font au moins 44 × 44 pixels. [Riposte à deux doigts](riposte-tactile.jpg), bascule de course en 2D et permutation pendant la marche. |
| Chargement | 35,96 Mo puis 7,71 Mo au titre, hors HTML | Mesures locales à froid dans Chromium. Trois PNG au lieu de 47, aucune planche directionnelle. Le registre compressé pèse environ 896 ko. Les tests couvrent la reprise après erreur HTTP 503 et le repli sur le JSON. |
| Distribution | 5 114/5 114 URL locales accessibles | Les 16 accessoires, les coordonnées du joug d’Aka-Ushi, le catalogue et les deux versions du registre du [commit des dessins](https://github.com/darknigthmare/yomi-no-kage/commit/3fa59c42636873fd8e6c51e4b2e56e0a02966a6f) ont été téléchargés depuis GitHub et comparés octet par octet aux fichiers locaux. Le déploiement du site reste à vérifier. |

En FPS, le pilote lit la grille et l’état des attaques. Il alterne katana et kunais à intervalles de 180 ms ou combat au katana seul à intervalles de 120 ms en laissant passer un premier coup. Le minimum observé en Vétéran est de 65,9 PV dans la Matrice du Yomi aux deux cadences. L’essai a révélé un chargeur qui cherchait encore un flanc à portée de frappe et des tireurs incapables de se défendre au contact. Les deux comportements sont corrigés. Ces essais indépendants ne mesurent ni la difficulté ressentie ni l’épuisement des ressources en campagne continue.

Le chronomètre suit le temps actif de chaque acte en 2D et FPS. La pause, le journal et le dōjō suspendent le décompte. Pour une ancienne sauvegarde, le total antérieur reste acquis et le détail par acte commence à la première reprise avec cette version. Les tests automatiques accélèrent la simulation et ne fournissent aucune mesure de durée humaine.

## Dessins et fidélité visuelle

Les 30 personnages de la campagne et les 24 des annexes ont 12 personnages en commun. Les sauvetages ajoutent 18 personnages aux 42 précédents et réemploient sept personnages des actes VI et VII. Sur les **131 apparitions** observées dans les 17 intérieurs, on compte donc **60 personnages distincts et 360/360 vues dessinées**. Le test Chromium compare chaque apparition avec la distribution prévue pour la mission.

Les duels ajoutent treize sous-boss distincts. Chaque atlas contient cinq animations de six poses. La procession et les Serments de minuit apportent 72 vues de boss. Les cinq alliances et les chasses portent le bilan de 510 à 630 avec **120 atlas ImageGen supplémentaires**, soit 3 600 nouvelles poses. Les profils historiques sont conservés. Le moteur adapte leur échelle pose par pose en gardant les pieds au sol. L’audit vérifie la provenance des PNG, repère les fichiers identiques et exclut les projections.

| Famille du bestiaire | Personnages couverts | Vues dessinées | Couverture | Vues restantes |
|---|---:|---:|---:|---:|
| Historiques | 6/6 | 36/36 | 100 % | 0 |
| Ordinaires | 22/22 | 132/132 | 100 % | 0 |
| Spéciaux | 24/24 | 144/144 | 100 % | 0 |
| Sous-boss | 21/21 | 126/126 | 100 % | 0 |
| Boss | 22/22 | 132/132 | 100 % | 0 |
| Géants | 10/10 | 60/60 | 100 % | 0 |
| **Bestiaire entier** | **105/105** | **630/630** | **100 %** | **0** |

Ces familles viennent du registre graphique. Un personnage peut jouer le rôle de boss sans appartenir à la famille « Boss ». Le daimyō du donjon est ainsi classé parmi les historiques. Les 60 personnages distincts des missions et les 45 adversaires supplémentaires du refuge couvrent le bestiaire entier. Les 210 profils de référence sont exclus du calcul des 630 vues.

Les contrôles automatisés mesurent la couverture et la cohérence technique. Ils ne certifient pas la ressemblance au pixel près. L’alternance des appuis reste parfois peu lisible sur les diagonales du Hatamoto et du Gardien. L’ourlet du Navetteur varie selon la foulée. À fort zoom, des pixels violets sombres restent visibles sur certains contours du rōnin et du Colosse. Les bandages de Ganryū varient légèrement d’une pose à l’autre. Les deux profils de la miko, historiquement nommés à l’envers, sont affichés dans le bon sens en jeu et dans l’artbook. La démarche de Yoriki varie peu en diagonale. Certains gestes de face du Rōnin et du Sōhei utilisent les deux mains alors que les diagonales n’en montrent qu’une. La vue avant droite de l’Abbé de Kurotaki est légèrement plus chaude que les autres. L’[audit visuel](AUDIT_VISUEL.md) mesure les raccords du décor et les prises sur les poses d’animation. Les transitions en combat restent à inspecter en partie réelle.

## Contrôles reproductibles

Les contrôles suivants utilisent Node.js, Python et Pillow depuis la racine du dépôt sous Bash.

```bash
set -e
python3 tools/materialize-frame-cache.py
for test in *smoke-test.js tools/*smoke-test.mjs; do node "$test"; done
for profile in story standard veteran; do
  node tools/test-side-walkthrough.cjs --damage --difficulty="$profile"
  node tools/test-side-walkthrough.cjs --damage --difficulty="$profile" --60hz
done
node tools/test-fps-campaign-combat.cjs
node tools/test-fps-campaign-combat.cjs --60hz
node tools/test-side-bosses.cjs
node tools/test-enemy-tactics.cjs
node tools/test-campaign-economy.cjs
node tools/test-campaign-economy.cjs --60hz
node tools/test-fps-walkthrough.cjs
node tools/test-fps-walkthrough.cjs --60hz
node tools/audit-completion.mjs --json
node tools/audit-completion.mjs --validate-playable-art
node tools/validate-modular-pack.mjs
node tools/verify-modular-registry.mjs
node tools/build-directional-authoring-prompts.mjs --check
python3 tools/validate-2d-spatial.py
python3 tools/build-akio-actions.py --check
python3 tools/build-akio-fps-defense.py --check
python3 tools/validate-fps-player.py
python3 tools/test-fps-silhouettes.py
python3 tools/validate-fps-enemies.py
python3 tools/sprite_pipeline.py validate --root assets/modular
```

L’option `--validate-playable-art` contrôle les 17 missions, les 13 duels, la procession, les six serments, les cinq alliances et les dix chasses. L’option `--validate-mission-art` contrôle les 17 missions seules. L’option `--validate-campaign-art` limite ce contrôle aux sept missions obligatoires. Si des vues manquent, le rapport signale les familles incomplètes et propose jusqu’à trois personnages à illustrer, en donnant la priorité aux adversaires déjà jouables. Avec `--json`, le champ `nextCharacters` donne leurs identifiants et les vues manquantes.

Pour vérifier le jeu servi par `python3 -m http.server 8765`, les tests suivants utilisent Chromium et Playwright. Les captures FPS produisent aussi un fichier `coverage.json` qui recense les apparitions observées. Le dernier programme requiert la version Python de Playwright et produit la galerie dans `tmp/`.

```bash
node tools/verify-http-assets.mjs http://127.0.0.1:8765/
for test in tools/test-*browser.cjs; do node "$test" http://127.0.0.1:8765/; done
node tools/test-regular-equipment-browser.cjs http://127.0.0.1:8765/ --elites
node audio-effects-smoke-test.js --render
node tools/capture-fps-levels.cjs http://127.0.0.1:8765/
python3 tools/capture-2d-spatial.py
```

Pour contrôler l’objectif artistique complet, lancer séparément `python3 tools/validate-fps-authored-directions.py --max-examples 1`. Le contrôle fonctionnel regroupe les 23 tests JavaScript de la racine, le test d’audit des sources, les parcours de combat 2D et FPS, la campagne continue, les tactiques de groupe, les dix boss en situation isolée et 60 suites Chromium.

## Conditions encore ouvertes pour la 1.0

- Examiner au ralenti les changements de prise lorsque la manche ou le corps cache le poignet, en particulier lors des rotations en FPS. Dessiner des gestes d’interaction propres aux familles d’armes.
- Éprouver les neuf combats de boss sans assistance, la variété des comportements, les choix d’équipement et l’économie du refuge en partie réelle.
- Chronométrer au moins cinq personnes qui découvrent la campagne. L’objectif de huit à dix heures reste à démontrer.
- Contrôler le son, la lisibilité et la fluidité sur téléphone et manette physiques, y compris pendant les foules et les grands combats.
- Vérifier la parité entre la version testée et les ressources publiées lors de la prochaine livraison.
