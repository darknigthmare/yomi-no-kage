# Raccords du décor et prise en main des armes

[Comparer cinq scènes avant et après correction](audit-raccords.jpg)

Les captures de gauche proviennent de la révision `39cab422`. Celles de droite reprennent les mêmes cadrages. Les tailles ci-dessous sont exprimées en pixels du jeu, sur une scène de 640 × 360. Le contrôle des silhouettes utilise aussi la résolution interne de 1 280 × 720.

## Décors et déplacements

### [Derrière les sceaux violets](passages-pieges.jpg)

Les huit vues suivent le chemin du palier au coffre. Le contrôle parcourt
les deux voies des 17 plans au clavier, vérifie les cinq familles de pièges
et provoque un échec sur chacune. Le laser laisse passer un joueur immobile.
Le préavis dure 1,65 s en histoire, 1,18 s en standard et 0,86 s en vétéran.
Le contrôle répète ces trois mesures avec le mouvement réduit.

### [La route des marchands](commerce.jpg)

Les deux premières captures montrent le prix de départ et la vente à Kai.
Les six suivantes permettent de comparer charges, pavillons et lanternes.
Le test place Akio à chaque halte et fait venir l’autre attelage. Il
contrôle le retour des marchandises, l’annulation par éloignement, les
plafonds de réserve et le partage du stock après rechargement. Le temps de
voyage entre vendeurs reste à mesurer en partie libre.

### [Sous les nuages et les lanternes](fronts-et-lumiere.jpg)

Les trois premières lignes comparent la même caméra à différents instants
de la matinée. Le contrôle recrée chaque climat à onze instants et compare
les surfaces humides. Un tablier ajouté sur toute la largeur intercepte les
rayons, puis le décor d’origine est rétabli.

Les détails au centre montrent les tiges au repos, au contact et après
la coupe. La simulation isole le passage d’Akio, d’un ennemi et d’un tir.
Elle vérifie l’attache sous chaque plateforme, la repousse et la suppression
des feuilles projetées en mouvement réduit. Les deux dernières lignes
suivent la lumière d’une lanterne en tournant la caméra. Dans chacun des
17 intérieurs, le test place aussi une paroi virtuelle à trois distances
pour distinguer l’occultation totale, partielle et le faisceau libre.

### [Les galeries au-dessus des foyers](hauteurs-fps.jpg)

Les huit captures suivent les marches et les garde-corps du point de vue
d’Akio. La hauteur indiquée sous le plan suit le changement de niveau. Les
17 étages disposent de leur propre grille. Le combat dans la salle basse
reste suspendu jusqu’au retour à l’échelle.

Le test place Akio au pied de chaque échelle, écarte les gardes et oriente
le regard à chaque changement de direction. Les déplacements utilisent le
clavier. Sur 799 cases parcourues, les 51 balcons restent accessibles et
les 17 grilles bloquent le coffre avant résolution. Le contrôle compare la
position de retour par les deux sorties et relit les souvenirs après
rechargement. Une réserve pleine laisse le contenu disponible.

### [Les convois du Yomi](convois.jpg)

Les huit recadrages montrent la position du timon, l’appui des roues et
la cible d’interaction. Chaque trajet se limite à une section de sol
continue entre les portes. Aucun butin initial ne se trouve à moins de
92 pixels du centre des 28 haltes.

Sur les sept actes et dans les deux sens, le contrôle compare le bout de
la rêne à la paume du conducteur en marche, à l’arrêt et en alerte.
Sur 1 372 poses, l’écart reste inférieur à 0,36 pixel du jeu. Les 3 112
comparaisons entre deux positions successives d’une patte en appui ne
montrent aucun glissement dans les coordonnées de dessin avant arrondi.

Le test isole les convois, déclenche une alerte, reprend la tâche en cours
et contrôle les versements, y compris si la bourse manque de place.
Il utilise aussi une manette simulée et deux écrans tactiles émulés de
390 × 844 et 844 × 390 pixels. Le mouvement réduit immobilise les cibles.

### [De la pluie aux braises](brume-et-pluie.jpg)

Les trois premières lignes comparent une averse, un éclair et une
éclaircie à caméra fixe. Le test vérifie les deux nappes de brume dans
28 zones, puis suit 196 points de ruissellement jusqu’au premier appui
dans les 13 zones pluvieuses. Les cinq lignes suivantes montrent la
rupture forcée d’un élément du décor, puis le même endroit après 0,24 et
1,62 seconde. Les ennemis ont été retirés pour isoler les effets.

Le test sonore émet une impulsion dans un contexte Web Audio hors ligne.
Avec des murs à 1,715 et 10,29 mètres, les premiers retours arrivent à
10 et 60 ms. Inverser les distances échange les canaux. Le bruit large
bande de contrôle perd 20 dB sous abri complet. L’atténuation entendue
en jeu dépend aussi de la fréquence du son et de la proximité du bord.

### [Au-dessus des rues](hauteurs.jpg)

Les deux colonnes montrent le haut du cadre à 176 pixels et 3,2 secondes
d’intervalle. Les oiseaux et les drones traversent les lointains. Dans les
salles couvertes, ce plan porte les veilleuses. La façade de l’hôpital
donne sur le ciel, elle reçoit les drones. Les branches et suspensions
proches tournent autour de leur point d’accroche. La feuille la plus basse
sert de départ à la chute des gouttes.

Le contrôle examine les deux plans dans les 28 zones, dont 12 avec feuillage.
Il vérifie 84 cadrages, l’ordre de dessin, le retour au même cadrage, le
balancement, le mode réduit et la réutilisation des dessins en mémoire.
Les deux plans restent derrière les plateformes et les personnages.

### [Les passages secrets des relais](etages.jpg)

Les plans des 28 bâtiments ont des paliers, des écarts et des emplacements
de pupitre distincts. La marque rose du plan correspond au loquet de l’étage.
Le passage débouche à l’ouest du seuil. Les essais suivent les 111 appuis
jusqu’aux 28 caches. Une ancienne partie avec coffre et reliquaire déjà
ouverts peut découvrir l’aile tout en conservant ses trouvailles.

### [Ateliers et abris](rues-vivantes.jpg)

Chaque ligne reprend un atelier avant le premier service, pendant une alerte
et après les travaux. L’attache active se lit au sol et sur le toit.
Les essais vérifient les 89 positions, la reprise des 28 interventions,
les dialogues, le retour des porteurs et le versement unique de la provision.

### [Sous les relais, les voies oubliées](souterrains.jpg)

Les sept premières vues montrent un mécanisme par acte. Il faut porter
une braise, ordonner les carillons, ajuster le niveau d’une citerne, orienter
des conduites, peser des offrandes, rétablir le courant ou reproduire un signal.
La dernière vue montre le reliquaire du maglev. Le chemin bas relie les puits
de sortie si Akio rate une corniche. Le contrôle parcourt les 28 galeries
en 232 sauts et teste les deux retours de chaque galerie. L’option de
réduction des mouvements supprime la limite de 20 secondes des générateurs.

### [Les métiers du Yomi](vie-quotidienne.jpg)

Le losange doré repère le poste sur le plan. Le cadre vert indique le bon
moment pour agir. Le curseur ralentit après une erreur et la zone de réussite
s’élargit. Avec la réduction des mouvements, le curseur reste dans le cadre.
Les 56 services ont été interrompus puis terminés. Les essais incluent la
relève, la remise après rechargement, la manette simulée et les formats
tactiles de 390 × 844 et 844 × 390 pixels.

### [Du soleil aux lanternes](lumiere.jpg)

Les cinq premières lignes reprennent le même cadrage à 7 h, midi, 17 h 24
et 22 h. Suivre la crête des montagnes, les ombres sous les tréteaux et
les reflets des canaux. Le jeu lit les pixels opaques près de la base du
dessin pour séparer les appuis. Le contrôle des 475 accessoires au sol
couvre les 28 zones. Les éléments suspendus sont exclus de ce décompte.

Les deux dernières lignes comparent la lumière portée, le sceau de
protection, le tir et le choc sur l’armure. La distance des parois limite
la portée de la lumière. Le contrôle parcourt les 17 intérieurs FPS,
dont sept avec sol réfléchissant. Les images prises dans Chromium ne
mesurent ni le contraste en plein soleil ni la fluidité sur téléphone.

### [Premiers aménagements des relais](interieurs-2d.jpg)

Les huit vues historiques montrent le comptoir, la montée et la réserve
avant la diversification des deux plans initiaux.
L’échelle, l’ascenseur et le portique rejoignent la galerie. Le test ouvre
les 28 cloisons et contrôle la réception du saut, la chute à l’étage inférieur,
les deux sorties, la persistance du coffre et le débit unique du comptoir.

### [Du point d’eau à la trace de pas](terrain.jpg)

Le cadrage reste fixe pour comparer la source de Kai, le départ de feu au
camp et la rupture de la vasque de Shigure. Treize points d’eau alimentent
les chemins. Seuls cinq équipements au premier plan peuvent fuir après un
coup. Cette sélection préserve les objectifs et les canalisations qui portent
une plateforme. Les fuites persistent à la reprise. La boue modifie le son
des appuis et les empreintes, sans modifier la portée des sauts.

Au camp, deux touffes s’enflamment, puis deux autres. Une zone fauchée,
un obstacle fermé ou l’eau coupe la transmission. Une réception dans l’eau
éteint la touffe de la rive si elle est à portée. Les cendres durent le
temps de la visite. La coupe reste efficace en mouvement réduit.

La dernière ligne montre les empreintes du laboratoire avant et après
rotation, puis leur disparition. Le contrôle des 17 intérieurs compare les
pixels du sol avec et sans occultation. Le moteur conserve au maximum 32
appuis en 2D et 20 par salle FPS. Les traces ne font pas partie de la sauvegarde.

### [Le retour des habitants](villages.jpg)

Les 21 captures comparent un relais par acte, d’abord barricadé, puis éclairé et enfin ouvert. Les sauvegardes de contrôle isolent chaque étape. Un test parcourt les 84 états des 28 relais et allume les foyers en jeu. Il vérifie le passage des veilleurs entre les obstacles, leur alerte, le retour au calme et leur retrait des arènes verrouillées. Les cinq sauvetages ramènent dix habitants. Les sept héritages lèvent quatorze fanions, un au départ et un à destination. Le journal a été contrôlé en 360 × 740.

### [Herbes, faisceaux et éclats](sillage.jpg)

Dans les trois premières lignes, les racines restent sur le même appui au passage d’Akio. La lame projette les feuilles dans le sens du coup. Les premières captures ont révélé des tiges derrière les marches. Le placement tient désormais compte de la largeur dessinée de l’escalier, du relais, des objets à prendre et des portes. Les 124 touffes se répartissent dans les dix zones des trois premiers actes. La repousse dure cinq secondes. La réduction des mouvements fige les plantes et coupe les projections.

Dans les trois intérieurs, les deux premières colonnes isolent le motif lumineux de la dalle, désactivé puis activé à caméra fixe. La dernière montre un impact d’armure après rotation. Un test effectue un demi-tour dans chacun des 17 intérieurs, masque un éclat derrière un mur puis contrôle ses rebonds sur le mur et le sol. La collecte des dix lanternes de sauvetage réduit aussi la lumière diffuse du lieu.

### [Pluie, lumière et reflets au sol](immersion.jpg)

Les trois premières lignes suivent une averse dans la forêt de Kai, la clairière des bambous et les ruines du maglev. La caméra avance entre la deuxième et la troisième capture. Les rais de lumière et les silhouettes proches défilent à deux vitesses différentes. Les tests de pluie couvrent sept averses et six éclaircies, à deux cadences, ainsi que l’ajout d’une passerelle pendant la pluie.

Les trois dernières lignes comparent le même couloir avec le reflet désactivé pour la capture, avec le reflet normal, puis après rotation. Dans les sept intérieurs concernés, le test vérifie que le reflet modifie le sol et laisse intacte la moitié haute du rendu. Dans les 17 intérieurs, un brasero de contrôle permet de mesurer le changement de côté du son et de l’ombre après un demi-tour, puis l’effet de son extinction. En 2D, le contrôle des pixels d’ombre sur une plateforme porte sur la forêt de Kai.

### [De l’embuscade à l’héritage](escortes.jpg)

Les huit captures montrent le choix initial, les marques au sol, les soins et plusieurs remises dans une autre zone. Un premier test isole les sept escortes pour vérifier la suspension du trajet, la reprise après victoire et les récompenses uniques. Un second test place Akio au départ puis utilise les commandes du clavier. Il conserve les patrouilles au sol sur le trajet, avec leurs positions et leurs PV d’origine. À chaque cadence, Akio bat douze assaillants et neuf gardes. Sur deux trajets, un garde est encore à moins de 225 pixels pendant l’embuscade.

### [Passerelles et cloisons](passages.jpg)

Les trois premières lignes comparent le même lieu avant et après l’allumage du foyer, puis montrent Akio sur le nouvel appui. La grue guide le joueur vers un fragment, puis vers la réserve. Le mode de mouvement réduit la place directement au-dessus de sa cible.

Les 14 passerelles reprennent les extrémités de deux appuis existants. Un écart descendant d’un ou deux pixels suffisait à faire perdre le contact pendant quelques images dans la bambouseraie. Le raccord maintient maintenant Akio au sol dans les deux sens. La rue reste praticable sous chaque passerelle.

Les trois dernières lignes montrent une cloison, la chute des éclats et la vue dans le couloir. Les fissures suivent la perspective du mur. Après le choc, les gravats épousent le sol. Le test compare les distances sur la grille et les identifiants des accessoires avant et après l’ouverture dans les 17 intérieurs. Il contrôle aussi les lignes de vue et la coexistence des sept raccourcis de coffre avec les brèches.

### [Voyageurs et marchands](rencontres.jpg)

Huit captures montrent les interlocuteurs en situation. Les tests placent Akio à hauteur de chacun des 38 contacts. Le danger, une porte fermée et un décalage d’étage empêchent de parler. Akio et son interlocuteur se font face et le monde s’arrête pendant le choix. Le dialogue a été vérifié en émulation tactile à 320 × 568, 568 × 320 et 320 × 240.

### Objets du quotidien

[Seize nouveaux accessoires](objets-du-quotidien.jpg) · [Huit comparatifs 2D](decors-2d.jpg) · [Sept comparatifs FPS](decors-fps.jpg)

Les colonnes reprennent la même caméra et la même pose. À gauche, les ajouts sont masqués. On retrouve les séchoirs dans les rizières, les tonneaux de saké et les bancs de thé au marché, les consignes dans les stations et les bornes lumineuses à Neo-Edo. Le filet de vapeur part du bec de la théière. Huit sources lumineuses suivent les lanternes, les jardinières, les batteries et les bornes, avec des reflets par temps humide. Le mode de réduction des mouvements coupe ces animations.

| Mesure sur les 28 zones 2D | Avant | Après |
|---|---:|---:|
| Placements | 552 | 830 |
| Modèles distincts | 104 | 120 |
| Objets hors fonds | 336 | 614 |
| Longueur de route couverte hors fonds | 51,44 % | 67,14 % |
| Intervalles libres de 128 px ou plus | 151 | 57 |
| Intervalle libre maximal | 784 px | 282 px |

`node tools/audit-completion.mjs` mesure l’union des largeurs sur les 84 690 px praticables. Il exclut les murs et les façades lointaines selon leur profondeur (`depthBias` ≤ −35). Les intervalles libres comprennent aussi les aires de combat, les réceptions de saut et les abords des portes. Sur les 278 ajouts, 214 utilisent les seize nouveaux dessins et 64 réemploient les objets du lieu.

En comptant aussi les entrées visibles, les [24 ajouts près des portes](seuils-2d.jpg) réduisent de 12 à 4 le nombre d’intervalles de 128 px ou plus. Les [13 ajouts suivants](raccords-seuils.jpg) ramènent ce nombre à zéro. Le plus grand intervalle passe de 155 à 114 px et la couverture de 75,70 % à 76,16 %. Le contrôle porte sur les rectangles projetés dans Chromium. Les gerbes du grenier passent derrière le butin. Les paniers de Kai et les caisses des rizières dégagent les accès. Les plateformes, points de départ, ennemis et portails conservent leurs coordonnées.

En mode de compatibilité, 20 accessoires s’effacent pour dégager 17 anciens accès. Sur les 13 paires trop proches, un [portillon en bois ou en métal](portillons-2d.jpg) conserve le centre du passage historique. Les points d’interaction restent aux mêmes coordonnées.

Les [six types de réserves](reserves.jpg) portent leur attache sur la face du contenant. L’ouverture casse les paniers et les fûts. Une trappe s’ouvre sur les équipements modernes. La simulation vérifie les 28 emplacements, les obstacles, la sauvegarde du contenu en attente et l’arrêt des éclats en mouvement réduit.

En FPS, les huit ensembles de mobilier emploient 23 modèles. Les 320 placements des 17 intérieurs et les 205 des 21 arènes restent à distance des entrées, des objectifs et des raccourcis. Le jeu projette l’ombre au pied de l’objet et découpe le dessin colonne par colonne derrière les murs. Au premier plan, un meuble qui recouvre une cible s’atténue. Le mobilier laisse passer les personnages et les tirs.

Les [comparaisons FPS](lumieres-fps.jpg) montrent les nouvelles ombres de contact, les ouvertures des lanternes et les reflets. Les 217 décors lumineux emploient la même teinte pour le verre, le sol et la lumière indirecte. Les 25 bassins ont un filet d’eau et des rides. Le test vérifie l’occultation, le mouvement réduit et l’atténuation devant une cible.

### [Effets au contact du décor](decors-reactifs.jpg)

Les trois colonnes montrent le même cadrage avant le choc, 170 ms après et une seconde après. Les cônes debout basculent séparément sur leur base et le troisième glisse au sol. En FPS, l’extinction d’un brasero ou d’un relais modifie aussi les murs et le sol. En mouvement réduit et à la reprise de partie, seul le résultat final apparaît.

Les tests déclenchent les 183 objets de la route et les 244 des intérieurs. Les 233 sources d’étourdissement direct ont une portée maximale de 112 px en 2D et de 2,25 cases en FPS. Les tests de visée incluent 215 angles bloqués par des murs. Les arènes du refuge conservent leur mobilier intact.

### [Propagation d’un choc](chaines.jpg)

Les captures isolent le trajet entre deux objets du jeu. Un couvercle roule à partir du bord d’un fût ou d’un bac. Sa rotation suit la distance parcourue. Il fait reculer un garde au sol une seule fois pendant son passage et laisse les boss et les ennemis en hauteur tranquilles. Les deux autres exemples 2D montrent des lanternes mettant le feu à un tonneau et une batterie provoquant un arc vers une borne.

En FPS, chaque point de la trajectoire est projeté à sa propre profondeur. Le conduit du bassin cède au-dessus de la cuve, les spores gagnent d’autres racines et les surtensions éteignent les sources touchées. La simulation vérifie à nouveau les obstacles pendant le trajet. Chaque impact choisit au plus une cible encore intacte, jusqu’à trois relais après le choc initial.

À 60 Hz puis à 33 ms avec mouvement réduit, le test place le personnage à portée d’une cible de chaque lieu, retire les ennemis et commande la frappe. Les 45 départs déclenchent 58 impacts supplémentaires par série. Les mêmes objets restent brisés après rechargement. Un essai avec un témoin au sol, un autre en hauteur et un boss contrôle séparément le passage du couvercle.

### [Éclats et durée des incendies](incendies.jpg)

Les quatre colonnes montrent le même cadrage avant la destruction, pendant la rupture, puis trois et dix secondes après le coup. Les captures isolent les objets en retirant les adversaires. Dans le donjon, les lanternes embrasent le tonneau puis le banc et les fûts de saké. Au laboratoire, la pompe atteinte par l’arc éteint les débris du générateur.

Sur 112 placements en 2D et 165 en FPS, la texture se divise en six éclats. L’angle de chute et le rebond dépendent du matériau. Le test compare les pixels à la montée et après stabilisation. La réduction des mouvements laisse les débris au sol dès l’impact.

Le feu dure huit secondes de jeu, quatre sous la pluie ou l’orage. La pause arrête le décompte et la reprise conserve le délai restant. Les 108 sources directes incluent les braseros, lanternes, feux de camp, batteries, générateurs et relais. Les objets en bois peuvent aussi s’enflammer par propagation. Le feu coupe une attaque pendant 0,55 seconde à la première traversée d’un garde, sans retirer de vie ni cumuler cet effet avec le choc initial.

### [Sur les routes et sous les lampes](monde-vivant.jpg)

Les 28 zones comptent 16 chats, sept renards, 16 volées d’oiseaux, 19 habitants, 18 guetteurs, huit drones et huit essaims. Les 21 captures isolent les réactions à l’approche et aux attaques d’Akio, sans les ennemis. Les passants se replient et les guetteurs s’arrêtent pour regarder vers le danger. Les tests contrôlent le retour au calme, les obstacles sur les trajets, la réaction des aigrettes à l’orage, celle des corbeaux à l’incendie des lanternes et la réduction des mouvements.

En FPS, les 214 essaims des 17 intérieurs se dispersent à l’approche d’Akio ou au bruit de ses armes. Chaque papillon ou éclaireur mécanique suit sa propre profondeur. Le test vérifie l’occultation par les murs et l’absence d’essaims dans les 21 arènes du refuge.

### Appuis et passages

| Point vérifié | Observation et correction | Contrôle |
|---|---|---|
| Échelle | Une largeur par défaut de 112 px s’appliquait aussi bien au tonneau qu’à une maison. Sur l’avenue du château, leur largeur passe respectivement à 36 et 175 px. Dans les quatre rizières, la hauteur des gerbes passe de 140 à 62 px. | 793 placements, 120 sprites, 28 zones |
| Raccord au sol | Le moteur arrondit la hauteur avant de soustraire celle-ci à la ligne du sol. Le validateur conserve les deux montants des portiques de transit. | Vérification du point d’ancrage, des proportions et de la présence de pixels opaques dans les trois dernières lignes du rendu interne |
| Façades | Les fins de séquence rétrécissaient, parfois jusqu’à 40 px de haut pour un shōji de 146 px. Le recouvrement est réparti entre les modules. Dans la ruelle, les panneaux passent derrière les chaînes de pluie. | 187 panneaux, 178 raccords sur neuf façades. Les deux autres shōji sont des supports indépendants. |
| Plateformes | 104 surfaces présentaient un vide d’au moins 5 px sous les pieds. Les rebords suivent les collisions, les pilotis s’arrêtent sur le premier support et les longues traverses conservent leurs extrémités. | 264/264 largeurs continues. Sauts hors combat à 33 et 16,67 ms, quatorze détours à fragments et cinq accès de sauvetage |
| Interactions | Dans le métro, le poteau masquait le générateur. Les premiers plans s’estompent près des acteurs. Le jeu trace les objets à ramasser après leur support et les projectiles après le décor. | 25 cibles contrôlées contre les autres décors, 19 éléments de premier plan |
| Accès | Les vides de porte suivent les ouvertures. Les barrières touchent les montants et les marqueurs évitent les rebords. | 62 accès de campagne, cinq annexes et cinq sauvetages, dont 29 barres et 54 chevrons contrôlés |

Les [sept nouveaux parcours](parcours-hauts.jpg) totalisent 32 sauts. Le contrôle spatial couvre les 125 positions de départ et de retour d’Akio et les 152 ennemis. Appliqué aux niveaux de `5206ccc0`, il relève 32 conflits. Huit apparitions d’Akio empiétaient sur des portes, trois sur des plateformes et 21 patrouilles traversaient un foyer. Les niveaux corrigés passent le même contrôle sans conflit.

Dans la forêt, les rizières, Tokyo et Neo-Edo, le moteur atténue les franges violettes ou vertes près des pixels transparents. Sur 48 images de décor corrigées, le test relève 51 596 pixels au moins à demi opaques dont la dominante colorée a diminué de 16 niveaux ou plus. La transparence reste identique pour chaque pixel de ces images. Le test du contact au sol utilise la surface effectivement dessinée.

## Armes et perspective FPS

### Le joug d’Aka-Ushi

[Comparer le profil en jeu et les huit angles FPS](harnais-aka-ushi.jpg)

Une traverse de face couvrait le museau en 2D et se retrouvait sur la croupe en vue arrière. Les cordes rouges peintes sur le cou donnent maintenant le repère de la ferrure. Les deux profils FPS suivent le dessin latéral. Les six autres directions disposent de 144 points mesurés sur le garrot. En trois quarts, le moteur dessine la moitié éloignée du joug, puis le corps, puis la ferrure proche. Les lames pendent sous la traverse inclinée. De dos, le corps cache le centre de la traverse.

Le contrôle Chromium couvre les deux profils 2D et les huit directions FPS, au repos, en marche, en attaque et après un coup. Sur les 240 poses, il mesure 192 attaches sur les cordages et teste le dégagement de la tête ou du dos sur 48 vues axiales. Après rupture, les 240 poses perdent le joug et le piège est couché au sol. Le joug reste absent sur les 60 images de mort.

### Autres équipements massifs

[Comparer dix prises et orientations](equipements-geants.png)

Le bélier de Take-Mori pointe dans le sens de l’attaque. La carapace de Shiro suit son dos et les deux fers de Nuno entourent les poignets, reliés par une chaîne. Les contrôles des neuf autres géants et du Colosse du métro portent sur 2 400 poses et 2 533 points de contact. Le test vérifie les prises sur les pixels opaques, le sens du bélier et la hauteur des lames par rapport aux pieds.

[Comparer les six arènes des Serments de minuit et les silhouettes sous six angles](serments-de-minuit.jpg)

Les contrôles à 33 et 16,67 ms vérifient que le premier tir de Murasaki touche Akio immobile après la protection d’entrée et qu’un pas de côté permet de l’éviter. Les trois tireurs peuvent riposter après une demi-seconde de pression continue au contact. Les captures montrent les poses au repos.

### [Les deux phases du combat d’Aka-Ushi](arene-aka-ushi.jpg)

Les deux premières paires isolent la charrette et la paille à caméra fixe, le taureau décalé pour dégager la vue sur les débris. Une charge les brise une fois. Leurs identifiants sont enregistrés avec l’état du boss. Les deux palissades restent en place pendant le combat.

Si une charge manque Akio et percute une palissade, les sangles sont exposées pendant 1,15 s. Le multiplicateur de dégâts vaut 1,7 et celui de posture 2,2. Après la ruade en deuxième phase, une frappe par derrière bénéficie d’un multiplicateur de 1,4 pendant 0,82 s. Le cartouche de la cloche s’efface pendant ces annonces puis réapparaît.

### [Prises des 22 ennemis ordinaires](armes-ordinaires.png)

Le contrôle examine quatre animations de six poses, à gauche et à droite en 2D et sous huit angles FPS. Sur 5 280 poses, 3 986 satisfaisaient les critères de contact, de sens, de perspective et de dégagement du sol avant recalage. Les 5 280 les satisfont désormais. Au repos, 44 profils sur 44 visent le centre relevé de la paume à trois pixels près, contre 2 sur 44 auparavant. L’opacité seule ne permet pas de confirmer la prise anatomique des mains masquées.

### [Prises des 72 élites et boss](armes-elites.png)

Les neuf exemples comparent le même instant en 2D et en FPS. Sur 17 280 poses équipées, 3 641 échouaient à au moins un contrôle. Les 17 280 passent désormais les contrôles de projection, de contact, d’orientation et de dégagement du sol. Le détail des écarts initiaux comprend 3 168 perspectives axiales, 240 orientations du corps, 139 contacts de profil, 64 traversées de sol, 25 pivots hors silhouette, 18 inversions d’arme et 11 positions de poignet. Certaines poses cumulaient plusieurs écarts.

Les 144 profils et les 11 gestes de référence complètent le contrôle d’opacité. Celui-ci ne distingue pas chaque doigt d’une manche. Le test de l’artbook compare aussi 60 vues de la miko, du Daimyō, du Kabuto et du Sumotori. L’affichage de la planche entière conserve les fichiers sources, la lecture animée reprend l’orientation du jeu.

### [La main d’appui des ennemis](appuis-ennemis.png)

Le comparatif montre huit adversaires au même instant en 2D et en FPS. Le contrôle porte sur 44 ennemis et 21 armes. Avant correction, la partie saisissable du manche rejoignait la seconde main sur 176 des 2 304 prises doubles (7,64 %). Les 2 304 prises satisfont maintenant ce critère, dont 811 au repos, 825 en marche et 668 en attaque.

Les doigts visibles passent devant le manche. Les poses où le personnage libère la main ou la cache derrière le corps conservent une prise simple. Le contrôle de projection ne permet pas de vérifier la position des doigts cachés.

### [La main d’appui d’Akio](akio-prises.jpg)

Sur 30 armes à deux mains, le contrôle mesure la distance entre le centre de la prise d’appui et le pixel opaque le plus proche du manche après recadrage, rotation et retournement. Sur 5 070 projections, 72 dépassaient les limites de 2 px en 2D et de 5 px en FPS. Toutes sont désormais dans les limites. Le maximum passe de 3,81 à 1,41 px en 2D et de 8,06 à 3 px en FPS.

Les tests couvrent 1 020 zones de doigts après superposition, 636 cas d’armes masquées à la chute et 318 au rangement ou au dégainage. Lorsqu’Akio libère une main ou qu’elle disparaît derrière le corps, l’animation conserve le geste dessiné.

### [Gestes d’Akio en combat et en exploration](gestes-akio.jpg)

Les 32 captures comparent les mêmes instants en 2D et en FPS sur fond neutre. Les huit enchaînements réutilisent les poses dessinées en changeant leur ordre selon la famille d’arme. Les temps de contact et les coûts de combat restent les mêmes. Les essais de taille ont révélé un passage de l’Ōtsuchi et de l’Ono sous le sol, corrigé en fin de geste.

Les 18 interactions réemploient le geste de la main avec des objets et des instants de contact propres à chaque action. Les doigts passent devant l’objet saisi. Le recul dépend du côté de l’impact et disparaît en mouvement réduit. Le contrôle automatique vérifie les contacts et les transitions, y compris les permutations en sprint.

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

### [Protections et impacts localisés](impacts-localises.jpg)

Sur les 21 vues, suivre la plaque du corps jusqu’au sol, puis les liens
déchirés et la marque de blessure. Le contrôle des attaches couvre les
21 combattants en armure en vue latérale et sous huit angles FPS. Sur
chaque pose de repos, de marche, d’attaque et de réaction au choc, il
vérifie l’épaule et la cuisse dans les trois états. L’écart géométrique
reste inférieur à 0,01 pixel sur 27 216 raccords. La lisibilité des
marques en plein combat reste à examiner sur petit écran.

### [Appuis, prises et trajectoires](mouvement-combat.jpg)

Les sept séquences montrent l’armement, le contact puis la fin du geste.
Le test à 33 ms et 60 Hz échantillonne 4 600 appuis à trois vitesses,
en marche avant et arrière. Sur les lignes droites testées, le pied
porteur ne glisse pas dans la simulation. Les arrondis au pixel restent
visibles dans le dessin. Les 880 images rendues complètent les contrôles
de prise, de parade, de relâchement et de recul. L’indicateur de charge
laisse les mains visibles en FPS et dégage la pointe des armes longues de
profil.

### [Contre-attaques et projections](contre-attaques.jpg)

À gauche, le bandeau donne le coup mémorisé. Au centre, la zone visée
reste fixe une fois le contre annoncé. À droite, la garde est ouverte.
Les lignes de projection montrent aussi l’arme et l’ombre de l’adversaire
pendant sa chute. Le test isole les seuils de PV pour provoquer les cinq
formes de contre. À chaque cadence, il vérifie 12 impacts, 12 parades,
12 sorties de zone, 24 interruptions, 12 formes finales et quatre projections.

### [Attaques en duo et armures brisées](combats-coordonnes.jpg)

Lire de gauche à droite pour suivre l’annonce, la frappe et la réaction.
Le deuxième attaquant verrouille son axe après le premier coup. Dans les
essais, les impacts sont espacés de 850 à 858 ms, au-delà des 720 ms
d’invulnérabilité. La parade parfaite du premier coup interrompt le duo.
Les vues rapprochées montrent aussi le départ de l’épaulière et la séparation
des lamelles. Les essais vérifient les rebonds et la chute d’une pièce
quand son appui disparaît, à 33 et 16,67 ms par pas.

### [Six manœuvres et la protection des alliés](manoeuvres.jpg)

Les 18 vues isolent des rencontres contrôlées. À 33 et 16,67 ms, le saut de
revers atteint 62 px et le débordement en salle sépare les assaillants de
128° dans la scène d’essai. Ces mesures dépendent de l’espace libre.
L’essai contrôle aussi l’embuscade, la relève et la parade alliée aux deux
cadences. Les boss et les duels conservent leurs propres règles.

### [Les chroniques du Yomi](chroniques.jpg)

Le cadrage de profil réunit les silhouettes d’Akio et du gardien, y compris
pour les deux rencontres FPS. Le jeu distingue les deux apparitions du daimyō.
Le test vérifie les 36 répliques des 12 rencontres. Chaque présentation
dure 5,4 s, la victoire
3,6 s et les six traversées 4,2 s chacune. La caméra attend un moment libre
avant de lancer une scène. La mise en scène des 38 contacts laisse les choix
au joueur. Le test vérifie les sous-titres sur trois formats, les commandes
de passage au clavier, au toucher et à la manette simulée, ainsi que l’image
fixe quand le système demande moins de mouvement.

### [Prises et visées en combat](gestes-combat.jpg)

Les 32 captures montrent deux vues de la taille, de la remontée, de l’estoc, de la frappe lourde, de la garde, du changement d’arme et du tir. Le contrôle utilise les deux profils et la vue subjective. Sur six instants par geste, il compare les paumes aux pixels opaques de l’arme après rotation et recadrage. Le centre d’un profil de largeur impaire tombe à un demi-pixel du bord d’un pixel. Le test tient compte de cet ancrage et vérifie séparément le départ de l’éclair sur les trois armes à feu.

Le relevé couvre 8 712 configurations de mêlée, 180 de tir et 13 992 points de prise, sans écart mesuré sur ces points. Il distingue 354 configurations où l’arme est masquée pendant la permutation ou le lancer. Les 54 contrôles de la bouche des canons respectent une tolérance de 0,01 pixel. L’alignement mesuré ne garantit pas la lisibilité de tous les gestes pendant un combat.

### [Métamorphoses et ruptures du sol](phases-boss.jpg)

Les recadrages isolent trois formes de chacun des dix boss latéraux et des deux boss des intérieurs. Six motifs d’auréole distinguent les silhouettes. Les douze attaques diffèrent par la disposition et la succession des impacts. Un premier coup vise une position signalée pendant 1,04 s. La Toile permet de sauter au-dessus de la zone. Face aux Neuf Queues, les marques se déploient perpendiculairement à la ligne du regard du boss.

À 33 puis 16,67 ms, le test déclenche séparément les deux transitions, laisse Akio sur le premier impact puis le fait sortir de la salve suivante. Il vérifie les 24 transitions et la reprise de 65 marques au sol à chaque cadence. Une frappe puissante peut sauter la forme intermédiaire en partie normale. Les géants conservent leurs étapes de détachement d’équipement.

### [Prises articulées et escalade](poses-akio.jpg)

Les 28 captures montrent sept séquences de quatre instants. Chaque famille de mêlée a sa trajectoire de charge et de finition. Pour chaque arme, le test échantillonne six instants de chaque geste, dans les deux sens en 2D et en vue subjective. Sur 1 584 configurations, les 2 664 points de prise coïncident avec les ancrages de l’arme. Le contrôle de l’escalade suit 70 positions sur les deux bords d’un même toit. Ces mesures portent sur les articulations calculées. Elles ne garantissent pas la lisibilité de chaque doigt sur un petit écran.

### [Le scribe de l’étendard](arenes-vivantes.jpg)

Ces recadrages isolent cinq rencontres, avant l’appel, pendant l’avertissement et après la chute de l’étendard. Le scribe marque la cible pendant 1,12 s pour le Trait et le Sceau, ou 1,45 s pour la Rupture. Les tests vérifient les trois réponses dans les douze arènes à deux cadences. Ils couvrent aussi les obstacles, la parade parfaite, la casse du décor et le retour après sauvegarde. Les soldats doivent patienter pendant la salve.

### [Prise de rebord, freinage, charge et finition](mouvements-avances.jpg)

Ces 24 captures documentent les gestes avant l’ajout des poses articulées. Le test sonde 520 approches de rebord sur 28 zones. Les douze ascensions complètes portent sur le même toit de la forêt, dans les deux sens et aux deux cadences, au clavier, à la manette et en tactile simulés. Il vérifie aussi le coût de la charge, son interruption et l’identité de l’adversaire visé par la finition.

### [Épaulières, cuissards et attaques de boss](armures-combat.jpg)

Les recadrages isolent trois personnages sur fond neutre pour suivre la plaque du corps au sol. Sur 21 modèles, deux ancrages sont vérifiés sur neuf vues, quatre animations et six images, soit 9 072 contacts avec des pixels opaques. Le contrôle automatique ne suffit pas à juger l’anatomie ou le recouvrement par les capes. La blessure du bras allonge la récupération de l’adversaire. Celle de la jambe ralentit sa course.

Le dernier rang compare les marques au sol de Kumo, Engeki et du Kannushi. Le contrôle des cinq techniques en 2D et des deux en FPS porte sur la portée et l’évitement. La charge du Daimyō en FPS s’arrête à 0,48 case d’Akio. Les cinq géants de la route conservent leurs équipements spécifiques.

### [Relève et tir en groupe](tactiques.jpg)

Dans la cour basse, l’arquebusier attend que le forgeron libère sa ligne de tir. Dans la Matrice du Yomi, le porteur de drone est immobilisé pour isoler la manœuvre du kannushi. Le tir est contrôlé au départ et à l’impact. Si un allié traverse, le joueur reste indemne. Les tests vérifient ensuite que le tireur recommence à tirer dès qu’il a une ouverture.

Le premier témoin avertit au plus un voisin à portée de vue, dans les 144 px en 2D ou les trois cases en FPS. Ce voisin mémorise la dernière position aperçue pendant 1,5 s au plus. Les gardes ordinaires attendent l’impact de leur partenaire avant de préparer le coup suivant. Les épreuves du refuge gardent leurs propres règles.

### Lisibilité des actions et des commandes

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

## Mesures de rendu tactile

La lampe FPS utilise 160 × 90 échantillons. Le moteur calcule la distance
du sol et du plafond une fois par ligne et conserve la pente des 160 rayons.
Quand la teinte reste identique, la mise à jour écrit uniquement les 14 400
valeurs d’intensité, contre 57 600 composantes auparavant. Le test compare
les quatre canaux au calcul direct pour cinq angles et éclairages par salle.
Les 85 cartes coïncident sur 1 224 000 pixels. Ce contrôle mesure la fidélité
du rendu et les écritures évitées, sans extrapoler une cadence sur téléphone.

Sur trois orientations dans chacun des 17 intérieurs, les 51 images du décor et de l’air correspondent pixel par pixel au calcul sans sélection des cases ni copie partielle. Pour cette série, le jeu transfère 5 604 lignes de sol et de plafond au lieu de 9 180, soit 39 % de moins. À caméra fixe, il ne parcourt que les 477 cases candidates aux effets atmosphériques sur 10 341. Ce relevé mesure le volume de travail évité. Il ne prédit pas la cadence sur téléphone.

Mesures locales en mode Économe sous Chromium avec écran tactile émulé de 812 × 375 et rapport de pixels de 2. Chaque valeur est la médiane de 11 séries alternées de 25 images. Elle mesure le temps de rendu dans ce banc d’essai. La fréquence réellement affichée sur téléphone dépend aussi du matériel et de la charge du navigateur.

| Scène | Avant | Avec cache |
|---|---:|---:|
| Forêt de Kai | 7,72 ms | 4,00 ms |
| Ruines du maglev | 6,61 ms | 4,44 ms |
| Donjon, rotation | 6,18 ms | 4,65 ms |
| Matrice du Yomi, rotation | 5,35 ms | 4,76 ms |
| Donjon, caméra fixe | 4,87 ms | 1,02 ms |
| Matrice du Yomi, caméra fixe | 3,90 ms | 1,45 ms |

Le test de non-régression compare les pixels avec et sans cache sur 25 vues. Quand une source s’éteint, le calcul réutilise la visibilité entre cases, recalcule la lumière directe à proximité et les trois rebonds dans toute la salle. Le temps médian de destruction du relais passe de 26,2 à 3,8 ms sur 15 répétitions. Ouvrir un raccourci invalide la géométrie.

Pour suivre une session réelle, activer la mesure de fluidité dans **Paramètres → Affichage** et consulter les résultats lors de la pause suivante. Les 120 derniers intervalles par vue restent sur l’appareil. Les pauses et les transitions sont exclues.

## Reproduire les contrôles

Depuis la racine du dépôt, servir le jeu avec `python3 -m http.server 8765 --bind 127.0.0.1`. Dans un deuxième terminal avec Playwright et Chromium disponibles, lancer les contrôles ciblés.

```bash
set -e
python3 tools/validate-2d-spatial.py
node campaign-objective-runtime-smoke-test.js
node tools/test-enemy-tactics.cjs
node tools/test-side-walkthrough.cjs --damage
node tools/test-side-walkthrough.cjs --damage --60hz
node tools/test-regular-equipment-browser.cjs http://127.0.0.1:8765/ --elites
for test in tools/test-*-browser.cjs; do
  node "$test" http://127.0.0.1:8765/
done
```

Le [bilan de complétion](COMPLETION.md) décrit les autres contrôles et les dessins restants. La mesure d’une prise et la présence de pixels opaques vérifient la géométrie. La lisibilité de toutes les transitions en combat et le confort sur téléphone physique restent à évaluer en partie réelle.
