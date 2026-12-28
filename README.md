# Yomi no Kage — L’Ombre du Shogun

`Yomi no Kage` est un jeu d’action-horreur en pixel art qui alterne combat
latéral 2D et exploration FPS rétro dans un Japon féodal ravagé par le Kegare,
puis dans deux époques contaminées par la même faille du Yomi.

Le dépôt contient désormais une campagne jouable de bout en bout sur le plan
des données et de la progression. Ce n’est cependant pas encore une version
commerciale terminée : la durée réelle, la qualité visuelle exhaustive, les
performances et l’équilibrage doivent encore être validés par des playtests.
Le [bilan de complétion](docs/COMPLETION.md) distingue le parcours testé, les
dessins disponibles et les vérifications encore nécessaires pour la
[version 1.0](GAME_DESIGN_ROADMAP.md). La commande `node tools/audit-completion.mjs`
recalcule les compteurs par acte. [Voir les sept actes en 2D et en FPS](docs/parcours-2d-fps.jpg).

L’[audit visuel](docs/AUDIT_VISUEL.md) détaille les contrôles des décors, des
sols et des armes. [Comparer cinq scènes avant et après correction](docs/audit-raccords.jpg).
Le [comparatif des commandes tactiles](docs/commandes-tactiles.jpg) montre
la place laissée au jeu en portrait et en paysage.

Les comparatifs du [joug d’Aka-Ushi](docs/harnais-aka-ushi.jpg) et des
[dix autres équipements](docs/equipements-geants.png) montrent les prises et
les changements de perspective. Les [seize nouveaux accessoires](docs/objets-du-quotidien.jpg)
rejoignent les rues et les chemins. Voir les [huit comparatifs 2D](docs/decors-2d.jpg)
et les [sept comparatifs FPS](docs/decors-fps.jpg).

Dans chaque zone, cherchez un [sceau rouge et or](docs/reserves.jpg) sur un
panier, un tonneau, un casier, un distributeur ou un robot. Frappez-le ou
tirez dessus pour libérer un soin ou des projectiles. Le contenu vous attend
si votre jauge est pleine. Le journal du refuge indique les réserves ouvertes
par acte.

Au [marché de Kurokawa](docs/arene-aka-ushi.jpg), attirez le taureau près
d’une palissade et esquivez sa charge pour exposer les sangles du joug.
Une fois le joug détaché, frappez par derrière après la ruade.

## État actuel

| Système | Contenu présent |
|---|---:|
| Actes | 7 |
| Zones 2D runtime | 28 |
| Largeur 2D cumulée | 86 400 px |
| Liens de route | 27 |
| Portails de campagne | 62 |
| Objectifs | 28 |
| Checkpoints | 28 |
| [Décors placés en 2D](docs/raccords-seuils.jpg) | 830, avec 120 modèles |
| [Habitants et faune](docs/monde-vivant.jpg) | 92 groupes en 2D et 214 essaims dans les 17 intérieurs |
| [Rencontres](docs/rencontres.jpg) | 37 personnes et un relais de maintenance, 7 livraisons et 7 marchands |
| [Gestes d’Akio](docs/mouvements-avances.jpg) | Prise de rebord en 2D, freinage, charge et finition en 2D et FPS |
| [Plaques détachables](docs/armures-combat.jpg) | 21 modèles, 38 porteurs en 2D et 36 en FPS |
| [Objets réactifs](docs/decors-reactifs.jpg) | 183 en 2D et 244 en FPS, hors réserves |
| [Éclats et incendies](docs/incendies.jpg) | 281 objets se fragmentent et 108 peuvent déclencher un incendie |
| [Réactions en chaîne](docs/chaines.jpg) | 28 zones et 17 intérieurs, jusqu’à trois relais après l’impact |
| [Gestes de combat](docs/gestes-combat.jpg) | 44 armes de mêlée et 10 armes de tir, dont le kunai commun aux deux groupes |
| [Retour des habitants](docs/villages.jpg) | 28 relais, 28 rondes, 5 scènes après sauvetage |
| [Intérieurs des relais](docs/interieurs-2d.jpg) | 28 comptoirs, 28 passages à l’étage, 28 souvenirs |
| [Manœuvres et soutien](docs/manoeuvres.jpg) | 6 manœuvres, protection de la ronde, des escortes et des lanternes |
| [Eau, boue et feu](docs/terrain.jpg) | 13 points d’eau, 5 fuites, empreintes dans les deux vues |
| [Souterrains](docs/souterrains.jpg) | 28 galeries, 7 familles d’énigmes et 28 gravures |
| [Attaques à deux](docs/combats-coordonnes.jpg) | Balayage, estoc et tir croisé, armures qui se détachent en combat |
| [Métiers de rue](docs/vie-quotidienne.jpg) | 28 services de jour et 28 du soir, 14 gestes différents |
| [Du soleil aux lanternes](docs/lumiere.jpg) | 28 zones traversées par le cycle solaire et 17 intérieurs FPS éclairés à la première personne |
| [Passages secrets](docs/etages.jpg) | 28 plans de relais distincts et 28 ailes ouest à découvrir |
| [Contres et projections](docs/contre-attaques.jpg) | 12 chefs qui anticipent les coups, cinq ripostes et des collisions en 2D et FPS |
| [Vie des rues](docs/rues-vivantes.jpg) | 28 abris à consolider, 89 attaches et 12 phénomènes locaux |
| [Au-dessus des rues](docs/hauteurs.jpg) | Deux plans de parallaxe supplémentaires dans les 28 zones |
| [Galeries FPS](docs/hauteurs-fps.jpg) | 17 étages facultatifs, 51 balcons et quatre familles d’énigmes |
| [Appuis et prises](docs/mouvement-combat.jpg) | Sept séquences de combat vues de profil et à la première personne |
| [Convois](docs/convois.jpg) | 28 voyageurs à dépanner, six types d’attelages et sept incidents |
| [De la pluie aux braises](docs/brume-et-pluie.jpg) | Deux nappes de brume, gouttes aux rebords et foyers en 2D et FPS |
| [Derrière les sceaux violets](docs/passages-pieges.jpg) | 34 voies et 68 pièges dans les 17 intérieurs FPS |
| [Protections et blessures](docs/impacts-localises.jpg) | L’épaule et la cuisse après un choc en 2D et en FPS |
| [La route des marchands](docs/commerce.jpg) | 28 livraisons et une foire par acte |
| [Sous les nuages et les lanternes](docs/fronts-et-lumiere.jpg) | Averses, lianes et faisceaux de lumière en mouvement |
| [Chroniques en scène](docs/chroniques.jpg) | 12 face-à-face, 12 victoires, 6 traversées, 38 dialogues |
| [Métamorphoses des boss](docs/phases-boss.jpg) | 12 combats de campagne, 3 formes chacun et 12 attaques de rupture |
| [Herbes et lumière](docs/sillage.jpg) | 124 touffes dans 10 zones, projections au sol dans les 17 intérieurs FPS |
| [Armes à deux mains d’Akio](docs/akio-prises.jpg) | 30 armes, 5 070 projections de la main d’appui |
| [Réserves facultatives](docs/reserves.jpg) | 14 soins et 14 recharges |
| [Accessoires FPS](docs/lumieres-fps.jpg) | 525, dont 217 éclairés et 25 bassins animés |
| [Prises des ennemis ordinaires](docs/armes-ordinaires.png) | 22 personnages, 5 280 poses vérifiées |
| [Prises des élites et boss](docs/armes-elites.png) | 72 personnages, 17 280 poses vérifiées |
| [Mains d’appui des ennemis](docs/appuis-ennemis.png) | Le manche rejoint la seconde main sur 2 304 des 2 304 prises doubles, contre 176 avant correction |
| Plateformes | 264 fixes et 14 passerelles de foyer |
| Parcours facultatifs en hauteur | 14 vers des fragments, 5 vers des sauvetages |
| Fragments du Yomi | 21, trois par acte |
| Placements ennemis | 152 |
| Missions FPS de campagne | 7, une par acte |
| [Raccourcis FPS persistants](docs/passages.jpg) | 17 cloisons à briser et 7 raccourcis ouverts par les caches |
| Missions FPS historiques conservées | 5 |
| Sauvetages FPS | 5 missions, 10 lanternes |
| Défi des treize | 13 duels FPS dans 4 arènes |
| La procession des six | 6 boss consécutifs dans 6 autres arènes FPS |
| Serments de minuit | 6 combats de boss indépendants, 6 conditions de victoire et 6 nouvelles arènes |
| Les cinq alliances | 5 combats à deux contre un dans 5 nouvelles arènes |
| Chasse aux géants | 10 adversaires et 21 phases de combat dans 10 arènes existantes |
| Ambiances 2D | 12 variantes, dont 3 zones orageuses |
| Coffres cachés en FPS | 7 |
| Boss liés aux objectifs | 9 |

La route principale traverse :

1. la forêt de Kai ;
2. la bambouseraie de Shigure ;
3. les rizières de Tsuru ;
4. Kurokawa ;
5. le château et la faille du Yomi ;
6. le Japon contemporain ;
7. Neo-Edo cyberpunk.

Les entrées de bâtiment et les changements de vue demandent une action
explicite. Les anciens raccourcis incompatibles avec la route de campagne sont
masqués dans une nouvelle chronique.

## Gameplay disponible

- combo léger, attaque lourde, garde, parade parfaite et esquive ;
- Ki, posture, recul et réactions distinctes pour chair, armure et esprit ;
- arsenal modulaire de 61 armes jouables, dont 10 katanas ;
- armes séparées des corps pour le joueur et les ennemis ;
- équipement principal, secondaire et à distance interchangeable ;
- progression des armes jusqu’au rang `+5` ;
- maîtrise d’arme et bonus du dōjō ;
- quatre services au refuge : forge, infirmerie, dōjō et sanctuaire ;
- quatre contrats persistants avec ressources et déblocages ;
- contamination, monnaies, munitions, zones nettoyées et objectifs sauvegardés ;
- 28 objectifs authored : 9 boss et 19 objectifs non-boss ;
- 25 cibles d’interaction réparties entre purification, sauvetage, destruction,
  récupération et changement d’état du monde ;
- sept sceaux de campagne, séparés des deux sceaux historiques ;
- prologue cinématique en six plans et fin après le Shogun Zero ;
- commandes tactiles, zone de glisse pour regarder en FPS et réduction des
  mouvements.

Le refuge (`C`) affiche un pourcentage par acte, la route principale sur 35 étapes
(28 zones et sept sceaux) et la chronique complète sur 100. La chronique ajoute
28 foyers, 21 fragments, sept caches FPS, cinq intérieurs annexes et quatre contrats.
Les objectifs comptent dans leur zone. Les sauvetages et l’équipement ont
leurs propres compteurs. Une chronique à 100 % garde ses 100 points.
Après la victoire, « Exploration libre » permet de finir les collectes et les
contrats en conservant la fin. Les pauses, le refuge et le dōjō suspendent le chronomètre.
Le bouton « Arsenal · Dōjō » indique les récompenses en attente. Ouvrir le
dōjō les attribue, même en quittant sans changer d’équipement.

La sauvegarde conserve le schéma `2`. Elle mémorise les emplacements vaincus
en 2D et en FPS. Si le stockage local refuse l’écriture, la partie continue en
mémoire avec un avertissement. Quitter la page avant la reprise des écritures
peut alors faire perdre des progrès.

## Exploration

**Convois.** Cherche le chariot rose sur la minicarte. Une fois le danger
écarté, approche le conducteur et utilise `E`, `RB` ou l’action tactile.
Suis ensuite les marques au sol et utilise la même commande à chaque
étape. Devant une monture effrayée, reste immobile un instant. Si une
charge s’est renversée, soulève le sac puis rapporte-le à la charrette.
Tu peux reprendre plus tard. Chaque départ rapporte **20 mon** une seule
fois. Le journal suit les 28 haltes dans **Convois repartis**.

**Commerce.** Reviens près du conducteur après le dépannage. Appuie une
fois sur `E`, `RB` ou l’action tactile pour consulter l’offre, une seconde
fois pour confirmer. Éloigne-toi pour annuler. Tu peux transporter un
seul lot à la fois. Rapporte-le au vendeur pour te faire rembourser ou
livre-le au convoi indiqué dans le journal. Le dernier trajet ramène à Kai.

Un conducteur déjà livré baisse son prix de **3 mon**. Livre tous les lots
d’un acte pour gagner **30 mon** de prime et ouvrir sa foire. Chaque foire
vend une spécialité en un seul exemplaire, partagé entre les conducteurs
de l’acte.

Dans chaque acte, deux chemins en hauteur mènent chacun à un fragment et
rejoignent la rue. [Voir les sept nouveaux parcours](docs/parcours-hauts.jpg).
Les sauts se font sans sprint. Le plan en bas de l’écran montre les appuis
et la prochaine cible. Les chevrons des portes distinguent l’aller du retour.
La caméra anticipe les changements de direction. Vingt zones combinent dix
plans de parallaxe et les huit zones panoramiques en ont neuf. Les grues
passent derrière les saules. Les drones survolent les toits de l’hôpital.
Les lanternes oscillent au bout de leur chaîne. Les herbes et les garde-corps
restent sous les pieds d’Akio. Les orages des rizières, de Tokyo et du marché
aux néons s’accompagnent de rafales et de tonnerre retardé. Les gouttes
rebondissent sur les plateformes. Les touffes d’herbe plient sous le vent
en restant fixées au sol. Dans le métro, l’eau tombe du plafond.
La réduction des mouvements fige les fonds et coupe les particules
atmosphériques et les éclairs.

Les [habitants et les animaux](docs/monde-vivant.jpg) réagissent aux combats,
aux incendies et à l’orage. Les chats et les renards fuient, les oiseaux
s’envolent, les guetteurs se tournent vers le danger. Ces silhouettes ne
bloquent ni les déplacements ni les tirs. En intérieur, les papillons et les
éclaireurs mécaniques se dispersent à ton approche.

**[Donner un coup de main](docs/vie-quotidienne.jpg).** Suis le losange doré
quand la rue est calme. Appuie sur **E** ou **RB** au poste, puis de nouveau
quand le curseur entre dans la cible. Le losange vert indique à qui remettre
le travail. Parle à cette personne pour recevoir **12 mon**. Le service change
à 5 h et à 17 h. Si tu as déjà réussi le geste, tu peux encore te faire payer
après la relève ou la reprise au foyer. Chaque service rapporte une seule fois.

**[Mettre un atelier à l’abri](docs/rues-vivantes.jpg).** Reviens pendant
la même relève après avoir rendu un service. Par mauvais temps, un losange
orange signale les réparations. Rejoins chaque attache au sol et appuie
sur **E** ou **RB**. Il y en a trois par poste, quatre à Neo-Edo. Tu peux
partir et reprendre à la dernière étape. L’abri consolidé reste visible,
les voisins en parlent et tu gagnes une provision si ta réserve a de la place.
Le journal **Vie des rues** indique les services et les abris terminés.

Approche-toi d’un [voyageur](docs/rencontres.jpg) au sol, hors combat,
puis appuie sur **E**. Une porte à portée garde la priorité. Chaque acte
propose une livraison rémunérée **80 mon** à l’arrivée. Retourne voir
l’expéditeur après la remise pour prendre des nouvelles. Chaque marchand
vend un seul lot au choix, une provision pour 80 mon ou un tamahagane pour
160 mon. Le **Courrier des voyageurs** du refuge indique les destinations
et les stocks restants.

**[Escorter un voyageur](docs/escortes.jpg).** Dans chaque acte, repère le
fanion vert. Parle au voyageur avec **E** ou **RB**, choisis l’escorte puis
marche devant lui. Les marques au sol annoncent l’embuscade. Après le combat,
reviens près du voyageur pour récupérer jusqu’à 15 PV, une seule fois.
Rejoins ensuite le fanion d’arrivée à pied. Si tu prends trop d’avance ou
entres en FPS, retrouve ton compagnon au départ. Une embuscade vaincue
reste vaincue.

Le journal **Escortes** du refuge indique à qui parler ensuite. Cherche le
losange doré. Par exemple, après avoir accompagné Nao dans la forêt de Kai,
retrouve Jun sur le quai du métro pour recevoir les herbes de sa famille.
Les sept escortes et les sept héritages sont facultatifs et gardent leurs
propres compteurs.

**Rouvrir les relais.** Repère un toit sur la minicarte. Allume le foyer de la
zone pour voir le volet s’éclairer et un veilleur entamer sa ronde. Il lève
sa lanterne vers les ennemis proches. Termine la zone ou ramène les rescapés
du lieu pour ouvrir le relais. Dans les cinq zones de sauvetage, deux habitants
reviennent et reprennent une activité. Au moulin, la roue se remet à tourner.
Chaque héritage reçu fait apparaître un fanion aux deux extrémités du trajet.
Consulte **Relais ouverts** dans le journal du refuge pour retrouver les
habitants. Les sept marchands assurent toujours les échanges.

**[Explorer un relais](docs/interieurs-2d.jpg).** Une fois la rue calme, place-toi
devant le relais ouvert et appuie sur **E** ou **RB**. Si un voyageur se tient
devant le seuil, utilise **V**. Termine d’abord toute escorte en cours.
Le comptoir propose un repas, un achat de yomogi, des mon ou du tamahagane.
Chaque service est disponible une seule fois.

**[Trouver l’aile ouest](docs/etages.jpg).** Lis le plan au pupitre rose
avec **E**. Marche pour le refermer. Rejoins le losange rose à l’étage en
sautant entre les paliers, puis tire le loquet avec **E**. Redescends et
continue à gauche de la porte de rue sans l’emprunter. Grimpe jusqu’à la
cache. Selon le relais, tu y trouveras du yomogi, 16 mon, du tamahagane
ou une cendre. Chaque cache attend que tu aies assez de place.

À l’étage, active les signes dans l’ordre indiqué. À Tokyo, chaque interrupteur
inverse son voyant et ceux de ses voisins. Allume les trois pour ouvrir le
passage. Saute la brèche à droite pour atteindre le coffre et la sortie
secrète. En cas de chute, remonte par la gauche. Chaque coffre rapporte un
souvenir et **12 mon**. Le journal suit séparément les visites, les passages
et les souvenirs. La reprise au foyer conserve les ouvertures et les achats.

**[Descendre au souterrain](docs/souterrains.jpg).** Au rez-de-chaussée, utilise
**E** sur la trappe bleue. Tu peux descendre avant d’avoir résolu l’énigme
de l’étage. Saute sur les corniches et actionne les mécanismes avec **E**.
Une fois la grille ouverte, rejoins le reliquaire en haut à droite pour lire
la gravure et gagner **une cendre du Yomi**. Le chemin du bas permet de
reprendre les sauts. Les deux puits ramènent au relais. Les grilles ouvertes
et les gravures restent acquises. Si tu pars avant d’ouvrir la grille,
l’énigme recommence à ta prochaine visite.

Allume un foyer pour éveiller une grue de papier. Suis-la vers le fragment
encore sur place, puis vers la réserve. Dans quatorze zones, une
[passerelle lumineuse](docs/passages.jpg) relie deux appuis au-dessus de
la rue. En FPS, vise de près une cloison fissurée et frappe avec **L**.
Le journal **Passages cachés** compte les 14 passerelles et les 17 brèches,
indépendamment des points de chronique. Leurs ouvertures sont permanentes.

Ouvrir le refuge avec `C` puis le **Chemin des foyers** pour retourner dans une
zone sécurisée. Il faut avoir activé les deux foyers, terminé les objectifs et
purifié les éventuels sceaux de ces zones. Le menu signale les fragments, les caches et
les sauvetages restants. Le voyage est gratuit et se fait hors combat, en 2D.

Au **Pin Noir**, après activation d’un foyer et hors combat en 2D, tu peux
[recharger l’arme de tir](docs/economie.jpg). Le prix dépend de ce qui manque.
Une réserve vide coûte 120 mon à remplir, cinq kunais coûtent 75 mon. Le
surplus reste disponible si tu passes à un arc ou un fusil de moindre capacité
utilisant les mêmes munitions. À pleine capacité, les soins et les projectiles
restent au sol. Le repos coûte une provision et reste désactivé quand la vie,
le ki, la posture et la souillure ne demandent aucun soin.

## Combat et difficulté

**[Briser une protection](docs/impacts-localises.jpg).** Sur un adversaire
en armure, frappe lourd pour détacher l’épaulière ou tire pour faire sauter
le cuissard. Touche la même attache à découvert pour infliger une blessure.
Ce coup ajoute **20 % de pression sur la posture**, jusqu’à 6 points,
et retarde sa récupération de 0,30 s. Le bonus s’applique une fois par
membre. Une croix ambrée indique un bras affaibli et deux bandes vertes
signalent une jambe ralentie.

Le [mouvement des armes](docs/mouvement-combat.jpg) suit les appuis d’Akio.
Pendant la marche, le pied au sol reste en place jusqu’au prochain pas.
À l’arrêt, le poids passe vers l’avant pendant la frappe. En vue FPS,
observe la main d’appui pendant un revers et le recul des coudes au choc.
Les commandes, les coûts et les dégâts restent identiques.

**[Déjouer un contre](docs/contre-attaques.jpg).** Après une fracture, le
chef retient pendant **2,2 secondes** le type de coup qui vient de le toucher.
Si le message « Léger anticipé » apparaît, passe à une frappe lourde ou au
tir pour ouvrir sa garde. Si tu répètes le coup, sors de la trajectoire
annoncée ou pare au signal turquoise avec **U**. Une parade parfaite
laisse **1,12 seconde** pour riposter. Contre les adversaires ordinaires,
une charge avec **L** ou une riposte avec **J** les projette en arrière.
Un choc contre un obstacle prolonge leur étourdissement.

Quand le signal **1/2** apparaît, [deux ennemis se coordonnent](docs/combats-coordonnes.jpg).
Frappe l’assaillant ou pare au signal turquoise avec **U** pour interrompre
la séquence. Si le second coup part, saute au-dessus du balayage en 2D
ou décale-toi face à l’estoc en FPS. Pour le tir croisé, sors de l’axe du
deuxième tireur. Une frappe lourde détache la plaque entière, une charge
avec **L** ou une riposte avec **J** en sépare les trois lamelles.

Sur un [adversaire en armure](docs/armures-combat.jpg), frappe avec **L**
pour détacher l’épaulière ou tire avec **K** pour faire tomber le cuissard.
Répète l’attaque pour affaiblir le membre exposé. Un bras atteint réduit
de 35 % la pression sur ta garde et allonge la récupération de 0,16 s.
Une jambe touchée réduit la vitesse de 28 %. Une charge ou une riposte
traverse l’épaulière dès le premier coup. Les géants conservent leurs
propres points faibles. Ces blessures ne s’appliquent pas en duel.

Vise un brasero, une batterie, une conduite ou des racines infectées.
Une frappe ou un projectile peut interrompre les attaques proches pendant
0,8 à 1,15 seconde. Les murs et les portes fermées protègent les ennemis.
Les boss et les géants résistent. En FPS, un losange plein signale un effet
de zone. Un losange creux indique un objet qui se brise sans étourdir.
Un double contour indique une [réaction en chaîne](docs/chaines.jpg).
Les flammes gagnent les objets inflammables. Les racines libèrent des spores.
Une fuite peut mettre un générateur en court-circuit. Chaque choc peut
atteindre le prochain objet compatible, jusqu’à trois fois. Une porte qui
se ferme coupe la propagation.

Les [braises](docs/incendies.jpg) restent actives huit secondes, quatre sous
la pluie. Attire un garde dans le feu pour interrompre sa frappe une fois
par foyer, sans lui retirer de vie. Les boss et les géants y résistent.
Dans le laboratoire, le jet de la pompe peut éteindre un générateur en
surchauffe. Reprendre une sauvegarde conserve le temps de combustion restant.

Sur un objet sans effet de zone, utilise **l’attaque lourde** (`L` par défaut)
pour projeter les débris dans la direction du coup. En 2D, le couvercle d’un
tonneau peut rouler au sol, bousculer un garde et heurter des paniers.
Les objets déjà brisés le restent après sauvegarde. Quitter les lieux arrête
les projections en cours. Ces destructions sont facultatives et ne rapportent
ni points ni butin. Les réserves scellées gardent leur contenu.

Les [gardes en groupe](docs/tactiques.jpg) peuvent avertir un voisin proche.
Pour interrompre un tir, place un autre ennemi entre le tireur et toi.
En 2D, le tireur attend une ouverture. En FPS, il peut te contourner.
Surveille le deuxième adversaire dès l’impact du premier.

**[Sortir d’une tenaille](docs/manoeuvres.jpg).** Si un garde bondit par-dessus
toi, repère son point de chute. En FPS, recule vers un passage étroit pour
empêcher le second garde de te déborder. À 40 % de ses PV ou moins, un
adversaire peut se replier une fois sous la couverture de son partenaire.

Un guetteur ou ton compagnon d’escorte à portée peut intercepter une attaque
ordinaire dans ton dos, et même de face à 36 PV ou moins. En FPS, le sceau
du relais en veille ou une lanterne de sauvetage offre la même protection.
Il faut attendre 13 secondes de jeu entre deux interventions, 9 si le relais
est ouvert. Le délai continue quand tu franchis une porte.

**[Face aux gardiens](docs/chroniques.jpg).** L’introduction se déclenche à
vue avant le combat. Si le combat est engagé, tu gardes la main. Le temps de
jeu s’arrête pendant les plans de victoire et les traversées entre les actes.
Utilise **Entrée** ou **Passer** pour reprendre aussitôt.

**[Couper les renforts d’un boss](docs/arenes-vivantes.jpg).** Au son du
cor, regarde l’étendard. Le scribe réagit à tes dernières attaques. Deux
tirs appellent un **Trait** à franchir en sautant ou à éviter de côté en
FPS. Deux coups lourds provoquent une **Rupture** qui menace ta garde sur
une large zone. Varie tes coups pour limiter son attaque à un petit **Sceau**.
Brise la hampe, attire la frappe du boss sur elle ou réussis une parade
parfaite contre le scribe. Le renfort disparaît pour le reste du combat.

**[Retourner le terrain contre le boss](docs/phases-boss.jpg).** À chaque
changement de forme, observe les marques au sol. Le premier impact arrive
après 1,04 s. Saute si le signal le propose ou quitte la zone visée. Une
salve peut atteindre Akio une seule fois. Attire ensuite le boss sur la dalle
fissurée. Un second impact au même endroit casse les objets fragiles plus
loin et peut l’étourdir. Les fissures restent visibles après la sauvegarde
et tu peux marcher dessus. Les épreuves du refuge gardent leurs propres règles.

Dans **Paramètres → Campagne**, change de difficulté à tout moment.
Les épreuves chronométrées du refuge utilisent toujours le mode Équilibré.

| Difficulté | Dégâts reçus | Récupération du ki | Fenêtre de parade |
|---|---:|---:|---:|
| Récit | 70 % | 120 % | 250 ms |
| Équilibré par défaut | 100 % | 100 % | 180 ms |
| Vétéran | 125 % | 90 % | 130 ms |

## Ciel, lumière et chargement

Dans les [treize zones pluvieuses](docs/fronts-et-lumiere.jpg), surveille
le nuage près de l’heure. Il annonce une averse. Les flaques persistent
après l’éclaircie. L’heure de la campagne détermine aussi l’humidité du
sol à la reprise. Sous les passerelles, les lianes s’écartent au passage
et repoussent huit secondes après la coupe.

Sous un auvent, la pluie s’assourdit du côté abrité. Près d’une ouverture,
les gouttes restent audibles de ce côté. En intérieur, le délai de l’écho
des pas et des impacts dépend de la distance aux parois de gauche et de
droite. La fumée des foyers et la brume se figent en mouvement réduit.

La campagne commence à **7 h 30**. Une [journée complète](docs/lumiere.jpg)
dure **12 minutes de jeu**. L’heure de la minicarte suit la sauvegarde.
Observe l’ombre des pieds et des tréteaux au passage du soleil, puis les
reflets des lanternes sur l’eau. En FPS, la lumière portée révèle les
parois proches. Les tirs éclairent brièvement les surfaces devant toi.

[Comparer quatre zones avant et après](docs/ciel-et-lumiere.jpg).

[Suivre une averse et comparer les sols en FPS](docs/immersion.jpg).
Dans treize zones, les averses alternent avec les éclaircies. Le sol sèche
progressivement. La lumière des lanternes et des éclairs oriente l’ombre
d’Akio sur son appui. En FPS, sept intérieurs reflètent les luminaires,
les accessoires et les ennemis. Les murs masquent les reflets et atténuent
les sons proches.

Dans la forêt, la bambouseraie et les rizières, cours dans les herbes ou
tranche les tiges. Elles repoussent en cinq secondes. En FPS, les caissons
de papier et les tubes de lumière projettent leur motif sur le sol. Les
éclats d’armure et de cloison rebondissent contre les murs et restent à
l’endroit du choc quand tu tournes le regard.

**[Du bassin au coupe-feu](docs/terrain.jpg).** Saute dans l’eau à proximité
d’herbes en feu pour les éteindre. Coupe les tiges à l’avance pour freiner
les étincelles. Les touffes brûlées restent calcinées pendant la visite.
La pluie forte bloque la propagation. Les flaques suivent les sources,
les vannes et les fuites des pompes. À la sortie, la boue change le bruit
de tes pas et la couleur des empreintes. En FPS, retourne-toi dans les six
secondes pour retrouver tes traces.

- **Nuages volumétriques.** Ils dérivent devant les ciels peints dans les
  zones ouvertes. La lune visible les éclaire et ils peuvent la voiler.
- **Météo liée au ciel.** Un même front règle la couverture nuageuse, la
  pluie et les flaques. Le vent pousse les gouttes et les nuages. L’éclair
  illumine le nuage qui le porte.
- **Illumination globale 2D.** Flammes, lanternes et néons éclairent la rue par
  cascades de radiance, avec ombres portées et rebonds. C’est un équivalent
  de Lumen pour une scène latérale. Le jeu n’utilise pas Unreal Engine.
- **Radiosité FPS.** Quand une lampe s’éteint, la salle recalcule la lumière
  directe des cases touchées et trois rebonds, sans traverser les murs.
- **Niveaux de détail.** Les murs, les sols et les accessoires FPS lointains
  utilisent des réductions moyennées qui limitent le scintillement.
- **Streaming.** Six images au plus se chargent à la fois. Le décor situé
  devant Akio passe d’abord, puis la zone derrière la porte proche.

**[Finition de l’image](docs/finition-avant-apres.jpg).** Une passe WebGL2
reprend chaque image avant l’interface, en 2D et en FPS :

- **Relief.** Des normales calculées depuis les dessins et les silhouettes
  accrochent la lumière des lanternes, des néons et du ciel. Les matières
  laquées ou mouillées renvoient un éclat étroit.
- **Ombres et occlusion.** L’ombre des personnages s’élargit avec la distance.
  Les creux, les angles des salles et les points de contact s’assombrissent.
- **Contours et peau.** Un reflet de Fresnel détache les corps du fond. La
  peau et les feuilles à contre-jour laissent passer un peu de lumière.
- **Albédo.** La couleur propre des matières est relevée avant l’éclairage. Le
  relief, les reflets et la peau ne prennent plus une lueur pour une forme.
- **Cartes d’ombre FPS.** Chaque lampe proche projette sur les murs et le sol
  l’ombre d’Akio, des ennemis et du mobilier, même hors champ.
- **Diffusion atmosphérique.** L’air voile les montagnes selon la distance et
  l’angle du soleil (Rayleigh et Mie). Le couchant rougit les lointains.
- **Rayons de l’astre.** Le soleil et la lune percent entre les toits, les
  arbres, les nuages et les personnages. Les rais peints passent au second plan.
- **Eau.** Les flaques reflètent la scène et projettent des caustiques.
- **Embruns et particules.** Pluie, éclaboussures, roues à eau, pas dans les
  flaques, braises et poussières : jusqu’à quelques milliers de grains, dessinés
  par la carte graphique en un appel instancié par famille.
- **Brume et grain.** Une brume volumétrique passe dans la lumière des lampes.
  Un bruit procédural brise la répétition des sols et des murs FPS.
- **Couleur.** Les sources débordent en halo, puis une courbe ACES ramène
  l’image à l’écran.

Les dessins restent des images 2D. Leur relief est déduit de leurs pixels, pas
d’un modèle 3D. Les pièces annexes en 2D et les galeries en hauteur gardent
l’ancien rendu.

**[Air, rayons et ombres, avant et après](docs/lumiere-avant-apres.jpg).**

Le réglage **Paramètres → Qualité graphique** propose Automatique, Élevée,
Moyenne et Économe. En automatique, le jeu descend d’un palier sous
45 images par seconde. Sans WebGL2 ni GPU, il garde le rendu Canvas. Le mode
Économe désactive les nuages volumétriques, l’éclairage indirect 2D et la
finition de l’image.
Les flaques et les ombres au sol restent visibles en mode Canvas.

Dans **Paramètres → Affichage**, active **Mesurer la fluidité** puis joue
en 2D et en FPS. Rouvre les paramètres depuis la pause pour lire la cadence
moyenne et le temps sous lequel 95 % des images sont affichées. Chaque vue
conserve au plus 120 intervalles en mémoire. Désactiver la mesure ou recharger
la page efface les résultats.

## Tenues et finitions

**[Quatorze tenues et huit finitions d’armes](docs/tenues-akio.jpg)** se
choisissent au dōjō (`I`), sous **Apparence**. Chacune se gagne avec un objectif
ou un sceau FPS de la campagne. Touche une case scellée pour lire sa condition.
La tenue suit Akio en 2D, en FPS et dans les scènes. Elle ne change ni les
dégâts, ni la défense, ni la vitesse.

Huit armes alternatives rejoignent l’arsenal : les deux maillets, la
poutre-massue, l’ancre et le nodachi des titans, la porte de métro,
l’holo-shakujō et le phase-nodachi.

## Défi des treize

Dans une zone 2D, ouvre le refuge avec `C`, puis **Défi des treize** au Pin Noir.
Choisis un portrait pour affronter le sous-boss dans sa cour. Les duels sont
rejouables dès le début. `E` ou `V` permet de rentrer. La pause arrête le chrono.

Les essais utilisent ton équipement, avec une réserve de munitions pleine
et 100 PV. Une victoire enregistre ton meilleur temps en millisecondes.
La campagne reprend au même endroit avec tes ressources, tes points de vie
et ton temps de jeu. Le pourcentage du défi suit les adversaires battus sur 13.
Il est indépendant des 100 étapes de la chronique.

[Voir les arènes et leurs adversaires](docs/defi-des-treize.jpg).

## La procession des six

Depuis une zone 2D, ouvre `C` puis **Le Pin Noir → La procession des six**.
Choisis **Entrer en lice** pour traverser les six salles sans revenir au refuge.
Tu commences avec 100 PV et une réserve pleine. Entre deux salles tu récupères
12 PV, dans la limite de 100, et tu gardes tes munitions restantes. La pause
et les transitions suspendent le chrono. `E` ou `V` met fin à l’essai.

Le compteur indique le plus grand nombre de salles terminées en un essai.
Le meilleur temps récompense une traversée complète. Chaque essai repart
de la première salle. Tu retrouves ensuite ta campagne dans son état initial.

[Voir la météo et les six arènes](docs/meteo-et-procession.jpg).

## Serments de minuit

Depuis la 2D, ouvre le refuge avec `C`, puis **Le Pin Noir → Serments de minuit**.
Choisis un boss et lis son serment sous le nom de l’arène. Contre le Bourreau,
attends le coup pour placer une parade parfaite. Face au Maître Nō, garde
assez de projectiles pour porter le coup fatal à distance.

Le chronomètre n’inscrit un record que si le boss tombe et que le serment
est tenu. `E` ou `V` permet d’abandonner. Tu retrouves au refuge tes PV et tes
munitions de campagne. Les six records sont indépendants de la chronique.

[Voir les six combats et leurs conditions](docs/serments-de-minuit.jpg).

## Les cinq alliances

Depuis une zone 2D, ouvre **Le Pin Noir** avec `C`. Dans **Les cinq alliances**,
choisis un lieu. Deux boss entrent ensemble. Les deux jauges reprennent
les couleurs de leurs repères sur le plan. Coupe la ligne de vue du tireur
derrière un pilier pour affronter son allié seul. Le chronomètre s’arrête
au deuxième coup fatal. Une sortie après la première victoire ne donne aucun record.

## Chasse aux géants

Dans le même refuge, choisis l’un des dix géants. La seconde phase peut
changer la portée de son arme ou sa vitesse de charge. Aka-Ushi brise son
joug à mi-vie. Le Kanrei dégaine son nodachi en deuxième phase et le garde
jusqu’au terme de la troisième. Le refuge mémorise le meilleur temps de
chaque chasse et rend à Akio ses ressources de campagne.

[Voir les alliances et les géants en jeu](docs/alliances-et-geants.jpg).

## FPS et matériaux

Les **17 intérieurs FPS** comprennent sept missions de campagne, cinq
missions historiques et [cinq sauvetages](docs/sauvetages.jpg). Chaque acte
propose maintenant au moins un intérieur facultatif.

**Galeries FPS.** Dégage le pied de l’échelle cyan et monte avec `E`.
Utilise les commandes de déplacement habituelles. Sur les trois balcons,
`E` active les signes, pose les poids, oriente les lentilles ou inverse
les voyants selon le lieu. Suis l’indice en bas de l’écran, puis rejoins
le coffre doré pour un souvenir et **1 tamahagane**. Redescends avec `V`
ou avec `E` près de l’échelle. Une grille ouverte le reste. Si tu quittes
l’étage avant de l’ouvrir, il faudra recommencer l’énigme.

**[Passages piégés](docs/passages-pieges.jpg).** Depuis le palier, ouvre le
sceau violet au sud avec `E`, même si l’énigme reste à résoudre. Au premier
fanion bleu, prends la voie directe au nord ou descends jusqu’au treuil
pour abaisser le pont avec `E`. Surveille les dalles et reste immobile
quand le laser passe au rouge. Un piège te ramène au dernier fanion sans
te coûter de vie. Le mode mouvement réduit prolonge le préavis de 0,45 s.

Prends la relique avec `E` pour désarmer le passage et gagner **1 cendre
du Yomi**. Appuie de nouveau sur `E` pour revenir au palier. Le journal
des **Galeries FPS** suit les passages, les ponts et les reliques.

Dans les actes I, II, III, VI et VII, monte sur les deux passerelles qui mènent
au portique éclairé et presse `E`. Récupère les deux lanternes signalées en
rose sur le plan, dans l’ordre de ton choix. À l’autel doré, `E` libère les
esprits, même si des gardes ont survécu. Le repli par `V` ou l’interaction au
point de départ conservent les lanternes. Le journal du refuge indique où
chercher les entrées et garde le récit de chaque sauvetage.

Chaque mission principale comprend une boucle et un coffre facultatif.
Le journal des fragments donne des indices. Le plan garde la trace de la
progression dans la mission et du coffre aperçu. Le récupérer rapporte une
cendre du Yomi, 250 points et jusqu’à 12 PV, une seule fois. La barre portant
l’emblème du coffre libère un passage vers l’autel. Suivre les doubles chevrons
verts au sol et sur le plan. Le passage reste ouvert après une reprise.
[Comparer les sept passages avant et après la collecte](docs/raccourcis-fps.jpg). À l’autel,
`E` indique en rouge la dernière position des infectés encore présents.
Une fois le lieu purifié, on peut y revenir et ressortir avec `V`.

Les sols, murs, portes et autels utilisent des matériaux sémantiques. Le Japon
contemporain et Neo-Edo possèdent leurs propres atlas OpenAI, sans mélange
aléatoire avec les tuiles féodales.

Le pipeline directionnel couvre les 105 ennemis déclarés dans les manifests :

```text
105 ennemis × 8 directions × 5 animations × 6 frames
= 4 200 planches logiques et 25 200 cellules d’animation
```

Les huit directions sont `front`, `front-left`, `left`, `back-left`, `back`,
`back-right`, `right` et `front-right`. Le registre, les 840 banques, les 4 200
planches et les contrôles de silhouette passent sur `105/105`. Chaque personnage
conserve ses deux profils. Les six autres angles disposent chacun d’une planche
source indépendante. L’inspection anatomique de toutes les prises d’armes reste
à terminer.

Dans la campagne, les **30 personnages des sept missions** ont chacun un
atlas ImageGen pour la face, le dos et les quatre diagonales. Cela représente
**180/180 vues dessinées** et 5 400 poses, hors profils historiques.
Les cinq annexes utilisent 24 personnages, dont 12 également présents en
campagne. Les [sauvetages](docs/bestiaire-sauvetages.jpg) en utilisent 25,
dont 18 inédits en FPS. Les **60 personnages distincts** des 17 intérieurs
ont leurs **360/360 vues**. Le Défi des treize ajoute **78 vues**.
La procession et les Serments de minuit ajoutent **36 vues chacun**.
Les cinq alliances et les dix chasses en ajoutent **120**. Les 105 adversaires
du bestiaire sont accessibles en FPS avec **630/630 vues non latérales**.
Les 21 sous-boss ont chacun leurs six vues non latérales.
Les profils gauche et droit des sept premiers ennemis ont été recalibrés
à partir de leurs originaux archivés. Pour les autres, le moteur ajuste la
taille d’affichage à chaque pose en gardant les pieds au sol.

[L’artbook](assets.html) donne les pourcentages des actes, des intérieurs
annexes, des sauvetages, des épreuves du refuge et du bestiaire complet. Choisir « Comparer les 8 vues » pour examiner
une même pose sous tous les angles. Le [bilan détaillé](docs/COMPLETION.md)
explique le calcul et présente les planches de contrôle. Les consignes de
dessin sont dans `assets/modular/manifests/directional-authoring-prompts.json`.

## Pack visuel modulaire

Les manifests sources déclarent :

- 1 joueur et 105 ennemis ;
- 22 ennemis ordinaires ;
- 24 ennemis spéciaux ;
- 21 sous-boss ;
- 22 boss ;
- 10 boss massifs ;
- 6 personnages historiques conservés ;
- 5 planches 2D de base par personnage (`idle`, `move`, `attack`, `hurt`, `death`) ;
- 6 frames par planche ;
- 61 sprites d’équipement au catalogue et 61 entrées dans l’arsenal jouable.
- 7 identités environnementales ;
- des bâtiments, murs, tours, foyers, plateformes et objets de premier plan
  indépendants.

Akio dispose de 108 poses en 2D et de 96 en FPS. Les trois frappes du combo,
la rupture de garde et les interactions sont [visibles dans les deux modes](docs/combo-akio.jpg).
Les [gestes par famille](docs/gestes-akio.jpg) changent l’ordre des frappes
selon l’arme. La naginata ouvre par un estoc, le marteau par une frappe
verticale. La main saisit les objets au moment du contact et le recul suit
le côté du choc.
Les [gestes de défense, la riposte et la frappe lourde](docs/akio-actions.jpg)
ont aussi six poses chacun. Le sprint et le saut complètent la vue latérale.
Le [changement d’arme](docs/permutation-akio.jpg) enchaîne six poses de
rangement et six de dégainage dans chaque vue.
Dans l’artbook, choisir une animation puis **Lire les six poses**. Cocher
**Ralenti** pour inspecter les transitions. Les armes sont montées en jeu.

Les assets originaux générés avec OpenAI ImageGen conservent leurs sources et
leur provenance dans les manifests. Les exports runtime se trouvent dans
`assets/modular/`, tandis que `registry.json` alimente le moteur et
`catalog.json` l’artbook interactif. Le navigateur local charge d’abord
`registry.json.gz` quand la décompression est disponible. Le catalogue régénère
ce cache. Après une édition directe, lancer `node tools/build-registry-cache.mjs`.

En local, le jeu lit directement ces fichiers. Sur Vercel, `asset-runtime.js`
charge les ressources lourdes depuis le [commit des dessins](https://github.com/darknigthmare/yomi-no-kage/commit/3fa59c42636873fd8e6c51e4b2e56e0a02966a6f).
Le moteur et l’interface restent ainsi sous la limite du plan Hobby.
Après une mise à jour des planches, publier d’abord les dessins et leur registre
puis actualiser `releaseRef` dans le moteur pour qu’ils soient servis ensemble.
Les quatre panoramas de `assets/scenery/` sont servis avec le moteur. Leurs
empreintes et leurs descriptions figurent dans `assets/scenery/manifest.json`.
Pour reconstituer les images unitaires avant les validations Python, lancer
`python3 tools/materialize-frame-cache.py` avec Pillow installé.

## Lancer le jeu

Depuis ce dossier :

```powershell
py -m http.server 8765
```

Puis ouvrir `http://127.0.0.1:8765/`.

L’artbook interactif est disponible sur
`http://127.0.0.1:8765/assets.html`.

## Commandes

**[Escalader en 2D](docs/poses-akio.jpg).** Saute face au bord d’une plateforme. Appuie à nouveau
sur **Espace** quand « Rebord » apparaît pour t’y hisser. Pour freiner,
relâche la direction ou fais demi-tour en plein sprint.

**[Charger une frappe](docs/mouvements-avances.jpg).** Maintiens **L** ou
**LOURD** pendant 0,65 s. Relâche au signal pour gagner 50 % de dégâts de
base et de posture contre 8 Ki supplémentaires. La frappe part d’elle-même
à 1,3 s. Une pression brève conserve le coup lourd ordinaire.

**Terminer un combat.** Si un ennemi ordinaire a la garde brisée et
40 % de ses PV ou moins, presse **L** et garde la cible à portée jusqu’à
l’impact. La charge et la finition adaptent la prise et la trajectoire de
l’arme à chacune des huit familles de mêlée, en 2D comme en FPS.

**[Enchaîner trois coups](docs/gestes-combat.jpg).** Appuyer trois fois sur `J` pour attaquer, remonter
la lame puis porter l’estoc. Le jeu accepte la pression suivante pendant
les 130 dernières millisecondes de récupération. Un « + » à côté du combo
confirme qu’elle est enregistrée. La garde, l’esquive ou un coup reçu
interrompent l’enchaînement. Le Ki est dépensé au départ de la frappe.

**Viser et tirer.** Avec **K**, Akio adapte le geste à l’arc, à l’arme à feu
ou au projectile lancé. En 2D, le tir part de la main ou de la bouche du
canon. Le réglage **Réduction des mouvements** atténue le recul.

**Changer d’arme.** Appuyer sur `Q` ou toucher **ARME** pour permuter les
deux armes du dōjō. Les touches `1` et `2` permettent de choisir directement
l’emplacement. Le coup en cours se termine avec l’arme qui l’a lancé, qui
reçoit aussi la maîtrise en cas de victoire. La permutation met fin au combo.
Une attaque, une garde ou une esquive peut interrompre le geste sans attendre
la fin des deux phases de 0,24 seconde.

**Surveiller sa garde.** La jauge orange sous le Ki mesure la pression des
coups bloqués. Elle devient rayée à 75 %. Relâcher la garde pour la laisser
retomber. À saturation ou si un blocage épuise le Ki, Akio perd sa garde
et reste sonné pendant 0,62 seconde.

**Riposter en 2D et en FPS.** Appuyer sur `U` dans les 0,18 s qui précèdent
l’impact. Quand « RIPOSTE » apparaît, appuyer sur `J` dans les 0,72 s.
La frappe coûte le Ki d’une attaque légère. Elle inflige un point de dégâts
supplémentaire et 50 % de dégâts de posture en plus. Garder `U` enfoncé
pour reprendre la garde après la frappe.

**Lire les attaques des boss en 2D.** La [marque au sol](docs/boss-2d.jpg)
indique la portée et la direction du coup. Quand le nom de l’attaque s’éclaire,
la fenêtre de parade est ouverte. Une fois la charge annoncée, passer derrière
le boss permet de l’éviter. Sauter au-dessus des balayages et des ruades.

- `A` / `D` : déplacement latéral ;
- `W` / `S` : avancer / reculer en FPS ;
- `Espace` pour sauter, puis s’agripper en 2D.
- `Maj` pour courir. En 2D tactile, le bouton **COURSE** active ou coupe le sprint.
- `J` ou clic gauche : combo léger ;
- `L` pour le coup lourd, la charge ou la finition.
- `U` maintenu : garde et parade parfaite ;
- `H` : esquive ;
- `K`, `3` ou clic droit : projectile ;
- `1` / `2` / `Q` : sélectionner ou permuter les armes ;
- `I` ouvre le dōjō.
- `C` ouvre le refuge, le journal et le bilan de progression.
- `E` pour parler, entrer, activer une cible ou sceller un autel.
- `V` : raccourci de seuil près d’une entrée ;
- `Échap` ou `P` : pause ;
- `M` : couper ou réactiver le son.

Les options permettent de réaffecter 21 commandes clavier et 16 boutons de
manette standard. Les axes sont fixes. Le mixage sépare musique, bruitages
et ambiance. Chaque acte a son thème et son ambiance. Le volume d’ambiance
règle la météo, celui des bruitages règle les pas, les réceptions et les signaux
de duel. Huit matières ont un son de contact distinct. En FPS, les faisceaux de
lumière et particules sont ancrés dans les salles et occultés par les murs.

Pour vérifier les seize accessoires issus des deux planches du quotidien,
lancer `node tools/build-daily-life-props.cjs --check` avec `pngjs` 7.
L’option `--write` reconstruit les fichiers et les manifestes associés.
Puis lancer `node tools/build-modular-catalog.mjs` pour actualiser le registre.

## Vérification locale

Les contrôles principaux sont :

```powershell
node --check game.js
node --check level-data.js
node --check save.js
node tools/audit-completion.mjs --json
node tools/test-side-walkthrough.cjs --damage
node tools/test-enemy-tactics.cjs
node tools/test-campaign-economy.cjs
node tools/test-campaign-economy.cjs --60hz
node tools/test-akio-gestures-browser.cjs
node tools/test-akio-techniques-browser.cjs
node tools/test-escorts-browser.cjs
node tools/test-living-arenas-browser.cjs
node tools/test-immersion-browser.cjs
node tools/test-field-effects-browser.cjs
node tools/test-terrain-browser.cjs
node tools/test-relay-rooms-browser.cjs
node tools/test-manoeuvres-browser.cjs
node tools/test-chronicles-browser.cjs
node tools/test-villages-browser.cjs
node tools/test-boss-phases-browser.cjs
node tools/test-roadside-life-browser.cjs
node tools/test-reactive-scenery-browser.cjs
node tools/test-side-walkthrough.cjs --damage --difficulty=veteran --60hz
node tools/test-fps-campaign-combat.cjs
node tools/test-fps-campaign-combat.cjs --60hz
node tools/test-fps-walkthrough.cjs
node tools/test-fps-walkthrough.cjs --60hz
node campaign-playthrough-smoke-test.js
node dojo-rewards-smoke-test.js
node audio-campaign-smoke-test.js
node bitmap-cache-smoke-test.js
node rendering-smoke-test.js
node tools/test-rendering-browser.cjs
node asset-runtime-smoke-test.js
node campaign-runtime-smoke-test.js
node campaign-fps-smoke-test.js
node campaign-objective-runtime-smoke-test.js
node campaign-save-smoke-test.js
node progression-integrity-smoke-test.js
node fps-era-materials-smoke-test.js
node fps-directional-runtime-smoke-test.js
node coherence-smoke-test.js
node visual-data-smoke-test.js
py tools/validate-fps-player.py
py tools/validate-fps-enemies.py
node tools/audit-completion.mjs --validate-mission-art
py tools/harmonize-fps-lateral-scale.py --check --categories regular special --ids r05-kome-porter r06-yama-woodcutter s01-kusa-shinobi s02-doku-kunoichi s05-raimei-yamabushi s13-kegare-sumotori s19-wana-trapper
py tools/validate-2d-spatial.py
node tools/validate-modular-pack.mjs
node tools/verify-modular-registry.mjs
node tools/build-directional-authoring-prompts.mjs --check
py tools/sprite_pipeline.py validate --root assets/modular
```

Sans filtre, `python3 tools/validate-fps-authored-directions.py` vérifie les
105 adversaires. Le [bilan](docs/COMPLETION.md) détaille ce contrôle et les tests Chromium.

Un test automatisé valide un contrat de données. Il ne remplace pas un
playthrough naturel, une inspection frame par frame, un test sur téléphone
réel, une écoute humaine ou un profilage de performance.

Le jeu ne dépend d’aucune bibliothèque externe.
