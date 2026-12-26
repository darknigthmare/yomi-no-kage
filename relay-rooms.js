/*
 * Intérieurs latéraux des relais. Le seuil, les deux niveaux et la réserve
 * ont leur propre simulation. La rue garde ses coordonnées et ses projectiles.
 */
(function () {
  "use strict";
  const LOW = 292, DOOR = 78;
  const NAMES = [
    ["Maison des charbonniers", "Briquet de Kai", "stacked-logs", 0],
    ["Échoppe des guetteurs", "Boussole de Gen", "jizo-moss", 1],
    ["Dépôt des pèlerins", "Perle de cèdre", "mushroom-stump", 2],
    ["Maison du vannier", "Peigne de bambou", "bambous-coupes", 0],
    ["Atelier des carillons", "Battant d’argent", "ema-rack", 3],
    ["Boutique des offrandes", "Croissant de jade", "votive-lanterns", 1],
    ["Grenier des digues", "Épi de cuivre", "bound-rice-sheaf", 2],
    ["Maison des pêcheurs", "Flotteur de verre", "drying-fish", 0],
    ["Échoppe du moulin", "Jeton du meunier", "wicker-baskets", 1],
    ["Réserve des semences", "Graine de cristal", "straw-bales", 2],
    ["Boutique du brasseur", "Coupe de laque", "sake-casks", 1],
    ["Maison du puisatier", "Clé du puits", "tonneau-provisions", 0],
    ["Grenier du marché", "Balance de poche", "wicker-baskets", 2],
    ["Atelier du ferronnier", "Charnière ornée", "brasero-fer", 3],
    ["Logis des gardes", "Nœud des veilleurs", "armure-vide", 0],
    ["Cabinet de la scribe", "Pinceau d’Ume", "tea-bench", 3],
    ["Échoppe des fourreaux", "Garde damasquinée", "ratelier-vide", 1],
    ["Grenier du daimyō", "Cachet du clan", "paravent-dechire", 2],
    ["Atelier des exorcistes", "Prisme du Yomi", "autel-purification", 3],
    ["Loge de quarantaine", "Radio de poche", "emergency-generator", 0],
    ["Kiosque du quai", "Dernier billet", "vending-machine", 1],
    ["Réserve de l’hôpital", "Badge de garde", "coin-lockers", 2],
    ["Salle des instruments", "Ampoule témoin", "rainwater-pump", 3],
    ["Habitat orbital", "Lentille de l’aube", "holo-planter", 0],
    ["Bazar sous tension", "Marché miniature", "vending-terminal", 1],
    ["Soute du maglev", "Batterie de Toki", "sealed-cargo-crate", 2],
    ["Atelier de données", "Mémoire de silice", "battery-bank", 3],
    ["Loge du cœur", "Pulsation zéro", "shrine-tech-altar", 0],
  ];
  const SERVICES = ["Partager le repas · +12 PV", "Acheter 1 yomogi · 12 mon", "Prélever 8 mon", "Récupérer 1 tamahagane"];
  const SYMBOLS = ["Soleil", "Lune", "Étoile"];
  const KEYS = ["Rituel", "Circuit", "Fréquence"];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const index = id => window.KageLevels.campaignRuntime.linearRoute.indexOf(id);
  const mark = id => "relay:" + id;
  const UNDERGROUND = [
    ["Mines de Kai", "Mine des braises", "Four des guetteurs", "Galerie du cèdre noir"],
    ["Sources de Shigure", "Grotte du premier souffle", "Puits des échos", "Nef des trois cloches"],
    ["Canaux de Tsuru", "Chambre des digues", "Citerne noyée", "Cave du meunier", "Réservoir des semences"],
    ["Caves de Kurokawa", "Conduites de la brasserie", "Réseau des puits", "Citernes du marché", "Aqueduc du rempart"],
    ["Cryptes du château", "Crypte des gardes", "Tombe des calligraphes", "Caveau des armes", "Trésor du daimyō", "Crypte du passage"],
    ["Tunnels de Tokyo", "Bunker des réfugiés", "Voie de secours", "Abri sanitaire", "Tunnel des chercheurs"],
    ["Sous-sols de Neo-Edo", "Conduit orbital", "Ligne des enseignes", "Entretien du maglev", "Bastion de silice", "Noyau fantôme"],
  ];
  const ARCHIVES = [
    "Les mineurs allumaient deux brasiers pour annoncer le dernier retour.",
    "Sous les puits, les carillons portent les voix d’un village à l’autre.",
    "Une vanne cachée a sauvé les semences de la grande crue.",
    "Les familles des deux rives se partageaient une même source.",
    "Le clan pesait les offrandes avant de descendre dans les cryptes.",
    "La dernière rame a franchi le tunnel pendant une coupure de courant.",
    "Dans le bruit du réseau, on entend encore les cloches de Shigure.",
  ];
  // Chaque reliquaire conserve une trace locale. Les sept textes d'ouverture
  // du journal donnent le contexte dès la première découverte dans l'acte.
  const ENGRAVINGS = [
    "Deux mains d’enfant ont dessiné le soleil dans la suie.",
    "Dix-sept traits au charbon. Dix-sept mineurs remontés.",
    "La racine du vieux cèdre a poussé autour d’une pioche.",
    "Le premier carillon est né d’un éclat de sabre.",
    "Si tu entends trois notes, attends-moi sous le pont.",
    "La lune se dédouble au fond de la source. Une moitié reste ici.",
    "La digue a tenu. Les pieux du pont y sont tous passés.",
    "Ici, le 8e jour des pluies, l’eau nous arrivait au menton.",
    "Un tour de roue pour la farine, un autre pour les poissons.",
    "Ne cuis pas le riz de ce sac. C’est la récolte de l’an prochain.",
    "Le maître brasseur a vidé ses fûts pour recueillir l’eau claire.",
    "Quatre voisines ont tiré la corde pendant toute une nuit.",
    "Chaque étal a donné une louche de riz aux porteurs d’eau.",
    "L’aqueduc passe sous les remparts. Le tracé finit dans une chambre.",
    "Mon frère a laissé sa cuirasse pour remonter un blessé.",
    "Ume a recopié les noms avant que l’encre ne disparaisse.",
    "Les gardes de ces sabres servaient autrefois de monnaie.",
    "Le trésor du clan tenait dans trois sacs de millet.",
    "Le poids de la dernière offrande a fait trembler la pierre.",
    "Nous avons branché les récepteurs sur une seule batterie.",
    "Le conducteur est reparti à pied chercher les derniers passagers.",
    "La génératrice alimente encore deux couveuses du premier étage.",
    "Échantillon 17. Le champignon réagit au son des cloches.",
    "Les serres ont fleuri le jour où le ciel artificiel s’est éteint.",
    "Quand le réseau tombe, les étals s’éclairent à la bougie.",
    "Une rame vide revient chaque nuit avec un bouquet sur le siège 4.",
    "Les cloches enregistrées ici sont plus anciennes que le serveur.",
    "Au cœur du signal, une voix récite les dix-sept noms de Kai.",
  ];
  const MINE_FLOOR = 291;
  const gate = 901;
  const tones = ["Grave", "Médium", "Aigu"];
  const amplitudes = [5, 3, 7];
  const weights = [2, 3, 5];
  const pressure = [3, -2, 4];
  const pattern = n => [4, 2, 1].map(bit => n & bit ? "●" : "○").join("");

  // Plan lu depuis la porte de rue. D comptoir, H trappe, P pupitre, L liaison
  // verticale, . travée libre. Chaque chiffre décrit la hauteur d'une travée
  // haute. Les deux à quatre dernières composent la réserve de droite.
  const PLANS = [
    // Rez-de-chaussée, profil, travée du sceau caché, aile ouest.
    ["DHPL", "21101"+"12", 0, "Séchoir à braises"],
    ["LD.PH", "012101"+"012", 4, "Belvédère des guetteurs"],
    ["PHD.L.", "1012121"+"0121", 2, "Hall des racines"],
    ["LHDP", "21012"+"10", 2, "Jardin du vannier"],
    ["PH.DL", "011210"+"12", 1, "Balcon des grelots"],
    ["DLH.P.", "1210101"+"210", 5, "Galerie du croissant"],
    ["HD.LP", "101210"+"101", 0, "Loge des digues"],
    ["LD.PH.", "2101012"+"12", 4, "Vivier sur pilotis"],
    ["PDHL", "01210"+"1210", 3, "Mezzanine du moulin"],
    ["DH.PL.", "2121010"+"101", 3, "Réserve de riz blanc"],
    ["DLPH.", "121012"+"10", 1, "Cuverie ouest"],
    ["LHPD", "10121"+"010", 4, "Cour du puits"],
    ["PD.L.H", "2121012"+"101", 2, "Allée des changeurs"],
    ["HPD.L", "010121"+"2121", 0, "Fonderie de cuivre"],
    ["L.HPD.", "2101212"+"1010", 5, "Dortoir des veilleurs"],
    ["DHL.P", "012121"+"21", 1, "Bureau du sceau"],
    ["HDPL", "12101"+"210", 2, "Forge des gardes"],
    ["PL.DH.", "1212101"+"01", 4, "Tour des présents"],
    ["D.PHL", "101012"+"1012", 3, "Chapelle du miroir"],
    ["LH.DP", "012121"+"010", 3, "Quartier des radios"],
    ["DH.L.P", "2121012"+"10", 5, "Quai hors service"],
    ["DPLH", "12121"+"012", 1, "Poste de garde"],
    ["HP.LD", "010121"+"210", 2, "Chambre froide"],
    ["PHL.D.", "2101012"+"1012", 0, "Terrasse orbitale"],
    ["LHP.D", "121010"+"12", 5, "Passerelle des enseignes"],
    ["HD.P.L", "0121210"+"121", 3, "Atelier de la rame"],
    ["DLPH", "21010"+"121", 4, "Baie des archives"],
    ["PL.HD.", "1012101"+"2121", 1, "Tribune du shōgun"],
  ];
  const PAYOUTS = [
    ["yomogi", 1, "1 yomogi"], ["mon", 16, "16 mon"],
    ["tamahagane", 1, "1 tamahagane"], ["yomiAsh", 1, "1 cendre du Yomi"],
  ];

  function layout(i) {
    const [ground, profile, secret] = PLANS[i];
    const slots = "E" + ground;
    const reserve = slots.length;
    const at = n => DOOR + n * 126;
    const pos = code => at(slots.indexOf(code));
    const sealSlots = [];
    // Les silences dans la galerie correspondent à de vrais vides entre
    // les poutres. Une chute ramène toujours au niveau des portes.
    const levels = [...profile].map((s, j) => {
      const gap = j === reserve ? 51 : j === 0 || j === profile.length - 1 ? 0
        : s === profile[j - 1] ? 0 : (j + i) % 2 ? 26 : 14;
      const x = at(j);
      if (j < reserve && j !== secret && slots[j] !== "L") sealSlots.push(j);
      return { x, left: x - 63 + Math.ceil(gap / 2), right: x + 63, y: 151 + Number(s) * 19 };
    });
    for (let j = 1; j < levels.length; j++) levels[j - 1].right -= levels[j].left - levels[j].x + 63;
    const stations = [sealSlots[0], sealSlots[Math.floor(sealSlots.length / 2)], sealSlots.at(-1)];
    const glyphs = stations.map((_, n) => at(stations[(n + i) % 3]));
    // La coursive cachée grimpe depuis la rue ou depuis le fond du pavillon.
    const reverse = [1, 3, 5].includes(i % 7);
    const count = 3 + i % 3;
    const stride = 63 + i % 4;
    const wing = Array.from({ length: count }, (_, n) => ({
      x: -109 - (reverse ? count - n - 1 : n) * stride,
      y: LOW - (n + 1) * (26 + i % 4),
      w: n === count - 1 ? 89 : 54,
    }));
    return {
      slots, levels, reserve, lift: pos("L"), desk: pos("D"), hatch: pos("H"), board: pos("P"),
      liftY: levels[slots.indexOf("L")].y, latch: at(secret), glyphs,
      treasure: levels.at(-2), escape: levels.at(-1), wing,
      east: levels.at(-1).x + 72, west: -270 - stride * count,
      partition: at(reserve) - 63,
    };
  }

  function record(id, profile) {
    const i = index(id);
    const [title, token] = NAMES[i];
    const { visited, open, prize, service, below, unlocked, vault, mapped, revealed, bonus } = profile.decisions?.[mark(id)] || {};
    const act = window.KageLevels.areas[id].actOrder - 1;
    const sub = i - UNDERGROUND.slice(0, act).reduce((n, a) => n + a.length - 1, 0);
    const cellar = UNDERGROUND[act][sub + 1];
    return { title, token, visited, open, prize, service, below, unlocked, vault, cellar, act, sub,
      mapped, revealed, bonus, wingName: PLANS[i][3], payout: PAYOUTS[NAMES[i][3]][2],
      inscription: vault ? ARCHIVES[act] : null, engraving: vault ? ENGRAVINGS[i] : null };
  }

  function store(room, field, profile = window.KageSave.load()) {
    const key = mark(room.id);
    profile.decisions[key] = { ...profile.decisions[key], [field]: true };
    window.KageSave.save(profile);
    room[field] = true;
  }

  function enter(area, player) {
    const id = area.id;
    const i = index(id);
    const [, , prop, kind] = NAMES[i];
    const era = area.environmentIndex, type = era === 3 ? 1 : era === 4 ? 2 : 0;
    const route = [0, 1, 2].map(n => (i + (i % 5 < 3 ? n : 2 * n)) % 3);
    if (!type) route.pop();
    const room = {
      ...record(id, window.KageSave.load()), ...layout(i), id, kind, i, era, type, prop, reading: false,
      route, step: 0, lights: [1, 4, 5, 2][i % 4], transition: null, clock: 0, motion: 0,
      toast: "", timer: 0, camera: 0, coyote: 0, jump: 0,
      player: { w: player.w, h: player.h, x: DOOR + 29 - player.w / 2, y: LOW - player.h,
        grounded: true, vx: 0, vy: 0, facing: 1, walkDistance: 0 },
    };
    room.panel = room.open ? 1 : 0;
    room.westDoor = room.revealed ? 1 : 0;
    if (!room.visited) store(room, "visited");
    return room;
  }

  function setMessage(room, text, duration = 2.8) {
    room.toast = text;
    room.timer = duration;
  }

  function upper(room) {
    return room.player.y + room.player.h < LOW - 2;
  }

  function nearest(room) {
    const { player: p, service, kind, lift, desk, type } = room;
    if (!p.grounded || room.transition) return null;
    if (room.mine) return mineTarget(room);
    const near = (x, reach = 33) => Math.abs(p.x + p.w / 2 - x) <= reach;
    const up = upper(room);
    const cache = room.wing.at(-1);
    if (room.revealed && near(cache.x, 40) && p.y + p.h === cache.y) {
      return { key: "bonus", x: cache.x, label: room.bonus ? "Cache vide" : "Fouiller la cache" };
    }
    if (near(lift, 37)) {
      const motion = ["Échelle", "Ascenseur", "Transfert"][type];
      return { key: "lift", x: lift, label: motion + (up ? " · descendre" : " · monter") };
    }
    if (!up) {
      if (near(room.board, 42)) return { key: "plan", x: room.board,
        label: room.reading ? "Ranger le plan" : room.mapped ? "Consulter le plan" : "Relever le plan" };
      if (near(DOOR, 42)) return { key: "exit", x: DOOR, label: "Sortir dans la rue" };
      if (near(room.hatch, 40)) return { key: "hatch", x: room.hatch, label: "Descendre · " + room.cellar };
      if (near(desk, 46)) return { key: "service", x: desk, label: service ? "Examiner le comptoir" : SERVICES[kind] };
    } else {
      if (room.mapped && !room.revealed && near(room.latch, 40)) {
        return { key: "latch", x: room.latch, label: "Tirer le loquet" };
      }
      if (!room.open) {
        const n = room.glyphs.findIndex(x => near(x, 39));
        if (n >= 0) return { key: "seal", x: room.glyphs[n], n, label: type === 1 ? "Basculer le relais " + (n + 1) : "Activer · " + SYMBOLS[n] };
      }
      if (near(room.treasure.x, 43)) return { key: "prize", x: room.treasure.x, label: room.prize ? room.token : "Ouvrir le coffret" };
      if (near(room.escape.x, 40)) return { key: "exit", x: room.escape.x, label: "Raccourci vers la rue" };
    }
    return null;
  }

  function instruction(room) {
    if (room.mine) return mineHint(room);
    if (room.transition) return room.transition.up ? "Montée à l’étage" : "Retour au rez-de-chaussée";
    if (room.player.x < -25) return room.bonus ? "Cache fouillée · Reviens par la droite"
      : room.wingName + " · Escalade les appuis vers la cache";
    if (room.reading) return room.revealed ? "Passage ouvert à gauche de la porte" : "Repère le loquet rose à l’étage";
    if (room.prize) return !room.mapped ? "Plan à découvrir · Lis le pupitre au rez-de-chaussée"
      : room.revealed ? "Souvenir obtenu · " + room.token : "Cherche le loquet à l’étage";
    if (room.open) {
      if (room.player.x > room.partition && upper(room)) return "Réserve · Fouille le coffre";
      if (room.player.x > room.partition && !upper(room)) return "Reviens à gauche pour remonter";
      return upper(room) ? "Passage à droite · Saute la brèche jusqu’au coffre" : "Rejoins le passage à l’étage";
    }
    if (!upper(room)) return room.revealed && !room.bonus ? "Aile ouverte à gauche · " + room.wingName
      : ["Échelle", "Ascenseur", "Portique"][room.type] + (room.lift > room.player.x ? " →" : " ←")
        + (room.mapped ? " · Saute entre les paliers" : " · Repère le pupitre rose pour obtenir le plan");
    if (room.type === 1) return "Allume les trois voyants · Chaque bouton inverse ses voisins et lui-même";
    return KEYS[room.type] + " · " + room.route.map((n, i) => (i < room.step ? "✓ " : "") + SYMBOLS[n]).join(" → ")
      + " · Saute entre les paliers";
  }

  // Ne pas marquer un coffre comme vidé si la normalisation de la
  // sauvegarde ferait perdre tout ou partie de son contenu.
  function collect(room, purse, currency, amount = 1) {
    if (purse[currency] + amount > window.KageSave.currencyLimits[currency]) {
      setMessage(room, "Réserve pleine · Reviens après avoir fait de la place");
      return false;
    }
    purse[currency] += amount;
    return true;
  }

  function interact(room, game, play, persist) {
    if (room.transition) return;
    const at = nearest(room);
    if (!at) {
      setMessage(room, instruction(room), 1.6);
      return;
    }
    if (at.key === "exit") return true;
    if (at.key === "hatch" || at.key === "surface") {
      if (at.key === "hatch") {
        room.mine = createMine(room);
        if (!room.below) store(room, "below");
      } else {
        room.mine = null;
        room.timer = 0;
        if (room.vault) setMessage(room, "Retour au relais · Sortie à gauche");
      }
      const { player: p, mine } = room;
      room.jump = room.coyote = room.camera = 0;
      if (mine) room.timer = 0;
      Object.assign(p, { x: (mine ? 82 : room.hatch) - p.w / 2, y: (mine ? MINE_FLOOR : LOW) - p.h,
        vx: 0, vy: 0, grounded: true, facing: mine ? 1 : -1 });
      play("playObjectiveCue", "hatch");
      return;
    }
    if (room.mine) return useMine(room, at, game.settings.reducedMotion, play);
    if (at.key === "plan") {
      if (!room.mapped) store(room, "mapped");
      room.reading = !room.reading;
      room.timer = 0;
      play("playObjectiveCue", "echo");
      return;
    }
    if (at.key === "latch") {
      store(room, "revealed");
      setMessage(room, room.wingName + " · Passage à gauche de la sortie", 4);
      play("playObjectiveCue", "vault-open");
      return;
    }
    if (at.key === "bonus") {
      const profile = window.KageSave.load();
      if (profile.decisions[mark(room.id)]?.bonus) return setMessage(room, "La cache est vide");
      const [currency, number, name] = PAYOUTS[room.kind];
      if (!collect(room, profile.currencies, currency, number)) return;
      store(room, "bonus", profile);
      setMessage(room, room.wingName + " · +" + name);
      play("playPickup");
      return;
    }
    if (at.key === "lift") {
      const up = !upper(room);
      room.transition = { up, age: 0, startX: room.player.x, duration: game.settings.reducedMotion ? 0.06 : [0.83, 1, 0.42][room.type] };
      room.player.vx = 0;
      room.timer = 0;
      play("playObjectiveCue", "echo");
      return;
    }
    if (at.key === "seal") {
      if (room.type === 1) {
        room.lights ^= [3, 7, 6][at.n];
        room.open = room.lights === 7;
      } else {
        const correct = room.route[room.step] === at.n;
        if (!correct) setMessage(room, "Ordre incorrect · Reprends au premier signe", 1.25);
        else room.timer = 0;
        room.step = correct ? room.step + 1 : 0;
        room.open = room.step === room.route.length;
      }
      if (room.open) {
        store(room, "open");
        setMessage(room, "La cloison glisse · Passage à droite", 1.9);
      }
      play(room.open ? "playPickup" : "playObjectiveCue", "echo");
      return;
    }
    const profile = window.KageSave.load();
    if (profile.decisions[mark(room.id)]?.[at.key]) {
      setMessage(room, at.key === "prize" ? room.token + " · Dans ton journal" : "Le comptoir est vide · " + instruction(room));
      return;
    }
    const purse = profile.currencies;
    if (at.key === "service") {
      if (room.kind === 0) {
        if (game.health >= 100) return setMessage(room, "Tu es en pleine forme · Le repas t’attendra");
        game.health = Math.min(100, game.health + 12);
        profile.progress.health = game.health;
      }
      if (room.kind === 1) {
        if (purse.mon < 12) return setMessage(room, "Il te faut 12 mon · Bourse " + purse.mon);
        if (!collect(room, purse, "yomogi")) return;
        purse.mon -= 12;
      }
      if (room.kind === 2 && !collect(room, purse, "mon", 8)) return;
      if (room.kind === 3 && !collect(room, purse, "tamahagane")) return;
      setMessage(room, ["Repas partagé · " + Math.ceil(game.health) + " PV", "Yomogi +1 · Bourse " + purse.mon + " mon", "Réserve · +8 mon", "Atelier · +1 tamahagane"][room.kind]);
    } else {
      if (!collect(room, purse, "mon", 12)) return;
      setMessage(room, room.token + " · +12 mon");
    }
    store(room, at.key, profile);
    if (at.key === "service" && room.kind === 0) persist();
    play("playPickup");
  }

  function update(room, dt, dir, jump, fast, reduced, play) {
    const p = room.player;
    room.clock += dt;
    if (!reduced) room.motion += dt;
    if (room.open) room.panel = reduced ? 1 : Math.min(1, room.panel + dt * 2.6);
    room.timer = Math.max(0, room.timer - dt);
    const mine = room.mine;
    if (mine) {
      if (room.unlocked) mine.door = reduced ? 1 : Math.min(1, mine.door + dt * 2);
      if (!room.unlocked && mine.timer > 0) {
        mine.timer = Math.max(0, mine.timer - dt);
        if (!mine.timer) {
          mine.step = 0;
          setMessage(room, "Panne · Réarme le générateur à gauche");
        }
      }
    }
    if (room.revealed) room.westDoor = reduced ? 1 : Math.min(1, room.westDoor + dt * 2);
    if (dir || jump || mine) room.reading = false;
    const t = room.transition;
    if (t) {
      t.age += dt;
      const progress = Math.min(1, t.age / t.duration);
      const u = room.type === 2 ? Number(progress > 0.5) : progress * progress * (3 - 2 * progress);
      p.x = t.startX + (room.lift - p.w / 2 - t.startX) * Math.min(1, progress * 5);
      p.y = LOW - (LOW - room.liftY) * (t.up ? u : 1 - u) - p.h;
      if (progress === 1) room.transition = null;
    } else {
      room.jump = jump ? 0.12 : Math.max(0, room.jump - dt);
      room.coyote = p.grounded ? 0.09 : Math.max(0, room.coyote - dt);
      if (room.jump && room.coyote) {
        p.vy = -215;
        room.jump = room.coyote = 0;
        p.grounded = false;
      }
      const foot = p.y + p.h;
      const before = p.x;
      p.vx = dir * (fast ? 176 : 130);
      if (dir) p.facing = dir;
      const limit = mine ? (mine.door === 1 ? mine.width - 22 : gate - 8)
        : (room.panel === 1 ? room.east - 28 : room.partition - 6);
      const west = !mine && room.westDoor === 1 ? room.west + 20 : 28;
      p.x = clamp(p.x + p.vx * dt, west, limit - p.w);
      const x = p.x + p.w / 2;
      if (p.grounded) {
        const prev = p.walkDistance;
        p.walkDistance += Math.abs(p.x - before);
        if (Math.floor(prev / 39) !== Math.floor(p.walkDistance / 39)) play("playFootstep", room.type ? "metal" : "wood");
      }
      p.vy += 590 * dt;
      p.y += p.vy * dt;
      p.grounded = false;
      let floor = LOW;
      if (!mine) {
        const deck = room.levels.find(d => x >= d.left && x < d.right && d.y >= foot);
        if (deck) floor = deck.y;
        else if (x < 0 && room.revealed) {
          const shelf = room.wing.find(d => Math.abs(x - d.x) <= d.w / 2 && d.y >= foot);
          if (shelf) floor = shelf.y;
        }
      }
      if (mine) {
        floor = MINE_FLOOR;
        for (const deck of mine.decks) {
          if (foot <= deck.y && Math.abs(x - deck.x) <= deck.w / 2 && deck.y < floor) floor = deck.y;
        }
      }
      if (p.y + p.h >= floor) {
        if (p.vy > 90) play("playLanding", room.type ? "metal" : "wood", 0.5);
        p.y = floor - p.h;
        p.vy = 0;
        p.grounded = true;
      }
    }
    room.camera = Math.round(clamp(p.x + p.w / 2 - 324, !mine && room.revealed ? room.west : 0,
      mine ? mine.width - 640 : (room.open ? room.east : room.partition + 36) - 640));
  }

  // Les galeries ont toujours un itinéraire bas continu. Si une réception est
  // manquée, on retrouve la première marche et l'une des sorties sans dégât.
  function createMine(room) {
    const { act, sub, i } = room;
    const decks = [];
    function ascent(center, steps, direction, rise, run) {
      const path = [];
      for (let n = 1; n <= steps; n++) {
        const x = center - direction * (steps - n) * run;
        const deck = { x, y: MINE_FLOOR - n * rise, w: n === steps ? 93 : run - 5 };
        path.push(deck);
        decks.push(deck);
      }
      return path;
    }
    const direction = (act + sub) % 2 ? -1 : 1;
    const gallery = ascent(468 + (sub % 3 - 1) * 24, 3 + (i % 2), direction, 25 + act % 5, 62);
    const reserve = ascent(1198 + (sub % 3 - 1) * 19, 4 + ((act + i) % 2), -direction, 28, 64);
    // Dans le réservoir et la crypte, un contrepoids soulève la console orientale.
    const eastern = act === 2 || act === 4 ? ascent(806, 2, 1, 26, 61) : null;
    const nodes = [{ x: 167, y: MINE_FLOOR }, gallery.at(-1), eastern?.at(-1) || { x: 806, y: MINE_FLOOR }];
    const target = [0, 0, [5, 7, 9, 8][sub], 0, [5, 8, 7][sub % 3], 0, [6, 2, 1, 4, 3][sub]][act];
    return {
      width: 1580 + (sub % 3) * 53, decks, nodes, gallery, reserve, eastern,
      hatch: 82, step: 0, timer: 0, door: room.unlocked ? 1 : 0, carried: false,
      lamps: 0, value: 0, target, tone: [0, 1, 2].map(n => (sub + n * 2 + 1) % 3),
      pipes: [0, 1, 2].map(n => (n + sub) % 3 + 1),
    };
  }

  function mineTarget(room) {
    const { player: p, mine: m, act } = room;
    const foot = p.y + p.h, x = p.x + p.w / 2;
    if (foot === MINE_FLOOR && (x <= 115 || x >= m.width - 112)) {
      return { key: "surface", x: x < 115 ? m.hatch : m.width - 75, label: "Remonter au relais" };
    }
    const vault = m.reserve.at(-1);
    if (Math.abs(x - vault.x) < 44 && vault.y === foot) {
      return { key: "vault", x: vault.x, label: room.vault ? "Relire la gravure" : "Ouvrir le reliquaire" };
    }
    if (room.unlocked) return null;
    const n = m.nodes.findIndex(a => Math.abs(x - a.x) < 41 && a.y === foot);
    if (n < 0) return null;
    const labels = [
      n === 0 ? "Prendre une braise" : "Allumer le brasier",
      "Faire sonner · " + tones[m.tone[n]],
      "Vanne " + (pressure[n] > 0 ? "+" : "") + pressure[n],
      "Tourner le coude",
      (m.lamps & 1 << n ? "Retirer" : "Poser") + " · " + weights[n] + " unités",
      ["Démarrer le groupe", "Armer le tableau", "Rétablir la ligne"][n],
      "Inverser " + pattern(amplitudes[n]),
    ];
    return { key: "mechanism", x: m.nodes[n].x, label: labels[act], n };
  }

  function mineHint(room) {
    const { mine: m, act, player: p } = room;
    if (room.vault) return "Gravure retrouvée · Deux puits de sortie aux extrémités";
    if (room.unlocked) return p.x < gate ? "La grille est levée · Va vers la droite" : "Le reliquaire est sur la corniche · Saute de marche en marche";
    switch (act) {
      case 0: return m.carried ? "Braise en main · Rallume un brasier éteint" : "Transporte le feu de gauche aux deux brasiers";
      case 1: return "Carillons · " + tones.map((s, j) => (m.step > j ? "✓ " : "") + s).join(" → ");
      case 2: return "Vannes +3, −2, +4 · Niveau " + m.value + " / 10 · Atteins précisément " + m.target;
      case 3: return "Oriente les trois coudes · Aligne les embouts sur les repères dorés";
      case 4: return "Balance · Poids " + m.value + " / " + m.target + " · Combine deux offrandes";
      case 5: return ["Démarre le groupe à gauche, puis atteins la console en hauteur", "Active le tableau en hauteur", "Rejoins la borne à droite"][m.step]
        + (m.timer > 0 ? " · " + Math.ceil(m.timer) + " s" : "");
      default: return "Réseau · " + pattern(m.lamps) + " → " + pattern(m.target) + " · Chaque borne inverse les points pleins";
    }
  }

  function useMine(room, at, reduced, play) {
    const { mine: m, act } = room;
    if (at.key === "vault") {
      const profile = window.KageSave.load();
      if (!profile.decisions[mark(room.id)]?.vault) {
        if (!collect(room, profile.currencies, "yomiAsh")) return;
        store(room, "vault", profile);
        play("playPickup");
        setMessage(room, "Gravure · " + room.cellar + " · +1 cendre du Yomi");
      } else setMessage(room, ENGRAVINGS[room.i], 4.8);
      return;
    }
    const n = at.n;
    let done = false;
    room.timer = 0;
    switch (act) {
      case 0:
        if (n === 0) m.carried = true;
        else if (m.lamps & (1 << n)) return setMessage(room, "Ce brasier est déjà allumé");
        else if (!m.carried) return setMessage(room, "Prélève une braise à gauche");
        else {
          m.lamps |= 1 << n;
          m.carried = false;
          done = m.lamps === 6;
        }
        break;
      case 1:
        if (m.tone[n] !== m.step) {
          m.step = 0;
          return setMessage(room, "Écho rompu · Recommence par le son grave", 1.6);
        }
        done = ++m.step === 3;
        break;
      case 2:
        m.value = clamp(m.value + pressure[n], 0, 10);
        done = m.value === m.target;
        break;
      case 3:
        m.pipes[n] = (m.pipes[n] + 1) % 4;
        done = m.pipes.every(v => v === 0);
        break;
      case 4:
        m.lamps ^= 1 << n;
        m.value += (m.lamps & 1 << n ? 1 : -1) * weights[n];
        done = m.value === m.target;
        break;
      case 5:
        if (n === 0) {
          m.step = 1;
          // La réduction des animations supprime aussi la course chronométrée.
          m.timer = reduced ? 0 : 20;
        } else if (n !== m.step) return setMessage(room, m.step ? "Active le tableau central" : "Démarre le groupe à gauche");
        else done = ++m.step === 3;
        break;
      case 6:
        m.lamps ^= amplitudes[n];
        done = m.lamps === m.target;
        break;
    }
    if (done) {
      store(room, "unlocked");
      play("playObjectiveCue", "vault-open");
    } else play("playObjectiveCue", "echo");
  }

  // Bois, métal, soierie, lumière et ciel propres à chaque région.
  const PALETTE = [
    ["#34202a", "#8d4737", "#ae4331", "#ffba62", "#885b65"],
    ["#182526", "#586343", "#2b6b59", "#ffc268", "#526e75"],
    ["#21172b", "#714139", "#834372", "#f7b564", "#545887"],
    ["#162331", "#48607a", "#236683", "#8efaff", "#356583"],
    ["#181029", "#5a3975", "#953883", "#f169e0", "#443579"],
    ["#231e28", "#714539", "#9d4731", "#ffa74e", "#475568"],
    ["#30202d", "#8a5941", "#8e6632", "#ffcf71", "#b25c56"],
  ];
  // La silhouette du fond défile moins vite que les piliers. Les saillies
  // franchissables reprennent exactement les rectangles de la simulation.
  const STONE = [
    ["#53282c", "#8d5140", "#ffae50", "#3c202b", "stacked-logs", "woodcutter-cart"],
    ["#174245", "#477965", "#8cffe0", "#1a3636", "jizo-moss", "bambous-coupes"],
    ["#324450", "#836454", "#79e1ff", "#293238", "irrigation-water-wheel", "wicker-baskets"],
    ["#5d3839", "#8d5342", "#ffc465", "#3c2631", "sake-casks", "tonneau-provisions"],
    ["#392449", "#865475", "#ffca65", "#2e1f3b", "armure-vide", "brasero-fer"],
    ["#213949", "#4d6582", "#82ebff", "#252b3a", "emergency-generator", "traffic-cones"],
    ["#271e56", "#62489a", "#63ffff", "#201638", "battery-bank", "coolant-pipe"],
  ];
  function drawMine(room, ctx, hero, prompt, paint) {
    const { camera, motion: t, act, mine: m, player: p, sub } = room;
    const { front, box, rect, glow, disk, text, art, lamp, night, light, edge } = paint;
    const [fog, stone, shine, shade, mainProp, secondProp] = STONE[act];
    const tech = act >= 5;
    const water = act === 1 || act === 2 || act === 3;
    const ground = MINE_FLOOR;
    const mint = "#8fffb1";
    const line = (x, y, a, b, color, size = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.stroke();
    };
    const px = p.x + p.w / 2;
    const spike = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.3, y + h * 0.63);
      ctx.lineTo(x + w * 0.42, y + h);
      ctx.lineTo(x + w, y);
      ctx.fill();
    };
    ctx.save();
    ctx.translate(-camera, 0);
    rect(camera, 0, 640, 360, "#080813", night);
    ctx.save();
    ctx.beginPath();
    ctx.rect(camera, 42, 640, 267);
    ctx.clip();
    rect(camera, 40, 640, 245, night, fog);
    const depth = Math.round(camera * 0.53);
    for (let b = -1; b < 9; b++) {
      const x = depth + b * 193 - sub * 27;
      if (!front(x, 180)) continue;
      glow(x + 54, 158, 122, shine, 0.09);
      if (act < 2) {
        for (let j = 0; j < 11; j++) {
          const h = Math.round(Math.abs(Math.cos(x + j * 2.43)) * 55);
          spike(x + j * 17, 41, 32, 70 + h, shade);
          spike(x + j * 17, 42, 24, 55 + h, night);
          spike(x + j * 17, 290, 42, -40 - h, shade);
        }
        if (act === 1) {
          for (let j = 0; j < 9; j++) {
            const a = x + j * 4;
            const y = 110 + (t * 74 + j * 37) % 120;
            rect(a, 81, 3, 202, "#28455520", "#45bbc955");
            box(a, y, 1, 21, "#b2ffe86a");
          }
        }
      } else if (tech) {
        rect(x, 72, 179, 192, shade, stone);
        for (let j = 0; j < 7; j++) {
          const a = x + j * 25;
          box(a, 106, 23, 146, night);
          for (let k = 0; k < 8; k++) {
            box(a + 2, 116 + 16 * k, 19, 9, shade);
            if ((k * 5 + j + sub) % 3) box(a + 5, 121 + 16 * k, 4, 1, k % 2 ? shine : light);
          }
        }
        for (const y of [81, 229]) {
          box(x, y, 193, 15, night);
          box(x, y + 3, 193, 3, stone);
          box(x + 27, y + 6, 109, 1, shine);
        }
        if (act === 6) for (let j = 0; j < 7; j++) {
          box(x + 19 * j, 96 + (t * 38 + j * 17) % 100, 2, 14, "#b151fd99");
        }
      } else {
        disk(x + 49, 171, 82, shade);
        disk(x + 49, 171, 72, stone);
        disk(x + 49, 171, 65, night);
        box(x - 16, 171, 130, 115, night);
        rect(x - 13, 170, 124, 114, night, fog);
        for (let j = -4; j <= 4; j++) {
          const a = Math.PI * j / 9;
          line(x + 49 + 66 * Math.sin(a), 171 - 66 * Math.cos(a), x + 49 + 78 * Math.sin(a), 171 - 78 * Math.cos(a), shade, 3);
        }
        if (act === 4) {
          for (let d = 0; d < 3; d++) {
            box(x + 17 + d * 22, 111, 21, 86, "#691f39");
            spike(x + 17 + d * 22, 196, 21, 14, "#691f39");
          }
          disk(x + 49, 148, 18, "#be8649");
          disk(x + 49, 148, 16, "#731c36");
          for (let a = 0; a < 3; a++) disk(x + 49 + Math.sin(a * 2.094) * 8, 148 + Math.cos(a * 2.094) * 8, 5, "#be8649");
        }
      }
    }
    const offset = Math.round(camera * 0.17);
    for (let j = -1; j < 10; j++) {
      const x = j * 215 + 22 + offset;
      if (!front(x, 215)) continue;
      if (act < 2) {
        box(x - 3, 45, 28, 246, night);
        box(x + 1, 63, 18, 225, shade);
        box(x + 2, 62, 3, 223, stone);
        for (const s of [1, -1]) {
          line(x + 10, 125, x + 10 + s * 65, 63, night, 14);
          line(x + 12, 118, x + 12 + s * 65, 56, stone, 2);
        }
        for (const y of [71, 123, 236, 266]) {
          box(x - 4, y, 30, 8, night);
          box(x - 4, y + 2, 30, 2, stone);
        }
      } else {
        for (let k = 0; k < 12; k++) {
          const y = 51 + k * 20;
          box(x, y, 34, 20, night);
          box(x + 2, y + 1, 28, 18, shade);
          box(x + 3, y + 1, 25, 2, stone);
          box(x + 4, y + 3, 2, 13, stone);
        }
        if (tech) {
          box(x + 13, 45, 12, 247, night);
          box(x + 17, 45, 2, 240, light);
        }
      }
      for (let d = 0; d < 18; d++) {
        const a = Math.sin(Math.PI * d / 18) * (tech ? 22 : 14);
        line(x + d * 12, 71 + a, x + d * 12 + 12, 71 + Math.sin(Math.PI * (d + 1) / 18) * (tech ? 22 : 14), night, 3);
      }
      lamp(x + 115, tech ? 92 : 84);
      if (act === 0) {
        // Rails suspendus et paniers à charbon.
        box(x, 137, 215, 3, night);
        box(x, 136, 215, 1, stone);
        const bucket = x + 36 + (j % 2 ? 111 : 0);
        line(bucket, 138, bucket, 166, night, 2);
        disk(bucket, 137, 5, stone);
        disk(bucket, 137, 3, night);
        for (const d of [-13, 13]) line(bucket, 163, bucket + d, 177, night, 2);
        for (let d = 0; d < 6; d++) disk(bucket - 10 + 4 * d, 177 - Math.sin(d * 3) * 2, 4, night);
        rect(bucket - 14, 176, 28, 17, stone, night);
        for (const yy of [176, 190]) box(bucket - 16, yy, 32, 2, shade);
      } else if (act === 1) {
        for (let k = 0; k < 4; k++) {
          const xx = x + 78 + k * 31;
          line(xx, 48, xx + 2, 135 + k * 9, "#487867", 1);
          box(xx, 135 + k * 9, 6, 14 + k * 4, "#96644a");
          box(xx, 135 + k * 9, 1, 13 + k * 4, shine);
        }
      } else if (act === 2 || act === 3) {
        const y = act === 2 ? 117 : 83;
        const channel = act === 2 ? "#538599" : "#b67349";
        box(x, y, 215, 15, night);
        rect(x, y + 2, 215, 10, channel, shade);
        box(x + 14, y - 2, 7, 18, stone);
        box(x + 16, y, 1, 14, edge);
        if (j % 2 === 0) {
          box(x + 39, y + 6, 11, 33, shade);
          box(x + 41, y + 6, 2, 33, channel);
          box(x + 37, y + 36, 15, 5, night);
          for (let k = 0; k < 3; k++) box(x + 40 + k * 3, y + 41 + (t * 93 + k * 41) % 106, 1, 6, "#acf8fb82");
        }
      } else if (act === 4) {
        box(x - 5, 216, 43, 7, night);
        box(x - 5, 216, 43, 2, edge);
        for (const d of [-1, 1]) line(x + 16 + d * 17, 222, x + 16, 239, night, 3);
        art("brasero-fer", x + 16, 216, 30, 34);
        glow(x + 16, 193, 37, "#fc571a", 0.21);
      } else if (tech) {
        const code = act === 5 ? "LIGNE 0" : "NŒUD 0";
        const xx = x + 78;
        box(xx - 36, 51, 72, 18, night);
        box(xx - 36, 69, 72, 2, j % 2 ? light : shine);
        text(code + (sub + 1), xx, 64, shine, 10);
      }
    }
    box(camera, 42, 640, 249, "#0b061936");
    // Structures ancrées au sol du plan médian, derrière les mécanismes.
    for (const x of [342, 651, 1058, 1363]) {
      const big = x === 342 || x === 1363;
      art(big ? mainProp : secondProp, x, ground, big ? 113 : 88, big ? 112 : 80);
    }
    if (water) {
      rect(camera, 271, 640, 20, "#1958608c", "#0c293e");
      for (let j = 0; j < 62; j++) {
        const x = camera + (j * 103 + t * 10) % 658 - 18;
        box(x, 274 + j * 7 % 17, 3 + j % 13, 1, "#abeeda6b");
      }
    }
    if (act <= 1 || act === 4) {
      for (let k = 0; k < 45; k++) {
        const x = (k * 151 + Math.sin(t + k) * 5) % 1570;
        if (front(x)) box(x, 75 + (k * 21 - t * 9 % 186 + 186) % 186, 1, 1, shine);
      }
    }
    function ledge(x, y, w) {
      const left = Math.round(x - w / 2);
      if (!front(x, w)) return;
      if (y !== ground && (tech || act === 0 || act === 2)) {
        for (const s of [-1, 1]) {
          line(x + s * w * 0.4, y + 7, x, y + 23, night, 4);
          line(x + s * w * 0.4, y + 7, x, y + 21, stone);
        }
      } else if (y !== ground) {
        for (let j = 0; j < 4; j++) {
          const h = 16 + Math.sin(j * 7 + x) * 7;
          spike(left + j * w / 4, y + 7, w / 4, h, shade);
        }
      }
      box(left, y, w, 10, night);
      box(left, y + 1, w, 3, stone);
      box(left, y, w, 1, shine);
      for (let k = 3; k < w - 3; k += 12) {
        box(left + k, y + 3, 2, 4, shade);
        box(left + k, y + 2, 6, 1, edge);
      }
    }
    ledge(camera + 320, ground, 640);
    for (const deck of m.decks) ledge(deck.x, deck.y, deck.w);
    for (const x of [m.hatch, m.width - 75]) if (front(x, 40)) {
      for (const s of [-1, 1]) {
        box(x + 18 * s - 3, 45, 6, 246, night);
        box(x + 18 * s - 2, 45, 3, 246, stone);
      }
      for (let y = ground - 8; y > 45; y -= 13) {
        box(x - 18, y, 36, 5, night);
        box(x - 18, y, 36, 3, stone);
        box(x - 18, y, 36, 1, edge);
      }
      box(x - 34, 48, 68, 11, night);
      rect(x - 27, 55, 54, 190, "#fff5ab8e", "#fff5ab00");
      text("▲", x, 114, "#fffbc7", 18);
    }
    if (front(gate, 68)) {
      const bottom = ground - Math.round(m.door * 220);
      for (let j = -3; j <= 3; j++) {
        box(gate + j * 10, 54, 7, bottom - 55, night);
        box(gate + j * 10, 54, 3, bottom - 55, stone);
        spike(gate + j * 10, bottom - 8, 7, 9, night);
      }
      box(gate - 35, bottom - 14, 74, 6, shade);
      box(gate - 35, bottom - 13, 74, 1, light);
      if (!room.unlocked) {
        disk(gate + 3, ground - 88, 22, night);
        disk(gate + 3, ground - 88, 16, stone);
        text("×", gate + 3, ground - 82, "#ffd89a", 19);
      }
      box(gate - 45, 42, 97, 19, night);
      if (room.unlocked) text("➜", gate, 174, mint, 18);
    }

    function instrument({ x, y }, n) {
      if (!front(x, 53)) return;
      const cy = y - 32;
      const on = room.unlocked || [n === 0 || m.lamps & 1 << n, m.tone[n] < m.step, false,
        m.pipes[n] === 0, m.lamps & 1 << n, n < m.step, m.lamps & 4 >> n][act];
      const c = on ? mint : shine;
      box(x - 21, y - 17, 42, 17, night);
      box(x - 17, y - 13, 34, 10, stone);
      box(x - 22, y - 17, 44, 2, edge);
      box(x - 8, y - 10, 16, 3, on ? mint : shade);
      if (act === 0) {
        box(x - 19, y - 20, 38, 6, shade);
        if (on) {
          for (let b = -11; b <= 11; b++) {
            const h = Math.round(30 - Math.abs(b) * 2 + 5 * Math.sin(t * 9 + b));
            box(x + b, y - 20 - h, 1, h, "#f45926");
            box(x + b, y - 20 - Math.floor(h * 0.6), 1, Math.floor(h * 0.6), "#fff195");
          }
          glow(x, cy - 8, 51, "#f57029", 0.58);
        }
      } else if (act === 1) {
        for (const s of [-1, 1]) box(x + s * 23, cy - 36, 3, 67, shade);
        box(x - 28, cy - 39, 57, 6, stone);
        box(x, cy - 34, 1, 19, shine);
        const w = 12 - 2 * m.tone[n];
        disk(x, cy - 10, w, "#b8834d");
        box(x - w, cy - 10, w * 2, 14, "#b8834d");
        box(x - w - 3, cy + 2, w * 2 + 6, 4, light);
        box(x - w + 3, cy - 11, 3, 11, "#ffcf84");
        text(String(m.tone[n] + 1), x + 1, cy, night, 10);
      } else if (act === 2) {
        disk(x, cy, 21, stone);
        disk(x, cy, 16, night);
        for (let a = 0; a < 6; a++) line(x, cy, x + Math.cos(a * 1.047) * 19, cy + Math.sin(a * 1.047) * 19, edge, 3);
        disk(x, cy, 11, shade);
        text((n === 1 ? "" : "+") + pressure[n], x, cy + 4, shine, 11);
        box(x + 24, cy - 24, 9, 54, night);
        box(x + 26, cy + 28 - m.value * 5, 5, m.value * 5, shine);
        box(x + 24, cy + 28 - m.target * 5, 9, 2, light);
      } else if (act === 3) {
        disk(x, cy, 26, night);
        disk(x, cy, 22, stone);
        disk(x, cy, 19, shade);
        for (const a of [n, n + 1]) {
          const angle = a * Math.PI / 2, pipe = (a + m.pipes[n]) * Math.PI / 2;
          disk(x + Math.cos(angle) * 23, cy + Math.sin(angle) * 23, 3, "#ffdd78");
          line(x, cy, x + Math.cos(pipe) * 18, cy + Math.sin(pipe) * 18, on ? mint : "#b2bfc6", 6);
        }
        disk(x, cy, 6, night);
      } else if (act === 4) {
        if (on) box(x - 14, cy - 11, 28, 27, stone);
        disk(x, cy - 4, 16, on ? "#ac7534" : night);
        disk(x, cy - 4, 13, shade);
        text(String(weights[n]), x, cy + 1, light, 14);
      } else {
        box(x - 27, cy - 22, 54, 39, night);
        box(x - 25, cy - 20, 50, 34, stone);
        box(x - 21, cy - 17, 42, 24, night);
        text(act === 5 ? "0" + (n + 1) : pattern(amplitudes[n]), x, cy - 1, shine, 12);
        box(x - 18, cy + 10, 15, 2, c);
      }
      glow(x, cy, 47, c, on ? 0.34 : 0.09);
      if (on) text("✓", x, cy - (act === 1 ? 46 : 40), mint, 10);
    }
    m.nodes.forEach(instrument);
    const { x, y } = m.reserve.at(-1);
    if (front(x, 64)) {
      box(x - 29, y - 26, 58, 26, night);
      rect(x - 26, y - 22, 52, 18, stone, fog);
      for (const dx of [-22, 19]) box(x + dx, y - 23, 4, 20, edge);
      box(x - 29, y - (room.vault ? 36 : 28), 58, 6, room.vault ? stone : light);
      if (!room.vault) {
        box(x - 5, y - 23, 10, 10, light);
        text("◆", x, y - 43 + Math.sin(t * 4) * 2, shine, 15);
        glow(x, y - 32, 51, shine, 0.4);
      }
    }
    if (p.grounded) box(px - 15, p.y + p.h - 1, 30, 2, "#09071488");
    hero(p);
    if (m.carried) {
      const y = p.y + p.h - 53;
      disk(px + p.facing * 19, y, 4, "#fff5b2");
      glow(px + p.facing * 19, y, 24, "#f5652c", 0.85);
    }
    const at = mineTarget(room);
    if (at && p.grounded) {
      const xx = clamp(px, camera + 110, camera + 530);
      const yy = Math.max(72, p.y + p.h - 87);
      const label = prompt("E · " + at.label);
      const width = Math.min(205, Math.round(label.length * 6.4 + 18));
      box(xx - width / 2, yy - 14, width, 20, "#0c0914f5");
      box(xx - width / 2, yy + 5, width, 1, shine);
      text(label, xx, yy, "#fff1bd", 10, width - 8);
    }
    ctx.restore();
    // Profil linéaire de la galerie. Les deux puits restent visibles sur le plan.
    box(camera + 164, 304, 312, 2, stone);
    for (const point of [m.hatch, ...m.nodes.map(a => a.x), gate, x, m.width - 75]) {
      box(camera + 162 + point / m.width * 312, 302, 4, 6, point === gate && !room.unlocked ? "#ff8c76" : shine);
    }
    box(camera + 161 + px / m.width * 312, 301, 6, 8, "#fff2be");
    text(room.timer ? room.toast : mineHint(room), camera + 320, 325, room.timer ? shine : "#ffe7b0", 11, 535);
    ctx.restore();
  }

  function draw(room, ctx, props, hero, inhabitant, prompt, landscape) {
    const { type, era, i, motion: t, desk, lift, player: p, camera } = room;
    const [wall, trim, silk, light, sky] = PALETTE[era];
    const night = "#0e0c18", edge = type ? "#819ac2" : "#c38660";
    const ink = type === 2 ? "#68fcff" : light;
    const front = (x, w = 0) => x + w >= camera && x - w < camera + 640;
    const box = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const rect = (x, y, w, h, a, b) => {
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, a);
      grad.addColorStop(1, b);
      box(x, y, w, h, grad);
    };
    const glow = (x, y, rad, color, strength) => {
      const grad = ctx.createRadialGradient(x, y, 1, x, y, rad);
      grad.addColorStop(0, color);
      grad.addColorStop(1, color + "00");
      ctx.save();
      ctx.globalAlpha = strength;
      ctx.globalCompositeOperation = "lighter";
      box(x - rad, y - rad, rad * 2, rad * 2, grad);
      ctx.restore();
    };
    const disk = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const text = (s, x, y, color, size = 10, max = 560) => {
      ctx.fillStyle = color;
      ctx.font = "bold " + size + "px monospace";
      ctx.textAlign = "center";
      ctx.fillText(s, x, y, max);
    };
    const art = (name, x, y, size, maxH = 82) => {
      if (!front(x, size)) return;
      props(name, x, y, size, maxH);
    };
    function windowBay(x, foot) {
      if (!front(x, 58)) return;
      const y = foot - 58;
      ctx.save();
      ctx.beginPath();
      if (type) ctx.rect(x - 48, y - 33, 96, 66);
      else ctx.arc(x, y, 39, 0, Math.PI * 2);
      ctx.lineWidth = 9;
      ctx.strokeStyle = night;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = trim;
      ctx.stroke();
      ctx.clip();
      rect(x - 50, y - 42, 100, 84, night, sky);
      const moon = x + 17 + Math.round(3 * Math.sin(i + x) - camera * 0.03);
      glow(moon, y - 14, 33, ink, 0.4);
      disk(moon, y - 14, 8, "#ffe8b7");
      for (let l = -64; l < 68; l += 7) {
        const a = x + l - camera * 0.03;
        const h = Math.floor(12 * Math.cos((a + i) * 0.05) + 10 * Math.sin(a * 0.13));
        if (type) {
          box(a, y - h, 8, 63, "#14172b");
          for (let b = 0; b < 30; b += 5) box(a + 2, y - h + b + 3, 3, 1, (h + b) % 4 ? sky : ink);
        } else {
          for (let d = 0; d < 7; d++) box(a + d, y + 9 - h * 0.65 - d % 3, 1, 58, "#1c2031");
          for (let d = 0; d < 8; d++) box(a - d / 2, y + h + 8 + d * 1.5, 1 + d, 29, night);
        }
      }
      for (let n = -3; n <= 3; n++) box(x + n * (type ? 30 : 12), y - 41, 2, 82, night);
      for (const yy of [-22, 21]) box(x - 49, y + yy, 98, 3, night);
      ctx.restore();
      box(x - 50, y + 37, 100, 5, night);
      box(x - 50, y + 37, 100, 1, edge);
    }
    function lamp(x, y) {
      const amp = 0.95 + 0.05 * Math.sin(t * 3 + x);
      const w = type ? 4 : 7;
      box(x, y, 1, 29, night);
      box(x - w, y + 12, 2 * w + 1, 24, night);
      box(x - w + 1, y + 14, w * 2 - 1, 20, silk);
      rect(x - w + 2, y + 15, w * 2 - 3, 17, light, "#ffe9ad");
      if (!type) {
        for (const d of [17, 22, 27, 31]) box(x - w, y + d, 2 * w, 1, trim);
        box(x, y + 35, 1, 7, edge);
        box(x - 1, y + 42, 3, 8, silk);
      }
      glow(x, y + 22, 49, light, 0.31 * amp);
      glow(x, y + 22, 14, light, 0.43 * amp);
    }
    function shelves(x, foot) {
      box(x - 34, foot - 73, 68, 73, night);
      for (let r = 0; r < 3; r++) {
        const y = foot - 5 - r * 22;
        rect(x - 28, y - 19, 56, 19, night, trim);
        for (let b = 0; b < 7; b++) {
          const c = (i + b + r * 2) % 7;
          const h = 9 + c;
          const a = x - 27 + b * 8;
          box(a, y - h, 6, h, [silk, "#b47e57", trim, "#646b58", "#805652", "#c3996c", wall][c]);
          box(a, y - h, 1, h, "#ebdba250");
          box(a + 1, y - h + 2, 4, 2, type ? ink : "#edd296");
          box(a + 1, y - 3, 4, 1, night);
        }
        box(x - 34, y, 68, 3, trim);
        box(x - 34, y, 68, 1, edge);
      }
      box(x - 37, foot - 74, 74, 4, trim);
      box(x - 37, foot - 74, 74, 1, light);
    }
    // Marques de maison brodées, transformées en plaques lumineuses à Tokyo.
    function crest(x, y, height, code) {
      box(x - 15, y - 2, 30, height + 3, night);
      rect(x - 13, y, 26, height, silk, wall);
      for (const d of [-11, -9, 8, 10]) box(x + d, y + 1, 1, height - 2, edge);
      for (const d of [4, height - 5]) box(x - 12, y + d, 24, 1, edge);
      const cy = y + Math.floor(height / 2);
      if (type) {
        text((i < 9 ? "0" : "") + (i + 1), x, cy + 2, ink, 10);
        for (let b = 0; b < 6; b++) {
          box(x - 7 + b * 3, y + 8, 1, 5, (i >> b) & 1 ? ink : night);
          box(x - 7 + b * 3, y + height - 11, 1, 3, ink);
        }
        glow(x, cy, 27, ink, 0.13);
      } else {
        disk(x, cy, 8, light);
        disk(x, cy, 7, silk);
        for (let n = 0; n < 3 + code; n++) {
          const a = n * 2 * Math.PI / (3 + code) + 0.5;
          disk(x + Math.sin(a) * 4, cy - Math.cos(a) * 4, 1.8, light);
        }
        disk(x, cy, 1.3, "#eeb469");
        for (const s of [-1, 1]) {
          box(x + s * 10, y + height + 1, 1, 4, light);
          box(x + s * 10 - 1, y + height + 5, 3, 5, silk);
        }
      }
    }
    function lintel(x, y, length) {
      if (!front(x + length / 2, length / 2)) return;
      box(x, y, length, 4, trim);
      box(x, y + 4, length, 2, night);
      box(x, y, length, 1, edge);
      for (let n = 0; n < 6; n++) {
        const w = Math.floor(length / 6);
        const xx = x + w * n;
        const h = Math.round(13 + 1.5 * Math.sin(n + t * 1.5));
        if (type) {
          box(xx, y + 3, w - 1, 3, night);
          box(xx, y + 4, w - 2, 1, (n + Math.floor(t * 3)) % 3 ? light : trim);
        } else {
          box(xx, y + 2, w - 1, h, silk);
          box(xx + 1, y + 2, 1, h - 1, "#ffffff29");
          box(xx, y + h, w - 1, 1, edge);
          box(xx + w - 5, y + 3, 4, h - 4, "#16061444");
          if (n === 2 || n === 3) disk(xx + w / 2, y + 7, 2, light);
        }
      }
    }
    function floor(x, y, w) {
      box(x, y, w, 13, night);
      box(x, y, w, 3, edge);
      box(x, y + 4, w, 6, trim);
      for (let j = x + 7; j < x + w - 5; j += 31) {
        box(j, y, 2, 3, wall);
        box(j + 3, y + 6, 2, 2, night);
      }
      rect(x, y + 12, w, 9, "#060511b8", "#06051100");
    }
    function door(x, y) {
      box(x - 33, y - 86, 66, 86, night);
      rect(x - 28, y - 81, 56, 81, wall, sky);
      for (let z = -27; z < 28; z += 7) box(x + z, y - 80, 1, 79, trim);
      box(x - 1, y - 80, 3, 80, night);
      box(x - 35, y - 86, 70, 5, trim);
      box(x - 35, y - 86, 70, 1, edge);
      box(x - 3, y - 39, 7, 7, ink);
      box(x - 30, y - 76, 60, 19, night);
      text("SORTIE", x, y - 63, ink);
      box(x - 25, y - 2, 50, 2, light);
    }
    function ladder() {
      const x = lift, HIGH = room.liftY;
      if (type === 1) {
        for (const j of [-35, 35]) {
          box(x + j - 3, 71, 7, LOW - 71, night);
          box(x + j - 1, 71, 2, LOW - 71, edge);
        }
        const deck = room.transition ? p.y + p.h : upper(room) ? HIGH : LOW;
        box(x, 46, 1, deck - 116, trim);
        box(x - 31, deck - 77, 62, 6, trim);
        for (const j of [-29, 29]) box(x + j, deck - 73, 3, 73, trim);
        box(x - 36, deck - 2, 72, 9, night);
        box(x - 34, deck - 2, 68, 3, light);
      } else if (type === 2) {
        for (const y of [HIGH, LOW]) {
          box(x - 30, y - 77, 60, 77, "#2a1339dd");
          for (const j of [-31, 31]) box(x + j, y - 80, 2, 80, light);
          for (let j = 0; j < 5; j++) box(x - 28, y - 1 - (j * 14 + t * 32) % 71, 56, 1, "#62eeff88");
          glow(x, y - 35, 55, ink, room.transition ? 0.85 : 0.17);
        }
      } else {
        for (const sign of [-1, 1]) {
          box(x + sign * 18 - 3, HIGH - 33, 7, LOW - HIGH + 33, night);
          box(x + sign * 18 - 2, HIGH - 33, 5, LOW - HIGH + 33, trim);
          box(x + sign * 18 - 2, HIGH - 33, 1, LOW - HIGH + 33, edge);
        }
        for (let y = LOW - 11; y >= HIGH - 22; y -= 13) {
          box(x - 18, y, 37, 5, night);
          box(x - 18, y, 37, 3, trim);
          box(x - 18, y, 37, 1, edge);
        }
      }
      for (const y of [HIGH, LOW]) text(y === HIGH ? "▼" : "▲", x, y - (type ? 83 : 47), ink, 14);
    }
    function seal(x, n) {
      const active = room.open || (type === 1 ? room.lights & (1 << n) : room.route.slice(0, room.step).includes(n));
      const color = active ? "#84ffcb" : type === 1 ? "#985668" : "#ffda8b";
      const y = room.levels[(x - DOOR) / 126].y - 39;
      box(x - 21, y - 16, 42, 55, night);
      box(x - 18, y + 8, 36, 27, trim);
      box(x - 15, y + 12, 30, 20, wall);
      box(x - 9, y + 17, 18, 3, active ? color : silk);
      box(x - 24, y + 4, 48, 6, night);
      box(x - 24, y + 4, 48, 2, edge);
      if (type) {
        box(x - 19, y - 26, 38, 31, trim);
        box(x - 17, y - 24, 34, 27, night);
      } else {
        disk(x, y - 11, 20, trim);
        disk(x, y - 11, 17, night);
      }
      if (type === 1) {
        text("0" + (n + 1), x, y - 8, active ? color : "#e5d5c8", 11);
        box(x - 11, y - 22, 22, 4, color);
      } else if (n === 1) {
        disk(x, y - 11, 9, color);
        disk(x + 4, y - 14, 8, night);
      } else text(n ? "★" : "☀", x, y - 4, color, 19);
      glow(x, y - 11, 35, color, active ? 0.47 : 0.14);
    }

    if (room.mine) return drawMine(room, ctx, hero, prompt,
      { front, box, rect, glow, disk, text, art, lamp, night, light, edge });
    const { levels, west, east, wing, partition, treasure, escape, act } = room;
    const rose = "#ff91ba";
    const line = (x, y, a, b, color, size) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.stroke();
    };
    // Les ouvertures donnent sur le paysage local, dans les coursives aussi.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 40, 640, 253);
    ctx.clip();
    landscape(camera + i * 87);
    rect(0, 39, 640, 253, "#130e21a0", "#130a1b3d");
    ctx.restore();
    box(0, 0, 640, 40, "#090811");
    box(0, LOW, 640, 68, "#080712");
    ctx.save();
    ctx.translate(-camera, 0);

    function post(x, y, bottom) {
      const h = bottom - y;
      box(x - 6, y, 13, h, night);
      box(x - 4, y, 8, h, trim);
      box(x - 4, y, 1, h, edge);
      for (const yy of [y + 6, bottom - 13]) {
        box(x - 8, yy, 17, 7, night);
        box(x - 7, yy + 2, 15, 2, type ? ink : silk);
      }
    }

    function truss(x, y, size) {
      for (const s of [-1, 1]) {
        line(x, y + size, x + s * size, y, night, 9);
        line(x, y + size - 2, x + s * size, y - 2, trim, 5);
        line(x, y + size - 3, x + s * size, y - 3, edge, 1);
      }
    }

    function balcony(x, width, foot) {
      const y = foot - 28;
      for (let j = -width / 2 + 5; j < width / 2; j += 13) {
        box(x + j, y, 4, 28, night);
        box(x + j + 1, y + 3, 1, 22, edge);
      }
      for (const d of [0, 20]) {
        box(x - width / 2, y + d, width, 5, night);
        box(x - width / 2, y + d, width, 2, type ? ink : silk);
      }
    }

    function alcove(x, y, foot, style) {
      const h = foot - y;
      if (style === 0) {
        // Véranda ouverte, toile et garde-corps.
        balcony(x, 122, foot);
        if (!type) lintel(x - 56, y + 2, 112);
        return;
      }
      if (style === 1) {
        // Claustra sur une cour, avec arcs surbaissés dans les celliers.
        for (const s of [-1, 1]) {
          for (let k = 0; k < 3; k++) box(x + s * (40 + 7 * k), y, 3, h, night);
          if (act === 2 || act === 3) {
            for (let k = 0; k < 28; k++) {
              const rise = 29 - Math.round(Math.sqrt(28 * 28 - k * k));
              box(x + s * (28 + k), y, 2, rise, wall);
              box(x + s * (28 + k), y + rise, 2, 3, trim);
            }
          }
        }
        box(x - 56, foot - 12, 112, 12, wall);
        box(x - 56, foot - 13, 112, 3, trim);
        return;
      }
      rect(x - 63, y, 126, h, style === 3 ? wall : night, wall);
      if (act === 2 || act === 3) {
        for (let k = 0; k < Math.floor(h / 12); k++) {
          for (let j = 0; j < 5; j++) {
            const a = x - 60 + (k % 2 ? 0 : 7) + j * 23;
            box(a, foot - k * 12 - 12, 22, 11, k % 2 ? wall : "#160d1e75");
            box(a, foot - k * 12 - 11, 20, 1, "#e4c6951c");
          }
        }
      } else {
        for (let n = -55; n < 56; n += 11) {
          box(x + n, y, 1, h, "#05051399");
          box(x + n + 1, y, 1, h, "#ffe6b50f");
          if (type) box(x + n + 3, y + 13, 6, 2, n % 2 ? silk : trim);
        }
      }
      for (const offset of [7, h - 24]) box(x - 63, y + offset, 126, 2, trim);
      if (style === 2 && h >= 92) windowBay(x, foot);
      if (style === 3) {
        for (const s of [-1, 1]) crest(x + 36 * s, y + 12, Math.min(h - 26, 53), room.kind);
      }
    }

    // Ferme de bois, cellier maçonné, galerie de soie ou poutres métalliques.
    for (const [j, deck] of levels.entries()) {
      const { x, left, right, y } = deck;
      if (!front(x, 85) || (j >= room.reserve && !room.open)) continue;
      const slot = room.slots[j];
      const roof = type ? 44 : 41 + ((j + room.sub) % 3) * 4;
      const openBay = (j + i) % 3;
      const topStyle = [
        openBay ? 1 : 3, openBay ? 0 : 2, openBay ? 1 : 2,
        openBay ? 3 : 1, openBay ? 1 : 3, openBay ? 1 : 2, openBay ? 0 : 3,
      ][act];
      alcove(x, roof + 5, y, topStyle);
      alcove(x, y + 6, LOW, slot === "D" ? 2 : slot === "E" ? 3 : (j + i + 1) % 4);
      post(x - 63, roof, LOW);
      if (act < 3) truss(x - 63, roof + 12, 31);
      if (act === 4) lintel(x - 57, roof + 4, 114);
      if (type) {
        for (let b = 0; b < 8; b++) {
          const a = x - 63 + b * 16;
          const cable = n => roof + 9 + Math.round(14 * Math.sin(n * Math.PI / 8));
          line(a, cable(b), a + 16, cable(b + 1), night, 3);
        }
        box(x - 59, roof + 7, 117, 2, j % 2 ? ink : light);
      }
      box(x - 64, 40, 128, roof - 34, night);
      floor(x - 63, roof, 126);
      if (j % 2 === 0 || !type) lamp(x - 48, roof + 8);
      if (slot !== "L" && (i + j) % 2) lamp(x + 47, y + 9);
      if ((slot === "H" && !room.slots.includes(".")) || (slot === "." && j === room.slots.indexOf("."))) {
        art(room.prop, x, LOW, 99, LOW - y - 22);
      } else if (slot === ".") {
        shelves(x, LOW);
      }
      if (!slot) {
        const pieces = type === 2 ? ["courier-bot", "holo-planter", "battery-bank"]
          : type ? ["recycling-bins", "street-bench", "coin-lockers"]
          : ["tea-bench", "sake-casks", "wicker-baskets"];
        art(pieces[(i + j) % 3], x, LOW, 89, 84);
      }
      if (x === room.latch) {
        if (room.mapped) {
          box(x - 16, y - 49, 32, 49, night);
          box(x - 13, y - 47, 26, 42, trim);
          box(x - 6, y - 44, 13, 33, night);
          const cy = y - (room.revealed ? 17 : 38);
          disk(x, cy, 5, room.revealed ? ink : rose);
          text("◆", x, y - 57, rose, 14);
          glow(x, cy, 35, rose, 0.41);
        } else shelves(x, y);
      } else if (x !== lift && !room.glyphs.includes(x) && x !== treasure.x && x !== escape.x) {
        const accents = [
          ["stacked-logs", "mushroom-stump"], ["votive-lanterns", "ema-rack"],
          ["bound-rice-sheaf", "wicker-baskets"], ["sake-casks", "tonneau-provisions"],
          ["ratelier-vide", "brasero-fer"], ["traffic-cones", "recycling-bins"],
          ["holo-planter", "courier-bot"],
        ][act];
        art(accents[j % 2], x, y, 78, y - roof - 24);
      }
      floor(left, y, right - left);
      // Chaque rive de saut est ferrée et marquée d'un chevron clair.
      for (const s of [-1, 1]) {
        const a = s < 0 ? left : right - 12;
        box(a, y - 2, 12, 5, night);
        box(a + 1, y - 2, 10, 2, ink);
      }
    }
    floor(15, LOW, east - 30);
    post(east - 13, 45, LOW);
    ladder();
    room.glyphs.forEach(seal);

    function parcel(x, y, taken, color) {
      box(x - 23, y - 22, 46, 22, night);
      box(x - 20, y - 20, 40, 17, silk);
      box(x - 23, y - (taken ? 34 : 24), 46, 5, taken ? trim : color);
      for (const dx of [-17, 14]) box(x + dx, y - 20, 4, 17, edge);
      if (!taken) {
        box(x - 4, y - 20, 8, 8, color);
        glow(x, y - 23, 55, color, 0.4);
        text("◆", x, y - 37 + Math.sin(t * 4) * 2, color, 13);
      }
    }
    if (room.open) {
      door(escape.x, escape.y);
      parcel(treasure.x, treasure.y, room.prize, light);
      text("➜", partition, levels[room.reserve - 1].y - 19, ink, 15);
    }
    if (room.panel < 1) {
      box(partition, 40, east - partition, 260, night);
      const h = Math.round(252 * (1 - room.panel));
      rect(partition - 4, 40, 18, h, wall, trim);
      for (let j = 0; j < h; j += 33) box(partition - 5, 40 + j, 20, 5, wall);
      const total = room.type ? 3 : 2;
      for (let n = 0; n < total; n++) {
        const lit = room.type === 1 ? room.lights & 1 << n : room.step > n;
        box(partition + 2, h - 81 + n * 9, 6, 6, lit ? ink : night);
      }
    }
    const bx = room.board;
    for (const dx of [-19, 16]) box(bx + dx, LOW - 41, 5, 41, trim);
    box(bx - 29, LOW - 42, 58, 9, night);
    box(bx - 28, LOW - 42, 56, 2, edge);
    box(bx - 20, LOW - 65, 40, 23, "#deb578");
    for (let n = 0; n < 4; n++) box(bx - 16, LOW - 61 + n * 4, 19 + n * 3, 2, trim);
    for (const dx of [-23, 18]) box(bx + dx, LOW - 67, 5, 27, edge);
    text("PLAN", bx, LOW - 75, rose, 10);
    glow(bx, LOW - 52, 33, rose, 0.26);

    // L'aile ouest s'ouvre indépendamment de la réserve et du puits.
    if (room.revealed && camera < 20) {
      floor(west, LOW, 16 - west);
      const decor = [
        ["stacked-logs", "woodcutter-cart"], ["bambous-hauts", "jizo-moss"],
        ["irrigation-water-wheel", "wicker-baskets"], ["sake-casks", "tea-bench"],
        ["armure-vide", "paravent-dechire"], ["vending-machine", "city-bicycle"],
        ["drone-charging-dock", "holo-planter"],
      ][act];
      balcony(Math.round(west / 2), 14 - west, LOW);
      for (let j = 0; j < 3; j++) {
        const x = west + 20 + j * 146;
        if (j % 2 === 0) post(x, 45, LOW);
        if (act === 4 || act === 3) lintel(x + 10, 59, 126);
        lamp(x + 25, 55);
      }
      art(decor[0], west + 86, LOW, 134, 145);
      art(decor[1], -127, LOW, 110, 93);
      floor(west, 44, 18 - west);
      for (const { x, y, w } of wing) {
        const a = x - w / 2;
        if (type) {
          box(a + 4, 51, 1, y - 51, trim);
          box(a + w - 4, 51, 1, y - 51, trim);
        }
        floor(a, y, w);
        box(a + 1, y, w - 2, 2, rose);
      }
      const perch = wing.at(-1);
      parcel(perch.x, perch.y, room.bonus, rose);
    }
    if (room.westDoor < 1) {
      const h = Math.round(LOW - (LOW - 40) * room.westDoor);
      box(west, 40, -west + 15, h - 40, night);
      if (room.mapped) text("◆", 15, h - 39, rose, 12);
    }
    door(DOOR, LOW);
    lintel(desk - 51, levels[room.slots.indexOf("D")].y + 16, 102);
    room.glyphs.forEach(seal);
    ctx.save();
    ctx.translate(desk, LOW);
    ctx.scale(-1.16, 1.16);
    inhabitant({ kind: type ? "commuter" : room.kind === 1 ? "pilgrim" : "farmer", time: t, stride: 0, lift: 0 }, era);
    ctx.restore();
    box(desk - 45, LOW - 25, 90, 25, night);
    for (let n = -4; n < 4; n++) {
      box(desk + n * 10, LOW - 19, 9, 17, trim);
      box(desk + n * 10, LOW - 19, 2, 17, wall);
    }
    box(desk - 46, LOW - 25, 92, 3, edge);
    if (!room.service) {
      for (const d of [-33, -26, 21, 28]) {
        box(desk + d, LOW - 33, 6, 8, silk);
        box(desk + d + 1, LOW - 34, 4, 2, light);
      }
      text("◆", desk, LOW - 66, ink, 11);
    }

    // Grille au ras du sol. Le panneau ne masque ni le comptoir ni le monte-charge.
    const hatch = room.hatch;
    box(hatch - 32, LOW - 4, 64, 15, night);
    for (let d = -27; d <= 27; d += 6) box(hatch + d, LOW - 4, 4, 12, trim);
    const rune = room.vault ? "#92e5a5" : "#75deeb";
    box(hatch - 30, LOW - 4, 60, 2, rune);
    glow(hatch, LOW - 12, 35, rune, 0.21);
    box(hatch - 13, LOW - 38, 26, 22, night);
    text("▼", hatch, LOW - 22 + Math.sin(t * 3), rune, 14);
    box(p.x + p.w / 2 - 14, p.y + p.h - 1, 28, 2, "#050411aa");
    hero(p);
    if (!room.open && upper(room) && room.type === 1) {
      for (let n = 0; n < 3; n++) {
        const x = camera + 294 + n * 26;
        const lightOn = room.lights & (1 << n);
        box(x - 11, 302, 22, 12, lightOn ? "#143c36" : night);
        text(lightOn ? "●" : "○", x, 311, lightOn ? "#77ffbc" : "#df8569", 11);
      }
    }
    const at = nearest(room);
    if (at) {
      const x = clamp(at.x, camera + 110, camera + 530);
      const y = Math.max(70, p.y + p.h - 84);
      const label = prompt("E · " + at.label);
      const width = Math.min(203, Math.max(96, label.length * 6.4 + 16));
      box(x - width / 2, y - 14, Math.round(width), 19, "#0b0913f5");
      box(x - width / 2, y + 5, Math.round(width), 1, trim);
      text(label, x, y - 1, "#fff3c8", 10, width - 8);
    }
    ctx.restore();
    if (room.reading) {
      box(62, 62, 516, 207, "#0b0913f7");
      for (const y of [62, 265]) box(62, y, 516, 3, edge);
      for (const x of [62, 575]) box(x, 62, 3, 206, trim);
      text("PLAN  ·  " + room.title.toUpperCase(), 320, 86, "#ffe8bb", 12, 453);
      const scale = 463 / (east - west);
      const X = x => Math.round(88 + (x - west) * scale);
      const Y = y => Math.round(203 - (LOW - y) * 0.41);
      box(X(west), 203, 462, 3, edge);
      box(X(0), 110, 2, 96, room.revealed ? trim : rose);
      box(X(partition), 110, 2, 96, room.open ? trim : light);
      for (const d of levels) {
        const y = Y(d.y);
        box(X(d.left), y, X(d.right) - X(d.left), 3, edge);
        const n = room.glyphs.indexOf(d.x);
        const label = d.x === room.latch ? "◆" : d.x === treasure.x ? "▣"
          : d.x === escape.x ? "↗" : n >= 0 ? (type === 1 ? String(n + 1) : ["☀", "☽", "★"][n]) : "";
        if (label) text(label, X(d.x), y - 5, d.x === room.latch ? rose : light, 12);
      }
      for (const d of wing) box(X(d.x - d.w / 2), Y(d.y), Math.ceil(d.w * scale), 2, rose);
      text("◆", X(wing.at(-1).x), Y(wing.at(-1).y) - 5, rose, 11);
      box(X(lift) - 1, Y(room.liftY), 3, 203 - Y(room.liftY), ink);
      text("▲", X(lift), 198, ink, 12);
      text("▼", X(hatch), 198, rune, 12);
      text("↗", X(DOOR), 198, light, 12);
      text("●", X(bx), 198, "#fff3c8", 12);
      text("AILE OUEST", X(west / 2), 110, rose, 9);
      text("◆ Loquet    ▲ Étage    ▼ Trappe    ▣ Coffre    ● Vous", 320, 228, "#ffefd1", 11, 472);
      text("Déplace-toi pour ranger le plan", 320, 252, rose, 10);
    }
    text(room.timer ? room.toast : instruction(room), 320, 323, room.timer ? ink : "#ffdfad", 11, 520);
  }
  window.KageRooms = { record, enter, update, interact, nearest, instruction, draw };
})();
